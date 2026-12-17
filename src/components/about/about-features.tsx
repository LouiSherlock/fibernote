"use client";

import { useRef, useState, type CSSProperties, type KeyboardEvent } from "react";
import { AnimatePresence, motion } from "motion/react";
import { BlockMath } from "react-katex";
import {
  ArrowRight,
  CalendarClock,
  Check,
  Code2,
  Eye,
  FileDown,
  FileText,
  FileUp,
  Folder,
  FolderOpen,
  Hash,
  Link2,
  Lock,
  Palette,
  Pin,
  Search,
  Share2,
  Sigma,
  Sparkles,
  Workflow,
} from "lucide-react";

const WRITING_TABS = [
  { id: "markdown", label: "Markdown" },
  { id: "formula", label: "数学公式" },
  { id: "diagram", label: "Mermaid 图表" },
] as const;

type WritingTabId = (typeof WRITING_TABS)[number]["id"];

const CODE_LINES: Array<Array<{ text: string; tone: string }>> = [
  [{ text: "# ", tone: "punct" }, { text: "把想法织成网络", tone: "heading" }],
  [],
  [{ text: "想法不是孤岛，把它们连起来，", tone: "plain" }],
  [{ text: "就会慢慢长成你自己的知识。", tone: "plain" }],
  [],
  [{ text: "- ", tone: "punct" }, { text: "每天记下一条可复用的笔记", tone: "plain" }],
  [{ text: "- ", tone: "punct" }, { text: "每周回顾，把旧想法连成网络", tone: "plain" }],
  [{ text: "- ", tone: "punct" }, { text: "让 AI 补齐还没写完的那一段", tone: "mint" }],
  [],
  [{ text: "$$ ", tone: "punct" }, { text: "A = P(1 + r)^t", tone: "number" }, { text: " $$", tone: "punct" }],
  [{ text: "```mermaid", tone: "punct" }],
  [{ text: "graph LR", tone: "keyword" }],
  [{ text: "  灵感 --> 笔记 --> 分享", tone: "plain" }],
  [{ text: "```", tone: "punct" }],
];

const ORGANIZE_FOLDERS = [
  { label: "全部笔记", count: 18, active: true, icon: FolderOpen },
  { label: "工作", count: 6, active: false, icon: Folder },
  { label: "阅读", count: 5, active: false, icon: Folder },
  { label: "默认笔记", count: 7, active: false, icon: Folder },
] as const;

const ORGANIZE_TAGS = ["灵感", "设计", "读书"] as const;

const THEMES = [
  {
    slug: "fibernote",
    label: "云笺",
    description: "抹茶绿与暖白，克制默认",
    modes: "浅色 / 深色",
    bg: "#f0f0e0",
    surface: "#ffffff",
    text: "#3e481d",
    soft: "#5a6b2a",
    accent: "#3e481d",
    onAccent: "#ffffff",
    radius: 18,
    serif: false,
    dark: false,
  },
  {
    slug: "parchment",
    label: "宣纸",
    description: "米黄纸面与墨线，轻微圆角",
    modes: "浅色 / 深色",
    bg: "#f5ecdb",
    surface: "#fffaef",
    text: "#2b2317",
    soft: "#6f5c43",
    accent: "#7a4f24",
    onAccent: "#ffffff",
    radius: 6,
    serif: true,
    dark: false,
  },
  {
    slug: "midnight",
    label: "夜航",
    description: "深蓝冷调，圆角矩形控件",
    modes: "浅色 / 深色",
    bg: "#edf1f8",
    surface: "#ffffff",
    text: "#172034",
    soft: "#4a5873",
    accent: "#2f5bd0",
    onAccent: "#ffffff",
    radius: 24,
    serif: false,
    dark: false,
  },
  {
    slug: "blossom",
    label: "桃夭",
    description: "柔粉与梅子色，最大圆角",
    modes: "浅色 / 深色",
    bg: "#fdf1f3",
    surface: "#fffdfd",
    text: "#3a1e27",
    soft: "#7c5360",
    accent: "#b23a60",
    onAccent: "#ffffff",
    radius: 28,
    serif: false,
    dark: false,
  },
  {
    slug: "butter",
    label: "黄油",
    description: "奶油黄与柔和控件",
    modes: "浅色 / 深色",
    bg: "#fdfbe4",
    surface: "#ffffff",
    text: "#1d1c11",
    soft: "#605c44",
    accent: "#225bff",
    onAccent: "#ffffff",
    radius: 12,
    serif: false,
    dark: false,
  },
  {
    slug: "neutral",
    label: "中性",
    description: "克制暖灰，内容优先",
    modes: "浅色 / 深色",
    bg: "#f1f1f1",
    surface: "#ffffff",
    text: "#171717",
    soft: "#5a5a5a",
    accent: "#1b1b1b",
    onAccent: "#ffffff",
    radius: 12,
    serif: false,
    dark: false,
  },
  {
    slug: "stone",
    label: "石岩",
    description: "暖石与板岩色，低调自然",
    modes: "浅色 / 深色",
    bg: "#f0f0f7",
    surface: "#ffffff",
    text: "#25252a",
    soft: "#5d5d68",
    accent: "#25252a",
    onAccent: "#ffffff",
    radius: 12,
    serif: false,
    dark: false,
  },
  {
    slug: "gothic",
    label: "哥特",
    description: "深蓝灰与展示衬线，戏剧化排版",
    modes: "仅深色",
    bg: "#101314",
    surface: "#191d20",
    text: "#e8f1f6",
    soft: "#9babb2",
    accent: "#e8f1f6",
    onAccent: "#101314",
    radius: 8,
    serif: true,
    dark: true,
  },
] as const;

