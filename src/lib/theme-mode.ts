export type ThemeMode = "light" | "dark" | "system";

export const THEME_COOKIE = "fibernote-theme";

export function parseThemeMode(value: string | undefined | null): ThemeMode {
  if (value === "light" || value === "dark") return value;
  return "system";
}
