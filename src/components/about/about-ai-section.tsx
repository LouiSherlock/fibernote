"use client";

import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import {
  AnimatePresence,
  motion,
  useInView,
  useReducedMotion,
} from "motion/react";
import {
  Check,
  CheckCircle2,
  FileText,
  History,
  Image as ImageIcon,
  Layers,
  LoaderCircle,
  Paperclip,
  PenLine,
  RotateCcw,
  Search,
  Send,
  ShieldCheck,
  Sparkles,
  ToggleLeft,
} from "lucide-react";

type EditorTone = "plain" | "added" | "hit" | "muted";

interface EditorLine {
  text: string;
  meta?: string;
  tone?: EditorTone;
}

interface AiScenario {
  id: string;
  tab: string;
  hint: string;
  icon: "pen" | "layers" | "search" | "image";
  mode: "edit" | "ask";
  attached: string[];
  prompt: string;
  image?: boolean;
  steps: { tool: string; label: string; detail: string }[];
  answer: string;
  resultLabel: string;
  editor: {
    beforeLabel: string;
    afterLabel: string;
    beforeTitle: string;
    beforeLines: EditorLine[];
    afterTitle: string;
    afterBadge: string;
    afterTone?: "ok" | "warn";
    afterLines: EditorLine[];
  };
}

