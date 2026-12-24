"use client";

import dynamic from "next/dynamic";
import { useState } from "react";
import { Icon } from "@astryxdesign/core/Icon";
import { IconButton } from "@astryxdesign/core/IconButton";
import {
  DropdownMenu,
  DropdownMenuDivider,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
} from "@astryxdesign/core/DropdownMenu";
import { Monitor, Moon, Palette, Sun } from "lucide-react";
import { themeModes } from "@/astryx-themes";
import { parseThemeMode } from "@/lib/theme-mode";
import { useThemeMode } from "./app-theme";
import { THEME_OPTIONS } from "./theme-options";

const ThemePickerDialog = dynamic(
  () =>
    import("./theme-picker-dialog").then((mod) => mod.ThemePickerDialog),
  { ssr: false, loading: () => null },
);

const MODE_OPTIONS = [
  { value: "system", label: "跟随系统", icon: Monitor },
  { value: "light", label: "浅色", icon: Sun },
  { value: "dark", label: "深色", icon: Moon },
] as const;

export function ThemeToggle({ size = "sm" }: { size?: "sm" | "md" | "lg" }) {
  const { mode, themeSlug, setMode } = useThemeMode();
  const [isThemePickerOpen, setIsThemePickerOpen] = useState(false);
  const currentTheme = THEME_OPTIONS.find(
    (option) => option.slug === themeSlug,
  );
  const fixedThemeMode = themeModes[themeSlug];

  return (
    <>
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
          <DropdownMenuItem
            label="主题风格"
            description={currentTheme?.label}
            icon={<Icon icon={Palette} />}
            onClick={() => setIsThemePickerOpen(true)}
          />
        </DropdownMenuGroup>

        {fixedThemeMode ? null : (
          <>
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
          </>
        )}
      </DropdownMenu>

      {isThemePickerOpen ? (
        <ThemePickerDialog
          isOpen
          onOpenChange={setIsThemePickerOpen}
        />
      ) : null}
    </>
  );
}
