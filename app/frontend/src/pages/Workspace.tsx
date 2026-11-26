import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Code2,
  ExternalLink,
  Eye,
  ListChecks,
  Loader2,
  Monitor,
  Pencil,
  RefreshCw,
  Settings2,
  Share2,
  Smartphone,
  Sparkles,
  Square,
  TerminalSquare,
  Wallet,
} from 'lucide-react';
import { toast } from 'sonner';
import Logo from '@/components/Logo';
import PromptComposer from '@/components/PromptComposer';
import AgentEvents from '@/components/AgentEvents';
import CodeViewer from '@/components/CodeViewer';
import ExecutionLog from '@/components/ExecutionLog';
import PublishSettings from '@/components/PublishSettings';
import PublishPopover from '@/components/PublishPopover';
import { ResizableHandle, ResizablePanel, ResizablePanelGroup } from '@/components/ui/resizable';
import { useIsMobile } from '@/hooks/use-mobile';
import { FullLoader, LoginPrompt } from '@/components/LoginGate';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/contexts/AuthContext';
import { autorunKey } from '@/hooks/useStartProject';
import { agentStep, conversationOf, THINKING_EVENT, toEvent, type Turn } from '@/lib/agent';
import { ASSETS } from '@/lib/assets';
import {
  errorInfo,
  errorText,
  filesApi,
  INSUFFICIENT_BALANCE,
  type ApiErrorInfo,
  parseMessages,
  projectsApi,
  publishApi,
  publicUrl,
  type AgentEvent,
  type ChatMessage,
  type Project,
  type ProjectFile,
  type PublishConfig,
} from '@/lib/projects';
import { cn } from '@/lib/utils';

type Tab = 'preview' | 'code' | 'terminal' | 'publish';

const TABS: { id: Tab; label: string; icon: typeof Eye }[] = [
  { id: 'preview', label: '预览', icon: Eye },
  { id: 'code', label: '编辑器', icon: Code2 },
  { id: 'terminal', label: '终端', icon: TerminalSquare },
  { id: 'publish', label: '发布设置', icon: Settings2 },
];

const MAX_CLIENT_STEPS = 26;