const SCENARIOS: AiScenario[] = [
  {
    id: "continue",
    tab: "续写这篇笔记",
    hint: "读草稿 → 追加一小节",
    icon: "pen",
    mode: "edit",
    attached: ["复利：时间的朋友"],
    prompt: "把「复利」这段续写成一个可执行的小节，直接追加到当前笔记。",
    steps: [
      {
        tool: "read_note",
        label: "读取当前笔记",
        detail: "实时草稿 · 1,248 字符",
      },
      {
        tool: "append_to_current_note",
        label: "追加到当前草稿",
        detail: "写入 1 个小节 · 不自动保存",
      },
    ],
    answer:
      "已把「把复利变成日常系统」追加到当前笔记末尾。改动只写进了编辑器草稿，还没有保存——确认无误后按 Ctrl / Cmd + S。",
    resultLabel: "草稿已追加，等待你保存",
    editor: {
      beforeLabel: "当前笔记",
      afterLabel: "当前笔记",
      beforeTitle: "复利：时间的朋友",
      beforeLines: [
        { text: "复利不是一夜暴富的公式，而是时间给耐心者的回报。" },
        { text: "真正难的不是理解复利，而是让它在每天的生活里发生。" },
      ],
      afterTitle: "复利：时间的朋友",
      afterBadge: "草稿 · 有未保存修改",
      afterTone: "warn",
      afterLines: [
        { text: "复利不是一夜暴富的公式，而是时间给耐心者的回报。" },
        { text: "真正难的不是理解复利，而是让它在每天的生活里发生。" },
        {
          text: "把复利变成日常系统\n每天写下一条可复用的笔记；\n每周回顾一次，把旧想法连成网络；\n每月做一次长期决定，然后少看短期波动。",
          meta: "AI 追加 · 待保存",
          tone: "added",
        },
      ],
    },
  },
  {
    id: "create",
    tab: "整理成新笔记",
    hint: "搜索 → 批量读 → 新建",
    icon: "layers",
    mode: "edit",
    attached: [],
    prompt: "把这周的会议记录整理成一篇行动清单，放进「工作」。",
    steps: [
      {
        tool: "search_notes",
        label: "搜索会议记录",
        detail: "找到 3 篇相关笔记",
      },
      {
        tool: "read_notes",
        label: "批量读取正文",
        detail: "3 篇 · 共 4,820 字符",
      },
      {
        tool: "create_note",
        label: "新建并保存笔记",
        detail: "《本周行动清单》→ 工作",
      },
    ],
    answer:
      "整理好了：已新建并保存《本周行动清单》到「工作」文件夹，按负责人和截止时间列出了 6 项待办，原始会议记录没有被改动。",
    resultLabel: "已新建 1 篇笔记并保存",
    editor: {
      beforeLabel: "笔记列表",
      afterLabel: "新建笔记",
      beforeTitle: "本周会议记录",
      beforeLines: [
        { text: "周一 · 上线节奏与验收清单", tone: "muted" },
        { text: "周三 · 设计走查与待办分工", tone: "muted" },
        { text: "周五 · 复盘与下周目标", tone: "muted" },
      ],
      afterTitle: "本周行动清单",
      afterBadge: "已保存 · 工作",
      afterTone: "ok",
      afterLines: [
        {
          text: "周一前 · 林 · 完成上线验收清单并同步到项目笔记",
          meta: "待办 1",
          tone: "added",
        },
        {
          text: "周三前 · 周 · 完成移动端字号与对比度走查",
          meta: "待办 2",
          tone: "added",
        },
        {
          text: "周五前 · 全员 · 各自整理一条可复用的复盘结论",
          meta: "待办 3",
          tone: "added",
        },
      ],
    },
  },
  {
    id: "search",
    tab: "找回旧灵感",
    hint: "全库搜索 → 读正文",
    icon: "search",
    mode: "edit",
    attached: [],
    prompt: "之前记过的「心流」触发条件在哪几篇笔记里？帮我找出来。",
    steps: [
      {
        tool: "search_notes",
        label: "全库搜索「心流」",
        detail: "命中 3 篇笔记",
      },
      {
        tool: "read_note",
        label: "读取最相关的一篇",
        detail: "《深度工作手记》",
      },
    ],
    answer:
      "我读了《深度工作手记》，里面把心流触发条件归成三点：清晰的目标、即时反馈、难度略高于当前能力。另外两篇是《阅读摘录 · 心流》和《周五复盘》。",
    resultLabel: "找到 3 篇相关笔记",
    editor: {
      beforeLabel: "当前笔记",
      afterLabel: "搜索结果",
      beforeTitle: "晨间随笔",
      beforeLines: [
        { text: "今天先把最难的那件事写下来，再打开消息通知。", tone: "muted" },
        { text: "如果一上午只能完成一件事，它应该是什么？", tone: "muted" },
      ],
      afterTitle: "「心流」命中 3 篇",
      afterBadge: "跨文件夹搜索",
      afterTone: "ok",
      afterLines: [
        {
          meta: "阅读 · 置顶",
          text: "《深度工作手记》— 心流的三个触发条件：清晰目标、即时反馈、略高于能力的挑战。",
          tone: "hit",
        },
        {
          meta: "阅读",
          text: "《阅读摘录 · 心流》— 摘录了契克森米哈赖关于注意力带宽的三段话。",
          tone: "hit",
        },
        {
          meta: "默认笔记",
          text: "《周五复盘》— 记录了一次连续两小时不被打断的写作体验。",
          tone: "hit",
        },
      ],
    },
  },
  {
    id: "vision",
    tab: "读懂一张图",
    hint: "视觉理解 → 新建大纲",
    icon: "image",
    mode: "edit",
    attached: [],
    prompt: "把这张白板照片整理成大纲，存成一篇新笔记。",
    image: true,
    steps: [
      {
        tool: "create_note",
        label: "整理白板并新建笔记",
        detail: "识别 4 个主题 · 保存为《产品白板复盘》",
      },
    ],
    answer:
      "白板照片已整理成 4 个主题、13 个要点，并保存为《产品白板复盘》。图片附件支持 PNG / JPEG / WebP，需要选择支持视觉的模型。",
    resultLabel: "已新建《产品白板复盘》",
    editor: {
      beforeLabel: "空白页",
      afterLabel: "新建笔记",
      beforeTitle: "还没有附加笔记",
      beforeLines: [
        { text: "这张图片会随消息一起交给视觉模型。", tone: "muted" },
        { text: "AI 可以直接从图片里提取信息并新建笔记。", tone: "muted" },
      ],
      afterTitle: "产品白板复盘",
      afterBadge: "已保存 · 默认笔记",
      afterTone: "ok",
      afterLines: [
        {
          text: "一、目标用户：需要长期积累个人知识、又不想被格式打断的人。",
          meta: "主题 1 / 4",
          tone: "added",
        },
        {
          text: "二、核心场景：随手记 → AI 协作 → 文件夹归档 → 只读分享。",
          meta: "主题 2 / 4",
          tone: "added",
        },
        {
          text: "三、体验原则：内容优先、操作可预期、AI 由用户控制。\n四、下一步：把白板上的 6 条待验证假设分别建一篇笔记。",
          meta: "主题 3–4 / 4",
          tone: "added",
        },
      ],
    },
  },
];

