import { defineTheme } from "@astryxdesign/core/theme";
import { matchaTheme } from "@astryxdesign/theme-matcha/built";

const chineseFallbacks =
  '"Microsoft YaHei", "PingFang SC", system-ui, sans-serif';

export const fibernoteTheme = defineTheme({
  name: "fibernote",
  extends: matchaTheme,
  typography: {
    body: {
      family: "var(--font-alibaba-puhuiti)",
      fallbacks: chineseFallbacks,
    },
    heading: {
      family: "var(--font-alibaba-puhuiti)",
      fallbacks: chineseFallbacks,
    },
    code: {
      family: "ui-monospace",
      fallbacks: '"SFMono-Regular", Menlo, Consolas, monospace',
    },
  },
  tokens: {
    // Lift every control one size step: components size their height from
    // these tokens, so sm/md/lg each move up to the next step (28/32/36 px).
    // "--size-element-sm": "32px",
    // "--size-element-md": "36px",
    // "--size-element-lg": "40px",
  },
  components: {
    // Icons are sized by the theme rather than the control tokens. Move each
    // step up (12/16/20/24 px -> 16/20/24/28 px) so icons grow with the
    // controls around them.
    // icon: {
    //   "size:xsm": { width: "1rem", height: "1rem" },
    //   "size:sm": { width: "1.25rem", height: "1.25rem" },
    //   "size:md": { width: "1.5rem", height: "1.5rem" },
    //   "size:lg": { width: "1.75rem", height: "1.75rem" },
    // },
  },
});
