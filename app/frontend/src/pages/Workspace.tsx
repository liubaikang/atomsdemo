import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Check,
  Code2,
  ExternalLink,
  Eye,
  Globe,
  Loader2,
  Monitor,
  Pencil,
  RefreshCw,
  Rocket,
  Smartphone,
  Sparkles,
} from 'lucide-react';
import { toast } from 'sonner';
import Logo from '@/components/Logo';
import PromptComposer from '@/components/PromptComposer';
import PublishDialog from '@/components/PublishDialog';
import ProcessTimeline from '@/components/ProcessTimeline';
import { FullLoader, LoginPrompt } from '@/components/LoginGate';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/contexts/AuthContext';
import { autorunKey } from '@/hooks/useStartProject';
import { buildAgentMessages, liveSteps, parseReply, runAgent, streamingView } from '@/lib/agent';
import {
  errorText,
  parseMessages,
  projectsApi,
  publishApi,
  publicUrl,
  type AgentAction,
  type ChatMessage,
  type ProcessStep,
  type Project,
} from '@/lib/projects';
import { cn } from '@/lib/utils';

const ACTION_ICON: Record<AgentAction['type'], typeof Code2> = {
  code: Code2,
  rename: Pencil,
  publish: Rocket,
  notice: Sparkles,
};

