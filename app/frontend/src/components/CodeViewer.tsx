import { FileCode2, Folder } from 'lucide-react';

interface Props {
  code: string;
  writing?: boolean;
}

/** Editor-like code view with a one-file explorer and line numbers. */
export default function CodeViewer({ code, writing = false }: Props) {
  const lines = code.split('\n');
  return (
    <div className="flex h-full overflow-hidden rounded-2xl border bg-primary text-primary-foreground">
      <aside aria-label="项目文件" className="hidden w-48 shrink-0 border-r border-primary-foreground/10 p-3 text-xs md:block">
        <p className="mb-2 flex items-center gap-1.5 text-primary-foreground/60">
          <Folder className="h-3.5 w-3.5" aria-hidden />
          项目文件
        </p>
        <div className="flex items-center gap-1.5 rounded-md bg-primary-foreground/10 px-2 py-1.5">
          <FileCode2 className="h-3.5 w-3.5 shrink-0 text-accent" aria-hidden />
          <span className="truncate">index.html</span>
          <span className="ml-auto font-mono tabular-nums text-primary-foreground/50">{lines.length}</span>
        </div>
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex items-center gap-2 border-b border-primary-foreground/10 px-4 py-2 text-xs text-primary-foreground/70">
          <FileCode2 className="h-3.5 w-3.5" aria-hidden />
          index.html
          {writing && (
            <span className="ml-auto inline-flex items-center gap-1.5">
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-accent" aria-hidden />
              正在写入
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
