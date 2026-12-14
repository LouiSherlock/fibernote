import { defineTheme } from "@astryxdesign/core/theme";
import { matchaTheme } from "@astryxdesign/theme-matcha/built";

const chineseSans = '"Microsoft YaHei", "PingFang SC", system-ui, sans-serif';

/**
 * 桃夭：柔粉暖调、圆润控件、柔和阴影与稍慢的表达性动效。
 * Every color token is a [light, dark] tuple so both modes are drawn.
 */
export const blossomTheme = defineTheme({
  name: "blossom",
  extends: matchaTheme,
  typography: {
    scale: { base: 16, ratio: 1.2 },
    body: { family: "var(--font-alibaba-puhuiti)", fallbacks: chineseSans },
    heading: { weight: "semibold" },
    code: {
      family: "ui-monospace",
      fallbacks: '"SFMono-Regular", Menlo, Consolas, monospace',
    },
  },
  motion: { tempo: 1.1, character: "expressive" },
  tokens: {
    // Blush and plum: daylight silk against a dark rosewood interior.
    "--color-accent": ["#b23a60", "#ff9dba"],
    "--color-on-accent": ["#fff7f9", "#3a1622"],
    "--color-accent-muted": ["#b23a601f", "#ff9dba26"],
    "--color-neutral": ["#b23a6012", "#ff9dba1a"],
    "--color-background-body": ["#fdf1f3", "#181015"],
    "--color-background-surface": ["#fffafb", "#23161c"],
    "--color-background-card": ["#fffdfd", "#291a21"],
    "--color-background-popover": ["#fffdfd", "#2c1c24"],
    "--color-background-muted": ["#fbe8eb", "#1e1318"],
    "--color-background-inverted": ["#3a1e27", "#f5e3e8"],
    "--color-text-primary": ["#3a1e27", "#f5e3e8"],
    "--color-text-secondary": ["#7a525e", "#d2adba"],
    "--color-text-disabled": ["#c9a5b0", "#7d5a66"],
    "--color-text-accent": ["#b23a60", "#ff9dba"],
    "--color-icon-primary": ["#3a1e27", "#f5e3e8"],
    "--color-icon-secondary": ["#966775", "#d2adba"],
    "--color-icon-accent": ["#b23a60", "#ff9dba"],
    "--color-border": ["#f2d9de", "#ff9dba1f"],
    "--color-border-emphasized": ["#dbaebb", "#7d5a66"],
    "--color-border-control": ["#b3848f", "#b3848f"],
    "--color-skeleton": ["#ecc9d1", "#5f4149"],
    "--color-shadow": ["#3a1e2721", "#00000066"],
    "--color-overlay": ["#3a1e2780", "#000000cc"],
    "--color-on-light": "#3a1e27",
    "--color-on-dark": "#ffffff",
    "--color-syntax-background": ["#f9eaee", "#181015"],
    // The roundest set: pill controls and softly rounded pages.
    "--radius-inner": "12px",
    "--radius-element": "20px",
    "--radius-container": "28px",
    "--radius-page": "34px",
    "--radius-chat": "28px",
    "--shadow-low": "0 6px 20px light-dark(#3a1e2714, #0000004d)",
    "--shadow-med": "0 12px 32px light-dark(#3a1e271f, #00000073)",
  },
  components: {
    button: {
      base: {
        borderRadius: "var(--radius-full)",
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
