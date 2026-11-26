import { useState } from 'react';
import {
  Brain,
  Check,
  ChevronDown,
  Eye,
  FileCode2,
  FilePlus2,
  FileSearch,
  ListChecks,
  Loader2,
  Pencil,
  Rocket,
  Save,
  Wrench,
  X,
  type LucideIcon,
} from 'lucide-react';
import type { ProcessStep } from '@/lib/projects';
import { cn } from '@/lib/utils';

const TOOLS: { prefix: string; tool: string; icon: LucideIcon }[] = [
  { prefix: '读取', tool: 'Editor.read', icon: FileSearch },
  { prefix: '分析', tool: 'Think', icon: Brain },
  { prefix: '制定', tool: 'Plan', icon: ListChecks },
  { prefix: '创建', tool: 'Editor.write', icon: FilePlus2 },
  { prefix: '修改', tool: 'Editor.edit', icon: FileCode2 },
  { prefix: '重命名', tool: 'Atoms.rename', icon: Pencil },
  { prefix: '保存', tool: 'Atoms.save', icon: Save },
  { prefix: '渲染', tool: 'Preview.refresh', icon: Eye },
  { prefix: '发布', tool: 'Atoms.publish', icon: Rocket },
];

/** Maps a step label to the Atoms-style tool name and icon shown on its card. */
export function toolOf(label: string): { tool: string; icon: LucideIcon } {
  return TOOLS.find((t) => label.startsWith(t.prefix)) ?? { tool: 'Atoms.run', icon: Wrench };
}

const STATUS_TEXT: Record<ProcessStep['status'], string> = {
  pending: '等待中',
  running: '进行中',
  done: '已完成',
  error: '失败',
};

function StatusMark({ status }: { status: ProcessStep['status'] }) {
  if (status === 'running') return <Loader2 className="h-3.5 w-3.5 animate-spin text-accent" aria-hidden />;
  if (status === 'done') return <Check className="h-3.5 w-3.5 text-foreground/70" aria-hidden />;
  if (status === 'error') return <X className="h-3.5 w-3.5 text-destructive" aria-hidden />;
  return <span className="h-1.5 w-1.5 rounded-full bg-muted-foreground/50" aria-hidden />;
}

function ActionCard({ step }: { step: ProcessStep }) {
  const [open, setOpen] = useState(step.status !== 'done' || Boolean(step.items?.length));
  const { tool, icon: Icon } = toolOf(step.label);
  const expandable = Boolean(step.items?.length);

  return (
    <li
      className={cn(
        'rounded-lg border bg-background text-xs',
        step.status === 'running' && 'border-accent/50',
        step.status === 'error' && 'border-destructive/50',
      )}
    >
      <button
        type="button"
        disabled={!expandable}
        onClick={() => setOpen((o) => !o)}
        aria-expanded={expandable ? open : undefined}
        className="flex w-full items-center gap-2 px-2.5 py-2 text-left disabled:cursor-default"
      >
        <Icon className="h-3.5 w-3.5 shrink-0 text-muted-foreground" aria-hidden />
        <span className="shrink-0 font-mono text-[11px] font-medium">{tool}</span>
        <span className="min-w-0 flex-1 truncate text-muted-foreground">
          {step.label}
          {step.detail && ` · ${step.detail}`}
        </span>
        <span className="sr-only">{STATUS_TEXT[step.status]}</span>
        <StatusMark status={step.status} />
        {expandable && <ChevronDown className={cn('h-3.5 w-3.5 text-muted-foreground transition-transform', open && 'rotate-180')} aria-hidden />}
      </button>
      {expandable && open && (
        <ol className="space-y-1 border-t px-3 py-2">
          {step.items!.map((item, j) => (
            <li key={j} className="flex gap-2 leading-relaxed text-muted-foreground">
              <span className="font-mono tabular-nums">{j + 1}.</span>
              <span>{item}</span>
            </li>
          ))}
        </ol>
      )}
    </li>
  );
}

interface Props {
  steps: ProcessStep[];
  live?: boolean;
  durationMs?: number;
}

/** Atoms-style execution log: one card per operation the agent performed. */
export default function ProcessTimeline({ steps, live = false, durationMs }: Props) {
  const [open, setOpen] = useState(true);
  const doneCount = steps.filter((s) => s.status === 'done').length;

  return (
    <div>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className="mb-1.5 flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground"
      >
        {live && <Loader2 className="h-3 w-3 animate-spin text-accent" aria-hidden />}
        <span>
          {live ? '正在执行' : '已执行'} {steps.length} 个操作
          <span className="font-mono tabular-nums">
            {' '}
            ({doneCount}/{steps.length}
            {!live && durationMs ? ` · ${(durationMs / 1000).toFixed(1)}s` : ''})
          </span>
        </span>
        <ChevronDown className={cn('h-3 w-3 transition-transform', open && 'rotate-180')} aria-hidden />
      </button>
      {open && (
        <ol className="space-y-1.5">
          {steps.map((step, i) => (
            <ActionCard key={`${step.label}-${i}-${step.status}`} step={step} />
          ))}
        </ol>
      )}
    </div>
  );
}
