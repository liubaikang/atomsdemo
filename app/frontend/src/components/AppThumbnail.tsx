import { cn } from '@/lib/utils';

interface Props {
  html?: string | null;
  title: string;
  className?: string;
}

/** Scaled, non-interactive live preview of a generated single-file app. */
export default function AppThumbnail({ html, title, className }: Props) {
  return (
    <div className={cn('relative aspect-[16/10] overflow-hidden rounded-xl border bg-white', className)}>
      {html ? (
        <iframe
          title={`${title} 缩略预览`}
          srcDoc={html}
          sandbox="allow-scripts"
          loading="lazy"
          tabIndex={-1}
          aria-hidden="true"
          className="pointer-events-none absolute left-0 top-0 h-[400%] w-[400%] origin-top-left scale-[0.25] border-0"
        />
      ) : (
        <div className="flex h-full items-center justify-center bg-muted/60 px-6 text-center text-sm text-muted-foreground">
          还没有生成页面
        </div>
      )}
    </div>
  );
}
