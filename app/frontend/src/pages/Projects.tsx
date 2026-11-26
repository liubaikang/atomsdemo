import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Loader2, Pencil, Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import SiteHeader from '@/components/SiteHeader';
import AppThumbnail from '@/components/AppThumbnail';
import { FullLoader, LoginPrompt } from '@/components/LoginGate';
import { Button } from '@/components/ui/button';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { useAuth } from '@/contexts/AuthContext';
import { errorText, projectsApi, type Project } from '@/lib/projects';

export default function Projects() {
  const { user, loading } = useAuth();
  const [items, setItems] = useState<Project[] | null>(null);
  const [error, setError] = useState('');
  const [renaming, setRenaming] = useState<number | null>(null);
  const [nameDraft, setNameDraft] = useState('');
  const [toDelete, setToDelete] = useState<Project | null>(null);
  const [deleting, setDeleting] = useState(false);

  const load = () => {
    setError('');
    projectsApi
      .list()
      .then(setItems)
      .catch((e) => {
        setItems([]);
        setError(errorText(e, '项目加载失败'));
      });
  };

  useEffect(() => {
    if (!loading && user) load();
  }, [loading, user]);

  const rename = async (p: Project) => {
    const name = nameDraft.trim();
    setRenaming(null);
    if (!name || name === p.name) return;
    try {
      const saved = await projectsApi.update(p.id, { name });
      setItems((list) => list?.map((x) => (x.id === p.id ? saved : x)) ?? null);
      toast.success('已重命名');
    } catch (e) {
      toast.error('重命名失败', { description: errorText(e) });
    }
  };

  const remove = async () => {
    if (!toDelete) return;
    setDeleting(true);
    try {
      await projectsApi.remove(toDelete.id);
      setItems((list) => list?.filter((x) => x.id !== toDelete.id) ?? null);
      toast.success('项目已删除');
      setToDelete(null);
    } catch (e) {
      toast.error('删除失败', { description: errorText(e) });
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="min-h-screen bg-background">
      <SiteHeader />
      <main id="main" className="mx-auto max-w-[1240px] px-5 pb-24 pt-8 md:px-8">
        {loading ? (
          <FullLoader />
        ) : !user ? (
          <LoginPrompt title="登录查看我的项目" description="你与模型对话生成的所有应用都会保存在这里，可以随时继续修改或发布。" />
        ) : (
          <>
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <p className="text-xs font-medium uppercase tracking-[0.18em] text-muted-foreground">工作区</p>
                <h1 className="mt-2 text-3xl font-bold tracking-tight md:text-4xl">我的项目</h1>
              </div>
              <Button asChild className="rounded-full px-5">
                <Link to="/#composer">
                  <Plus className="mr-1.5 h-4 w-4" aria-hidden />
                  新建应用
                </Link>
              </Button>
            </div>

            {items === null ? (
              <FullLoader label="正在加载项目…" />
            ) : items.length === 0 ? (
              <div className="mt-10 rounded-2xl border border-dashed bg-card/60 p-12 text-center">
                <p className="font-semibold">{error ? '项目加载失败' : '还没有项目'}</p>
                <p className="mt-2 text-sm text-muted-foreground">{error || '回到首页用一句话描述你的想法，模型会帮你创建第一个应用。'}</p>
                {error && (
                  <Button variant="outline" size="sm" className="mt-4 rounded-full !bg-transparent" onClick={load}>
                    重新加载
                  </Button>
                )}
              </div>
            ) : (
              <ul className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
                {items.map((p) => (
                  <li key={p.id} className="rounded-2xl border bg-card p-3 transition-colors hover:border-foreground/30">
                    <Link to={`/project/${p.id}`} aria-label={`打开项目 ${p.name}`} className="block rounded-xl">
                      <AppThumbnail html={p.html_code} title={p.name} />
                    </Link>
                    <div className="flex items-start gap-2 px-1 pb-1 pt-3">
                      <div className="min-w-0 flex-1">
                        {renaming === p.id ? (
                          <input
                            autoFocus
                            value={nameDraft}
                            aria-label="新的项目名称"
                            onChange={(e) => setNameDraft(e.target.value)}
                            onBlur={() => rename(p)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') void rename(p);
                              if (e.key === 'Escape') setRenaming(null);
                            }}
                            className="w-full rounded-md border bg-background px-2 py-1 text-sm"
                          />
                        ) : (
                          <Link to={`/project/${p.id}`} className="line-clamp-1 font-semibold hover:underline">
                            {p.name}
                          </Link>
                        )}
                        <p className="mt-1 flex items-center gap-2 text-xs text-muted-foreground">
                          <span className="inline-flex items-center gap-1">
                            <span className={`h-1.5 w-1.5 rounded-full ${p.is_published ? 'bg-accent' : 'bg-muted-foreground/50'}`} aria-hidden />
                            {p.is_published ? '已发布' : '草稿'}
                          </span>
                          {p.updated_at && <span>· 更新于 {new Date(p.updated_at).toLocaleString('zh-CN', { dateStyle: 'short', timeStyle: 'short' })}</span>}
                        </p>
                      </div>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8"
                        aria-label={`重命名 ${p.name}`}
                        onClick={() => {
                          setNameDraft(p.name);
                          setRenaming(p.id);
                        }}
                      >
                        <Pencil className="h-4 w-4" />
                      </Button>
                      <Button variant="ghost" size="icon" className="h-8 w-8 hover:text-destructive" aria-label={`删除 ${p.name}`} onClick={() => setToDelete(p)}>
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
      </main>

      <AlertDialog open={toDelete !== null} onOpenChange={(o) => !o && !deleting && setToDelete(null)}>
        <AlertDialogContent className="rounded-2xl">
          <AlertDialogHeader>
            <AlertDialogTitle>删除「{toDelete?.name}」？</AlertDialogTitle>
            <AlertDialogDescription>项目的代码与对话记录会被永久删除，已发布的链接也将失效。</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleting}>取消</AlertDialogCancel>
            <AlertDialogAction
              disabled={deleting}
              onClick={(e) => {
                e.preventDefault();
                void remove();
              }}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {deleting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              删除
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
