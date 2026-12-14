import { defineTheme } from "@astryxdesign/core/theme";
import { matchaTheme } from "@astryxdesign/theme-matcha/built";

const chineseSans = '"Microsoft YaHei", "PingFang SC", system-ui, sans-serif';

/**
 * 夜航：深蓝冷调、加大的字号跳度、圆角矩形控件与缓慢的表达性动效。
 * Every color token is a [light, dark] tuple so both modes are drawn.
 */
export const midnightTheme = defineTheme({
  name: "midnight",
  extends: matchaTheme,
  typography: {
    // A wider ratio makes headings step further apart from body text.
    scale: { base: 16, ratio: 1.24 },
    body: { family: "var(--font-alibaba-puhuiti)", fallbacks: chineseSans },
    heading: { weight: "bold", weights: { 1: "bold", 2: "bold" } },
    code: {
      family: "ui-monospace",
      fallbacks: '"SFMono-Regular", Menlo, Consolas, monospace',
    },
  },
  motion: { tempo: 1.2, character: "expressive" },
  tokens: {
    // Cool blue hour palette: pale daylight haze against a near-black navy.
    "--color-accent": ["#2f5bd0", "#7cb0ff"],
    "--color-on-accent": ["#ffffff", "#0a1020"],
    "--color-accent-muted": ["#2f5bd01f", "#7cb0ff26"],
    "--color-neutral": ["#2f5bd012", "#7cb0ff1a"],
    "--color-background-body": ["#edf1f8", "#0a0e17"],
    "--color-background-surface": ["#ffffff", "#131a28"],
    "--color-background-card": ["#ffffff", "#182133"],
    "--color-background-popover": ["#ffffff", "#1a2437"],
    "--color-background-muted": ["#e6ecf6", "#0d1320"],
    "--color-background-inverted": ["#172034", "#e4ebf7"],
    "--color-text-primary": ["#172034", "#e4ebf7"],
    "--color-text-secondary": ["#47566f", "#a7b6d2"],
    "--color-text-disabled": ["#95a2ba", "#57647d"],
    "--color-text-accent": ["#2f5bd0", "#9cc4ff"],
    "--color-icon-primary": ["#172034", "#e4ebf7"],
    "--color-icon-secondary": ["#5d6d88", "#8c9bb6"],
    "--color-icon-accent": ["#2f5bd0", "#9cc4ff"],
    "--color-border": ["#d9e1ee", "#ffffff1a"],
    "--color-border-emphasized": ["#b6c3d8", "#57647d"],
    "--color-border-control": ["#8493ac", "#8493ac"],
    "--color-skeleton": ["#c3cddd", "#3a465c"],
    "--color-shadow": ["#10192e1f", "#00000080"],
    "--color-overlay": ["#10192e80", "#000000cc"],
    "--color-on-light": "#172034",
    "--color-on-dark": "#ffffff",
    "--color-syntax-background": ["#e9eef7", "#0a0e17"],
    // Soft, generous corners and taller controls.
    "--radius-inner": "10px",
    "--radius-element": "16px",
    "--radius-container": "24px",
    "--radius-page": "28px",
    "--radius-chat": "24px",
    "--size-element-sm": "40px",
    "--size-element-md": "44px",
    "--size-element-lg": "48px",
    "--shadow-low": "0 4px 14px light-dark(#10192e14, #00000059)",
    "--shadow-med": "0 10px 30px light-dark(#10192e1f, #00000080)",
  },
  components: {
    button: {
      base: {
        // Rounded rectangle, not a pill: this is the theme's silhouette.
        borderRadius: "var(--radius-element)",
        fontWeight: "var(--font-weight-semibold)",
      },
      "variant:destructive": { color: "#ffffff" },
    },
    card: {
      base: { borderRadius: "var(--radius-page)" },
    },
    badge: {
      base: { borderRadius: "var(--radius-full)" },
    },
  },
});
