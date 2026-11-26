import { Link } from 'react-router-dom';
import Logo from './Logo';

const COLUMNS = [
  {
    title: '产品',
    links: [
      { label: '开始创作', to: '/#composer' },
      { label: '我的项目', to: '/projects' },
      { label: '社区作品', to: '/#community' },
    ],
  },
  {
    title: '能力',
    links: [
      { label: '对话生成应用', to: '/#composer' },
      { label: '实时预览与迭代', to: '/projects' },
      { label: '一键发布链接', to: '/#community' },
    ],
  },
];

export default function SiteFooter() {
  return (
    <footer className="border-t">
      <div className="mx-auto grid max-w-[1240px] gap-10 px-5 py-12 md:grid-cols-[2fr_1fr_1fr] md:px-8">
        <div>
          <Logo />
          <p className="mt-4 max-w-xs text-sm leading-relaxed text-muted-foreground">
            Atoms 网页版演示：和模型对话生成应用、实时预览、发布分享。
          </p>
        </div>
        {COLUMNS.map((col) => (
          <nav key={col.title} aria-label={col.title}>
            <h2 className="text-xs font-medium uppercase tracking-[0.18em] text-muted-foreground">{col.title}</h2>
            <ul className="mt-4 space-y-2.5">
              {col.links.map((link) => (
                <li key={link.label}>
                  <Link to={link.to} className="text-sm transition-colors hover:text-accent">
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        ))}
      </div>
      <div className="mx-auto max-w-[1240px] border-t px-5 py-5 text-xs text-muted-foreground md:px-8">
        © 2026 Atoms Demo · 仅用于功能演示
      </div>
    </footer>
  );
}
