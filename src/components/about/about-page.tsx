"use client";

import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import {
  AnimatePresence,
  motion,
  useReducedMotion,
  useScroll,
  useSpring,
} from "motion/react";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { BlockMath } from "react-katex";
import {
  ArrowRight,
  ArrowUpRight,
  Asterisk,
  Check,
  CheckCircle2,
  Menu,
  NotebookPen,
  Paperclip,
  Sparkles,
  X,
} from "lucide-react";
import { AboutAiSection } from "./about-ai-section";
import { AboutFeatures, AboutThemes } from "./about-features";
import { AboutFlow } from "./about-flow";

type HeroTabId = "write" | "formula" | "diagram";

const HERO_TABS: Array<{ id: HeroTabId; label: string }> = [
  { id: "write", label: "写作" },
  { id: "formula", label: "公式" },
  { id: "diagram", label: "图表" },
];

const NAV_LINKS = [
  { href: "#features", label: "功能" },
  { href: "#ai", label: "AI 助手" },
  { href: "#flow", label: "工作流" },
  { href: "#themes", label: "主题" },
] as const;

const TICKER_ITEMS = [
  "Markdown 写作",
  "KaTeX 公式",
  "Mermaid 图表",
  "文件夹与标签",
  "全文搜索",
  "只读分享",
  "Word / PDF 导出",
  "8 套主题",
  "22 个 AI 笔记工具",
] as const;

const MANIFESTO_ITEMS = [
  {
    glyph: "写",
    title: "写下来，不打断思路",
    body: "Markdown 编辑器、格式工具栏、公式与图表预览。想到哪写到哪，格式随后跟上。",
  },
  {
    glyph: "懂",
    title: "让它懂上下文，而不是猜",
    body: "附加笔记与实时草稿之后，AI 才读取内容；询问模式只回答，编辑模式才调用工具。",
  },
  {
    glyph: "做",
    title: "把「帮你做」变成真的做完",
    body: "22 个笔记工具在权限内真实执行：新建、追加、移动、打标签、恢复，结果回传后再续写。",
  },
] as const;

function BrandMark({ light = false }: { light?: boolean }) {
  return (
    <span className={`about-brand${light ? " about-brand--light" : ""}`}>
      <span className="about-brand-icon" aria-hidden="true">
        <NotebookPen size={19} />
      </span>
      <span className="about-brand-word">云笺</span>
      <span className="about-brand-sub">FIBERNOTE</span>
    </span>
  );
}

function HeroDiagram() {
  return (
    <svg
      viewBox="0 0 400 248"
      className="about-hero-diagram"
      role="img"
      aria-label="Mermaid 示意图：灵感经过笔记与 AI 助手，最终被分享出去"
    >
      <defs>
        <marker
          id="about-hero-arrow"
          viewBox="0 0 10 10"
          refX="8"
          refY="5"
          markerWidth="7"
          markerHeight="7"
          orient="auto-start-reverse"
        >
          <path d="M 0 0 L 10 5 L 0 10 z" fill="currentColor" />
        </marker>
      </defs>
      <g className="about-hero-diagram-lines">
        <motion.path
          d="M 162 52 H 224"
          initial={{ pathLength: 0 }}
          animate={{ pathLength: 1 }}
          transition={{ duration: 0.55, delay: 0.15 }}
          markerEnd="url(#about-hero-arrow)"
        />
        <motion.path
          d="M 298 78 V 144"
          initial={{ pathLength: 0 }}
          animate={{ pathLength: 1 }}
          transition={{ duration: 0.55, delay: 0.5 }}
          markerEnd="url(#about-hero-arrow)"
        />
        <motion.path
          d="M 224 170 H 162"
          initial={{ pathLength: 0 }}
          animate={{ pathLength: 1 }}
          transition={{ duration: 0.55, delay: 0.85 }}
          markerEnd="url(#about-hero-arrow)"
        />
        <motion.path
          d="M 91 144 V 80"
          className="is-dashed"
          initial={{ pathLength: 0 }}
          animate={{ pathLength: 1 }}
          transition={{ duration: 0.55, delay: 1.15 }}
          markerEnd="url(#about-hero-arrow)"
        />
      </g>
      <g>
        <rect x="20" y="28" width="142" height="48" rx="13" />
        <text x="91" y="57" textAnchor="middle">
          灵感
        </text>
      </g>
      <g>
        <rect x="224" y="28" width="146" height="48" rx="13" />
        <text x="297" y="57" textAnchor="middle">
          笔记
        </text>
      </g>
      <g className="about-hero-diagram-ai">
        <rect x="220" y="146" width="150" height="48" rx="13" />
        <text x="295" y="175" textAnchor="middle">
          AI 助手
        </text>
      </g>
      <g>
        <rect x="20" y="146" width="142" height="48" rx="13" />
        <text x="91" y="175" textAnchor="middle">
          分享
        </text>
      </g>
      <text x="102" y="114" className="about-hero-diagram-note" textAnchor="start">
        Markdown 整理
      </text>
      <text x="308" y="116" className="about-hero-diagram-note" textAnchor="start">
        文件夹·标签
      </text>
      <text x="191" y="196" className="about-hero-diagram-note" textAnchor="middle">
        只读链接
      </text>
    </svg>
  );
}

