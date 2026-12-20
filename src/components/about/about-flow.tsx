"use client";

import { useEffect, useRef } from "react";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import {
  CalendarClock,
  Check,
  FileDown,
  FolderOpen,
  Link2,
  Lock,
  Pin,
  Search,
  Sparkles,
} from "lucide-react";

function WriteSheet() {
  return (
    <div className="flow-sheet-inner">
      <div className="flow-doc-head">
        <span className="flow-doc-kicker">灵感笔记</span>
        <span className="flow-doc-save">
          <Check size={12} aria-hidden="true" />
          已保存
        </span>
      </div>
      <h4 className="flow-doc-title">复利：时间的朋友</h4>
      <p className="flow-doc-text">
        复利不是一夜暴富的公式，而是时间给耐心者的回报。
      </p>
      <div className="flow-doc-formula">
        <span>A = P(1 + r)</span>
        <sup>t</sup>
      </div>
      <div className="flow-doc-tags">
        <span># 阅读</span>
        <span># 长期主义</span>
      </div>
      <div className="flow-doc-cursor" aria-hidden="true">
        <i />
        继续写…
      </div>
    </div>
  );
}

function CollaborateSheet() {
  return (
    <div className="flow-sheet-inner">
      <div className="flow-doc-head">
        <span className="flow-doc-kicker">当前笔记 · 实时草稿</span>
        <span className="flow-doc-save flow-doc-save--warn">有未保存修改</span>
      </div>
      <h4 className="flow-doc-title">复利：时间的朋友</h4>
      <p className="flow-doc-text">
        真正难的不是理解复利，而是让它在每天的生活里发生。
      </p>
      <div className="flow-ai-added">
        <span className="flow-ai-added-label">
          <Sparkles size={13} aria-hidden="true" />
          AI 追加 · 待保存
        </span>
        <p>
          <strong>把复利变成日常系统</strong>
          每天写下一条可复用的笔记；每周回顾一次，把旧想法连成网络；每月做一次长期决定，然后少看短期波动。
        </p>
      </div>
      <div className="flow-tool-card" aria-hidden="true">
        <span className="flow-tool-check">
          <Check size={13} />
        </span>
        <span>
          <strong>已追加到当前笔记</strong>
          <em>草稿已更新 · 等你保存</em>
        </span>
      </div>
    </div>
  );
}

function ArchiveSheet() {
  return (
    <div className="flow-sheet-inner">
      <div className="flow-doc-head">
        <span className="flow-doc-kicker">知识库</span>
        <span className="flow-doc-save flow-doc-save--pin">
          <Pin size={12} aria-hidden="true" />
          已置顶
        </span>
      </div>
      <h4 className="flow-doc-title">复利：时间的朋友</h4>
      <div className="flow-archive-search">
        <Search size={15} aria-hidden="true" />
        <span>复利</span>
        <em>跨文件夹 · 命中 2 篇</em>
      </div>
      <div className="flow-archive-grid">
        <div className="flow-archive-card">
          <span className="flow-archive-icon">
            <FolderOpen size={16} aria-hidden="true" />
          </span>
          <div>
            <strong>阅读</strong>
            <em>5 篇笔记</em>
          </div>
        </div>
        <div className="flow-archive-card">
          <span className="flow-archive-icon">
            <FolderOpen size={16} aria-hidden="true" />
          </span>
          <div>
            <strong>工作</strong>
            <em>6 篇笔记</em>
          </div>
        </div>
      </div>
      <div className="flow-archive-result">
        <div>
          <strong>复利：时间的朋友</strong>
          <span>阅读 · 置顶</span>
        </div>
        <p>
          <mark>复利</mark>不是一夜暴富的公式，而是时间给耐心者的回报。
        </p>
      </div>
      <div className="flow-doc-tags">
        <span># 阅读</span>
        <span># 长期主义</span>
        <span># 笔记方法</span>
      </div>
    </div>
  );
}

