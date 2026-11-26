import { Link, NavLink } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/contexts/AuthContext';
import { cn } from '@/lib/utils';
import Logo from './Logo';

const navClass = (active: boolean) =>
  cn(
    'relative rounded-md px-3 py-2 text-sm transition-colors hover:text-foreground',
    active
      ? 'font-medium text-foreground after:absolute after:inset-x-3 after:-bottom-0.5 after:h-0.5 after:rounded-full after:bg-accent'
      : 'text-muted-foreground',
  );

export default function SiteHeader() {
  const { user, loading, login, logout } = useAuth();

  return (
    <header className="relative z-20">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-3 focus:rounded-md focus:bg-card focus:px-3 focus:py-2"
      >
        跳到主要内容
      </a>
      <div className="mx-auto flex h-16 max-w-[1240px] items-center gap-6 px-5 md:px-8">
        <Logo />
        <nav aria-label="主导航" className="hidden items-center gap-1 sm:flex">
          <NavLink to="/" end className={({ isActive }) => navClass(isActive)}>
            首页
          </NavLink>
          <NavLink to="/projects" className={({ isActive }) => navClass(isActive)}>
            我的项目
          </NavLink>
          <Link to="/#community" className={navClass(false)}>
            社区作品
          </Link>
        </nav>
        <div className="ml-auto flex items-center gap-2 whitespace-nowrap">
          {!loading &&
            (user ? (
              <>
                <span className="hidden max-w-[160px] truncate text-sm text-muted-foreground md:inline">
                  {user.name || user.email}
                </span>
                <Button variant="ghost" size="sm" onClick={logout}>
                  退出
                </Button>
              </>
            ) : (
              <Button variant="ghost" size="sm" onClick={login}>
                登录
              </Button>
            ))}
          <Button asChild size="sm" className="rounded-full px-5">
            <Link to="/#composer">开始创作</Link>
          </Button>
        </div>
      </div>
    </header>
  );
}