function WritingTabsDemo() {
  const [activeTab, setActiveTab] = useState<WritingTabId>("markdown");
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const selectTab = (index: number) => {
    const next = WRITING_TABS[index];
    if (!next) return;
    setActiveTab(next.id);
    tabRefs.current[index]?.focus();
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    const last = WRITING_TABS.length - 1;
    if (event.key === "ArrowRight" || event.key === "ArrowDown") {
      event.preventDefault();
      selectTab(index === last ? 0 : index + 1);
    } else if (event.key === "ArrowLeft" || event.key === "ArrowUp") {
      event.preventDefault();
      selectTab(index === 0 ? last : index - 1);
    }
  };

  return (
    <div className="ft-demo">
      <div className="ft-tabs" role="tablist" aria-label="Markdown 写作台预览">
        {WRITING_TABS.map((tab, index) => {
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              ref={(node) => {
                tabRefs.current[index] = node;
              }}
              type="button"
              role="tab"
              id={`about-writing-tab-${tab.id}`}
              aria-selected={isActive}
              aria-controls="about-writing-panel"
              tabIndex={isActive ? 0 : -1}
              className={`ft-tab${isActive ? " is-active" : ""}`}
              onClick={() => setActiveTab(tab.id)}
              onKeyDown={(event) => handleKeyDown(event, index)}
            >
              {isActive ? (
                <motion.span
                  layoutId="about-writing-tab-bg"
                  className="ft-tab-bg"
                  transition={{ type: "spring", stiffness: 420, damping: 34 }}
                />
              ) : null}
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      <div
        id="about-writing-panel"
        role="tabpanel"
        aria-labelledby={`about-writing-tab-${activeTab}`}
        className="ft-panel"
      >
        <AnimatePresence mode="wait" initial={false}>
          {activeTab === "markdown" ? (
            <motion.div
              key="markdown"
              className="ft-markdown"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.22, ease: "easeOut" }}
            >
              <div className="ft-code" aria-label="Markdown 源码示意">
                <div className="ft-pane-head">
                  <span>
                    <Code2 size={13} aria-hidden="true" />
                    源码
                  </span>
                  <em>把想法织成网络.md</em>
                </div>
                <pre>
                  <code>
                    {CODE_LINES.map((line, lineIndex) => (
                      <span key={lineIndex} className="ft-code-line">
                        <i>{String(lineIndex + 1).padStart(2, "0")}</i>
                        {line.length === 0 ? (
                          <span>&nbsp;</span>
                        ) : (
                          line.map((token, tokenIndex) => (
                            <span key={tokenIndex} className={`ft-token ft-token--${token.tone}`}>
                              {token.text}
                            </span>
                          ))
                        )}
                      </span>
                    ))}
                  </code>
                </pre>
              </div>
              <div className="ft-preview" aria-label="Markdown 实时预览示意">
                <div className="ft-pane-head">
                  <span>
                    <Eye size={13} aria-hidden="true" />
                    预览
                  </span>
                  <em>已保存</em>
                </div>
                <div className="ft-preview-body">
                  <h4>把想法织成网络</h4>
                  <p>想法不是孤岛，把它们连起来，就会慢慢长成你自己的知识。</p>
                  <ul>
                    <li>每天记下一条可复用的笔记</li>
                    <li>每周回顾，把旧想法连成网络</li>
                    <li className="is-ai">
                      <Sparkles size={12} aria-hidden="true" />
                      让 AI 补齐还没写完的那一段
                    </li>
                  </ul>
                  <div className="ft-preview-formula">
                    <span>A = P(1 + r)</span>
                    <sup>t</sup>
                  </div>
                  <div className="ft-preview-tags">
                    <span># 灵感</span>
                    <span># 知识管理</span>
                  </div>
                </div>
              </div>
            </motion.div>
          ) : null}

          {activeTab === "formula" ? (
            <motion.div
              key="formula"
              className="ft-formula"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.22, ease: "easeOut" }}
            >
              <div className="ft-formula-source">
                <span>$$</span>
                {" A = P\\left(1 + \\frac{r}{n}\\right)^{nt} "}
                <span>$$</span>
              </div>
              <div className="ft-formula-render">
                <BlockMath math={"A = P\\left(1 + \\frac{r}{n}\\right)^{nt}"} />
              </div>
              <div className="ft-formula-caption">
                <Sigma size={15} aria-hidden="true" />
                块级公式由 KaTeX 实时渲染，行内公式也能直接写在正文里。
              </div>
            </motion.div>
          ) : null}

          {activeTab === "diagram" ? (
            <motion.div
              key="diagram"
              className="ft-diagram"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.22, ease: "easeOut" }}
            >
              <div className="ft-diagram-head">
                <span>
                  <Workflow size={13} aria-hidden="true" />
                  Mermaid 流程图
                </span>
                <em>graph LR</em>
              </div>
              <svg viewBox="0 0 540 248" role="img" aria-label="灵感流向笔记，再流向分享；AI 助手参与笔记整理">
                <defs>
                  <marker
                    id="ft-arrow"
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
                <g className="ft-diagram-lines">
                  <motion.path
                    d="M 136 62 H 208"
                    initial={{ pathLength: 0 }}
                    animate={{ pathLength: 1 }}
                    transition={{ duration: 0.55, delay: 0.15 }}
                    markerEnd="url(#ft-arrow)"
                  />
                  <motion.path
                    d="M 332 62 H 404"
                    initial={{ pathLength: 0 }}
                    animate={{ pathLength: 1 }}
                    transition={{ duration: 0.55, delay: 0.55 }}
                    markerEnd="url(#ft-arrow)"
                  />
                  <motion.path
                    d="M 270 112 V 166"
                    className="is-dashed"
                    initial={{ pathLength: 0 }}
                    animate={{ pathLength: 1 }}
                    transition={{ duration: 0.55, delay: 0.9 }}
                    markerEnd="url(#ft-arrow)"
                  />
                </g>
                <g>
                  <rect x="18" y="36" width="118" height="52" rx="14" />
                  <text x="77" y="68" textAnchor="middle">
                    灵感
                  </text>
                </g>
                <g>
                  <rect x="208" y="36" width="124" height="52" rx="14" />
                  <text x="270" y="68" textAnchor="middle">
                    笔记
                  </text>
                </g>
                <g>
                  <rect x="404" y="36" width="118" height="52" rx="14" />
                  <text x="463" y="68" textAnchor="middle">
                    分享
                  </text>
                </g>
                <g className="ft-diagram-ai">
                  <rect x="208" y="166" width="124" height="52" rx="14" />
                  <text x="270" y="198" textAnchor="middle">
                    AI 助手
                  </text>
                </g>
                <text x="172" y="50" className="ft-diagram-note" textAnchor="middle">
                  记录
                </text>
                <text x="368" y="50" className="ft-diagram-note" textAnchor="middle">
                  导出
                </text>
                <text x="288" y="146" className="ft-diagram-note" textAnchor="start">
                  续写 · 整理
                </text>
              </svg>
              <div className="ft-formula-caption">
                <Workflow size={15} aria-hidden="true" />
                代码块写图表，预览里自动渲染成流程图、时序图或甘特图。
              </div>
            </motion.div>
          ) : null}
        </AnimatePresence>
      </div>
    </div>
  );
}

