import { useState } from 'react';
import {
  Brain,
  Check,
  ChevronDown,
  Eye,
  FilePen,
  FilePlus2,
  FileSearch,
  FileX2,
  FolderTree,
  Loader2,
  Pencil,
  Rocket,
  Wrench,
  X,
  type LucideIcon,
} from 'lucide-react';
import type { AgentEvent } from '@/lib/projects';
import { cn } from '@/lib/utils';

const TOOL_META: Record<string, { name: string; icon: LucideIcon }> = {
  thinking: { name: 'Think', icon: Brain },
  list_files: { name: 'Files.list', icon: FolderTree },
  read_file: { name: 'Editor.read', icon: FileSearch },
  write_file: { name: 'Editor.write', icon: FilePlus2 },
  edit_file: { name: 'Editor.edit', icon: FilePen },
  delete_file: { name: 'Editor.delete', icon: FileX2 },
  build_preview: { name: 'Preview.build', icon: Eye },
  rename_project: { name: 'Project.rename', icon: Pencil },
  publish_project: { name: 'Project.publish', icon: Rocket },
};

export const toolMeta = (tool: string) => TOOL_META[tool] ?? { name: tool, icon: Wrench };

const STATUS_TEXT: Record<AgentEvent['status'], string> = { running: '进行中', done: '已完成', error: '失败' };

function ToolCard({ event }: { event: AgentEvent }) {
  const [open, setOpen] = useState(event.status === 'error');
  const { name, icon: Icon } = toolMeta(event.tool);
  const expandable = Boolean(event.observation);

  return (
    <div
      className={cn(
        'rounded-lg border bg-background text-xs',
        event.status === 'running' && 'border-accent/50',
        event.status === 'error' && 'border-destructive/50',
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
        <span className="shrink-0 font-mono text-[11px] font-medium">{name}</span>
        <span className="min-w-0 flex-1 truncate text-muted-foreground">
          {event.label}
          {event.detail && ` · ${event.detail}`}
        </span>
        <span className="sr-only">{STATUS_TEXT[event.status]}</span>
        {event.status === 'running' ? (
          <Loader2 className="h-3.5 w-3.5 animate-spin text-accent" aria-hidden />
        ) : event.status === 'done' ? (
          <Check className="h-3.5 w-3.5 text-foreground/70" aria-hidden />
        ) : (
          <X className="h-3.5 w-3.5 text-destructive" aria-hidden />
        )}
        {expandable && <ChevronDown className={cn('h-3.5 w-3.5 text-muted-foreground transition-transform', open && 'rotate-180')} aria-hidden />}
      </button>
      {expandable && open && (
        <pre className="max-h-56 overflow-auto whitespace-pre-wrap break-all border-t bg-muted/40 px-3 py-2 font-mono text-[11px] leading-relaxed text-muted-foreground">
          {event.observation}
        </pre>
      )}
    </div>
  );
}

/** Interleaved agent narration and real tool executions, in the order they happened. */
export default function AgentEvents({ events, live = false, durationMs }: { events: AgentEvent[]; live?: boolean; durationMs?: number }) {
  const real = events.filter((e) => e.tool !== 'thinking');
  return (
    <div className="space-y-2">
      {events.map((event, i) => (
        <div key={i} className="space-y-1.5">
          {event.thought && <p className="whitespace-pre-wrap text-[14px] leading-relaxed">{event.thought}</p>}
          <ToolCard event={event} />
        </div>
      ))}
      {!live && real.length > 0 && (
        <p className="font-mono text-[11px] tabular-nums text-muted-foreground">
          共执行 {real.length} 个操作
          {real.some((e) => e.status === 'error') && `，其中 ${real.filter((e) => e.status === 'error').length} 个失败后已处理`}
          {durationMs ? ` · ${(durationMs / 1000).toFixed(1)}s` : ''}
        </p>
      )}
    </div>
  );
}
