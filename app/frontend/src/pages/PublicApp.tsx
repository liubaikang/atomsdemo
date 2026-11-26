import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { FullLoader } from '@/components/LoginGate';
import { Button } from '@/components/ui/button';
import { ASSETS } from '@/lib/assets';
import { errorText, publishApi, type PublicApp as PublicAppData } from '@/lib/projects';

export default function PublicApp() {
  const { slug = '' } = useParams();
  const [app, setApp] = useState<PublicAppData | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    publishApi
      .getPublic(slug)
      .then((data) => {
        setApp(data);
        document.title = data.name;
      })
      .catch((e) => setError(errorText(e, '该应用不存在或已取消发布')));
  }, [slug]);

  if (error)
    return (
      <main className="flex min-h-screen flex-col items-center justify-center gap-4 bg-background px-6 text-center">
        <img src={ASSETS.logo} alt="" className="h-12 w-12" />
        <h1 className="text-2xl font-bold tracking-tight">{error}</h1>
        <Button asChild className="rounded-full px-6">
          <Link to="/">用 Atoms 做一个自己的应用</Link>
        </Button>
      </main>
    );
  if (!app) return <FullLoader label="正在打开应用…" />;

  return (
    <div className="relative h-screen w-screen">
      <iframe
        title={app.name}
        srcDoc={app.published_html}
        sandbox="allow-scripts allow-forms allow-modals allow-popups allow-same-origin"
        className="h-full w-full border-0 bg-white"
      />
      <Link
        to="/"
        className="fixed bottom-4 right-4 flex items-center gap-1.5 rounded-full bg-primary px-3 py-1.5 text-xs text-primary-foreground shadow-lg transition-opacity hover:opacity-90"
      >
        <img src={ASSETS.logo} alt="" className="h-4 w-4 invert" />
        由 Atoms 生成
      </Link>
    </div>
  );
}
