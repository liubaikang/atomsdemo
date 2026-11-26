import { useEffect, useState } from 'react';
import { Copy, ExternalLink, Globe, Loader2, Settings2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { errorText, publicUrl, SLUG_PATTERN, type Project, type PublishConfig } from '@/lib/projects';
import { cn } from '@/lib/utils';

interface Props {
  project: Project;
  onPublish: (config: PublishConfig) => Promise<void>;
  onOpenSettings: () => void;
}

/** Atoms-style publish dropdown: editable link plus one-click publish/update. */
export default function PublishPopover({ project, onPublish, onOpenSettings }: Props) {
  const [open, setOpen] = useState(false);
  const [slug, setSlug] = useState(project.slug ?? '');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setSlug(project.slug ?? '');
  }, [project.slug]);

  const published = Boolean(project.is_published && project.slug);
  const outdated = published && project.published_html !== project.html_code;
  const hasCode = Boolean(project.html_code?.trim());
  const value = slug.trim().toLowerCase();
  const valid = !value || SLUG_PATTERN.test(value);

  const publish = async () => {
    setBusy(true);
    try {
      await onPublish({ slug: value || undefined });
    } catch (e) {
      toast.error('发布失败', { description: errorText(e) });
    } finally {
      setBusy(false);
    }
  };

  const copy = async () => {
    if (!project.slug) return;
    try {
      await navigator.clipboard.writeText(publicUrl(project.slug));
      toast.success('链接已复制');
    } catch {
      toast.error('复制失败，请手动复制');
    }
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button size="sm" className="h-8 rounded-full px-4">
          <Globe className="mr-1.5 h-4 w-4" aria-hidden />
          {published ? (outdated ? '更新发布' : '已发布') : '发布'}
          {outdated && <span className="ml-1.5 h-1.5 w-1.5 rounded-full bg-accent" aria-label="有未发布的修改" />}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-[340px] rounded-2xl p-4">
        <p className="text-sm font-semibold">发布应用</p>
        <p className="mt-1 text-xs text-muted-foreground">
          {published ? (outdated ? '有新的修改尚未上线。' : '应用已上线，任何人都可以访问。') : '发布后生成公开链接，无需登录即可访问。'}
        </p>
        <label htmlFor="quick-slug" className="mt-3 block text-xs font-medium">
          访问链接
        </label>
        <div className={cn('mt-1.5 flex items-center overflow-hidden rounded-lg border bg-background', !valid && 'border-destructive')}>
          <span className="shrink-0 border-r bg-muted/60 px-2 py-1.5 font-mono text-[11px] text-muted-foreground">/p/</span>
          <input
            id="quick-slug"
            value={slug}
            maxLength={32}
            placeholder="留空自动生成"
            aria-invalid={!valid}
            onChange={(e) => setSlug(e.target.value.toLowerCase())}
            className="min-w-0 flex-1 bg-transparent px-2 py-1.5 font-mono text-xs outline-none"
          />
          {published && (
            <>
              <Button size="icon" variant="ghost" className="h-7 w-7" onClick={copy} aria-label="复制链接">
                <Copy className="h-3.5 w-3.5" />
              </Button>
              <Button size="icon" variant="ghost" className="h-7 w-7" asChild>
                <a href={publicUrl(project.slug!)} target="_blank" rel="noreferrer" aria-label="打开已发布的应用">
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
              </Button>
            </>
          )}
        </div>
        {!valid && <p className="mt-1 text-[11px] text-destructive">3-32 位小写字母、数字或短横线</p>}
        {!hasCode && <p className="mt-2 text-xs text-destructive">还没有构建出页面，先让工程师生成应用。</p>}
        <div className="mt-4 flex items-center justify-between gap-2">
          <Button
            variant="ghost"
            size="sm"
            className="h-8 px-2 text-xs"
            onClick={() => {
              setOpen(false);
              onOpenSettings();
            }}
          >
            <Settings2 className="mr-1 h-3.5 w-3.5" aria-hidden />
            更多发布设置
          </Button>
          <Button size="sm" className="h-8 rounded-full px-4" disabled={busy || !valid || !hasCode || (published && !outdated && value === project.slug)} onClick={publish}>
            {busy && <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />}
            {published ? '更新发布' : '立即发布'}
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  );
}