function HeroNoteSheet() {
  const [activeTab, setActiveTab] = useState<HeroTabId>("write");
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const selectTab = (index: number) => {
    const next = HERO_TABS[index];
    if (!next) return;
    setActiveTab(next.id);
    tabRefs.current[index]?.focus();
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    const last = HERO_TABS.length - 1;
    if (event.key === "ArrowRight" || event.key === "ArrowDown") {
      event.preventDefault();
      selectTab(index === last ? 0 : index + 1);
    } else if (event.key === "ArrowLeft" || event.key === "ArrowUp") {
      event.preventDefault();
      selectTab(index === 0 ? last : index - 1);
    }
  };

  return (
    <div className="about-note-sheet">
      <div className="about-note-top">
        <span className="about-note-breadcrumb">
          <NotebookPen size={15} aria-hidden="true" />
          灵感笔记
        </span>
        <span className="about-note-saved">
          <span aria-hidden="true" />
          已保存
        </span>
      </div>

      <div className="about-note-heading">
        <p className="about-note-heading-title">把想法织成网络</p>
        <p className="about-note-heading-meta">3 分钟前 · 阅读 · 长期主义</p>
      </div>

      <div className="about-note-tabs" role="tablist" aria-label="笔记内容预览">
        {HERO_TABS.map((tab, index) => {
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              ref={(node) => {
                tabRefs.current[index] = node;
              }}
              type="button"
              role="tab"
              id={`about-hero-tab-${tab.id}`}
              aria-selected={isActive}
              aria-controls="about-hero-tab-panel"
              tabIndex={isActive ? 0 : -1}
              className={`about-note-tab${isActive ? " is-active" : ""}`}
              onClick={() => setActiveTab(tab.id)}
              onKeyDown={(event) => handleKeyDown(event, index)}
            >
              {isActive ? (
                <motion.span
                  layoutId="about-hero-tab-bg"
                  className="about-note-tab-bg"
                  transition={{ type: "spring", stiffness: 420, damping: 34 }}
                />
              ) : null}
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      <div
        id="about-hero-tab-panel"
        role="tabpanel"
        aria-labelledby={`about-hero-tab-${activeTab}`}
        className="about-note-body"
      >
        <AnimatePresence mode="wait" initial={false}>
          {activeTab === "write" ? (
            <motion.div
              key="write"
              className="about-note-prose"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.22, ease: "easeOut" }}
            >
              <h3>一、为什么写下来</h3>
              <p>
                想法在脑子里只是念头，写下来才会变成可以整理、连接和分享的东西。
              </p>
              <ul>
                <li>
                  <Check size={13} aria-hidden="true" />
                  每天记下一条可复用的笔记
                </li>
                <li>
                  <Check size={13} aria-hidden="true" />
                  每周回顾，把旧想法连成网络
                </li>
              </ul>
              <div className="about-note-ai">
                <span className="about-note-ai-label">
                  <Sparkles size={13} aria-hidden="true" />
                  AI 草稿 · 待保存
                </span>
                <p>
                  把每次读到的好句子，放回它所属的主题里；每周回顾一次，让旧想法慢慢长成网络。
                </p>
              </div>
            </motion.div>
          ) : null}

          {activeTab === "formula" ? (
            <motion.div
              key="formula"
              className="about-hero-formula"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.22, ease: "easeOut" }}
            >
              <div className="about-hero-formula-source">
                <span>$$</span>
                {" A = P\\left(1 + \\frac{r}{n}\\right)^{nt} "}
                <span>$$</span>
              </div>
              <div className="about-hero-formula-render">
                <BlockMath math={"A = P\\left(1 + \\frac{r}{n}\\right)^{nt}"} />
              </div>
              <p>复利公式 · 由 KaTeX 在预览中实时渲染</p>
            </motion.div>
          ) : null}

          {activeTab === "diagram" ? (
            <motion.div
              key="diagram"
              className="about-hero-diagram-wrap"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.22, ease: "easeOut" }}
            >
              <HeroDiagram />
              <p>Mermaid 流程图 · 灵感如何流向分享</p>
            </motion.div>
          ) : null}
        </AnimatePresence>
      </div>
    </div>
  );
}