const SCENARIO_ICONS = {
  pen: PenLine,
  layers: Layers,
  search: Search,
  image: ImageIcon,
} as const;

const TOOL_GROUPS = [
  {
    label: "读",
    caption: "把上下文找出来",
    tools: ["read_note", "read_notes", "search_notes", "list_notes"],
  },
  {
    label: "写",
    caption: "把内容落到笔记里",
    tools: ["create_note", "append_to_current_note", "replace_current_note"],
  },
  {
    label: "理",
    caption: "整理、移动与恢复",
    tools: ["move_note", "add_tags", "set_note_pinned", "restore_note", "open_note"],
  },
] as const;

const AI_PILLARS = [
  {
    icon: Paperclip,
    title: "你决定它看到什么",
    body: "当前笔记不会自动进入上下文。手动附加后，AI 通过 read_note 读取实时草稿，还能再选最多 8 篇其它笔记作为参考资料。",
  },
  {
    icon: ToggleLeft,
    title: "询问 / 编辑，边界清楚",
    body: "询问模式只回答、不修改；编辑模式才按权限调用工具。只读笔记不暴露写工具，生成与执行期间编辑器会锁定。",
  },
  {
    icon: History,
    title: "对话和附件都会留下",
    body: "会话独立于笔记并按账号保存，可随时切回历史。支持 Markdown / TXT / Word 文档，以及 PNG / JPEG / WebP 图片附件。",
  },
] as const;

interface PlaybackState {
  key: string;
  visibleSteps: number;
  answer: string;
  resultShown: boolean;
}

function useScenarioPlayback(
  scenario: AiScenario,
  runToken: number,
  shouldPlay: boolean,
  reducedMotion: boolean,
) {
  const playKey = `${scenario.id}:${runToken}:${shouldPlay ? "play" : "wait"}:${
    reducedMotion ? "reduce" : "full"
  }`;
  // The server-rendered/no-JS view starts from the completed turn so it already
  // shows the real tool result. Once hydrated, the keyed reset below rewinds it
  // for the playback when the workbench enters the viewport.
  const [state, setState] = useState<PlaybackState>(() => ({
    key: playKey,
    visibleSteps: scenario.steps.length,
    answer: scenario.answer,
    resultShown: true,
  }));

  if (state.key !== playKey) {
    setState({
      key: playKey,
      visibleSteps: reducedMotion ? scenario.steps.length : 0,
      answer: reducedMotion ? scenario.answer : "",
      resultShown: reducedMotion,
    });
  }

  useEffect(() => {
    if (reducedMotion || !shouldPlay) return;

    const timers: ReturnType<typeof setTimeout>[] = [];
    let interval: ReturnType<typeof setInterval> | undefined;
    const stepDelay = 760;

    scenario.steps.forEach((_, index) => {
      timers.push(
        setTimeout(() => {
          setState((previous) => ({
            ...previous,
            visibleSteps: Math.max(previous.visibleSteps, index + 1),
          }));
        }, 360 + index * stepDelay),
      );
    });

    const answerStart = 360 + scenario.steps.length * stepDelay + 140;

    timers.push(
      setTimeout(() => {
        setState((previous) => ({ ...previous, resultShown: true }));
        let cursor = 0;
        const chunk = Math.max(1, Math.ceil(scenario.answer.length / 60));
        interval = setInterval(() => {
          cursor += chunk;
          setState((previous) => ({
            ...previous,
            answer: scenario.answer.slice(
              0,
              Math.min(cursor, scenario.answer.length),
            ),
          }));
          if (cursor >= scenario.answer.length && interval) {
            clearInterval(interval);
          }
        }, 22);
      }, answerStart),
    );

    return () => {
      timers.forEach(clearTimeout);
      if (interval) clearInterval(interval);
    };
  }, [playKey, reducedMotion, scenario, shouldPlay]);

  const isTyping =
    state.answer.length > 0 && state.answer.length < scenario.answer.length;

  return {
    visibleSteps: state.visibleSteps,
    answer: state.answer,
    resultShown: state.resultShown,
    isTyping,
  };
}