export function AboutFeatures() {
  return (
    <section id="features" className="about-features about-paper-section" aria-labelledby="features-heading">
      <div className="about-wrap">
        <div className="about-section-head">
          <h2 id="features-heading" className="about-section-title" data-reveal-lines>
            <span className="about-line">
              <span className="about-line-inner">写作、整理、分享，</span>
            </span>
            <span className="about-line">
              <span className="about-line-inner">
                各有各的
                <span className="about-mark">
                  <span className="about-mark-swipe" aria-hidden="true" />
                  顺手
                </span>
                。
              </span>
            </span>
          </h2>
          <p className="about-section-side" data-reveal>
            从 CodeMirror 写作台到只读分享链接，常用动作都放在该在的位置。桌面三栏、移动单栏，侧边栏、笔记列表与 AI 面板的宽度都可以拖拽调整。
          </p>
        </div>

        <div className="ft-bento">
          <article className="ft-card ft-card--writing" data-reveal data-reveal-rotate="-0.6">
            <header className="ft-card-head">
              <div>
                <span className="ft-icon" aria-hidden="true">
                  <FileText size={18} />
                </span>
                <h3>Markdown 写作台</h3>
              </div>
              <p>编辑、预览、公式、图表，还有格式工具栏和快捷保存。</p>
            </header>
            <WritingTabsDemo />
            <ul className="ft-chips" aria-label="写作台特性">
              <li>Ctrl / Cmd + S 保存</li>
              <li>编辑 / 预览切换</li>
              <li>AI 可读实时草稿</li>
            </ul>
          </article>

          <article className="ft-card ft-card--organize" data-reveal data-reveal-rotate="0.6">
            <header className="ft-card-head">
              <div>
                <span className="ft-icon" aria-hidden="true">
                  <Search size={18} />
                </span>
                <h3>整理与检索</h3>
              </div>
              <p>文件夹分组、标签筛选、置顶重点；搜索会跨文件夹找到标题与正文里的那句话。</p>
            </header>
            <div className="ft-organize" aria-label="整理与搜索界面示意">
              <div className="ft-search">
                <Search size={15} aria-hidden="true" />
                <span>复利</span>
                <em>标题与正文</em>
              </div>
              <div className="ft-folders">
                {ORGANIZE_FOLDERS.map((folder) => {
                  const Icon = folder.icon;
                  return (
                    <div
                      key={folder.label}
                      className={`ft-folder${folder.active ? " is-active" : ""}`}
                    >
                      <span>
                        <Icon size={15} aria-hidden="true" />
                        {folder.label}
                      </span>
                      <em>{folder.count}</em>
                    </div>
                  );
                })}
              </div>
              <div className="ft-tags-row">
                <Hash size={14} aria-hidden="true" />
                {ORGANIZE_TAGS.map((tag) => (
                  <span key={tag} className="ft-tag">
                    {tag}
                  </span>
                ))}
              </div>
              <div className="ft-results">
                <div className="ft-result">
                  <div className="ft-result-top">
                    <strong>复利：时间的朋友</strong>
                    <span>
                      <Pin size={11} aria-hidden="true" />
                      阅读
                    </span>
                  </div>
                  <p>
                    <mark>复利</mark>不是一夜暴富的公式，而是时间给耐心者的回报。
                  </p>
                </div>
                <div className="ft-result ft-result--muted">
                  <div className="ft-result-top">
                    <strong>阅读摘录 · 复利</strong>
                    <span>阅读</span>
                  </div>
                  <p>把每次读到的好句子，放回它所属的主题里。</p>
                </div>
              </div>
            </div>
            <ul className="ft-chips" aria-label="整理与检索特性">
              <li>全部笔记</li>
              <li>标签胶囊</li>
              <li>回收站恢复</li>
            </ul>
          </article>

          <article className="ft-card ft-card--share" data-reveal data-reveal-rotate="-0.5">
            <header className="ft-card-head">
              <div>
                <span className="ft-icon ft-icon--lime" aria-hidden="true">
                  <Share2 size={18} />
                </span>
                <h3>只读分享</h3>
              </div>
              <p>公开、密码保护，或干脆关闭分享。有效期、自定义后缀和三种快捷复制，都在同一个弹窗里。</p>
            </header>
            <div className="ft-share" aria-label="分享设置界面示意">
              <div className="ft-share-top">
                <span className="ft-share-mode is-on">
                  <Lock size={13} aria-hidden="true" />
                  密码保护
                </span>
                <span className="ft-share-mode">公开链接</span>
                <span className="ft-share-mode">关闭</span>
              </div>
              <div className="ft-share-field">
                <span className="ft-share-label">
                  <Link2 size={13} aria-hidden="true" />
                  分享链接
                </span>
                <div className="ft-share-value">
                  <code>/share/spring-notes</code>
                  <span>复制链接</span>
                </div>
              </div>
              <div className="ft-share-grid">
                <div className="ft-share-field">
                  <span className="ft-share-label">
                    <Lock size={13} aria-hidden="true" />
                    访问密码
                  </span>
                  <div className="ft-share-value">
                    <code className="ft-share-password">YJ7K2M</code>
                    <span>复制密码</span>
                  </div>
                </div>
                <div className="ft-share-field">
                  <span className="ft-share-label">
                    <CalendarClock size={13} aria-hidden="true" />
                    有效期
                  </span>
                  <div className="ft-share-value">
                    <code>7 天后失效</code>
                    <span>可自定义</span>
                  </div>
                </div>
              </div>
              <div className="ft-share-foot">
                <span>
                  <Check size={13} aria-hidden="true" />
                  密码链接
                </span>
                <span>
                  <Check size={13} aria-hidden="true" />
                  明文密码
                </span>
                <span>
                  <Check size={13} aria-hidden="true" />
                  scrypt 哈希保存
                </span>
              </div>
            </div>
            <ul className="ft-chips ft-chips--dark" aria-label="分享特性">
              <li>只读页面</li>
              <li>读取与解锁限流</li>
              <li>密码链接 ?q=</li>
            </ul>
          </article>

          <article className="ft-card ft-card--export" data-reveal data-reveal-rotate="0.5">
            <header className="ft-card-head">
              <div>
                <span className="ft-icon" aria-hidden="true">
                  <FileDown size={18} />
                </span>
                <h3>导入与导出</h3>
              </div>
              <p>把旧笔记搬进来，也可以把云笺里的内容带去任何地方。</p>
            </header>
            <div className="ft-export" aria-label="导入导出格式示意">
              <div className="ft-export-col">
                <span className="ft-export-label">
                  <FileUp size={14} aria-hidden="true" />
                  导入
                </span>
                <div className="ft-format-stack">
                  {[".md", ".markdown", ".txt", ".docx"].map((format) => (
                    <span key={format} className="ft-format">
                      {format}
                    </span>
                  ))}
                </div>
                <p>批量导入，单文件 ≤ 10MB。Word 在服务端转成 Markdown。</p>
              </div>
              <div className="ft-export-flow" aria-hidden="true">
                <span className="ft-export-line" />
                <span className="ft-export-seal">笺</span>
                <span className="ft-export-line" />
              </div>
              <div className="ft-export-col">
                <span className="ft-export-label">
                  <FileDown size={14} aria-hidden="true" />
                  导出
                </span>
                <div className="ft-format-stack">
                  {["Markdown", "Word · .docx", "PDF"].map((format) => (
                    <span key={format} className="ft-format ft-format--out">
                      {format}
                    </span>
                  ))}
                </div>
                <p>公式导出为图片嵌入 Word；PDF 固定黑白输出，适合打印归档。</p>
              </div>
            </div>
            <div className="ft-export-strip">
              <span>
                <ArrowRight size={13} aria-hidden="true" />
                一键复制 Markdown
              </span>
              <span>
                <ArrowRight size={13} aria-hidden="true" />
                支持 GFM 表格
              </span>
              <span>
                <ArrowRight size={13} aria-hidden="true" />
                数学公式保留
              </span>
            </div>
          </article>
        </div>
      </div>
    </section>
  );
}