function AboutTicker() {
  return (
    <div className="about-ticker" aria-label="云笺能力一览">
      <span className="about-sr-only">
        云笺能力一览：Markdown 写作、KaTeX 公式、Mermaid 图表、文件夹与标签、全文搜索、只读分享、Word / PDF 导出、8 套主题、22 个 AI 笔记工具。
      </span>
      <div className="about-ticker-track" aria-hidden="true">
        {[0, 1].map((group) => (
          <div key={group} className="about-ticker-group">
            {TICKER_ITEMS.map((item) => (
              <span key={`${group}-${item}`} className="about-ticker-item">
                {item}
                <Asterisk size={18} strokeWidth={2.4} aria-hidden="true" />
              </span>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

function AboutManifesto() {
  return (
    <section className="about-manifesto about-paper-section" aria-labelledby="manifesto-heading">
      <div className="about-wrap about-manifesto-grid">
        <div className="about-manifesto-lead">
          <h2 id="manifesto-heading" className="about-manifesto-title" data-reveal-lines>
            <span className="about-line">
              <span className="about-line-inner">灵感写完，</span>
            </span>
            <span className="about-line">
              <span className="about-line-inner">不该就沉底。</span>
            </span>
          </h2>
          <p data-reveal>
            云笺把写作、整理、分享和 AI 放进同一个空间，让每一页纸都有下一步。
          </p>
        </div>
        <ul className="about-manifesto-list">
          {MANIFESTO_ITEMS.map((item) => (
            <li key={item.glyph} className="about-manifesto-item" data-reveal>
              <span className="about-manifesto-glyph" aria-hidden="true">
                {item.glyph}
              </span>
              <div>
                <h3>{item.title}</h3>
                <p>{item.body}</p>
              </div>
              <Asterisk className="about-manifesto-mark" size={22} strokeWidth={2.2} aria-hidden="true" />
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

function AboutCta({ reducedMotion }: { reducedMotion: boolean }) {
  return (
    <section className="about-cta" aria-labelledby="cta-heading">
      <span className="about-cta-bgchar" aria-hidden="true">
        笺
      </span>
      <div className="about-wrap about-cta-grid">
        <div className="about-cta-main">
          <h2 id="cta-heading" className="about-cta-title" data-reveal-lines>
            <span className="about-line">
              <span className="about-line-inner">把下一个想法，</span>
            </span>
            <span className="about-line">
              <span className="about-line-inner">写进云笺。</span>
            </span>
          </h2>
          <p data-reveal>
            记录灵感，让想法有迹可循。登录后即可进入你的个人工作区，笔记、AI 会话与附件都按账号保存。
          </p>
          <div className="about-cta-actions" data-reveal>
            <motion.a
              href="/login"
              className="about-btn about-btn--ink"
              whileHover={reducedMotion ? undefined : { y: -3 }}
              whileTap={reducedMotion ? undefined : { scale: 0.97 }}
              transition={{ type: "spring", stiffness: 460, damping: 26 }}
            >
              开始书写
              <ArrowRight size={18} aria-hidden="true" />
            </motion.a>
            <a href="#top" className="about-btn about-btn--outline">
              回到顶部
              <ArrowUpRight size={18} aria-hidden="true" />
            </a>
          </div>
          <p className="about-cta-note" data-reveal>
            使用邮箱注册 · 登录后进入你的个人工作区
          </p>
        </div>
        <aside className="about-cta-card" data-reveal data-reveal-rotate="2">
          <span className="about-cta-card-stamp">云笺 · FIBERNOTE</span>
          <p className="about-cta-quote">
            记录灵感，
            <br />
            让想法有迹可循。
          </p>
          <ul>
            <li>
              <Check size={15} aria-hidden="true" />
              22 个 AI 笔记工具
            </li>
            <li>
              <Check size={15} aria-hidden="true" />
              8 套主题 · 浅色 / 深色
            </li>
            <li>
              <Check size={15} aria-hidden="true" />
              Markdown · Word · PDF
            </li>
          </ul>
          <span className="about-cta-card-mark" aria-hidden="true">
            <NotebookPen size={26} />
          </span>
        </aside>
      </div>
    </section>
  );
}

function AboutFooter() {
  return (
    <footer className="about-footer">
      <div className="about-wrap about-footer-grid">
        <div className="about-footer-brand">
          <BrandMark light />
          <p>记录灵感，让想法有迹可循。</p>
          <span>云端 Markdown 笔记空间，也是会动手的 AI 助手。</span>
        </div>
        <nav className="about-footer-nav" aria-label="页脚导航">
          <div>
            <h3>了解云笺</h3>
            <a href="#features">核心功能</a>
            <a href="#ai">AI 助手</a>
            <a href="#flow">一张纸的旅程</a>
            <a href="#themes">主题</a>
          </div>
          <div>
            <h3>开始使用</h3>
            <a href="/login">登录 / 注册</a>
            <a href="/notes">打开工作区</a>
            <a href="#top">回到顶部</a>
          </div>
        </nav>
      </div>
      <div className="about-wrap about-footer-bottom">
        <span>© 2026 云笺 Fibernote</span>
        <span>关于云笺 · About</span>
      </div>
    </footer>
  );
}

export function AboutPage() {
  const rootRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const tiltRef = useRef<HTMLDivElement>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const reducedMotion = useReducedMotion() ?? false;
  const { scrollYProgress } = useScroll();
  const progress = useSpring(scrollYProgress, {
    stiffness: 140,
    damping: 28,
    restDelta: 0.001,
  });

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;

    const prefersReduced =
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    gsap.registerPlugin(ScrollTrigger);

    const ctx = gsap.context(() => {
      let cleanupTilt: (() => void) | undefined;

      if (!prefersReduced) {
        // One authored opening sequence for the hero: the headline rises as
        // the marker swipes in, then the working note sheet settles onto the page.
        const intro = gsap.timeline({
          defaults: { ease: "power3.out" },
        });
        intro
          .from(".about-hero-line-inner", {
            yPercent: 114,
            rotate: 2,
            duration: 1,
            stagger: 0.1,
            ease: "power4.out",
          })
          .from(
            ".about-hero-swipe",
            {
              scaleX: 0,
              duration: 0.55,
              ease: "power2.inOut",
              transformOrigin: "left center",
            },
            0.56,
          )
          .from(
            [".about-hero-copy", ".about-hero-actions", ".about-hero-facts"],
            {
              y: 18,
              autoAlpha: 0,
              duration: 0.72,
              stagger: 0.09,
            },
            0.45,
          )
          .from(
            ".about-sheet-float",
            {
              y: 72,
              autoAlpha: 0,
              scale: 0.94,
              rotate: 3.5,
              duration: 1.05,
              ease: "power3.out",
            },
            0.2,
          )
          .from(
            ".about-hero-chip",
            {
              y: 16,
              autoAlpha: 0,
              scale: 0.9,
              duration: 0.55,
              stagger: 0.08,
              ease: "power3.out",
            },
            0.9,
          );

        const stage = stageRef.current;
        const tilt = tiltRef.current;
        if (
          stage &&
          tilt &&
          window.matchMedia("(pointer: fine)").matches
        ) {
          const rotateX = gsap.quickTo(tilt, "rotationX", {
            duration: 0.65,
            ease: "power3.out",
          });
          const rotateY = gsap.quickTo(tilt, "rotationY", {
            duration: 0.65,
            ease: "power3.out",
          });

          const handleMove = (event: PointerEvent) => {
            const rect = stage.getBoundingClientRect();
            const px = (event.clientX - rect.left) / rect.width - 0.5;
            const py = (event.clientY - rect.top) / rect.height - 0.5;
            rotateY(px * 13);
            rotateX(py * -11);
          };
          const handleLeave = () => {
            rotateX(0);
            rotateY(0);
          };

          stage.addEventListener("pointermove", handleMove);
          stage.addEventListener("pointerleave", handleLeave);
          cleanupTilt = () => {
            stage.removeEventListener("pointermove", handleMove);
            stage.removeEventListener("pointerleave", handleLeave);
          };
        }

        // Quiet scroll-paced drift on the two oversized ghost characters.
        gsap.to(".about-hero-bgchar", {
          yPercent: 16,
          ease: "none",
          scrollTrigger: {
            trigger: ".about-hero",
            start: "top top",
            end: "bottom top",
            scrub: true,
          },
        });
        gsap.to(".about-cta-bgchar", {
          yPercent: -12,
          rotate: 4,
          ease: "none",
          scrollTrigger: {
            trigger: ".about-cta",
            start: "top bottom",
            end: "bottom top",
            scrub: true,
          },
        });
      }

      // Section headings reveal line by line; cards and panels arrive once.
      gsap.utils.toArray<HTMLElement>("[data-reveal-lines]").forEach((heading) => {
        if (prefersReduced) return;
        const lines = heading.querySelectorAll<HTMLElement>(".about-line-inner");
        if (lines.length === 0) return;
        const swipes = heading.querySelectorAll<HTMLElement>(".about-mark-swipe");
        const headingTimeline = gsap.timeline({
          scrollTrigger: {
            trigger: heading,
            start: "top 84%",
            once: true,
          },
        });
        headingTimeline.from(lines, {
          yPercent: 112,
          rotate: 1.2,
          duration: 0.9,
          stagger: 0.08,
          ease: "power3.out",
        });
        if (swipes.length > 0) {
          headingTimeline.from(
            swipes,
            {
              scaleX: 0,
              duration: 0.5,
              stagger: 0.08,
              ease: "power2.inOut",
              transformOrigin: "left center",
            },
            0.3,
          );
        }
      });

      gsap.utils.toArray<HTMLElement>("[data-reveal]").forEach((element) => {
        if (prefersReduced) return;
        const rotate = Number(element.dataset.revealRotate ?? 0);
        gsap.from(element, {
          y: 34,
          autoAlpha: 0,
          rotate: Number.isFinite(rotate) ? rotate : 0,
          duration: 0.8,
          ease: "power3.out",
          scrollTrigger: {
            trigger: element,
            start: "top 88%",
            once: true,
          },
        });
      });

      return cleanupTilt;
    }, root);

    // Pause the ticker when it leaves the viewport.
    const ticker = root.querySelector<HTMLElement>(".about-ticker");
    const observer =
      ticker && "IntersectionObserver" in window
        ? new IntersectionObserver(
            (entries) => {
              ticker.classList.toggle("is-paused", !entries[0]?.isIntersecting);
            },
            { threshold: 0.05 },
          )
        : null;
    if (ticker && observer) observer.observe(ticker);

    return () => {
      observer?.disconnect();
      ctx.revert();
    };
  }, []);

  useEffect(() => {
    if (!menuOpen) return;
    const handleKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key === "Escape") setMenuOpen(false);
    };
    const handleResize = () => {
      if (window.innerWidth > 900) setMenuOpen(false);
    };
    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("resize", handleResize);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("resize", handleResize);
    };
  }, [menuOpen]);

  return (
    <div id="top" className="about-root" ref={rootRef}>
      <motion.div
        className="about-progress"
        style={{ scaleX: progress }}
        aria-hidden="true"
      />

      <header className="about-header">
        <div className="about-wrap about-header-inner">
          <a href="#top" className="about-brand-link" aria-label="云笺 Fibernote，回到页面顶部">
            <BrandMark />
          </a>

          <nav className="about-nav" aria-label="关于页导航">
            {NAV_LINKS.map((link) => (
              <a key={link.href} href={link.href} className="about-nav-link">
                {link.label}
              </a>
            ))}
          </nav>

          <div className="about-header-actions">
            <a href="/login" className="about-nav-cta">
              开始书写
              <ArrowUpRight size={16} aria-hidden="true" />
            </a>
            <button
              type="button"
              className="about-menu-btn"
              aria-label={menuOpen ? "关闭菜单" : "打开菜单"}
              aria-expanded={menuOpen}
              aria-controls="about-mobile-menu"
              onClick={() => setMenuOpen((value) => !value)}
            >
              {menuOpen ? <X size={20} /> : <Menu size={20} />}
            </button>
          </div>
        </div>

        <AnimatePresence>
          {menuOpen ? (
            <motion.div
              id="about-mobile-menu"
              className="about-mobile-menu"
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: "auto", opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={{ duration: 0.26, ease: [0.22, 1, 0.36, 1] }}
            >
              <nav className="about-wrap about-mobile-nav" aria-label="移动端页面导航">
                {NAV_LINKS.map((link) => (
                  <a
                    key={link.href}
                    href={link.href}
                    onClick={() => setMenuOpen(false)}
                  >
                    {link.label}
                    <ArrowUpRight size={16} aria-hidden="true" />
                  </a>
                ))}
                <a href="/login" className="about-mobile-cta" onClick={() => setMenuOpen(false)}>
                  开始书写
                  <ArrowRight size={16} aria-hidden="true" />
                </a>
              </nav>
            </motion.div>
          ) : null}
        </AnimatePresence>
      </header>

      <main>
        <section className="about-hero" aria-labelledby="about-hero-title">
          <span className="about-hero-bgchar" aria-hidden="true">
            笺
          </span>
          <span className="about-crossmark about-crossmark--tl" aria-hidden="true" />
          <span className="about-crossmark about-crossmark--br" aria-hidden="true" />

          <div className="about-wrap about-hero-inner">
            <div className="about-hero-copy-col">
              <h1 id="about-hero-title" className="about-hero-title">
                <span className="about-hero-line">
                  <span className="about-hero-line-inner">把灵感，</span>
                </span>
                <span className="about-hero-line">
                  <span className="about-hero-line-inner">写成</span>
                </span>
                <span className="about-hero-line">
                  <span className="about-hero-line-inner">
                    <span className="about-mark">
                      <svg
                        className="about-hero-swipe"
                        viewBox="0 0 520 64"
                        preserveAspectRatio="none"
                        aria-hidden="true"
                      >
                        <path d="M 8 45 C 96 30, 214 54, 318 38 S 470 36, 512 24 L 508 50 C 418 62, 294 52, 190 58 S 62 52, 12 56 Z" />
                      </svg>
                      <span className="about-mark-text">会发生的事</span>
                    </span>
                    <span className="about-hero-dot">。</span>
                  </span>
                </span>
              </h1>

              <p className="about-hero-copy">
                云笺是一个会和你一起写的云端 Markdown 笔记空间。随手记录、清晰整理、安全分享，再让 AI 读懂上下文，直接帮你把下一步写完。
              </p>

              <div className="about-hero-actions">
                <motion.a
                  href="/login"
                  className="about-btn about-btn--ink"
                  whileHover={reducedMotion ? undefined : { y: -3 }}
                  whileTap={reducedMotion ? undefined : { scale: 0.97 }}
                  transition={{ type: "spring", stiffness: 460, damping: 26 }}
                >
                  开始书写
                  <ArrowRight size={18} aria-hidden="true" />
                </motion.a>
                <motion.a
                  href="#ai"
                  className="about-btn about-btn--paper"
                  whileHover={reducedMotion ? undefined : { y: -3 }}
                  whileTap={reducedMotion ? undefined : { scale: 0.97 }}
                  transition={{ type: "spring", stiffness: 460, damping: 26 }}
                >
                  <span className="about-btn-spark" aria-hidden="true">
                    <Sparkles size={16} />
                  </span>
                  看看 AI 能做什么
                </motion.a>
              </div>

              <ul className="about-hero-facts" aria-label="产品要点">
                <li>22 个 AI 笔记工具</li>
                <li>8 套主题</li>
                <li>Markdown · 公式 · 图表</li>
              </ul>
            </div>

            <div className="about-hero-stage" ref={stageRef}>
              <div className="about-sheet-float">
                <div className="about-sheet-tilt" ref={tiltRef}>
                  <span className="about-sheet-back about-sheet-back--forest" aria-hidden="true" />
                  <span className="about-sheet-back about-sheet-back--lime" aria-hidden="true" />
                  <HeroNoteSheet />
                </div>

                <div className="about-hero-chip about-hero-chip--mode">
                  <span className="about-hero-chip-dot" aria-hidden="true" />
                  编辑模式
                </div>

                <div className="about-hero-chip about-hero-chip--tool">
                  <span className="about-hero-chip-check" aria-hidden="true">
                    <CheckCircle2 size={16} />
                  </span>
                  <span>
                    <code>append_to_current_note</code>
                    <em>草稿已追加 · 待保存</em>
                  </span>
                </div>

                <div className="about-hero-chip about-hero-chip--attach">
                  <span className="about-hero-chip-paper" aria-hidden="true">
                    <Paperclip size={16} />
                  </span>
                  <span>
                    <strong>已附加当前笔记</strong>
                    <em>AI 可读实时草稿</em>
                  </span>
                </div>

                <div className="about-hero-sticker" aria-hidden="true">
                  <svg viewBox="0 0 120 120">
                    <defs>
                      <path
                        id="about-sticker-path"
                        d="M 60,60 m -41,0 a 41,41 0 1,1 82,0 a 41,41 0 1,1 -82,0"
                      />
                    </defs>
                    <text>
                      <textPath
                        href="#about-sticker-path"
                        textLength="250"
                        lengthAdjust="spacing"
                      >
                        AI 助手 · 22 个笔记工具 · 真实执行 ·
                      </textPath>
                    </text>
                  </svg>
                  <Sparkles size={22} />
                </div>
              </div>
            </div>
          </div>

          <AboutTicker />
        </section>

        <AboutManifesto />
        <AboutAiSection />
        <AboutFeatures />
        <AboutThemes />
        <AboutFlow />
        <AboutCta reducedMotion={reducedMotion} />
      </main>

      <AboutFooter />
    </div>
  );
}
