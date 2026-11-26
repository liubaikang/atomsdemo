import { FileCode2, Folder } from 'lucide-react';
import { cn } from '@/lib/utils';

export interface CodeFile {
  path: string;
  content: string;
}

interface Props {
  files: CodeFile[];
  selected: string | null;
  onSelect: (path: string) => void;
  highlight?: string | null;
}

/** Editor-like multi-file code view with a file explorer and line numbers. */
export default function CodeViewer({ files, selected, onSelect, highlight }: Props) {
  const current = files.find((f) => f.path === selected) ?? files[0];
  const lines = (current?.content ?? '').split('\n');

  return (
    <div className="flex h-full overflow-hidden rounded-2xl border bg-primary text-primary-foreground">
      <aside aria-label="项目文件" className="w-40 shrink-0 overflow-y-auto border-r border-primary-foreground/10 p-2 text-xs md:w-48">
        <p className="mb-2 flex items-center gap-1.5 px-1 text-primary-foreground/60">
          <Folder className="h-3.5 w-3.5" aria-hidden />
          项目文件
        </p>
        <ul className="space-y-0.5">
          {files.map((f) => (
            <li key={f.path}>
              <button
                type="button"
                onClick={() => onSelect(f.path)}
                aria-current={f.path === current?.path}
                className={cn(
                  'flex w-full items-center gap-1.5 rounded-md px-2 py-1.5 text-left transition-colors hover:bg-primary-foreground/10',
                  f.path === current?.path && 'bg-primary-foreground/10',
                )}
              >
                <FileCode2 className={cn('h-3.5 w-3.5 shrink-0', f.path === highlight ? 'text-accent' : 'text-primary-foreground/60')} aria-hidden />
                <span className="truncate">{f.path}</span>
                <span className="ml-auto font-mono tabular-nums text-primary-foreground/50">{f.content.split('\n').length}</span>
              </button>
            </li>
          ))}
        </ul>
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex items-center gap-2 border-b border-primary-foreground/10 px-4 py-2 text-xs text-primary-foreground/70">
          <FileCode2 className="h-3.5 w-3.5" aria-hidden />
          {current?.path ?? '无文件'}
          {current && current.path === highlight && (
            <span className="ml-auto inline-flex items-center gap-1.5">
              <span className="h-1.5 w-1.5 rounded-full bg-accent" aria-hidden />
              刚刚修改
            </span>
          )}
        </div>
        <pre className="min-h-0 flex-1 overflow-auto py-3 font-mono text-xs leading-relaxed">
          <code className="grid grid-cols-[auto_1fr]">
            {lines.map((line, i) => (
              <span key={i} className="contents">
                <span className="select-none pl-4 pr-4 text-right tabular-nums text-primary-foreground/35">{i + 1}</span>
                <span className="whitespace-pre pr-4">{line || ' '}</span>
              </span>
            ))}
          </code>
        </pre>
      </div>
    </div>
  );
}
