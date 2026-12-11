import { defineTheme } from "@astryxdesign/core/theme";
import { neutralTheme } from "@astryxdesign/theme-neutral/built";

const chineseFallbacks =
  '"Microsoft YaHei", "PingFang SC", system-ui, sans-serif';

export const fibernoteTheme = defineTheme({
  name: "fibernote",
  extends: neutralTheme,
  typography: {
    body: {
      family: "var(--font-alibaba-puhuiti)",
      fallbacks: chineseFallbacks,
    },
    heading: {
      family: "var(--font-alibaba-puhuiti)",
      fallbacks: chineseFallbacks,
    },
  },
  tokens: {
    // Lift every control one size step: components size their height from
    // these tokens, so sm/md/lg each move up to the next step (28/32/36 px).
    "--size-element-sm": "32px",
    "--size-element-md": "36px",
    "--size-element-lg": "40px",
  },
});
