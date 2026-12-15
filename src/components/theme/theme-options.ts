import type { LucideIcon } from "lucide-react";
import {
  Circle,
  Croissant,
  Flower2,
  Ghost,
  Leaf,
  MoonStar,
  Mountain,
  ScrollText,
} from "lucide-react";
import type { AppThemeSlug } from "@/lib/theme-mode";

export interface ThemeOption {
  slug: AppThemeSlug;
  label: string;
  description: string;
  icon: LucideIcon;
}

export const THEME_OPTIONS: ThemeOption[] = [
  {
    slug: "fibernote",
    label: "云笺",
    description: "抹茶绿与暖白，克制默认",
    icon: Leaf,
  },
  {
    slug: "parchment",
    label: "宣纸",
    description: "米黄纸面与墨线，衬线标题，方直控件",
    icon: ScrollText,
  },
  {
    slug: "midnight",
    label: "夜航",
    description: "深蓝冷调，圆角矩形控件，动效更慢",
    icon: MoonStar,
  },
  {
    slug: "blossom",
    label: "桃夭",
    description: "柔粉与梅子色，最大圆角与柔和阴影",
    icon: Flower2,
  },
  {
    slug: "butter",
    label: "黄油",
    description: "奶油黄与柔和控件",
    icon: Croissant,
  },
  {
    slug: "neutral",
    label: "中性",
    description: "克制暖灰，内容优先",
    icon: Circle,
  },
  {
    slug: "stone",
    label: "石岩",
    description: "暖石与板岩色，低调自然",
    icon: Mountain,
  },
  {
    slug: "gothic",
    label: "哥特",
    description: "深蓝灰与展示衬线，戏剧化排版，仅深色模式",
    icon: Ghost,
  },
];
