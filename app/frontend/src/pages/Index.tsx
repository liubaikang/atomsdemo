import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, ExternalLink } from 'lucide-react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import SiteHeader from '@/components/SiteHeader';
import SiteFooter from '@/components/SiteFooter';
import PromptComposer from '@/components/PromptComposer';
import AppThumbnail from '@/components/AppThumbnail';
import { Button } from '@/components/ui/button';
import { useStartProject } from '@/hooks/useStartProject';
import { ASSETS } from '@/lib/assets';
import { errorText, publishApi, type GalleryItem } from '@/lib/projects';

gsap.registerPlugin(ScrollTrigger);

const SUGGESTIONS = [
  { label: '记账小工具', prompt: '做一个个人记账小工具：可以添加收入和支出、按分类统计，并用饼图展示本月花销' },
  { label: '个人作品集', prompt: '做一个摄影师个人作品集网站：首页大图、作品网格、点击放大查看和联系方式' },
  { label: '贪吃蛇游戏', prompt: '做一个贪吃蛇小游戏：方向键控制、计分、最高分记录，以及暂停和重新开始' },
  { label: '活动报名页', prompt: '做一个读书会活动报名页：活动介绍、时间地点、报名表单，提交后显示报名名单' },
];

const SHOWCASE = [
  { src: ASSETS.pomodoro, alt: '番茄钟应用界面：圆形倒计时与每周专注统计柱状图', title: '专注番茄钟' },
  { src: ASSETS.expense, alt: '记账应用界面：收支汇总卡片、分类环形图与最近账单', title: '家庭记账本' },
  { src: ASSETS.event, alt: '活动报名页面：社区聚会横幅、时间地点与报名表单', title: '读书会报名' },
];

const STEPS = [
  { title: '说出你的想法', body: '用一句中文描述应用要做什么、给谁用。不需要懂代码，也不需要画原型。' },
  { title: '模型直接动手', body: '模型理解需求后在 Atoms 中执行操作：创建项目、命名、编写完整页面代码，右侧实时预览。' },
  { title: '对话里持续打磨', body: '“按钮改成圆角”“加一个导出功能”——每一轮修改都会保存为项目的最新版本。' },
  { title: '一键发布分享', body: '点击发布或直接对模型说“帮我发布”，立刻得到一个无需登录即可访问的公开链接。' },
];

const VALUES = [
  { eyebrow: '真实可用', title: '生成的是能运行的应用', body: '每个项目都是完整的网页文件，带交互逻辑与本地数据保存，打开即可使用，而不是静态示意图。' },
  { eyebrow: '可追溯', title: '对话与版本都留在项目里', body: '所有对话记录和最新代码随项目保存在你的账号下，下次打开可以从上次停下的地方继续。' },
  { eyebrow: '可控发布', title: '何时公开由你决定', body: '发布时生成固定链接；继续修改不会影响线上版本，直到你选择更新发布或随时取消发布。' },
];

function Eyebrow({ children, light = false }: { children: string; light?: boolean }) {
  return (
    <p className={`text-[13px] font-medium uppercase tracking-[0.18em] ${light ? 'text-primary-foreground/80' : 'text-muted-foreground'}`}>
      {children}
    </p>
  );
}

