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
});
