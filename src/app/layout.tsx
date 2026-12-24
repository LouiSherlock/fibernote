import "./globals.css";
import type { Metadata, Viewport } from "next";
import { cookies } from "next/headers";
import { InternationalizationProvider } from "@astryxdesign/core/i18n";
import zhCN from "@astryxdesign/core/locales/zh-CN.generated.js";
import { ToastViewport } from "@astryxdesign/core/Toast";
import { AppTheme } from "@/components/theme/app-theme";
import { NavigationProgress } from "@/components/navigation-progress";
import { alibabaPuHuiTi } from "@/lib/fonts";
import { parseThemeMode, parseThemeSlug, THEME_COOKIE, THEME_SLUG_COOKIE } from "@/lib/theme-mode";
import { Analytics } from "@vercel/analytics/next";

export const metadata: Metadata = {
  title: "云笺 · 个人知识空间",
  description: "记录灵感，让想法有迹可循。",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export const instant = false;

export default async function RootLayout({ children }: LayoutProps<"/">) {
  const cookieStore = await cookies();
  const mode = parseThemeMode(cookieStore.get(THEME_COOKIE)?.value);
  const theme = parseThemeSlug(cookieStore.get(THEME_SLUG_COOKIE)?.value);

  return (
    <html lang="zh-CN" dir="ltr" className={alibabaPuHuiTi.variable}>
      <body>
        <InternationalizationProvider
          locale="zh-CN"
          messages={{ "zh-CN": zhCN }}
        >
          <AppTheme initialMode={mode} initialTheme={theme}>
            <NavigationProgress />
            <ToastViewport position="topEnd" maxVisible={3}>
              {children}
            </ToastViewport>
          </AppTheme>
        </InternationalizationProvider>
        <Analytics />
      </body>
    </html>
  );
}