function ImageAttachmentMock() {
  return (
    <div className="about-ai-image" aria-label="示意图片：一张贴满便签的白板">
      <svg viewBox="0 0 180 104" role="img" aria-hidden="true">
        <rect x="0" y="0" width="180" height="104" rx="10" fill="#ede8da" />
        <rect x="10" y="10" width="160" height="84" rx="6" fill="#fbf8ee" stroke="#172117" strokeOpacity=".24" />
        <rect x="22" y="22" width="38" height="30" rx="3" fill="#d7f36a" transform="rotate(-3 41 37)" />
        <rect x="68" y="20" width="38" height="30" rx="3" fill="#ffd6c9" transform="rotate(2 87 35)" />
        <rect x="114" y="23" width="42" height="30" rx="3" fill="#cfe3c5" transform="rotate(-1 135 38)" />
        <path d="M60 38h8M106 36h8" stroke="#172117" strokeWidth="2" strokeLinecap="round" />
        <rect x="26" y="28" width="24" height="3" rx="1.5" fill="#172117" opacity=".55" />
        <rect x="26" y="36" width="17" height="3" rx="1.5" fill="#172117" opacity=".3" />
        <rect x="72" y="27" width="24" height="3" rx="1.5" fill="#172117" opacity=".55" />
        <rect x="72" y="35" width="18" height="3" rx="1.5" fill="#172117" opacity=".3" />
        <rect x="118" y="30" width="28" height="3" rx="1.5" fill="#172117" opacity=".55" />
        <rect x="118" y="38" width="20" height="3" rx="1.5" fill="#172117" opacity=".3" />
        <path d="M30 62h120M30 72h82M30 82h98" stroke="#172117" strokeOpacity=".22" strokeWidth="3" strokeLinecap="round" />
      </svg>
      <span className="about-ai-image-name">
        <ImageIcon size={13} aria-hidden="true" />
        白板照片.png
      </span>
    </div>
  );
}

