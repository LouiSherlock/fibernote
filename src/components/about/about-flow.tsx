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

const FLOW_TABS = ["记下", "协作", "归档", "分享"] as const;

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
          <code>append_to_current_note</code>
          <em>草稿已追加 · 等你保存</em>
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
    word: "写",
    title: "打开一张白纸",
    copy: "从一句话、一条公式，或一张流程图开始。Markdown 编辑器即时预览，灵感不用等格式，格式会跟上你。",
    points: ["CodeMirror Markdown 编辑器", "KaTeX 公式与 Mermaid 图表", "Ctrl / Cmd + S 保存，未保存有提醒"],
    visual: <WriteSheet />,
    accent: "lime",
  },
  {
    word: "协",
    title: "让 AI 读懂，再动手",
    copy: "手动附加当前笔记，切到编辑模式。它先读实时草稿，再调用工具续写、改写或新建；改动写回编辑器，保存仍由你决定。",
    points: ["当前笔记默认不进入上下文", "工具在浏览器端真实执行", "生成期间锁定编辑器，避免并发改动"],
    visual: <CollaborateSheet />,
    accent: "coral",
  },
  {
    word: "藏",
    title: "把散落的想法收好",
    copy: "移进文件夹、贴上标签、置顶重点。搜索会跨文件夹找到标题与正文里的那句话，删掉的笔记也能从回收站找回来。",
    points: ["全部笔记 + 自定义文件夹", "标签胶囊与置顶", "回收站恢复与永久删除"],
    visual: <ArchiveSheet />,
    accent: "lime",
  },
  {
    word: "享",
    title: "让一页纸走出去",
    copy: "生成只读链接，设密码、有效期和自定义后缀；也可以导出 Markdown、Word 或 PDF，把想法交给别人，也留给未来的自己。",
    points: ["公开 / 密码保护 / 关闭", "6 位密码 + scrypt 哈希", "Markdown · Word · PDF 导出"],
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
        desktop: "(min-width: 1024px) and (prefers-reduced-motion: no-preference)",
        mobile: "(max-width: 1023px) and (prefers-reduced-motion: no-preference)",
      },
      (context) => {
        const { reduce, desktop, mobile } = context.conditions ?? {};
        const steps = gsap.utils.toArray<HTMLElement>(
          pinWrap.querySelectorAll(".about-flow-step"),
        );
        const fill = pinWrap.querySelector<HTMLElement>(".about-flow-fill");
        const tabs = gsap.utils.toArray<HTMLElement>(
          pinWrap.querySelectorAll(".about-flow-tab"),
        );

        pinWrap.classList.remove("is-pinned");
        const resetTargets = [...steps, ...tabs, ...(fill ? [fill] : [])];
        gsap.set(resetTargets, { clearProps: "all" });

        if (reduce || steps.length === 0) return;

        if (desktop) {
          pinWrap.classList.add("is-pinned");
          gsap.set(steps, { autoAlpha: 0, y: 56, rotate: 1.1 });
          gsap.set(steps[0], { autoAlpha: 1, y: 0, rotate: 0 });
          if (fill) gsap.set(fill, { scaleX: 0, transformOrigin: "left center" });
          gsap.set(tabs, { opacity: 0.38 });
          gsap.set(tabs[0], { opacity: 1 });

          const timeline = gsap.timeline({
            defaults: { ease: "power2.inOut" },
            scrollTrigger: {
              trigger: pinWrap,
              start: "top top",
              end: () => `+=${window.innerHeight * 3}`,
              pin: pinWrap.querySelector(".about-flow-stage"),
              scrub: 0.8,
              anticipatePin: 1,
              invalidateOnRefresh: true,
            },
          });

          // Each stage gets a long settled hold with a short crossfade between
          // stages: transitions start at 0.55 / 2.05 / 3.55 on a 5.28 timeline.
          const transitionOffsets = [0.55, 2.05, 3.55];
          steps.forEach((step, index) => {
            if (index === 0) return;
            const at = transitionOffsets[index - 1] ?? (index - 1) * 1.5 + 0.55;
            const previous = steps[index - 1];
            timeline
              .to(previous, { autoAlpha: 0, y: -46, rotate: -1, duration: 0.4 }, at)
              .to(tabs[index - 1], { opacity: 0.38, duration: 0.25 }, at)
              .to(tabs[index], { opacity: 1, duration: 0.25 }, at + 0.12);
            if (fill) {
              timeline.to(
                fill,
                { scaleX: index / (steps.length - 1), duration: 0.5 },
                at,
              );
            }
            timeline.fromTo(
              step,
              { autoAlpha: 0, y: 64, rotate: 1.1 },
              { autoAlpha: 1, y: 0, rotate: 0, duration: 0.55 },
              at + 0.28,
            );
          });
          timeline.to({}, { duration: 0.9 });

          return;
        }

        if (mobile) {
          steps.forEach((step) => {
            gsap.from(step, {
              autoAlpha: 0,
              y: 44,
              duration: 0.7,
              ease: "power3.out",
              scrollTrigger: {
                trigger: step,
                start: "top 84%",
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
      pinWrap.classList.remove("is-pinned");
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
          在云笺里，一篇笔记不必停在写完那一刻。往下滚动，看同一页纸怎样被 AI 协作、被归档整理，再被分享出去。
        </p>
      </div>

      <div className="about-flow-pin" ref={pinRef}>
        <div className="about-flow-stage">
          <div className="about-wrap about-flow-stage-inner">
            <ol className="about-flow-tabs" aria-hidden="true">
              {FLOW_TABS.map((tab, index) => (
                <li key={tab} className="about-flow-tab">
                  <span>{`0${index + 1}`}</span>
                  {tab}
                </li>
              ))}
              <li className="about-flow-rail" aria-hidden="true">
                <span className="about-flow-fill" />
              </li>
            </ol>

            <div className="about-flow-steps">
              {FLOW_STEPS.map((step, index) => (
                <article
                  key={step.word}
                  className={`about-flow-step about-flow-step--${step.accent}`}
                >
                  <div className="about-flow-copy">
                    <span className="about-flow-index">
                      <b>{`0${index + 1}`}</b> / 04
                    </span>
                    <span className="about-flow-word" aria-hidden="true">
                      {step.word}
                    </span>
                    <h3>{step.title}</h3>
                    <p>{step.copy}</p>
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
                    <span className="about-flow-back about-flow-back--lime" aria-hidden="true" />
                    <span className="about-flow-back about-flow-back--paper" aria-hidden="true" />
                    <div className="about-flow-sheet">{step.visual}</div>
                  </div>
                </article>
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
