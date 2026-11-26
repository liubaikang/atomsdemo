import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, RefreshCw } from 'lucide-react';
import { FullLoader, LoginPrompt } from '@/components/LoginGate';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/contexts/AuthContext';
import { errorText, projectsApi, type Project } from '@/lib/projects';

/** Full-screen preview of the owner's latest draft (unpublished changes included). */
export default function AppPreview() {
  const { id } = useParams();
  const { user, loading } = useAuth();
  const [project, setProject] = useState<Project | null>(null);
  const [error, setError] = useState('');
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    if (loading || !user || !id) return;
    projectsApi
      .get(Number(id))
      .then((p) => {
        setProject(p);
        document.title = `${p.name} · 预览`;
      })
      .catch((e) => setError(errorText(e, '项目加载失败')));
  }, [loading, user, id, reloadKey]);

  if (loading) return <FullLoader />;
  if (!user) return <LoginPrompt title="登录后预览应用" description="预览的是你项目的最新草稿，需要先登录 Atoms 账号。" />;
  if (error)
    return (
      <div className="mx-auto mt-24 max-w-md text-center">
        <p className="font-semibold">{error}</p>
        <Button asChild variant="outline" className="mt-4 rounded-full !bg-transparent">
          <Link to="/projects">返回我的项目</Link>
        </Button>
      </div>
    );
  if (!project) return <FullLoader label="正在打开预览…" />;

  return (
    <div className="flex h-screen flex-col bg-background">
      <div className="flex h-11 shrink-0 items-center gap-2 border-b px-3 text-sm">
        <Button asChild variant="ghost" size="sm" className="h-8">
          <Link to={`/project/${project.id}`}>
            <ArrowLeft className="mr-1.5 h-4 w-4" aria-hidden />
            返回编辑
          </Link>
        </Button>
        <span className="truncate font-medium">{project.name}</span>
        <span className="rounded-full border px-2 py-0.5 text-xs text-muted-foreground">草稿预览</span>
        <Button variant="ghost" size="icon" className="ml-auto h-8 w-8" onClick={() => setReloadKey((k) => k + 1)} aria-label="重新加载最新版本">
          <RefreshCw className="h-4 w-4" />
        </Button>
      </div>
      {project.html_code ? (
        <iframe
          key={reloadKey}
          title={`${project.name} 预览`}
          srcDoc={project.html_code}
          sandbox="allow-scripts allow-forms allow-modals allow-popups allow-same-origin"
          className="min-h-0 w-full flex-1 border-0 bg-white"
        />
      ) : (
        <div className="flex flex-1 items-center justify-center text-sm text-muted-foreground">这个项目还没有生成页面，回到编辑页让模型做出应用。</div>
      )}
    </div>
  );
}