export function AboutAiSection() {
  const [activeId, setActiveId] = useState(SCENARIOS[0].id);
  const [runToken, setRunToken] = useState(0);
  const workbenchRef = useRef<HTMLDivElement>(null);
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const reducedMotion = useReducedMotion() ?? false;
  const inView = useInView(workbenchRef, { once: true, amount: 0.18 });

  const scenario =
    SCENARIOS.find((item) => item.id === activeId) ?? SCENARIOS[0];
  const { visibleSteps, answer, resultShown, isTyping } = useScenarioPlayback(
    scenario,
    runToken,
    inView,
    reducedMotion,
  );

  const selectScenario = (index: number) => {
    const next = SCENARIOS[index];
    if (!next) return;
    setActiveId(next.id);
    tabRefs.current[index]?.focus();
  };

  const handleTabKeyDown = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    const last = SCENARIOS.length - 1;
    if (event.key === "ArrowRight" || event.key === "ArrowDown") {
      event.preventDefault();
      selectScenario(index === last ? 0 : index + 1);
    } else if (event.key === "ArrowLeft" || event.key === "ArrowUp") {
      event.preventDefault();
      selectScenario(index === 0 ? last : index - 1);
    } else if (event.key === "Home") {
      event.preventDefault();
      selectScenario(0);
    } else if (event.key === "End") {
      event.preventDefault();
      selectScenario(last);
    }
  };

  const beforeResult = !resultShown;
  const editorTitle = beforeResult ? scenario.editor.beforeTitle : scenario.editor.afterTitle;
  const editorLines = beforeResult ? scenario.editor.beforeLines : scenario.editor.afterLines;
  const editorLabel = beforeResult ? scenario.editor.beforeLabel : scenario.editor.afterLabel;
  const ScenarioIcon = SCENARIO_ICONS[scenario.icon];

  return (
    <section id="ai" className="about-ai" aria-labelledby="ai-heading">
      <div className="about-ai-glow" aria-hidden="true" />
      <div className="about-wrap">
        <div className="about-ai-head">
          <h2 id="ai-heading" className="about-ai-title" data-reveal-lines>
            <span className="about-line">
              <span className="about-line-inner">不止会回答，</span>
            </span>
            <span className="about-line">
              <span className="about-line-inner">
                还会
                <span className="about-mark about-mark--lime">
                  <span className="about-mark-swipe" aria-hidden="true" />
                  真的动手
                </span>
                。
              </span>
            </span>
          </h2>
          <div className="about-ai-head-side" data-reveal>
            <p>
              云笺的 AI 助手住在独立的对话面板里。你决定它看到哪几篇笔记，再选择「询问」或「编辑」。在编辑模式下，它会调用真实工具——读草稿、建笔记、打标签、移文件夹——再把结果回传，继续把话说完。
            </p>
            <ul className="about-ai-facts" aria-label="AI 助手关键能力">
              <li>22 个笔记工具</li>
              <li>询问 / 编辑双模式</li>
              <li>流式回复</li>
            </ul>
          </div>
        </div>

        <div className="about-ai-workbench" ref={workbenchRef} data-reveal>
          <div className="about-ai-chrome">
            <div className="about-ai-chrome-left">
              <span className="about-ai-badge" aria-hidden="true">
                <Sparkles size={15} />
              </span>
              <span className="about-ai-chrome-title">AI 助手</span>
              <span className={`about-ai-chip about-ai-chip--${scenario.mode}`}>
                {scenario.mode === "edit" ? "编辑模式" : "询问模式"}
              </span>
              <span className="about-ai-chip about-ai-chip--quiet">
                {scenario.attached.length > 0
                  ? `已附加 ${scenario.attached.length} 篇笔记`
                  : "未附加笔记"}
              </span>
            </div>
            <button
              type="button"
              className="about-ai-replay"
              onClick={() => setRunToken((value) => value + 1)}
            >
              <RotateCcw size={14} aria-hidden="true" />
              重播
            </button>
          </div>

          <div className="about-ai-body">
            <div className="about-ai-rail">
              <p className="about-ai-rail-title">选一个场景，看它动手</p>
              <div
                className="about-ai-tabs"
                role="tablist"
                aria-label="AI 实操场景"
                aria-orientation="vertical"
              >
                {SCENARIOS.map((item, index) => {
                  const Icon = SCENARIO_ICONS[item.icon];
                  const isActive = item.id === scenario.id;
                  return (
                    <button
                      key={item.id}
                      ref={(node) => {
                        tabRefs.current[index] = node;
                      }}
                      type="button"
                      id={`about-ai-tab-${item.id}`}
                      role="tab"
                      aria-selected={isActive}
                      aria-controls="about-ai-demo-panel"
                      tabIndex={isActive ? 0 : -1}
                      className={`about-ai-tab${isActive ? " is-active" : ""}`}
                      onClick={() => setActiveId(item.id)}
                      onKeyDown={(event) => handleTabKeyDown(event, index)}
                    >
                      {isActive ? (
                        <motion.span
                          layoutId="about-ai-tab-bg"
                          className="about-ai-tab-bg"
                          transition={{ type: "spring", stiffness: 430, damping: 36 }}
                        />
                      ) : null}
                      <span className="about-ai-tab-icon" aria-hidden="true">
                        <Icon size={17} />
                      </span>
                      <span className="about-ai-tab-text">
                        <span className="about-ai-tab-name">{item.tab}</span>
                        <span className="about-ai-tab-hint">{item.hint}</span>
                      </span>
                    </button>
                  );
                })}
              </div>
              <p className="about-ai-rail-note">
                <ShieldCheck size={15} aria-hidden="true" />
                只读笔记不会暴露写工具；追加或替换只改草稿，保存仍由你决定。
              </p>
            </div>

            <div
              id="about-ai-demo-panel"
              role="tabpanel"
              aria-labelledby={`about-ai-tab-${scenario.id}`}
              className="about-ai-chat"
            >
              <div className="about-ai-chat-scroll">
                <AnimatePresence mode="wait" initial={false}>
                  <motion.div
                    key={scenario.id}
                    className="about-ai-turn"
                    initial={{ opacity: 0, y: 12 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -8 }}
                    transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                  >
                    <div className="about-ai-user">
                      {scenario.attached.length > 0 ? (
                        <div className="about-ai-context">
                          {scenario.attached.map((title) => (
                            <span key={title} className="about-ai-context-chip">
                              <Paperclip size={12} aria-hidden="true" />
                              {title}
                              <em>实时草稿</em>
                            </span>
                          ))}
                        </div>
                      ) : null}
                      {scenario.image ? <ImageAttachmentMock /> : null}
                      <p className="about-ai-bubble">{scenario.prompt}</p>
                    </div>

                    <div className="about-ai-assistant">
                      <span className="about-ai-avatar" aria-hidden="true">
                        <Sparkles size={14} />
                      </span>
                      <div className="about-ai-assistant-col">
                        <span className="about-ai-assistant-name">云笺 AI 助手</span>

                        <div className="about-ai-tools" aria-live="polite">
                          {scenario.steps.map((step, index) => {
                            if (index >= visibleSteps) return null;
                            const isRunning =
                              index === visibleSteps - 1 && !resultShown;
                            return (
                              <motion.div
                                key={`${scenario.id}-${step.tool}`}
                                className={`about-ai-tool${isRunning ? " is-running" : ""}`}
                                initial={{ opacity: 0, y: 8 }}
                                animate={{ opacity: 1, y: 0 }}
                                transition={{ duration: 0.24, ease: "easeOut" }}
                              >
                                <span className="about-ai-tool-icon" aria-hidden="true">
                                  {isRunning ? (
                                    <LoaderCircle size={14} className="about-ai-spinner" />
                                  ) : (
                                    <Check size={14} />
                                  )}
                                </span>
                                <span className="about-ai-tool-text">
                                  <code>{step.tool}</code>
                                  <span>
                                    {step.label}
                                    <em> · {step.detail}</em>
                                  </span>
                                </span>
                                <span className="about-ai-tool-state">
                                  {isRunning ? "运行中" : "完成"}
                                </span>
                              </motion.div>
                            );
                          })}
                        </div>

                        {answer ? (
                          <p className="about-ai-answer">
                            {answer}
                            {isTyping ? (
                              <span className="about-ai-caret" aria-hidden="true" />
                            ) : null}
                          </p>
                        ) : (
                          <p className="about-ai-thinking" aria-live="polite">
                            <span />
                            <span />
                            <span />
                            <span className="about-ai-sr">
                              {visibleSteps === 0 ? "正在准备回复" : "正在调用笔记工具"}
                            </span>
                          </p>
                        )}

                        <AnimatePresence initial={false}>
                          {resultShown ? (
                            <motion.div
                              className="about-ai-result"
                              initial={{ opacity: 0, y: 8, scale: 0.98 }}
                              animate={{ opacity: 1, y: 0, scale: 1 }}
                              transition={{ type: "spring", stiffness: 420, damping: 30 }}
                            >
                              <CheckCircle2 size={15} aria-hidden="true" />
                              {scenario.resultLabel}
                            </motion.div>
                          ) : null}
                        </AnimatePresence>
                      </div>
                    </div>
                  </motion.div>
                </AnimatePresence>
              </div>

              <div className="about-ai-composer" aria-hidden="true">
                <div className="about-ai-composer-top">
                  <Paperclip size={15} />
                  <span>
                    {scenario.attached.length > 0
                      ? "继续追问，或让它改写这一节…"
                      : "问点什么，或让它帮你整理笔记…"}
                  </span>
                </div>
                <div className="about-ai-composer-bottom">
                  <span className={`about-ai-mode${scenario.mode === "edit" ? " is-on" : ""}`}>
                    <PenLine size={12} />
                    编辑
                  </span>
                  <span className="about-ai-mode">询问</span>
                  <span className="about-ai-model">
                    <ScenarioIcon size={12} />
                    模型可切换
                  </span>
                  <span className="about-ai-send">
                    <Send size={14} />
                  </span>
                </div>
              </div>
            </div>

            <div className="about-ai-note">
              <div className="about-ai-note-head">
                <span className="about-ai-note-label">
                  <FileText size={15} aria-hidden="true" />
                  {editorLabel}
                </span>
                <span className="about-ai-note-live">
                  <span aria-hidden="true" />
                  {beforeResult ? "实时草稿" : "已同步"}
                </span>
              </div>
              <div className="about-ai-note-stage">
                <AnimatePresence mode="wait" initial={false}>
                  <motion.div
                    key={`${scenario.id}-${beforeResult ? "before" : "after"}`}
                    className="about-ai-note-doc"
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -8 }}
                    transition={{ duration: 0.22, ease: "easeOut" }}
                  >
                    <div className="about-ai-note-title-row">
                      <h3>{editorTitle}</h3>
                      {beforeResult ? (
                        <span className="about-ai-note-tag">草稿</span>
                      ) : (
                        <span
                          className={`about-ai-note-tag about-ai-note-tag--${
                            scenario.editor.afterTone ?? "ok"
                          }`}
                        >
                          {scenario.editor.afterBadge}
                        </span>
                      )}
                    </div>
                    <div className="about-ai-lines">
                      {editorLines.map((line, index) => {
                        const tone = line.tone ?? "plain";
                        const isFresh = !beforeResult && tone !== "plain" && tone !== "muted";
                        return (
                          <motion.div
                            key={`${editorTitle}-${index}-${tone}`}
                            className={`about-ai-line about-ai-line--${tone}`}
                            initial={isFresh ? { opacity: 0, y: 10 } : { opacity: 0 }}
                            animate={{ opacity: 1, y: 0 }}
                            transition={{
                              duration: 0.34,
                              delay: isFresh ? 0.1 + index * 0.07 : index * 0.04,
                              ease: [0.22, 1, 0.36, 1],
                            }}
                          >
                            {line.meta ? (
                              <span className="about-ai-line-meta">{line.meta}</span>
                            ) : null}
                            <span className="about-ai-line-text">{line.text}</span>
                          </motion.div>
                        );
                      })}
                    </div>
                  </motion.div>
                </AnimatePresence>
              </div>
              <div className="about-ai-note-foot">
                <span className="about-ai-note-dots" aria-hidden="true">
                  <i />
                  <i />
                  <i />
                </span>
                <span>
                  {beforeResult
                    ? "工具执行后，这里会同步结果"
                    : scenario.id === "continue"
                      ? "改动只在草稿中，等待你手动保存"
                      : "工具结果已写入工作区"}
                </span>
              </div>
            </div>
          </div>
        </div>

        <div className="about-ai-toolbelt" data-reveal>
          <div className="about-ai-toolbelt-intro">
            <h3>
              它会真的
              <br />
              调用工具。
            </h3>
            <p>不是口头答应「已帮你写好」，而是执行后把真实结果回传给模型。</p>
          </div>
          <div className="about-ai-toolbelt-groups">
            {TOOL_GROUPS.map((group) => (
              <div key={group.label} className="about-ai-toolgroup">
                <div className="about-ai-toolgroup-label">
                  <span>{group.label}</span>
                  <p>{group.caption}</p>
                </div>
                <div className="about-ai-toolchips">
                  {group.tools.map((tool) => (
                    <span key={tool} className="about-code-chip">
                      {tool}
                    </span>
                  ))}
                </div>
              </div>
            ))}
            <p className="about-ai-toolbelt-foot">
              以上为 22 个笔记工具中的一部分。工具由浏览器端运行时校验并执行，结果经 AI SDK 回传；生成与工具执行期间编辑器保持锁定。
            </p>
          </div>
        </div>

        <div className="about-ai-pillars">
          {AI_PILLARS.map(({ icon: Icon, title, body }) => (
            <article key={title} className="about-ai-pillar" data-reveal>
              <span className="about-ai-pillar-icon" aria-hidden="true">
                <Icon size={19} />
              </span>
              <h3>{title}</h3>
              <p>{body}</p>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
