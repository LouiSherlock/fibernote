"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { Theme } from "@astryxdesign/core/theme";
import { themeModes, themes } from "@/astryx-themes";
import {
  parseThemeMode,
  parseThemeSlug,
  THEME_COOKIE,
  THEME_SLUG_COOKIE,
  type AppThemeSlug,
  type ThemeMode,
} from "@/lib/theme-mode";

interface ThemeModeContextValue {
  mode: ThemeMode;
  resolvedMode: "light" | "dark";
  setMode: (mode: ThemeMode) => void;
  toggleMode: () => void;
  themeSlug: AppThemeSlug;
  setThemeSlug: (slug: AppThemeSlug) => void;
}

const ThemeModeContext = createContext<ThemeModeContextValue | null>(null);

export function useThemeMode() {
  const value = useContext(ThemeModeContext);
  if (!value) {
    throw new Error("useThemeMode must be used inside AppTheme.");
  }
  return value;
}

function writeCookie(name: string, value: string) {
  document.cookie = `${name}=${value}; path=/; max-age=31536000; SameSite=Lax`;
}

export function AppTheme({
  initialMode,
  initialTheme,
  children,
}: {
  initialMode: string;
  initialTheme: string;
  children: ReactNode;
}) {
  const [mode, setModeState] = useState<ThemeMode>(() =>
    parseThemeMode(initialMode),
  );
  const [themeSlug, setThemeSlugState] = useState<AppThemeSlug>(() =>
    parseThemeSlug(initialTheme),
  );
  const [systemDark, setSystemDark] = useState(false);

  useEffect(() => {
    const query = window.matchMedia("(prefers-color-scheme: dark)");
    const update = () => setSystemDark(query.matches);
    update();
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);

  const preferredMode: "light" | "dark" =
    mode === "system" ? (systemDark ? "dark" : "light") : mode;
  // A theme may support only one color mode, such as Gothic's dark mode.
  const resolvedMode: "light" | "dark" =
    themeModes[themeSlug] ?? preferredMode;

  useEffect(() => {
    document.documentElement.dataset.colorMode = resolvedMode;
    document.documentElement.style.colorScheme = resolvedMode;
  }, [resolvedMode]);

  const setMode = useCallback((next: ThemeMode) => {
    setModeState(next);
    writeCookie(THEME_COOKIE, next);
  }, []);

  const toggleMode = useCallback(() => {
    setMode(resolvedMode === "dark" ? "light" : "dark");
  }, [resolvedMode, setMode]);

  const setThemeSlug = useCallback((next: AppThemeSlug) => {
    setThemeSlugState(next);
    writeCookie(THEME_SLUG_COOKIE, next);
  }, []);

  const value = useMemo(
    () => ({
      mode,
      resolvedMode,
      setMode,
      toggleMode,
      themeSlug,
      setThemeSlug,
    }),
    [mode, resolvedMode, setMode, toggleMode, themeSlug, setThemeSlug],
  );

  return (
    <ThemeModeContext value={value}>
      <Theme theme={themes[themeSlug]} mode={themeModes[themeSlug] ?? mode}>
        {children}
      </Theme>
    </ThemeModeContext>
  );
}
