import { useEffect, useState } from 'react';
import { Check, Copy, ExternalLink, Globe, Loader2, X } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { errorText, publicUrl, SLUG_PATTERN, type Project, type PublishConfig } from '@/lib/projects';
import { cn } from '@/lib/utils';

interface Props {
  project: Project;
  defaultAuthor: string;
  onPublish: (config: PublishConfig) => Promise<void>;
  onUnpublish: () => Promise<void>;
  onSave: (patch: Partial<Project>) => Promise<void>;
}

type Busy = 'publish' | 'unpublish' | 'save' | null;

/** Publishing configuration panel shown as a tab beside preview and code. */
export default function PublishSettings({ project, defaultAuthor, onPublish, onUnpublish, onSave }: Props) {
  const [name, setName] = useState(project.name);
  const [description, setDescription] = useState(project.description ?? '');
  const [slug, setSlug] = useState(project.slug ?? '');
  const [author, setAuthor] = useState(project.author_name || defaultAuthor);
  const [busy, setBusy] = useState<Busy>(null);

  useEffect(() => {
    setName(project.name);
    setDescription((project.description ?? '').slice(0, 200));
    setSlug(project.slug ?? '');
    setAuthor(project.author_name || defaultAuthor);
  }, [project.id, project.name, project.description, project.slug, project.author_name, defaultAuthor]);

  const published = Boolean(project.is_published && project.slug);
  const outdated = published && project.published_html !== project.html_code;
  const hasCode = Boolean(project.html_code?.trim());
  const slugValue = slug.trim().toLowerCase();
  const slugValid = !slugValue || SLUG_PATTERN.test(slugValue);
  const nameValid = Boolean(name.trim());
  const url = project.slug ? publicUrl(project.slug) : '';

  const checks = [
    { ok: hasCode, label: '已生成可运行的页面' },
    { ok: nameValid, label: '已填写应用名称' },
    { ok: slugValid, label: slugValue ? '链接后缀格式正确' : '链接后缀留空，将自动生成' },
  ];
  const canPublish = checks.every((c) => c.ok);

  const run = async (kind: Exclude<Busy, null>, fn: () => Promise<void>, failText: string) => {
    setBusy(kind);
    try {
      await fn();
    } catch (e) {
      toast.error(failText, { description: errorText(e) });
    } finally {
      setBusy(null);
    }
  };

  const config: PublishConfig = {
    name: name.trim(),
    description: description.trim(),
    slug: slugValue || undefined,
    author_name: author.trim(),
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      toast.success('链接已复制');
    } catch {
      toast.error('复制失败，请手动复制链接');
    }
  };

  const status = !published ? '未发布' : outdated ? '有未发布的修改' : '已上线';

  return (
    <div className="h-full overflow-y-auto rounded-2xl border bg-card">
      <div className="mx-auto max-w-2xl space-y-6 p-5 md:p-8">
        <div>
          <p className="text-xs font-medium uppercase tracking-[0.18em] text-muted-foreground">发布配置</p>
          <h2 className="mt-2 text-2xl font-bold tracking-tight">把应用发布成公开链接</h2>
          <p className="mt-1.5 text-sm text-muted-foreground">发布后任何人无需登录即可访问，并会出现在首页的社区作品中。之后的修改需要“更新发布”才会生效。</p>
        </div>

        <section aria-label="发布状态" className="rounded-xl border bg-background p-4">
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <span className={cn('h-2 w-2 rounded-full', published && !outdated ? 'bg-accent' : 'bg-muted-foreground/60')} aria-hidden />
            <span className="font-medium">{status}</span>
            {project.published_at && published && (
              <span className="text-muted-foreground">· 最近发布 {new Date(project.published_at).toLocaleString('zh-CN', { dateStyle: 'short', timeStyle: 'short' })}</span>
            )}
          </div>
          {published && (
            <div className="mt-3 flex items-center gap-1 rounded-lg border bg-card p-1.5 pl-3">
              <input readOnly value={url} aria-label="公开访问链接" onFocus={(e) => e.target.select()} className="min-w-0 flex-1 bg-transparent font-mono text-xs outline-none" />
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
        </section>

        <div className="space-y-5">
          <div className="space-y-2">
            <Label htmlFor="pub-name">应用名称</Label>
            <Input id="pub-name" value={name} maxLength={40} onChange={(e) => setName(e.target.value)} className="bg-background" />
          </div>
          <div className="space-y-2">
            <Label htmlFor="pub-desc">应用简介</Label>
            <Textarea
              id="pub-desc"
              value={description}
              maxLength={200}
              rows={3}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="一句话介绍这个应用能做什么，会显示在社区作品卡片上"
              className="resize-none bg-background"
            />
            <p className="text-right text-xs tabular-nums text-muted-foreground">{description.length}/200</p>
          </div>
          <div className="space-y-2">
            <Label htmlFor="pub-slug">访问链接</Label>
            <div className={cn('flex items-center overflow-hidden rounded-md border bg-background', !slugValid && 'border-destructive')}>
              <span className="hidden shrink-0 border-r bg-muted/60 px-3 py-2 font-mono text-xs text-muted-foreground sm:block">
                {window.location.host}/p/
              </span>
              <input
                id="pub-slug"
                value={slug}
                maxLength={32}
                onChange={(e) => setSlug(e.target.value.toLowerCase())}
                placeholder="例如 pomodoro-timer，留空自动生成"
                aria-invalid={!slugValid}
                aria-describedby="pub-slug-hint"
                className="min-w-0 flex-1 bg-transparent px-3 py-2 font-mono text-sm outline-none"
              />
            </div>
            <p id="pub-slug-hint" className={cn('text-xs', slugValid ? 'text-muted-foreground' : 'text-destructive')}>
              3-32 位小写字母、数字或短横线，不能以短横线开头或结尾。修改后旧链接将失效。
            </p>
          </div>
          <div className="space-y-2">
            <Label htmlFor="pub-author">作者署名</Label>
            <Input id="pub-author" value={author} maxLength={40} onChange={(e) => setAuthor(e.target.value)} className="bg-background" />
          </div>
        </div>

        <section aria-label="发布前检查" className="rounded-xl border bg-background p-4">
          <p className="text-sm font-medium">发布前检查</p>
          <ul className="mt-2 space-y-1.5">
            {checks.map((c) => (
              <li key={c.label} className="flex items-center gap-2 text-sm">
                {c.ok ? <Check className="h-4 w-4 text-accent" aria-hidden /> : <X className="h-4 w-4 text-destructive" aria-hidden />}
                <span className={c.ok ? '' : 'text-destructive'}>{c.label}</span>
              </li>
            ))}
          </ul>
        </section>

        <div className="flex flex-wrap items-center justify-end gap-2 border-t pt-5">
          {published && (
            <Button
              variant="ghost"
              className="mr-auto rounded-full text-destructive hover:text-destructive"
              disabled={busy !== null}
              onClick={() => run('unpublish', onUnpublish, '取消发布失败')}
            >
              {busy === 'unpublish' && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              取消发布
            </Button>
          )}
          <Button
            variant="outline"
            className="rounded-full !bg-transparent"
            disabled={busy !== null || !nameValid}
            onClick={() =>
              run(
                'save',
                async () => {
                  await onSave({ name: config.name, description: config.description, author_name: config.author_name });
                  toast.success('设置已保存');
                },
                '保存失败',
              )
            }
          >
            {busy === 'save' && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            保存设置
          </Button>
          <Button className="rounded-full px-5" disabled={busy !== null || !canPublish} onClick={() => run('publish', () => onPublish(config), '发布失败')}>
            {busy === 'publish' ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Globe className="mr-2 h-4 w-4" aria-hidden />}
            {published ? '更新发布' : '发布应用'}
          </Button>
        </div>
      </div>
    </div>
  );
}
