"use client";

import { Icon } from "@astryxdesign/core/Icon";
import { IconButton } from "@astryxdesign/core/IconButton";
import {
  DropdownMenu,
  DropdownMenuDivider,
  DropdownMenuGroup,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
} from "@astryxdesign/core/DropdownMenu";
import {
  Croissant,
  Flower2,
  Leaf,
  Monitor,
  Moon,
  MoonStar,
  Palette,
  ScrollText,
  Sun,
} from "lucide-react";
import {
  parseThemeMode,
  parseThemeSlug,
  type AppThemeSlug,
} from "@/lib/theme-mode";
import { useThemeMode } from "./app-theme";

const THEME_OPTIONS: {
  slug: AppThemeSlug;
  label: string;
  description: string;
  icon: typeof Leaf;
}[] = [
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
    description: "官方 Butter 主题，奶油黄与柔和控件",
    icon: Croissant,
  },
];

const MODE_OPTIONS = [
  { value: "system", label: "跟随系统", icon: Monitor },
  { value: "light", label: "浅色", icon: Sun },
  { value: "dark", label: "深色", icon: Moon },
] as const;

export function ThemeToggle({ size = "sm" }: { size?: "sm" | "md" | "lg" }) {
  const { mode, themeSlug, setMode, setThemeSlug } = useThemeMode();

  return (
    <DropdownMenu
      placement="below"
      alignment="end"
      menuWidth={300}
      menuMaxHeight={640}
      renderTrigger={(props) => (
        <IconButton
          {...props}
          label="主题与外观"
          tooltip="主题与外观"
          icon={<Icon icon={Palette} color="inherit" />}
          variant="ghost"
          size={size}
        />
      )}
    >
      <DropdownMenuGroup title="主题">
        <DropdownMenuRadioGroup
          value={themeSlug}
          onChange={(value) => setThemeSlug(parseThemeSlug(value))}
          label="主题"
        >
          {THEME_OPTIONS.map((option) => (
            <DropdownMenuRadioItem
              key={option.slug}
              value={option.slug}
              label={option.label}
              description={option.description}
              icon={<Icon icon={option.icon} />}
            />
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuGroup>

      <DropdownMenuDivider />

      <DropdownMenuGroup title="外观">
        <DropdownMenuRadioGroup
          value={mode}
          onChange={(value) => setMode(parseThemeMode(value))}
          label="外观"
        >
          {MODE_OPTIONS.map((option) => (
            <DropdownMenuRadioItem
              key={option.value}
              value={option.value}
              label={option.label}
              icon={<Icon icon={option.icon} />}
            />
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuGroup>
    </DropdownMenu>
  );
}
