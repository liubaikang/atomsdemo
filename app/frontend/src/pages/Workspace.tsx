import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Check,
  Code2,
  ExternalLink,
  Eye,
  Globe,
  ListChecks,
  Loader2,
  Monitor,
  Pencil,
  RefreshCw,
  Rocket,
  Settings2,
  Share2,
  Smartphone,
  Sparkles,
  TerminalSquare,
} from 'lucide-react';
import ExecutionLog from '@/components/ExecutionLog';
import { ASSETS } from '@/lib/assets';
import { toast } from 'sonner';
import Logo from '@/components/Logo';
import PromptComposer from '@/components/PromptComposer';
import ProcessTimeline from '@/components/ProcessTimeline';
import CodeViewer from '@/components/CodeViewer';
import PublishSettings from '@/components/PublishSettings';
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
  type PublishConfig,
} from '@/lib/projects';
import { cn } from '@/lib/utils';

type Tab = 'preview' | 'code' | 'terminal' | 'publish';

const TABS: { id: Tab; label: string; icon: typeof Eye }[] = [
  { id: 'preview', label: '预览', icon: Eye },
  { id: 'code', label: '代码', icon: Code2 },
  { id: 'terminal', label: '终端', icon: TerminalSquare },
  { id: 'publish', label: '发布配置', icon: Settings2 },
];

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
  const [tab, setTab] = useState<Tab>('preview');
  const [previewKey, setPreviewKey] = useState(0);
  const [editingName, setEditingName] = useState(false);
  const [nameDraft, setNameDraft] = useState('');
  const [liveHtml, setLiveHtml] = useState<string | null>(null);
  const [device, setDevice] = useState<'desktop' | 'mobile'>('desktop');
  const lastRender = useRef(0);
  const switchedToCode = useRef(false);
  const projectRef = useRef<Project | null>(null);
  const autoran = useRef(false);
  const scroller = useRef<HTMLDivElement>(null);

  projectRef.current = project;
  const busy = streaming !== null;
  const defaultAuthor = user?.name || (user?.email ?? '').split('@')[0] || 'Atoms 用户';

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

  const publishNow = useCallback(async (config: PublishConfig = {}) => {
    const current = projectRef.current;
    if (!current) throw new Error('项目未加载');
    const result = await publishApi.publish(current.id, config);
    setProject(await projectsApi.get(current.id));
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
      switchedToCode.current = false;
      try {
        const raw = await runAgent(buildAgentMessages(history, current.html_code || ''), (acc) => {
          lastRaw = acc;
          setStreaming(acc);
          const view = streamingView(acc);
          if (view.writingCode && !switchedToCode.current) {
            switchedToCode.current = true;
            setTab((t) => (t === 'publish' ? t : 'code'));
          }
          const now = Date.now();
          if (view.writingCode && view.code.length > 300 && (view.codeDone || now - lastRender.current > 900)) {
            lastRender.current = now;
            setLiveHtml(view.code);
          }
        });
        const parsed = parseReply(raw);
        const actions: AgentAction[] = [];
        const patch: Partial<Project> = {};
        const steps: ProcessStep[] = [];
        if (!firstBuild) steps.push({ label: '读取项目代码', status: 'done', detail: 'index.html' });
        steps.push({ label: '分析需求', status: 'done', detail: parsed.text.split('\n')[0]?.slice(0, 40) || undefined });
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
        if (parsed.html) {
          steps.push({ label: '保存到项目', status: 'done' });
          steps.push({ label: '渲染预览', status: 'done', detail: '右侧可直接试用' });
        }
        const reply: ChatMessage = {
          role: 'assistant',
          content: parsed.text || (parsed.html ? '应用已生成，右侧可以直接预览和试用。' : '好的。'),
          actions,
          steps,
          durationMs: Date.now() - startedAt,
        };
        let finalMessages = [...history, reply];
        await persist({ ...patch, messages_json: JSON.stringify(finalMessages) });
        if (parsed.html) {
          setTab((t) => (t === 'publish' ? t : 'preview'));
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
        setTab((t) => (t === 'code' ? 'preview' : t));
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
  const shownCode = live?.writingCode ? live.code : project.html_code || '';
  const previewHtml = liveHtml ?? project.html_code ?? '';
  const runCount = messages.filter((m) => m.role === 'assistant' && !m.error).length;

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
        <Button
          variant="outline"
          size="sm"
          className="ml-auto rounded-full !bg-transparent px-4"
          onClick={async () => {
            if (!published || !project.slug) {
              toast.message('发布后即可分享链接');
              setTab('publish');
              return;
            }
            try {
              await navigator.clipboard.writeText(publicUrl(project.slug));
              toast.success('分享链接已复制');
            } catch {
              toast.error('复制失败，请在发布配置中手动复制');
            }
          }}
        >
          <Share2 className="mr-1.5 h-4 w-4" aria-hidden />
          分享
        </Button>
        <Button className="rounded-full px-4" size="sm" onClick={() => setTab('publish')}>
          <Globe className="mr-1.5 h-4 w-4" aria-hidden />
          {published ? '发布管理' : '发布'}
        </Button>
      </header>

      <div className="grid min-h-0 flex-1 grid-rows-[1fr_60vh] lg:grid-cols-[420px_1fr] lg:grid-rows-1">
        {/* Left: execution process */}
        <section aria-label="执行过程" className="flex min-h-0 flex-col border-b lg:border-b-0 lg:border-r">
          <div className="flex items-center gap-2 border-b px-4 py-2.5 text-sm">
            <ListChecks className="h-4 w-4" aria-hidden />
            <span className="font-semibold">执行过程</span>
            {busy ? (
              <span className="ml-auto inline-flex items-center gap-1.5 text-xs text-muted-foreground">
                <Loader2 className="h-3.5 w-3.5 animate-spin text-accent" aria-hidden />
                执行中
              </span>
            ) : (
              <span className="ml-auto text-xs tabular-nums text-muted-foreground">共 {runCount} 次构建</span>
            )}
          </div>
          <div ref={scroller} className="flex-1 space-y-4 overflow-y-auto p-4" aria-live="polite">
            {messages.length === 0 && !busy && (
              <div className="rounded-2xl border border-dashed p-5 text-sm leading-relaxed text-muted-foreground">
                告诉模型你想做什么应用，这里会实时显示它的执行过程：分析需求、制定计划、编写代码、保存和发布。试试：“做一个待办清单，支持标签和完成统计”。
              </div>
            )}
            {messages.map((m, i) => (
              <MessageBubble key={i} message={m} onRetry={i === messages.length - 1 && m.error ? retry : undefined} />
            ))}
            {live && (
              <div className="space-y-2.5 text-[14px] leading-relaxed">
                <AgentHeader working />
                {live.intro && <p className="whitespace-pre-wrap">{live.intro}</p>}
                <ProcessTimeline steps={liveSteps(live, !project.html_code)} live />
                {live.writingCode && (
                  <button
                    type="button"
                    onClick={() => setTab('code')}
                    className="block w-full overflow-hidden rounded-lg bg-primary p-2.5 text-left font-mono text-[11px] leading-relaxed text-primary-foreground/85"
                    aria-label="查看正在写入的代码"
                  >
                    <span className="block max-h-28 overflow-hidden whitespace-pre">{live.code.split('\n').slice(-7).join('\n')}</span>
                  </button>
                )}
              </div>
            )}
          </div>
          <div className="border-t p-3">
            <PromptComposer
              onSubmit={(p) => send(p, messages)}
              busy={busy}
              rows={2}
              placeholder={project.html_code ? '继续描述修改，例如：换成深色配色、加一个导出按钮，或说“帮我发布”' : '描述你想做的应用…'}
              className="rounded-2xl p-3 shadow-md"
            />
          </div>
        </section>

        {/* Right: preview / code / publish settings */}
        <section aria-label="应用工作区" className="flex min-h-0 flex-col bg-muted/40">
          <div className="flex items-center gap-1 border-b bg-background/60 px-3 py-2" role="tablist" aria-label="右侧视图">
            {TABS.map(({ id: t, label, icon: Icon }) => (
              <button
                key={t}
                type="button"
                role="tab"
                aria-selected={tab === t}
                onClick={() => setTab(t)}
                className={cn(
                  'flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm transition-colors',
                  tab === t ? 'bg-card font-medium shadow-xs' : 'text-muted-foreground hover:text-foreground',
                )}
              >
                <Icon className="h-4 w-4" aria-hidden />
                {label}
                {t === 'code' && live?.writingCode && <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-accent" aria-hidden />}
              </button>
            ))}
            {liveHtml && tab === 'preview' && (
              <span className="ml-2 hidden items-center gap-1.5 rounded-full border bg-card px-2.5 py-1 text-xs md:inline-flex">
                <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-accent" aria-hidden />
                实时构建中
              </span>
            )}
            {tab === 'preview' && (
              <div className="ml-auto flex items-center gap-1">
                <Button variant="ghost" size="icon" className="h-8 w-8" aria-pressed={device === 'desktop'} onClick={() => setDevice('desktop')} aria-label="桌面端预览">
                  <Monitor className="h-4 w-4" />
                </Button>
                <Button variant="ghost" size="icon" className="h-8 w-8" aria-pressed={device === 'mobile'} onClick={() => setDevice('mobile')} aria-label="手机端预览">
                  <Smartphone className="h-4 w-4" />
                </Button>
                {project.html_code && !liveHtml && (
                  <>
                    <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => setPreviewKey((k) => k + 1)} aria-label="刷新预览">
                      <RefreshCw className="h-4 w-4" />
                    </Button>
                    <Button asChild variant="outline" size="sm" className="ml-1 hidden h-8 rounded-full !bg-transparent sm:inline-flex">
                      <a href={`/preview/${project.id}`} target="_blank" rel="noreferrer">
                        <ExternalLink className="mr-1.5 h-3.5 w-3.5" aria-hidden />
                        新窗口预览
                      </a>
                    </Button>
                  </>
                )}
              </div>
            )}
          </div>

          <div className="min-h-0 flex-1 p-3">
            {tab === 'terminal' ? (
              <ExecutionLog messages={messages} liveSteps={live ? liveSteps(live, !project.html_code) : null} />
            ) : tab === 'publish' ? (
              <PublishSettings
                project={project}
                defaultAuthor={defaultAuthor}
                onPublish={async (config) => {
                  await publishNow(config);
                }}
                onUnpublish={unpublishNow}
                onSave={persist}
              />
            ) : !shownCode && !previewHtml ? (
              <div className="flex h-full flex-col items-center justify-center gap-3 rounded-2xl border border-dashed text-center text-sm text-muted-foreground">
                {busy ? <Loader2 className="h-6 w-6 animate-spin" aria-hidden /> : <Sparkles className="h-6 w-6" aria-hidden />}
                {busy ? '模型正在分析需求，开始写代码后这里会实时显示…' : '应用生成后会在这里显示代码和预览'}
              </div>
            ) : tab === 'code' ? (
              <CodeViewer code={shownCode} writing={Boolean(live?.writingCode && !live.codeDone)} />
            ) : previewHtml ? (
              <div className={cn('mx-auto flex h-full flex-col overflow-hidden rounded-2xl border bg-card shadow-sm', device === 'mobile' ? 'max-w-[390px]' : 'w-full')}>
                <div className="flex items-center gap-2 border-b px-3 py-2">
                  <span className="flex gap-1" aria-hidden>
                    <span className="h-2.5 w-2.5 rounded-full bg-muted-foreground/30" />
                    <span className="h-2.5 w-2.5 rounded-full bg-muted-foreground/30" />
                    <span className="h-2.5 w-2.5 rounded-full bg-muted-foreground/30" />
                  </span>
                  <span className="min-w-0 flex-1 truncate rounded-full bg-background px-3 py-1 font-mono text-[11px] text-muted-foreground">
                    {published && project.slug ? `${window.location.host}/p/${project.slug}` : `${window.location.host}/preview/${project.id}`}
                  </span>
                  {liveHtml && <Loader2 className="h-3.5 w-3.5 animate-spin text-accent" aria-label="实时构建中" />}
                </div>
                <iframe
                  key={liveHtml ? 'live' : previewKey}
                  title={`${project.name} 预览`}
                  srcDoc={previewHtml}
                  sandbox="allow-scripts allow-forms allow-modals allow-popups"
                  className="min-h-0 w-full flex-1 border-0 bg-white"
                />
              </div>
            ) : (
              <div className="flex h-full flex-col items-center justify-center gap-3 rounded-2xl border border-dashed text-center text-sm text-muted-foreground">
                <Loader2 className="h-6 w-6 animate-spin" aria-hidden />
                代码写入中，内容足够后会自动渲染预览
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}

function AgentHeader({ working = false }: { working?: boolean }) {
  return (
    <div className="flex items-center gap-2">
      <span className="flex h-7 w-7 items-center justify-center rounded-full bg-primary">
        <img src={ASSETS.logo} alt="" className="h-4 w-4 invert" />
      </span>
      <span className="text-sm font-semibold">Atoms 工程师</span>
      <span className="text-xs text-muted-foreground">{working ? '正在工作…' : 'AI 应用工程师'}</span>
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
    <div className="space-y-2.5 text-[14px] leading-relaxed">
      <AgentHeader />
      {message.steps && message.steps.length > 0 && <ProcessTimeline steps={message.steps} durationMs={message.durationMs} />}
      <p className={cn('whitespace-pre-wrap', message.error && 'rounded-lg border border-destructive/50 p-2.5 text-destructive')}>{message.content}</p>
      {message.actions && message.actions.length > 0 && (
        <ul className="space-y-1.5">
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
        <Button size="sm" variant="outline" className="rounded-full !bg-transparent" onClick={onRetry}>
          <RefreshCw className="mr-1.5 h-3.5 w-3.5" aria-hidden />
          重试
        </Button>
      )}
    </div>
  );
}