function ShareSheet() {
  return (
    <div className="flow-sheet-inner">
      <div className="flow-doc-head">
        <span className="flow-doc-kicker">只读分享</span>
        <span className="flow-doc-save flow-doc-save--lock">
          <Lock size={12} aria-hidden="true" />
          密码保护
        </span>
      </div>
      <h4 className="flow-doc-title">复利：时间的朋友</h4>
      <div className="flow-share-link">
        <Link2 size={15} aria-hidden="true" />
        <code>/share/compound-interest</code>
        <span>复制</span>
      </div>
      <div className="flow-share-grid">
        <div className="flow-share-cell">
          <span>
            <Lock size={13} aria-hidden="true" />
            访问密码
          </span>
          <code>YJ7K2M</code>
        </div>
        <div className="flow-share-cell">
          <span>
            <CalendarClock size={13} aria-hidden="true" />
            有效期
          </span>
          <code>7 天后失效</code>
        </div>
      </div>
      <div className="flow-share-export">
        <span>
          <FileDown size={14} aria-hidden="true" />
          带走一份
        </span>
        <div>
          <em>Markdown</em>
          <em>Word</em>
          <em>PDF</em>
        </div>
      </div>
    </div>
  );
}

const FLOW_STEPS = [
  {
    tab: "记下",
    word: "写",
    title: "打开一张白纸",
    summary: "像打开一张纸一样开始，Markdown、公式与流程图即时呈现。",
    points: ["Markdown 即时预览", "数学公式与流程图", "随时保存，未保存会提醒"],
    visual: <WriteSheet />,
    accent: "lime",
  },
  {
    tab: "协作",
    word: "协",
    title: "让 AI 读懂，再动手",
    summary: "只在你授权时读取，AI 的回答可以直接变成笔记里的内容。",
    points: ["不附上笔记，AI 就不会读取", "每一步都真实写进笔记", "生成期间暂时锁定，避免误改"],
    visual: <CollaborateSheet />,
    accent: "coral",
  },
  {
    tab: "归档",
    word: "藏",
    title: "把散落的想法收好",
    summary: "文件夹、标签、搜索与回收站，让每一条想法都能被找回。",
    points: ["全部笔记与自定义文件夹", "标签、置顶与全文搜索", "误删可以从回收站找回"],
    visual: <ArchiveSheet />,
    accent: "lime",
  },
  {
    tab: "分享",
    word: "享",
    title: "让一页纸走出去",
    summary: "把一页笔记变成只读链接、密码页，或者一份可带走的文档。",
    points: ["公开、密码保护或关闭", "6 位访问密码，加密保存", "导出 Markdown、Word 或 PDF"],
    visual: <ShareSheet />,
    accent: "coral",
  },
] as const;