export default function Workspace() {
  const { id } = useParams();
  const projectId = Number(id);
  const { user, loading: authLoading } = useAuth();
  const [project, setProject] = useState<Project | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [loadError, setLoadError] = useState('');
  const [streaming, setStreaming] = useState<string | null>(null);
  const [tab, setTab] = useState<'preview' | 'code'>('preview');
  const [publishOpen, setPublishOpen] = useState(false);
  const [previewKey, setPreviewKey] = useState(0);
  const [editingName, setEditingName] = useState(false);
  const [nameDraft, setNameDraft] = useState('');
  const [liveHtml, setLiveHtml] = useState<string | null>(null);
  const [device, setDevice] = useState<'desktop' | 'mobile'>('desktop');
  const lastRender = useRef(0);
  const projectRef = useRef<Project | null>(null);
  const autoran = useRef(false);
  const scroller = useRef<HTMLDivElement>(null);

  projectRef.current = project;
  const busy = streaming !== null;

  useEffect(() => {
    if (authLoading || !user || !projectId) return;
    projectsApi
      .get(projectId)
      .then((p) => {
        setProject(p);
        setMessages(parseMessages(p.messages_json));
      })
      .catch((e) => setLoadError(errorText(e, '项目加载失败')));
  }, [authLoading, user, projectId]);

  useEffect(() => {
    scroller.current?.scrollTo({ top: scroller.current.scrollHeight });
  }, [messages, streaming]);

  const persist = useCallback(async (patch: Partial<Project>) => {
    const current = projectRef.current;
    if (!current) return;
    const saved = await projectsApi.update(current.id, patch);
    setProject(saved);
  }, []);

  const publishNow = useCallback(async () => {
    const current = projectRef.current;
    if (!current) throw new Error('项目未加载');
    const result = await publishApi.publish(current.id);
    const fresh = await projectsApi.get(current.id);
    setProject(fresh);
    toast.success('已发布', { description: result.slug ? publicUrl(result.slug) : undefined });
    return result;
  }, []);

  const unpublishNow = useCallback(async () => {
    const current = projectRef.current;
    if (!current) return;
    await publishApi.unpublish(current.id);
    setProject(await projectsApi.get(current.id));
    toast.success('已取消发布');
  }, []);

  const send = useCallback(
    async (prompt: string, base: ChatMessage[]) => {
      const current = projectRef.current;
      if (!current) return;
      const history: ChatMessage[] = [...base, { role: 'user', content: prompt }];
      const firstBuild = !current.html_code;
      const startedAt = Date.now();
      let lastRaw = '';
      setMessages(history);
      setStreaming('');
      setLiveHtml(null);
      lastRender.current = 0;
      try {
        const raw = await runAgent(buildAgentMessages(history, current.html_code || ''), (acc) => {
          lastRaw = acc;
          setStreaming(acc);
          const view = streamingView(acc);
          const now = Date.now();
          if (view.writingCode && view.code.length > 300 && (view.codeDone || now - lastRender.current > 900)) {
            lastRender.current = now;
            setLiveHtml(view.code);
            setTab('preview');
          }
        });
        const parsed = parseReply(raw);
        const actions: AgentAction[] = [];
        const patch: Partial<Project> = {};
        const steps: ProcessStep[] = [
          { label: '分析需求', status: 'done', detail: parsed.text.split('\n')[0]?.slice(0, 40) || undefined },
        ];
        if (parsed.plan.length) steps.push({ label: '制定实现计划', status: 'done', items: parsed.plan });
        if (parsed.html) {
          const lines = parsed.html.split('\n').length;
          patch.html_code = parsed.html;
          steps.push({ label: firstBuild ? '创建 index.html' : '修改 index.html', status: 'done', detail: `${lines} 行代码` });
          actions.push({ type: 'code', label: `已${firstBuild ? '生成' : '更新'}应用代码 · ${lines} 行` });
        }
        if (parsed.rename && parsed.rename !== current.name) {
          patch.name = parsed.rename;
          steps.push({ label: '重命名项目', status: 'done', detail: parsed.rename });
          actions.push({ type: 'rename', label: `项目已命名为「${parsed.rename}」` });
        }
        const reply: ChatMessage = {
          role: 'assistant',
          content: parsed.text || (parsed.html ? '应用已生成，右侧可以直接预览和试用。' : '好的。'),
          actions,
          steps,
        };
        if (parsed.html) {
          steps.push({ label: '保存到项目', status: 'done' });
          steps.push({ label: '渲染预览', status: 'done', detail: '可在右侧或新窗口直接试用' });
        }
        reply.durationMs = Date.now() - startedAt;
        let finalMessages = [...history, reply];
        await persist({ ...patch, messages_json: JSON.stringify(finalMessages) });
        if (parsed.html) {
          setTab('preview');
          setPreviewKey((k) => k + 1);
        }
        if (parsed.publish) {
          try {
            const result = await publishNow();
            steps.push({ label: '发布应用', status: 'done', detail: `/p/${result.slug}` });
            reply.actions = [...actions, { type: 'publish', label: `已发布：/p/${result.slug}` }];
          } catch (e) {
            steps.push({ label: '发布应用', status: 'error', detail: errorText(e) });
            reply.actions = [...actions, { type: 'notice', label: `发布未完成：${errorText(e)}` }];
          }
          reply.durationMs = Date.now() - startedAt;
          finalMessages = [...history, reply];
          await persist({ messages_json: JSON.stringify(finalMessages) });
        }
        setMessages(finalMessages);
      } catch (e) {
        const partial = liveSteps(streamingView(lastRaw), firstBuild).map((s) =>
          s.status === 'running' ? { ...s, status: 'error' as const } : s,
        );
        if (!partial.some((s) => s.status === 'error')) partial.push({ label: '保存到项目', status: 'error' });
        setMessages([
          ...history,
          { role: 'assistant', content: errorText(e, '模型调用失败'), error: true, steps: partial, durationMs: Date.now() - startedAt },
        ]);
      } finally {
        setStreaming(null);
        setLiveHtml(null);
      }
    },
    [persist, publishNow],
  );

  useEffect(() => {
    if (!project || autoran.current) return;
    const key = autorunKey(project.id);
    const pending = sessionStorage.getItem(key);
    if (!pending) return;
    autoran.current = true;
    sessionStorage.removeItem(key);
    void send(pending, parseMessages(project.messages_json));
  }, [project, send]);

  const retry = () => {
    const lastUser = [...messages].reverse().findIndex((m) => m.role === 'user');
    if (lastUser < 0) return;
    const idx = messages.length - 1 - lastUser;
    void send(messages[idx].content, messages.slice(0, idx));
  };

  const saveName = async () => {
    const name = nameDraft.trim();
    setEditingName(false);
    if (!name || name === project?.name) return;
    try {
      await persist({ name });
      toast.success('项目已重命名');
    } catch (e) {
      toast.error('重命名失败', { description: errorText(e) });
    }
  };

  if (authLoading) return <FullLoader />;
  if (!user) return <LoginPrompt title="登录后进入工作台" description="项目与对话会保存在你的 Atoms 账号下。" />;
  if (loadError)
    return (
      <div className="mx-auto mt-24 max-w-md text-center">
        <p className="font-semibold">{loadError}</p>
        <Button asChild variant="outline" className="mt-4 rounded-full !bg-transparent">
          <Link to="/projects">返回我的项目</Link>
        </Button>
      </div>
    );
  if (!project) return <FullLoader label="正在打开项目…" />;

  const live = streaming !== null ? streamingView(streaming) : null;
  const published = Boolean(project.is_published && project.slug);

  return (
    <div className="flex h-screen flex-col bg-background">
      <header className="flex h-14 shrink-0 items-center gap-3 border-b px-3 md:px-5">
        <Button asChild variant="ghost" size="icon" className="h-9 w-9">
          <Link to="/projects" aria-label="返回我的项目">
            <ArrowLeft className="h-4 w-4" />
          </Link>
        </Button>
        <Logo className="hidden sm:flex" />
        <span className="hidden text-muted-foreground sm:inline">/</span>
        {editingName ? (
          <input
            autoFocus
            value={nameDraft}
            aria-label="项目名称"
            onChange={(e) => setNameDraft(e.target.value)}
            onBlur={saveName}
            onKeyDown={(e) => {
              if (e.key === 'Enter') void saveName();
              if (e.key === 'Escape') setEditingName(false);
            }}
            className="w-48 rounded-md border bg-card px-2 py-1 text-sm"
          />
        ) : (
          <button
            type="button"
            onClick={() => {
              setNameDraft(project.name);
              setEditingName(true);
            }}
            className="flex min-w-0 items-center gap-1.5 rounded-md px-1.5 py-1 text-sm font-semibold hover:bg-muted"
            aria-label="重命名项目"
          >
            <span className="truncate">{project.name}</span>
            <Pencil className="h-3 w-3 shrink-0 text-muted-foreground" aria-hidden />
          </button>
        )}
        {published && (
          <span className="hidden items-center gap-1 rounded-full border px-2 py-0.5 text-xs text-muted-foreground md:inline-flex">
            <span className="h-1.5 w-1.5 rounded-full bg-accent" aria-hidden />
            已发布
          </span>
        )}
        <Button className="ml-auto rounded-full px-4" size="sm" onClick={() => setPublishOpen(true)}>
          <Globe className="mr-1.5 h-4 w-4" aria-hidden />
          {published ? '发布管理' : '发布'}
        </Button>
      </header>

      <div className="grid min-h-0 flex-1 grid-rows-[1fr_60vh] lg:grid-cols-[420px_1fr] lg:grid-rows-1">
        {/* Chat */}
        <section aria-label="与模型对话" className="flex min-h-0 flex-col border-b lg:border-b-0 lg:border-r">
          <div ref={scroller} className="flex-1 space-y-4 overflow-y-auto p-4" aria-live="polite">
            {messages.length === 0 && !busy && (
              <div className="rounded-2xl border border-dashed p-5 text-sm leading-relaxed text-muted-foreground">
                告诉模型你想做什么应用，它会在 Atoms 中直接为你创建、修改并发布。试试：“做一个待办清单，支持标签和完成统计”。
              </div>
            )}
            {messages.map((m, i) => (
              <MessageBubble key={i} message={m} onRetry={i === messages.length - 1 && m.error ? retry : undefined} />
            ))}
            {live && (
              <div className="max-w-[92%] space-y-2.5 rounded-2xl border bg-card p-3.5 text-[14px] leading-relaxed">
                {live.intro && <p className="whitespace-pre-wrap">{live.intro}</p>}
                <ProcessTimeline steps={liveSteps(live, !project.html_code)} live />
                {live.writingCode && (
                  <pre
                    aria-label="正在写入的代码"
                    className="max-h-32 overflow-hidden rounded-lg bg-primary p-2.5 font-mono text-[11px] leading-relaxed text-primary-foreground/85"
                  >
                    <code>{live.code.split('\n').slice(-8).join('\n')}</code>
                  </pre>
                )}
              </div>
            )}
          </div>
          <div className="border-t p-3">
            <PromptComposer
              onSubmit={(p) => send(p, messages)}
              busy={busy}
              rows={2}
              placeholder={project.html_code ? '继续描述修改，例如：把配色换成深色、加一个导出按钮，或说“帮我发布”' : '描述你想做的应用…'}
              className="rounded-2xl p-3 shadow-md"
            />
          </div>
        </section>

        {/* Preview */}
        <section aria-label="应用预览" className="flex min-h-0 flex-col bg-muted/40">
          <div className="flex items-center gap-1 border-b bg-background/60 px-3 py-2">
            {(['preview', 'code'] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setTab(t)}
                aria-pressed={tab === t}
                className={cn(
                  'flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm transition-colors',
                  tab === t ? 'bg-card font-medium shadow-xs' : 'text-muted-foreground hover:text-foreground',
                )}
              >
                {t === 'preview' ? <Eye className="h-4 w-4" aria-hidden /> : <Code2 className="h-4 w-4" aria-hidden />}
                {t === 'preview' ? '预览' : '代码'}
              </button>
            ))}
            {liveHtml && (
              <span className="ml-2 inline-flex items-center gap-1.5 rounded-full border bg-card px-2.5 py-1 text-xs">
                <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-accent" aria-hidden />
                实时构建中
              </span>
            )}
            <div className="ml-auto flex items-center gap-1">
              {tab === 'preview' && (
                <>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-8 w-8"
                    aria-pressed={device === 'desktop'}
                    onClick={() => setDevice('desktop')}
                    aria-label="桌面端预览"
                  >
                    <Monitor className="h-4 w-4" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-8 w-8"
                    aria-pressed={device === 'mobile'}
                    onClick={() => setDevice('mobile')}
                    aria-label="手机端预览"
                  >
                    <Smartphone className="h-4 w-4" />
                  </Button>
                </>
              )}
              {project.html_code && !liveHtml && (
                <>
                  <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => setPreviewKey((k) => k + 1)} aria-label="刷新预览">
                    <RefreshCw className="h-4 w-4" />
                  </Button>
                  <Button asChild variant="outline" size="sm" className="ml-1 h-8 rounded-full !bg-transparent">
                    <a href={`/preview/${project.id}`} target="_blank" rel="noreferrer">
                      <ExternalLink className="mr-1.5 h-3.5 w-3.5" aria-hidden />
                      新窗口预览
                    </a>
                  </Button>
                </>
              )}
            </div>
          </div>
          <div className="min-h-0 flex-1 p-3">
            {!project.html_code && !liveHtml ? (
              <div className="flex h-full flex-col items-center justify-center gap-3 rounded-2xl border border-dashed text-center text-sm text-muted-foreground">
                {busy ? <Loader2 className="h-6 w-6 animate-spin" aria-hidden /> : <Sparkles className="h-6 w-6" aria-hidden />}
                {busy ? '模型正在分析需求，写代码时这里会边写边预览…' : '应用生成后会在这里实时预览'}
              </div>
            ) : tab === 'preview' ? (
              <div className={cn('mx-auto h-full', device === 'mobile' ? 'max-w-[390px]' : 'w-full')}>
                <iframe
                  key={liveHtml ? 'live' : previewKey}
                  title={`${project.name} 预览`}
                  srcDoc={liveHtml ?? project.html_code ?? ''}
                  sandbox="allow-scripts allow-forms allow-modals allow-popups"
                  className="h-full w-full rounded-2xl border bg-white shadow-sm"
                />
              </div>
            ) : (
              <pre className="h-full overflow-auto rounded-2xl border bg-primary p-4 font-mono text-xs leading-relaxed text-primary-foreground">
                <code>{liveHtml ?? project.html_code}</code>
              </pre>
            )}
          </div>
        </section>
      </div>

      <PublishDialog
        open={publishOpen}
        onOpenChange={setPublishOpen}
        project={project}
        onPublish={async () => {
          await publishNow();
        }}
        onUnpublish={unpublishNow}
      />
    </div>
  );
}

