import { useState } from 'react';
import { Copy, ExternalLink, Globe, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { errorText, publicUrl, type Project } from '@/lib/projects';

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  project: Project;
  onPublish: () => Promise<void>;
  onUnpublish: () => Promise<void>;
}

export default function PublishDialog({ open, onOpenChange, project, onPublish, onUnpublish }: Props) {
  const [busy, setBusy] = useState<'publish' | 'unpublish' | null>(null);
  const published = Boolean(project.is_published && project.slug);
  const outdated = published && project.published_html !== project.html_code;
  const url = project.slug ? publicUrl(project.slug) : '';
  const hasCode = Boolean(project.html_code?.trim());

  const run = async (kind: 'publish' | 'unpublish') => {
    setBusy(kind);
    try {
      await (kind === 'publish' ? onPublish() : onUnpublish());
    } catch (e) {
      toast.error(kind === 'publish' ? '发布失败' : '取消发布失败', { description: errorText(e) });
    } finally {
      setBusy(null);
    }
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      toast.success('链接已复制');
    } catch {
      toast.error('复制失败，请手动选择链接复制');
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md rounded-2xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Globe className="h-5 w-5" aria-hidden />
            发布「{project.name}」
          </DialogTitle>
          <DialogDescription>
            {published
              ? outdated
                ? '你在发布后又做了修改，线上仍是旧版本，可以更新发布。'
                : '应用已上线，任何人都可以通过下方链接访问。'
              : '发布后会生成一个公开链接，无需登录即可访问，并展示在社区作品中。'}
          </DialogDescription>
        </DialogHeader>

        {published && (
          <div className="flex items-center gap-2 rounded-xl border bg-background p-2 pl-3">
            <input readOnly value={url} aria-label="公开访问链接" className="min-w-0 flex-1 bg-transparent font-mono text-xs outline-none" onFocus={(e) => e.target.select()} />
            <Button size="icon" variant="ghost" className="h-8 w-8" onClick={copy} aria-label="复制链接">
              <Copy className="h-4 w-4" />
            </Button>
            <Button size="icon" variant="ghost" className="h-8 w-8" asChild>
              <a href={url} target="_blank" rel="noreferrer" aria-label="打开已发布的应用">
                <ExternalLink className="h-4 w-4" />
              </a>
            </Button>
          </div>
        )}

        {!hasCode && <p className="text-sm text-destructive">项目还没有生成页面，先在对话里让模型做出应用。</p>}

        <div className="flex flex-wrap justify-end gap-2 pt-2">
          {published && (
            <Button variant="outline" className="rounded-full !bg-transparent" disabled={busy !== null} onClick={() => run('unpublish')}>
              {busy === 'unpublish' && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              取消发布
            </Button>
          )}
          {(!published || outdated) && (
            <Button className="rounded-full" disabled={busy !== null || !hasCode} onClick={() => run('publish')}>
              {busy === 'publish' && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {published ? '更新发布' : '立即发布'}
            </Button>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
