import { defineTheme } from "@astryxdesign/core/theme";
import { matchaTheme } from "@astryxdesign/theme-matcha/built";

const chineseSans = '"Microsoft YaHei", "PingFang SC", system-ui, sans-serif';

/**
 * 宣纸：米黄纸面、墨色强调、衬线标题与轻微圆角控件。
 * Every color token is a [light, dark] tuple so both modes are drawn.
 */
export const parchmentTheme = defineTheme({
  name: "parchment",
  extends: matchaTheme,
  typography: {
    // Tighter steps keep dense note text calm.
    scale: { base: 16, ratio: 1.18 },
    body: { family: "var(--font-alibaba-puhuiti)", fallbacks: chineseSans },
    heading: {
      family: "Songti SC",
      fallbacks: '"Noto Serif SC", "Source Han Serif SC", SimSun, serif',
      weight: "semibold",
    },
    code: {
      family: "ui-monospace",
      fallbacks: '"SFMono-Regular", Menlo, Consolas, monospace',
    },
  },
  motion: { tempo: 0.85, character: "crisp" },
  tokens: {
    // Ink on warm paper, dark mode reads as lamplight on dark card stock.
    "--color-accent": ["#7a4f24", "#e0bd8c"],
    "--color-on-accent": ["#fdf7ec", "#2a1d10"],
    "--color-accent-muted": ["#7a4f241f", "#e0bd8c24"],
    "--color-neutral": ["#7a4f2412", "#e0bd8c1a"],
    "--color-background-body": ["#f5ecdb", "#131009"],
    "--color-background-surface": ["#fbf5e8", "#1a150e"],
    "--color-background-card": ["#fffaef", "#1f1911"],
    "--color-background-popover": ["#fffaef", "#221b12"],
    "--color-background-muted": ["#efe4cf", "#17120b"],
    "--color-background-inverted": ["#2b2317", "#ecdfc7"],
    "--color-text-primary": ["#2b2317", "#ecdfc7"],
    "--color-text-secondary": ["#5d4d37", "#c6b592"],
    "--color-text-disabled": ["#b3a184", "#6b5c45"],
    "--color-text-accent": ["#7a4f24", "#e0bd8c"],
    "--color-icon-primary": ["#2b2317", "#ecdfc7"],
    "--color-icon-secondary": ["#7c6a51", "#b3a181"],
    "--color-icon-accent": ["#7a4f24", "#e0bd8c"],
    "--color-border": ["#e3d5b9", "#e0bd8c1f"],
    "--color-border-emphasized": ["#c6b18d", "#6b5c45"],
    "--color-border-control": ["#8a7557", "#a08a66"],
    "--color-skeleton": ["#cbb897", "#5f5240"],
    "--color-shadow": ["#3a2d1b21", "#00000066"],
    "--color-overlay": ["#2b231780", "#000000cc"],
    "--color-on-light": "#2b2317",
    "--color-on-dark": "#ffffff",
    "--color-syntax-background": ["#f1e7d3", "#131009"],
    // Just enough rounding to soften the paper edge, not a pill theme.
    "--radius-inner": "2px",
    "--radius-element": "4px",
    "--radius-container": "6px",
    "--radius-page": "8px",
    "--radius-chat": "6px",
    "--radius-full": "6px",
    "--size-element-sm": "32px",
    "--size-element-md": "36px",
    "--size-element-lg": "40px",
    "--shadow-low": "0 1px 2px light-dark(#3a2d1b1a, #00000066)",
    "--shadow-med": "0 2px 6px light-dark(#3a2d1b21, #00000073)",
  },
  components: {
    button: {
      base: {
        borderRadius: "var(--radius-element)",
        fontWeight: "var(--font-weight-medium)",
        letterSpacing: "0.01em",
      },
      // Keep destructive labels legible on the red fill in both modes.
      "variant:destructive": { color: "#ffffff" },
    },
    card: {
      base: {
        borderRadius: "var(--radius-container)",
        borderWidth: "var(--border-width)",
        borderStyle: "solid",
        borderColor: "var(--color-border)",
      },
    },
    // Square badges read with the ruled-paper corners of this theme.
    badge: {
      base: { borderRadius: "var(--radius-element)" },
    },
  },
});