export function AboutThemes() {
  const [activeSlug, setActiveSlug] = useState<string>("fibernote");
  const activeTheme = THEMES.find((theme) => theme.slug === activeSlug) ?? THEMES[0];
  const serifStack = '"Songti SC", "STSong", "Noto Serif SC", Georgia, serif';
  const previewStyle = {
    backgroundColor: activeTheme.bg,
    color: activeTheme.text,
    borderRadius: `${activeTheme.radius}px`,
    "--tp-radius": `${Math.max(4, Math.round(activeTheme.radius * 0.58))}px`,
    "--tp-surface": activeTheme.surface,
    "--tp-soft": activeTheme.soft,
    "--tp-accent": activeTheme.accent,
    "--tp-on-accent": activeTheme.onAccent,
    "--tp-heading-font": activeTheme.serif ? serifStack : "var(--about-display)",
  } as CSSProperties;

  return (
    <section id="themes" className="about-themes" aria-labelledby="themes-heading">
      <div className="about-wrap">
        <div className="about-section-head about-section-head--themes">
          <h2 id="themes-heading" className="about-section-title" data-reveal-lines>
            <span className="about-line">
              <span className="about-line-inner">八套主题，</span>
            </span>
            <span className="about-line">
              <span className="about-line-inner">
                给笔记
                <span className="about-mark about-mark--coral">
                  <span className="about-mark-swipe" aria-hidden="true" />
                  换个性格
                </span>
                。
              </span>
            </span>
          </h2>
          <p className="about-section-side" data-reveal>
            颜色之外，圆角、字体、动效和控件形状也会一起变化。除了哥特只提供深色模式，其余七套都支持浅色、深色与跟随系统。点一下，看看同一页笔记能有多少种气质。
          </p>
        </div>

        <div className="tp-layout" data-reveal>
          <div className="tp-picker" role="group" aria-label="选择一个主题预览">
            {THEMES.map((theme) => {
              const isActive = theme.slug === activeSlug;
              return (
                <button
                  key={theme.slug}
                  type="button"
                  className={`tp-option${isActive ? " is-active" : ""}`}
                  aria-pressed={isActive}
                  onClick={() => setActiveSlug(theme.slug)}
                >
                  {isActive ? (
                    <motion.span
                      layoutId="about-theme-active"
                      className="tp-option-bg"
                      transition={{ type: "spring", stiffness: 420, damping: 34 }}
                    />
                  ) : null}
                  <span
                    className="tp-option-swatch"
                    style={{ backgroundColor: theme.bg, color: theme.text }}
                    aria-hidden="true"
                  >
                    <i style={{ backgroundColor: theme.accent }} />
                    <i style={{ backgroundColor: theme.surface }} />
                  </span>
                  <span className="tp-option-text">
                    <strong>{theme.label}</strong>
                    <em>{theme.modes}</em>
                  </span>
                  <span className="tp-option-desc">{theme.description}</span>
                </button>
              );
            })}
          </div>

          <div className="tp-stage">
            <div className="tp-stage-top">
              <span className="tp-stage-label">
                <Palette size={15} aria-hidden="true" />
                主题预览
              </span>
              <span className="tp-stage-current" aria-live="polite">
                {activeTheme.label} · {activeTheme.modes}
              </span>
            </div>
            <motion.div
              className="tp-preview"
              style={previewStyle}
              animate={{
                backgroundColor: activeTheme.bg,
                color: activeTheme.text,
                borderRadius: activeTheme.radius,
              }}
              transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
            >
              <div className="tp-preview-chrome">
                <span className="tp-preview-dots" aria-hidden="true">
                  <i />
                  <i />
                  <i />
                </span>
                <span className="tp-preview-title">云笺 · {activeTheme.label}</span>
                <span className="tp-preview-aa">Aa</span>
              </div>
              <div className="tp-preview-card">
                <span className="tp-preview-tag">灵感笔记</span>
                <h3>把想法织成网络</h3>
                <p>记录灵感，让想法有迹可循。颜色、圆角与字体一起换一种心情，内容始终是主角。</p>
                <div className="tp-preview-actions">
                  <span className="tp-preview-btn">开始书写</span>
                  <span className="tp-preview-link">AI 助手</span>
                </div>
              </div>
              <div className="tp-preview-side">
                <div className="tp-preview-row">
                  <span>云笺</span>
                  <em>默认</em>
                </div>
                <div className="tp-preview-row">
                  <span>宣纸</span>
                  <em>衬线</em>
                </div>
                <div className="tp-preview-row is-active">
                  <span>{activeTheme.label}</span>
                  <em>当前预览</em>
                </div>
              </div>
            </motion.div>
            <p className="tp-stage-foot">
              <Sparkles size={14} aria-hidden="true" />
              主题同时作用于颜色、圆角、字体、动效与控件形状；当前默认主题为「中性」。
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