export default function Workspace() {
  const { id } = useParams();
  const projectId = Number(id);
  const { user, loading: authLoading } = useAuth();
  const [project, setProject] = useState<Project | null>(null);
  const [files, setFiles] = useState<ProjectFile[]>([]);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [loadError, setLoadError] = useState('');
  const [liveEvents, setLiveEvents] = useState<AgentEvent[] | null>(null);
  const [tab, setTab] = useState<Tab>('preview');
  const [previewKey, setPreviewKey] = useState(0);
  const [editingName, setEditingName] = useState(false);
  const [nameDraft, setNameDraft] = useState('');
  const [device, setDevice] = useState<'desktop' | 'mobile'>('desktop');
  const [selectedFile, setSelectedFile] = useState<string | null>(null);
  const [touchedFile, setTouchedFile] = useState<string | null>(null);
  const projectRef = useRef<Project | null>(null);
  const stopRef = useRef(false);
  const autoran = useRef(false);
  const scroller = useRef<HTMLDivElement>(null);

  const isMobile = useIsMobile();
  projectRef.current = project;
  const busy = liveEvents !== null;
  const defaultAuthor = user?.name || (user?.email ?? '').split('@')[0] || 'Atoms 用户';

  const reload = useCallback(async (pid: number) => {
    const [p, fs] = await Promise.all([projectsApi.get(pid), filesApi.list(pid)]);
    setProject(p);
    setFiles(fs);
    return p;
  }, []);

  useEffect(() => {
    if (authLoading || !user || !projectId) return;
    reload(projectId)
      .then((p) => setMessages(parseMessages(p.messages_json)))
      .catch((e) => setLoadError(errorText(e, '项目加载失败')));
  }, [authLoading, user, projectId, reload]);

  useEffect(() => {
    scroller.current?.scrollTo({ top: scroller.current.scrollHeight, behavior: 'smooth' });
  }, [messages, liveEvents]);

  const persist = useCallback(async (patch: Partial<Project>) => {
    const current = projectRef.current;
    if (!current) return;
    setProject(await projectsApi.update(current.id, patch));
  }, []);

  const publishNow = useCallback(
    async (config: PublishConfig = {}) => {
      const current = projectRef.current;
      if (!current) throw new Error('项目未加载');
      const result = await publishApi.publish(current.id, config);
      await reload(current.id);
      toast.success('已发布', { description: result.slug ? publicUrl(result.slug) : undefined });
    },
    [reload],
  );

  const unpublishNow = useCallback(async () => {
    const current = projectRef.current;
    if (!current) return;
    await publishApi.unpublish(current.id);
    await reload(current.id);
    toast.success('已取消发布');
  }, [reload]);

  const send = useCallback(
    async (prompt: string, base: ChatMessage[]) => {
      const current = projectRef.current;
      if (!current) return;
      const conversation = conversationOf(base);
      const history: Turn[] = [];
      const events: AgentEvent[] = [];
      const startedAt = Date.now();
      const withUser: ChatMessage[] = [...base, { role: 'user', content: prompt }];
      stopRef.current = false;
      setMessages(withUser);
      setLiveEvents([THINKING_EVENT]);

      let finalText = '';
      let failure: ApiErrorInfo | null = null;
      try {
        for (let step = 0; step < MAX_CLIENT_STEPS; step += 1) {
          if (stopRef.current) {
            finalText = '已按你的要求停止执行，当前进度已保存，可以继续告诉我下一步。';
            break;
          }
          const result = await agentStep({ project_id: current.id, prompt, conversation, history, step });
          history.push({ role: 'assistant', content: result.record }, { role: 'user', content: result.observation_record });

          if (result.done) {
            if (result.thought) events.push({ thought: result.thought, tool: 'thinking', label: '总结', status: 'done' });
            finalText = result.final_message || '已完成。';
            setLiveEvents([...events]);
            break;
          }
          events.push(toEvent(result));
          setLiveEvents([...events, THINKING_EVENT]);

          if (result.files_changed) {
            await reload(current.id);
            if (result.file_path) {
              setSelectedFile(result.file_path);
              setTouchedFile(result.file_path);
              if (result.tool === 'write_file' || result.tool === 'edit_file') setTab((t) => (t === 'publish' || t === 'terminal' ? t : 'code'));
            }
            if (result.tool === 'build_preview') {
              setPreviewKey((k) => k + 1);
              setTab((t) => (t === 'publish' || t === 'terminal' ? t : 'preview'));
            }
          }
        }
        if (!finalText) finalText = '本轮执行步数已达上限，当前进度已保存，可以继续告诉我接下来要做什么。';
      } catch (e) {
        failure = errorInfo(e, '执行失败');
        const noBalance = failure.code === INSUFFICIENT_BALANCE;
        events.push({
          thought: '',
          tool: 'error',
          label: noBalance ? 'AI 余额不足，执行已暂停' : '执行中断',
          status: 'error',
          observation: noBalance ? `${INSUFFICIENT_BALANCE}：${failure.message}` : failure.message,
        });
      }

      const reply: ChatMessage = failure
        ? {
            role: 'assistant',
            content: failure.message,
            error: true,
            errorCode: failure.code,
            topupUrl: failure.topup_url,
            helpUrl: failure.help_url,
            events,
            durationMs: Date.now() - startedAt,
          }
        : { role: 'assistant', content: finalText, events, durationMs: Date.now() - startedAt };
      const finalMessages = [...withUser, reply];
      setMessages(finalMessages);
      setLiveEvents(null);
      try {
        await persist({ messages_json: JSON.stringify(finalMessages) });
        await reload(current.id);
      } catch (e) {
        toast.error('执行记录保存失败', { description: errorText(e) });
      }
    },
    [persist, reload],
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
    const idxFromEnd = [...messages].reverse().findIndex((m) => m.role === 'user');
    if (idxFromEnd < 0) return;
    const idx = messages.length - 1 - idxFromEnd;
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
  if (!user) return <LoginPrompt title="登录后进入工作台" description="项目与执行记录会保存在你的 Atoms 账号下。" />;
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

  const published = Boolean(project.is_published && project.slug);
  const codeFiles = files.length
    ? files.map((f) => ({ path: f.path, content: f.content ?? '' }))
    : project.html_code
      ? [{ path: 'index.html', content: project.html_code }]
      : [];
  const previewHtml = project.html_code ?? '';
  const runCount = messages.filter((m) => m.role === 'assistant' && m.events?.length).length;

  return (
    <div className="flex h-screen flex-col bg-background">
      <header className="flex h-12 shrink-0 items-center gap-3 border-b px-3">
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
          className="ml-auto h-8 rounded-full !bg-transparent px-4"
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
        <PublishPopover project={project} onPublish={publishNow} onOpenSettings={() => setTab('publish')} />
      </header>

      <ResizablePanelGroup key={isMobile ? 'v' : 'h'} direction={isMobile ? 'vertical' : 'horizontal'} className="min-h-0 flex-1">
        <ResizablePanel defaultSize={isMobile ? 45 : 32} minSize={22} maxSize={60}>
        {/* Left: conversation & execution process */}
        <section aria-label="执行过程" className="flex h-full min-h-0 flex-col">
          <div className="flex items-center gap-2 border-b px-4 py-2.5 text-sm">
            <ListChecks className="h-4 w-4" aria-hidden />
            <span className="font-semibold">执行过程</span>
            {busy ? (
              <Button
                variant="outline"
                size="sm"
                className="ml-auto h-7 rounded-full !bg-transparent px-3 text-xs"
                onClick={() => {
                  stopRef.current = true;
                  toast.message('当前步骤完成后停止');
                }}
              >
                <Square className="mr-1 h-3 w-3" aria-hidden />
                停止
              </Button>
            ) : (
              <span className="ml-auto text-xs tabular-nums text-muted-foreground">共 {runCount} 次构建</span>
            )}
          </div>
          <div ref={scroller} className="flex-1 space-y-5 overflow-y-auto p-4" aria-live="polite">
            {messages.length === 0 && !busy && (
              <div className="rounded-2xl border border-dashed p-5 text-sm leading-relaxed text-muted-foreground">
                告诉我你想做什么应用。我会在项目里一步步真实执行：查看文件、编写代码、构建预览，遇到问题会自己修复，完成后可以直接发布。
              </div>
            )}
            {messages.map((m, i) => (
              <MessageBlock key={i} message={m} onRetry={i === messages.length - 1 && m.error ? retry : undefined} />
            ))}
            {liveEvents && (
              <div className="space-y-2.5">
                <AgentHeader working />
                <AgentEvents events={liveEvents} live />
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
        </ResizablePanel>
        <ResizableHandle withHandle />
        <ResizablePanel defaultSize={isMobile ? 55 : 68} minSize={35}>
        {/* Right: workspace panel + vertical panel switcher */}
        <div className="flex h-full min-h-0">
        <section aria-label={TABS.find((t) => t.id === tab)?.label ?? '工作区'} className="flex min-w-0 flex-1 flex-col bg-muted/40">
          <div className="flex h-11 shrink-0 items-center gap-2 border-b bg-background/60 px-3">
            <span className="text-sm font-medium">{TABS.find((t) => t.id === tab)?.label}</span>
            {tab === 'code' && <span className="text-xs tabular-nums text-muted-foreground">{codeFiles.length} 个文件</span>}
            {tab === 'preview' && (
              <div className="ml-auto flex items-center gap-1">
                <Button variant="ghost" size="icon" className="h-8 w-8" aria-pressed={device === 'desktop'} onClick={() => setDevice('desktop')} aria-label="桌面端预览">
                  <Monitor className="h-4 w-4" />
                </Button>
                <Button variant="ghost" size="icon" className="h-8 w-8" aria-pressed={device === 'mobile'} onClick={() => setDevice('mobile')} aria-label="手机端预览">
                  <Smartphone className="h-4 w-4" />
                </Button>
                {previewHtml && (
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
              <ExecutionLog messages={messages} liveEvents={liveEvents} />
            ) : tab === 'publish' ? (
              <PublishSettings project={project} defaultAuthor={defaultAuthor} onPublish={publishNow} onUnpublish={unpublishNow} onSave={persist} />
            ) : tab === 'code' ? (
              codeFiles.length ? (
                <CodeViewer files={codeFiles} selected={selectedFile} onSelect={setSelectedFile} highlight={touchedFile} />
              ) : (
                <EmptyPane busy={busy} text="还没有文件，执行过程中创建的文件会出现在这里" />
              )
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
                  {busy && <Loader2 className="h-3.5 w-3.5 animate-spin text-accent" aria-label="正在构建" />}
                </div>
                <iframe
                  key={previewKey}
                  title={`${project.name} 预览`}
                  srcDoc={previewHtml}
                  sandbox="allow-scripts allow-forms allow-modals allow-popups"
                  className="min-h-0 w-full flex-1 border-0 bg-white"
                />
              </div>
            ) : (
              <EmptyPane busy={busy} text={busy ? '正在构建，执行 Preview.build 后这里会显示应用' : '应用构建后会在这里显示预览'} />
            )}
          </div>
        </section>
        <nav aria-label="工作区面板" className="flex w-16 shrink-0 flex-col items-center gap-1 border-l bg-background py-3">
          <div role="tablist" aria-orientation="vertical" aria-label="切换面板" className="flex flex-col items-center gap-1">
            {TABS.map(({ id: t, label, icon: Icon }) => (
              <button
                key={t}
                type="button"
                role="tab"
                aria-selected={tab === t}
                onClick={() => setTab(t)}
                className={cn(
                  'flex w-14 flex-col items-center gap-1 rounded-lg px-1 py-2 text-[11px] leading-tight transition-colors',
                  tab === t ? 'bg-muted font-medium text-foreground' : 'text-muted-foreground hover:bg-muted/60 hover:text-foreground',
                )}
              >
                <span className="relative">
                  <Icon className="h-[18px] w-[18px]" aria-hidden />
                  {busy && (t === 'terminal' || (t === 'code' && touchedFile)) && (
                    <span className="absolute -right-1 -top-1 h-1.5 w-1.5 animate-pulse rounded-full bg-accent" aria-hidden />
                  )}
                </span>
                {label}
              </button>
            ))}
          </div>
        </nav>
        </div>
        </ResizablePanel>
      </ResizablePanelGroup>
    </div>
  );
}

function EmptyPane({ busy, text }: { busy: boolean; text: string }) {
  return (
    <div className="flex h-full flex-col items-center justify-center gap-3 rounded-2xl border border-dashed px-6 text-center text-sm text-muted-foreground">
      {busy ? <Loader2 className="h-6 w-6 animate-spin" aria-hidden /> : <Sparkles className="h-6 w-6" aria-hidden />}
      {text}
    </div>
  );
}

const DEFAULT_TOPUP_URL = 'https://atoms.dev/dashboard?settings=cloudAiBalance';
const DEFAULT_WALLET_HELP_URL = 'https://help.atoms.dev/en/articles/12129567-ai-and-cloud-wallet';

function BalanceNotice({ message, onRetry }: { message: ChatMessage; onRetry?: () => void }) {
  return (
    <div role="alert" className="rounded-xl border border-destructive/50 bg-card p-4">
      <div className="flex items-start gap-3">
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-destructive/10 text-destructive">
          <Wallet className="h-4 w-4" aria-hidden />
        </span>
        <div className="min-w-0 flex-1">
          <p className="font-semibold">AI 余额不足，执行已暂停</p>
          <p className="mt-1 text-[13px] leading-relaxed text-muted-foreground">
            本应用直接使用当前 Atoms 账号的模型能力，无需单独注册模型或另外充值。此次请求因该账号的 AI 余额不足被拒绝（{INSUFFICIENT_BALANCE}），不是项目代码的问题。在 Atoms 的 Cloud & AI 钱包充值后，点击“充值后重试”即可从这条需求继续执行，已完成的文件不会丢失。
          </p>
          <ol className="mt-2 list-decimal space-y-0.5 pl-4 text-[13px] leading-relaxed text-muted-foreground">
            <li>打开当前 Atoms 账号设置中的 Cloud & AI 钱包并充值</li>
            <li>免费版用户需先升级到 Pro 或 Max 才能充值</li>
            <li>回到这里重试本次执行</li>
          </ol>
          <div className="mt-3 flex flex-wrap gap-2">
            <Button asChild size="sm" className="rounded-full">
              <a href={message.topupUrl || DEFAULT_TOPUP_URL} target="_blank" rel="noreferrer">
                <Wallet className="mr-1.5 h-3.5 w-3.5" aria-hidden />
                前往 Atoms 钱包充值
              </a>
            </Button>
            {onRetry && (
              <Button size="sm" variant="outline" className="rounded-full !bg-transparent" onClick={onRetry}>
                <RefreshCw className="mr-1.5 h-3.5 w-3.5" aria-hidden />
                充值后重试
              </Button>
            )}
            <Button asChild size="sm" variant="ghost" className="rounded-full">
              <a href={message.helpUrl || DEFAULT_WALLET_HELP_URL} target="_blank" rel="noreferrer">
                <ExternalLink className="mr-1.5 h-3.5 w-3.5" aria-hidden />
                了解 Cloud & AI 钱包
              </a>
            </Button>
          </div>
        </div>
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

function MessageBlock({ message, onRetry }: { message: ChatMessage; onRetry?: () => void }) {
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
      {message.events && message.events.length > 0 && <AgentEvents events={message.events} durationMs={message.durationMs} />}
      {message.errorCode === INSUFFICIENT_BALANCE ? (
        <BalanceNotice message={message} onRetry={onRetry} />
      ) : (
        <p className={cn('whitespace-pre-wrap', message.error && 'rounded-lg border border-destructive/50 p-2.5 text-destructive')}>{message.content}</p>
      )}
      {onRetry && message.errorCode !== INSUFFICIENT_BALANCE && (
        <Button size="sm" variant="outline" className="rounded-full !bg-transparent" onClick={onRetry}>
          <RefreshCw className="mr-1.5 h-3.5 w-3.5" aria-hidden />
          重试
        </Button>
      )}
    </div>
  );
}
