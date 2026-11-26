import { useEffect, useRef } from 'react';
import { TerminalSquare } from 'lucide-react';
import type { AgentEvent, ChatMessage } from '@/lib/projects';
import { toolMeta } from './AgentEvents';

const MARK: Record<AgentEvent['status'], string> = { running: '[…]', done: '[✓]', error: '[✗]' };

interface Run {
  prompt: string;
  events: AgentEvent[];
  durationMs?: number;
  live?: boolean;
}

function collectRuns(messages: ChatMessage[], liveEvents: AgentEvent[] | null): Run[] {
  const runs: Run[] = [];
  let prompt = '';
  for (const m of messages) {
    if (m.role === 'user') prompt = m.content;
    else if (m.events?.length) runs.push({ prompt, events: m.events, durationMs: m.durationMs });
  }
  if (liveEvents) {
    const lastUser = [...messages].reverse().find((m) => m.role === 'user');
    runs.push({ prompt: lastUser?.content ?? '', events: liveEvents, live: true });
  }
  return runs;
}

/** Terminal view of every tool call and its real output in this project. */
export default function ExecutionLog({ messages, liveEvents }: { messages: ChatMessage[]; liveEvents: AgentEvent[] | null }) {
  const ref = useRef<HTMLDivElement>(null);
  const runs = collectRuns(messages, liveEvents);

  useEffect(() => {
    ref.current?.scrollTo({ top: ref.current.scrollHeight });
  }, [messages, liveEvents]);

  return (
    <div className="flex h-full flex-col overflow-hidden rounded-2xl border bg-primary text-primary-foreground">
      <div className="flex items-center gap-2 border-b border-primary-foreground/10 px-4 py-2 text-xs text-primary-foreground/70">
        <TerminalSquare className="h-3.5 w-3.5" aria-hidden />
        执行日志
        <span className="ml-auto font-mono tabular-nums">{runs.length} 次构建</span>
      </div>
      <div ref={ref} className="min-h-0 flex-1 overflow-auto p-4 font-mono text-xs leading-relaxed" aria-live="polite">
        {runs.length === 0 ? (
          <p className="text-primary-foreground/50">$ 等待第一条指令…</p>
        ) : (
          runs.map((run, i) => (
            <div key={i} className="mb-5">
              <p className="text-primary-foreground/50">
                # 构建 #{i + 1}
                {run.durationMs ? ` · ${(run.durationMs / 1000).toFixed(1)}s` : run.live ? ' · 执行中' : ''}
              </p>
              <p className="whitespace-pre-wrap break-all">
                <span className="text-accent">$</span> atoms run "{run.prompt.slice(0, 80)}
                {run.prompt.length > 80 ? '…' : ''}"
              </p>
              {run.events.map((e, j) => (
                <div key={j} className="mt-1">
                  <p className={e.status === 'error' ? 'text-destructive' : e.status === 'running' ? 'text-accent' : ''}>
                    {MARK[e.status]} {toolMeta(e.tool).name.padEnd(16, ' ')} {e.label}
                    {e.detail ? ` — ${e.detail}` : ''}
                  </p>
                  {e.observation && e.tool !== 'read_file' && (
                    <p className="whitespace-pre-wrap break-all pl-4 text-primary-foreground/55">
                      {e.observation.split('\n').slice(0, 6).join('\n')}
                    </p>
                  )}
                </div>
              ))}
            </div>
          ))
        )}
      </div>
    </div>
  );
}
