"use client";

import type { SVGProps } from "react";
import { Icon } from "@astryxdesign/core/Icon";
import { IconButton } from "@astryxdesign/core/IconButton";
import { useThemeMode } from "./app-theme";

function SunIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      aria-hidden="true"
      {...props}
    >
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2v2M12 20v2M4.93 4.93l1.42 1.42M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.42-1.42M17.66 6.34l1.41-1.41" />
    </svg>
  );
}

function MoonIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      {...props}
    >
      <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79Z" />
    </svg>
  );
}

export function ThemeToggle({ size = "sm" }: { size?: "sm" | "md" | "lg" }) {
  const { resolvedMode, toggleMode } = useThemeMode();
  const isDark = resolvedMode === "dark";
  const label = isDark ? "切换到浅色模式" : "切换到深色模式";

  return (
    <IconButton
      label={label}
      tooltip={label}
      icon={<Icon icon={isDark ? SunIcon : MoonIcon} />}
      variant="ghost"
      size={size}
      onClick={toggleMode}
    />
  );
}