export default function Index() {
  const root = useRef<HTMLDivElement>(null);
  const { start, busy } = useStartProject();
  const [draft, setDraft] = useState('');
  const [gallery, setGallery] = useState<GalleryItem[] | null>(null);
  const [galleryError, setGalleryError] = useState('');
  const [activeStep, setActiveStep] = useState(0);

  const loadGallery = () => {
    setGalleryError('');
    publishApi
      .gallery()
      .then(setGallery)
      .catch((e) => {
        setGallery([]);
        setGalleryError(errorText(e, '社区作品加载失败'));
      });
  };

  useEffect(loadGallery, []);

  useEffect(() => {
    if (window.location.hash) {
      document.getElementById(window.location.hash.slice(1))?.scrollIntoView({ behavior: 'smooth' });
    }
  }, []);

  useEffect(() => {
    const ctx = gsap.context(() => {
      const mm = gsap.matchMedia();
      mm.add('(prefers-reduced-motion: no-preference)', () => {
        const tl = gsap.timeline({ defaults: { ease: 'power3.out' } });
        tl.from('.hero-announce', { y: 16, autoAlpha: 0, duration: 0.6 })
          .from('.hero-title', { y: 24, autoAlpha: 0, duration: 0.7 }, '-=0.4')
          .from('.hero-sub', { y: 16, autoAlpha: 0, duration: 0.6 }, '-=0.4')
          .from('.hero-composer', { y: 20, autoAlpha: 0, duration: 0.7 }, '-=0.4')
          .from('.hero-chip', { y: 10, autoAlpha: 0, duration: 0.5, stagger: 0.06 }, '-=0.4');

        gsap.utils.toArray<HTMLElement>('.reveal').forEach((el) => {
          gsap.from(el, {
            y: 24,
            duration: 0.6,
            ease: 'power2.out',
            scrollTrigger: { trigger: el, start: 'top 80%', once: true },
          });
        });
        ScrollTrigger.batch('.reveal-card', {
          start: 'top 85%',
          once: true,
          onEnter: (batch) =>
            gsap.from(batch, { y: 24, duration: 0.6, stagger: 0.1, ease: 'power2.out' }),
        });
        gsap.to('.feature-media img', {
          yPercent: -6,
          ease: 'none',
          scrollTrigger: { trigger: '.feature-media', start: 'top bottom', end: 'bottom top', scrub: 1 },
        });
      });
    }, root);
    return () => ctx.revert();
  }, []);

  const marqueeRow = [...SHOWCASE, ...SHOWCASE];

  return (
    <div ref={root} className="min-h-screen bg-background">
      <SiteHeader />
      <main id="main">
        {/* Hero */}
        <section id="composer" className="mx-auto max-w-[1240px] scroll-mt-4 px-3 md:px-6">
          <div className="relative overflow-hidden rounded-[32px] bg-primary px-5 pb-14 pt-16 text-primary-foreground md:px-10 md:pb-20 md:pt-24">
            <img src={ASSETS.heroTexture} alt="" className="absolute inset-0 h-full w-full object-cover opacity-70" />
            <div className="absolute inset-0 bg-primary/55" aria-hidden />
            <div className="relative mx-auto flex max-w-3xl flex-col items-center text-center">
              <p className="hero-announce inline-flex items-center gap-2 rounded-full border border-primary-foreground/20 bg-primary-foreground/10 px-3.5 py-1.5 text-xs">
                <span className="h-1.5 w-1.5 rounded-full bg-accent" aria-hidden />
                全新 · 一句话生成并发布你的应用
              </p>
              <h1 className="hero-title mt-6 text-balance text-[40px] font-black leading-[1.08] tracking-[-0.03em] sm:text-6xl lg:text-[72px]">
                把想法说出来，
                <br />
                Atoms 帮你做成应用
              </h1>
              <p className="hero-sub mt-5 max-w-xl text-[15px] leading-relaxed text-primary-foreground/80 md:text-base">
                直接和模型对话，它会在 Atoms 里为你创建项目、编写页面、实时预览，满意后一键发布成公开链接。
              </p>
              <PromptComposer
                className="hero-composer mt-9 w-full"
                value={draft}
                onChange={setDraft}
                onSubmit={start}
                busy={busy}
                chips={['生成网页', '修改样式', '一键发布']}
              />
              <div className="mt-5 flex flex-wrap justify-center gap-2">
                {SUGGESTIONS.map((s) => (
                  <button
                    key={s.label}
                    type="button"
                    onClick={() => setDraft(s.prompt)}
                    className="hero-chip rounded-full border border-primary-foreground/25 bg-primary-foreground/5 px-3.5 py-1.5 text-sm text-primary-foreground/90 transition-colors hover:bg-primary-foreground/15"
                  >
                    {s.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* Showcase marquee */}
        <section aria-labelledby="showcase-title" className="py-14 md:py-20">
          <div className="reveal mx-auto max-w-[1240px] px-5 md:px-8">
            <Eyebrow>用 Atoms 做出来的</Eyebrow>
            <h2 id="showcase-title" className="mt-3 text-3xl font-bold tracking-tight md:text-[40px]">
              从一句话，到一个能用的应用
            </h2>
          </div>
          <div className="group mt-8 space-y-4 overflow-hidden" tabIndex={0} aria-label="作品示例，可横向浏览">
            {[0, 1].map((row) => (
              <div
                key={row}
                className={`flex w-max gap-4 group-hover:[animation-play-state:paused] group-focus:[animation-play-state:paused] ${row === 0 ? 'animate-marquee' : 'animate-marquee-slow'}`}
              >
                {(row === 0 ? marqueeRow : [...marqueeRow].reverse()).concat(row === 0 ? marqueeRow : [...marqueeRow].reverse()).map((item, i) => (
                  <figure key={`${row}-${i}`} className="w-[300px] shrink-0 md:w-[380px]" aria-hidden={i >= SHOWCASE.length}>
                    <div className="overflow-hidden rounded-2xl border bg-card">
                      <img src={item.src} alt={i < SHOWCASE.length ? item.alt : ''} className="aspect-[16/10] w-full object-cover" loading="lazy" />
                    </div>
                    <figcaption className="mt-2 px-1 text-sm text-muted-foreground">{item.title}</figcaption>
                  </figure>
                ))}
              </div>
            ))}
          </div>
        </section>

        {/* How it works */}
        <section aria-labelledby="how-title" className="mx-auto max-w-[1240px] px-5 py-14 md:px-8 md:py-20">
          <div className="grid items-center gap-10 md:grid-cols-[1fr_1.1fr] md:gap-14">
            <div className="reveal">
              <Eyebrow>工作方式</Eyebrow>
              <h2 id="how-title" className="mt-3 text-3xl font-bold tracking-tight md:text-[40px]">
                模型不只回答，
                <br />
                它直接帮你做
              </h2>
              <ol className="mt-8 divide-y border-y">
                {STEPS.map((step, i) => (
                  <li key={step.title}>
                    <button
                      type="button"
                      onClick={() => setActiveStep(i)}
                      onMouseEnter={() => setActiveStep(i)}
                      aria-expanded={activeStep === i}
                      className="flex w-full gap-4 py-4 text-left md:py-5"
                    >
                      <span className={`font-mono text-sm tabular-nums ${activeStep === i ? 'text-accent' : 'text-muted-foreground'}`}>
                        0{i + 1}
                      </span>
                      <span>
                        <span className={`block text-lg font-semibold ${activeStep === i ? 'text-foreground' : 'text-foreground/80'}`}>
                          {step.title}
                        </span>
                        <span
                          className={`mt-1.5 block text-[15px] leading-relaxed ${activeStep === i ? 'text-muted-foreground' : 'text-muted-foreground/80'}`}
                        >
                          {step.body}
                        </span>
                      </span>
                    </button>
                  </li>
                ))}
              </ol>
            </div>
            <div className="feature-media overflow-hidden rounded-3xl border shadow-md">
              <img
                src={ASSETS.builderDesk}
                alt="设计师在阳光工作室中使用笔记本电脑，屏幕左侧是对话、右侧是实时网页预览"
                className="aspect-[4/3] w-full scale-110 object-cover"
                loading="lazy"
              />
            </div>
          </div>
        </section>

        {/* Community */}
        <section id="community" aria-labelledby="community-title" className="mx-auto max-w-[1240px] scroll-mt-6 px-5 py-14 md:px-8 md:py-20">
          <div className="reveal flex flex-wrap items-end justify-between gap-4">
            <div>
              <Eyebrow>社区作品</Eyebrow>
              <h2 id="community-title" className="mt-3 text-3xl font-bold tracking-tight md:text-[40px]">
                大家刚刚发布的应用
              </h2>
            </div>
            <p className="max-w-sm text-[15px] text-muted-foreground">所有作品都由用户与模型对话生成，并通过 Atoms 一键发布，点击即可体验。</p>
          </div>
          <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {gallery === null &&
              Array.from({ length: 3 }).map((_, i) => <div key={i} className="aspect-[16/12] animate-pulse rounded-2xl bg-muted" />)}
            {gallery?.map((item) => (
              <a
                key={item.id}
                href={`/p/${item.slug}`}
                target="_blank"
                rel="noreferrer"
                className="reveal-card group rounded-2xl border bg-card p-3 transition-colors hover:border-foreground/30"
              >
                <AppThumbnail html={item.published_html} title={item.name} />
                <div className="flex items-start justify-between gap-3 px-1 pb-1 pt-3">
                  <div className="min-w-0">
                    <h3 className="line-clamp-2 font-semibold">{item.name}</h3>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {item.author_name || 'Atoms 用户'}
                      {item.published_at && ` · ${new Date(item.published_at).toLocaleDateString('zh-CN')}`}
                    </p>
                  </div>
                  <ExternalLink className="mt-1 h-4 w-4 shrink-0 text-muted-foreground transition-colors group-hover:text-accent" aria-hidden />
                </div>
              </a>
            ))}
          </div>
          {gallery && gallery.length === 0 && (
            <div className="rounded-2xl border border-dashed bg-card/60 p-10 text-center">
              <p className="font-semibold">{galleryError ? '社区作品暂时加载失败' : '还没有人发布作品'}</p>
              <p className="mt-2 text-sm text-muted-foreground">
                {galleryError || '在上方描述你的想法，生成后点击发布，你的应用会第一个出现在这里。'}
              </p>
              {galleryError && (
                <Button variant="outline" size="sm" className="mt-4 rounded-full !bg-transparent" onClick={loadGallery}>
                  重新加载
                </Button>
              )}
            </div>
          )}
        </section>

        {/* Values */}
        <section aria-label="Atoms 的特点" className="mx-auto max-w-[1240px] px-5 py-6 md:px-8">
          <div className="grid gap-5 md:grid-cols-3">
            {VALUES.map((v) => (
              <article key={v.title} className="reveal-card rounded-2xl border bg-card p-7 transition-colors hover:border-foreground/30">
                <Eyebrow>{v.eyebrow}</Eyebrow>
                <h3 className="mt-4 text-xl font-semibold tracking-tight">{v.title}</h3>
                <p className="mt-3 text-[15px] leading-relaxed text-muted-foreground">{v.body}</p>
              </article>
            ))}
          </div>
        </section>

        {/* Closing CTA */}
        <section className="mx-auto max-w-[1240px] px-3 py-14 md:px-6 md:py-20">
          <div className="reveal rounded-[32px] bg-primary px-6 py-16 text-center text-primary-foreground md:py-20">
            <Eyebrow light>现在开始</Eyebrow>
            <h2 className="mx-auto mt-4 max-w-2xl text-balance text-3xl font-bold tracking-tight md:text-5xl">你的下一个应用，只差一句话</h2>
            <div className="mt-9 flex flex-wrap justify-center gap-3">
              <Button
                size="lg"
                className="rounded-full bg-primary-foreground px-7 text-primary hover:bg-primary-foreground/90"
                onClick={() => {
                  document.getElementById('composer')?.scrollIntoView({ behavior: 'smooth' });
                  setTimeout(() => document.getElementById('prompt-input')?.focus(), 400);
                }}
              >
                描述我的应用
                <ArrowRight className="ml-2 h-4 w-4" aria-hidden />
              </Button>
              <Button asChild size="lg" variant="outline" className="rounded-full border-primary-foreground/30 !bg-transparent px-7 text-primary-foreground hover:!bg-primary-foreground/10">
                <Link to="/projects">查看我的项目</Link>
              </Button>
            </div>
          </div>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