export function AboutFlow() {
  const pinRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const pinWrap = pinRef.current;
    if (!pinWrap) return;

    gsap.registerPlugin(ScrollTrigger);
    const mm = gsap.matchMedia();

    mm.add(
      {
        reduce: "(prefers-reduced-motion: reduce)",
        desktopCompact:
          "(min-width: 1024px) and (max-height: 860px) and (prefers-reduced-motion: no-preference)",
        desktopTall:
          "(min-width: 1024px) and (min-height: 861px) and (prefers-reduced-motion: no-preference)",
        mobile:
          "(max-width: 1023px) and (prefers-reduced-motion: no-preference)",
      },
      (context) => {
        const { reduce, desktopCompact, desktopTall, mobile } =
          context.conditions ?? {};
        const steps = gsap.utils.toArray<HTMLElement>(
          pinWrap.querySelectorAll(".about-flow-step"),
        );
        pinWrap.classList.remove("is-stacked");
        gsap.set(steps, { clearProps: "all" });

        if (reduce || steps.length === 0) return;

        if (desktopCompact || desktopTall) {
          pinWrap.classList.add("is-stacked");
          const scene = pinWrap.querySelector<HTMLElement>(".about-flow-scene");
          if (!scene) return;

          const styles = getComputedStyle(pinWrap);
          const cardHeight =
            parseFloat(styles.getPropertyValue("--flow-card-height")) || 500;
          const reveal =
            parseFloat(styles.getPropertyValue("--flow-reveal")) || 68;
          const gap =
            parseFloat(styles.getPropertyValue("--flow-gap")) || 28;
          const top =
            parseFloat(styles.getPropertyValue("--flow-top")) || 92;
          const cardStep = cardHeight + gap;

          gsap.set(steps, {
            y: (index) => index * cardStep,
            zIndex: (index) => index + 1,
            force3D: true,
          });

          const timeline = gsap.timeline({
            defaults: { ease: "none" },
            scrollTrigger: {
              trigger: scene,
              start: () => `top ${top}px`,
              end: () => `+=${cardStep * (steps.length - 1)}`,
              scrub: 0.6,
              invalidateOnRefresh: true,
            },
          });

          // Each scroll step parks the incoming card over the previous one,
          // leaving only its header strip exposed like a deck of sheets.
          steps.slice(1).forEach((_, index) => {
            const activeIndex = index + 1;
            const followingCards = steps.slice(activeIndex);
            timeline.to(
              followingCards,
              {
                y: (targetIndex) =>
                  activeIndex * reveal + targetIndex * cardStep,
                duration: 1,
              },
              index,
            );
          });

          return;
        }

        if (mobile) {
          steps.forEach((step) => {
            gsap.from(step, {
              autoAlpha: 0,
              y: 40,
              duration: 0.65,
              ease: "power3.out",
              scrollTrigger: {
                trigger: step,
                start: "top 88%",
                once: true,
              },
            });
          });
        }
      },
    );

    let cancelled = false;
    if (typeof document !== "undefined" && "fonts" in document) {
      document.fonts.ready.then(() => {
        if (!cancelled) ScrollTrigger.refresh();
      });
    }

    return () => {
      cancelled = true;
      mm.revert();
      pinWrap.classList.remove("is-stacked");
    };
  }, []);

  return (
    <section id="flow" className="about-flow" aria-labelledby="flow-heading">
      <div className="about-wrap about-flow-intro">
        <h2 id="flow-heading" className="about-section-title about-flow-heading" data-reveal-lines>
          <span className="about-line">
            <span className="about-line-inner">一张纸的旅程：</span>
          </span>
          <span className="about-line">
            <span className="about-line-inner">
              从草稿，到
              <span className="about-mark about-mark--lime">
                <span className="about-mark-swipe" aria-hidden="true" />
                作品
              </span>
              。
            </span>
          </span>
        </h2>
        <p className="about-section-side about-section-side--dark" data-reveal>
          从写下第一条笔记，到让 AI 协作、归档检索和只读分享，四个阶段都在同一个工作区里自然完成，不必切换工具。
        </p>
      </div>

      <div className="about-flow-pin" ref={pinRef}>
        <div className="about-wrap">
          <div className="about-flow-scene">
            <div className="about-flow-sticky">
              <div className="about-flow-steps">
                {FLOW_STEPS.map((step, index) => (
                  <article
                    key={step.word}
                    className={`about-flow-step about-flow-step--${step.accent}`}
                  >
                    <header className="about-flow-card-head">
                      <span className="about-flow-card-tab">
                        <span className="about-flow-card-num">
                          {`0${index + 1}`}
                        </span>
                        {step.tab}
                      </span>
                      <span className="about-flow-card-progress">
                        {`0${index + 1} / 04`}
                      </span>
                    </header>

                    <div className="about-flow-card-body">
                      <div className="about-flow-copy">
                        <span className="about-flow-word" aria-hidden="true">
                          {step.word}
                        </span>
                        <h3>{step.title}</h3>
                        <p className="about-flow-summary">{step.summary}</p>
                        <ul className="about-flow-points">
                          {step.points.map((point) => (
                            <li key={point}>
                              <Check size={14} aria-hidden="true" />
                              {point}
                            </li>
                          ))}
                        </ul>
                      </div>
                      <div className="about-flow-visual">
                        <span
                          className="about-flow-back about-flow-back--lime"
                          aria-hidden="true"
                        />
                        <span
                          className="about-flow-back about-flow-back--paper"
                          aria-hidden="true"
                        />
                        <div className="about-flow-sheet">{step.visual}</div>
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
