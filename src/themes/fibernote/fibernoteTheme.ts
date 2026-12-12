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
    button: {
      "variant:destructive": {
        color: "#fff",
      },
    },
    // Pastel badge palette: each hue pairs a light fill with a dark,
    // readable label. Status variants mirror the six reference swatches.
    badge: {
      "variant:neutral": {
        backgroundColor: "light-dark(#EADCC6, #3A3024)",
        color: "light-dark(#5E4A32, #EADCC6)",
      },
      "variant:info": {
        backgroundColor: "light-dark(#D5DCEC, #263346)",
        color: "light-dark(#334B73, #D5DCEC)",
      },
      "variant:success": {
        backgroundColor: "light-dark(#C8E4B6, #24351F)",
        color: "light-dark(#2E5C29, #C8E4B6)",
      },
      "variant:warning": {
        backgroundColor: "light-dark(#F7E8B4, #3A3418)",
        color: "light-dark(#6B5A1E, #F7E8B4)",
      },
      "variant:green": {
        backgroundColor: "light-dark(#D6E9C7, #283B22)",
        color: "light-dark(#33612E, #D6E9C7)",
      },
      "variant:orange": {
        backgroundColor: "light-dark(#F3DDC4, #3D2B1C)",
        color: "light-dark(#6B4A28, #F3DDC4)",
      },
      "variant:blue": {
        backgroundColor: "light-dark(#D5DCEC, #263346)",
        color: "light-dark(#334B73, #D5DCEC)",
      },
      "variant:yellow": {
        backgroundColor: "light-dark(#F7E8B4, #3A3418)",
        color: "light-dark(#6B5A1E, #F7E8B4)",
      },
    },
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
