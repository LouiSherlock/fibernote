export type ThemeMode = "light" | "dark" | "system";

export const THEME_COOKIE = "fibernote-theme";
export const THEME_SLUG_COOKIE = "fibernote-theme-slug";

/**
 * Themes offered in the switcher. Every slug must exist in the generated
 * `src/astryx-themes.ts` registry; `AppTheme` fails to typecheck otherwise.
 */
export const THEME_SLUGS = [
  "fibernote",
  "parchment",
  "midnight",
  "blossom",
  "butter",
  "neutral",
  "stone",
  "gothic",
] as const;

export type AppThemeSlug = (typeof THEME_SLUGS)[number];

export const DEFAULT_THEME_SLUG: AppThemeSlug = "fibernote";

export function parseThemeMode(value: string | undefined | null): ThemeMode {
  if (value === "light" || value === "dark") return value;
  return "system";
}

export function parseThemeSlug(
  value: string | undefined | null,
): AppThemeSlug {
  return THEME_SLUGS.find((slug) => slug === value) ?? DEFAULT_THEME_SLUG;
}
