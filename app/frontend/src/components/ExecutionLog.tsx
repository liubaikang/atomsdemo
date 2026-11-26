import { useEffect, useRef } from 'react';
import { TerminalSquare } from 'lucide-react';
import type { ChatMessage, ProcessStep } from '@/lib/projects';
import { toolOf } from './ProcessTimeline';

const MARK: Record<ProcessStep['status'], string> = {
  pending: '[ ]',
  running: '[…]',
  done: '[✓]',
  error: '[✗]',
};

interface Run {
  prompt: string;
  steps: ProcessStep[];
  durationMs?: number;
  live?: boolean;
}

function collectRuns(messages: ChatMessage[], liveSteps: ProcessStep[] | null): Run[] {
  const runs: Run[] = [];
  let prompt = '';
  for (const m of messages) {
    if (m.role === 'user') prompt = m.content;
    else if (m.steps?.length) runs.push({ prompt, steps: m.steps, durationMs: m.durationMs });
  }
  if (liveSteps) {
    const lastUser = [...messages].reverse().find((m) => m.role === 'user');
    runs.push({ prompt: lastUser?.content ?? '', steps: liveSteps, live: true });
  }
  return runs;
}

/** Terminal-style view of every operation executed in this project. */
export default function ExecutionLog({ messages, liveSteps }: { messages: ChatMessage[]; liveSteps: ProcessStep[] | null }) {
  const ref = useRef<HTMLDivElement>(null);
  const runs = collectRuns(messages, liveSteps);

  useEffect(() => {
    ref.current?.scrollTo({ top: ref.current.scrollHeight });
  }, [messages, liveSteps]);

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
            <div key={i} className="mb-4">
              <p className="text-primary-foreground/50">
                # 构建 #{i + 1}
                {run.durationMs ? ` · ${(run.durationMs / 1000).toFixed(1)}s` : run.live ? ' · 执行中' : ''}
              </p>
              <p className="whitespace-pre-wrap break-all">
                <span className="text-accent">$</span> atoms run "{run.prompt.slice(0, 80)}
                {run.prompt.length > 80 ? '…' : ''}"
              </p>
              {run.steps.map((s, j) => (
                <p key={j} className={s.status === 'error' ? 'text-destructive' : s.status === 'running' ? 'text-accent' : 'text-primary-foreground/85'}>
                  {MARK[s.status]} {toolOf(s.label).tool.padEnd(16, ' ')} {s.label}
                  {s.detail ? ` — ${s.detail}` : ''}
                </p>
              ))}
            </div>
          ))
        )}
      </div>
    </div>
  );
}
