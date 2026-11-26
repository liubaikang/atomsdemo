import { Loader2, LogIn } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/contexts/AuthContext';

export function FullLoader({ label = '加载中…' }: { label?: string }) {
  return (
    <div className="flex min-h-[50vh] items-center justify-center gap-2 text-muted-foreground" role="status">
      <Loader2 className="h-5 w-5 animate-spin" aria-hidden />
      {label}
    </div>
  );
}

export function LoginPrompt({ title, description }: { title: string; description: string }) {
  const { login } = useAuth();
  return (
    <div className="mx-auto mt-16 max-w-md rounded-2xl border bg-card p-8 text-center shadow-sm">
      <h1 className="text-2xl font-bold tracking-tight">{title}</h1>
      <p className="mt-3 text-[15px] leading-relaxed text-muted-foreground">{description}</p>
      <Button className="mt-6 rounded-full px-6" onClick={login}>
        <LogIn className="mr-2 h-4 w-4" aria-hidden />
        登录 Atoms 账号
      </Button>
    </div>
  );
}
