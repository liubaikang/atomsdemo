import { Link } from 'react-router-dom';
import { ASSETS } from '@/lib/assets';
import { cn } from '@/lib/utils';

export default function Logo({ className, light = false }: { className?: string; light?: boolean }) {
  return (
    <Link
      to="/"
      aria-label="Atoms 首页"
      className={cn('flex shrink-0 items-center gap-2 rounded-lg', light ? 'text-primary-foreground' : 'text-foreground', className)}
    >
      <img src={ASSETS.logo} alt="" className={cn('h-8 w-8 object-contain', light && 'invert')} />
      <span className="text-lg font-bold tracking-tight">Atoms</span>
    </Link>
  );
}
