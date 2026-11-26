import { useState } from 'react';
import { Check, ChevronDown, Circle, Loader2, X } from 'lucide-react';
import type { ProcessStep } from '@/lib/projects';
import { cn } from '@/lib/utils';

function StepIcon({ status }: { status: ProcessStep['status'] }) {
  const base = 'flex h-5 w-5 shrink-0 items-center justify-center rounded-full';
  if (status === 'running')
    return (
      <span className={cn(base, 'bg-accent/15 text-accent')}>
        <Loader2 className="h-3 w-3 animate-spin" aria-hidden />
      </span>
    );
  if (status === 'done')
    return (
      <span className={cn(base, 'bg-primary text-primary-foreground')}>
        <Check className="h-3 w-3" aria-hidden />
      </span>
    );
  if (status === 'error')
    return (
      <span className={cn(base, 'bg-destructive text-destructive-foreground')}>
        <X className="h-3 w-3" aria-hidden />
      </span>
    );
  return (
    <span className={cn(base, 'text-muted-foreground')}>
      <Circle className="h-3 w-3" aria-hidden />
    </span>
  );
}

const STATUS_TEXT: Record<ProcessStep['status'], string> = {
  pending: '等待中',
  running: '进行中',
  done: '已完成',
  error: '失败',
};

interface Props {
  steps: ProcessStep[];
  live?: boolean;
  durationMs?: number;
}

/** Atoms-style build log: each stage the agent goes through, with live status. */
export default function ProcessTimeline({ steps, live = false, durationMs }: Props) {
  const [open, setOpen] = useState(true);
  const doneCount = steps.filter((s) => s.status === 'done').length;
  const failed = steps.some((s) => s.status === 'error');

  return (
    <div className="rounded-xl border bg-background/70">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className="flex w-full items-center gap-2 px-3 py-2 text-left text-xs font-medium"
      >
        {live ? (
          <Loader2 className="h-3.5 w-3.5 animate-spin text-accent" aria-hidden />
        ) : (
          <span className={cn('h-1.5 w-1.5 rounded-full', failed ? 'bg-destructive' : 'bg-accent')} aria-hidden />
        )}
        <span>{live ? 'Atoms 正在构建' : failed ? '构建过程（有步骤失败）' : '构建过程'}</span>
        <span className="font-mono tabular-nums text-muted-foreground">
          {doneCount}/{steps.length}
          {!live && durationMs ? ` · ${(durationMs / 1000).toFixed(1)}s` : ''}
        </span>
        <ChevronDown className={cn('ml-auto h-3.5 w-3.5 transition-transform', open && 'rotate-180')} aria-hidden />
      </button>
      {open && (
        <ol className="relative space-y-2.5 border-t px-3 py-3">
          {steps.map((step, i) => (
            <li key={`${step.label}-${i}`} className="relative flex gap-2.5">
              {i < steps.length - 1 && <span className="absolute left-[9.5px] top-5 h-[calc(100%-4px)] w-px bg-border" aria-hidden />}
              <StepIcon status={step.status} />
              <div className="min-w-0 flex-1 pt-px">
                <p className={cn('text-[13px] leading-5', step.status === 'pending' ? 'text-muted-foreground' : 'font-medium')}>
                  {step.label}
                  <span className="sr-only">：{STATUS_TEXT[step.status]}</span>
                  {step.detail && <span className="ml-2 font-normal text-muted-foreground">{step.detail}</span>}
                </p>
                {step.items && step.items.length > 0 && (
                  <ul className="mt-1 space-y-0.5">
                    {step.items.map((item, j) => (
                      <li key={j} className="flex gap-1.5 text-xs leading-relaxed text-muted-foreground">
                        <span aria-hidden>·</span>
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