function MessageBubble({ message, onRetry }: { message: ChatMessage; onRetry?: () => void }) {
  if (message.role === 'user') {
    return (
      <div className="ml-auto max-w-[85%] whitespace-pre-wrap rounded-2xl bg-primary px-3.5 py-2.5 text-[14px] leading-relaxed text-primary-foreground">
        {message.content}
      </div>
    );
  }
  return (
    <div className={cn('max-w-[92%] space-y-2.5 rounded-2xl border bg-card p-3.5 text-[14px] leading-relaxed', message.error && 'border-destructive/50')}>
      {message.steps && message.steps.length > 0 && <ProcessTimeline steps={message.steps} durationMs={message.durationMs} />}
      <p className={cn('whitespace-pre-wrap', message.error && 'text-destructive')}>{message.content}</p>
      {message.actions && message.actions.length > 0 && (
        <ul className="mt-2.5 space-y-1.5">
          {message.actions.map((a, i) => {
            const Icon = ACTION_ICON[a.type];
            return (
              <li key={i} className="flex items-center gap-2 rounded-lg bg-background px-2.5 py-1.5 text-xs">
                <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden />
                <span className="min-w-0 flex-1 truncate">{a.label}</span>
                {a.type !== 'notice' && <Check className="h-3.5 w-3.5 shrink-0 text-accent" aria-hidden />}
              </li>
            );
          })}
        </ul>
      )}
      {onRetry && (
        <Button size="sm" variant="outline" className="mt-3 rounded-full !bg-transparent" onClick={onRetry}>
          <RefreshCw className="mr-1.5 h-3.5 w-3.5" aria-hidden />
          重试
        </Button>
      )}
    </div>
  );
}
