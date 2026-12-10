import "./globals.css";
import type { Metadata, Viewport } from "next";
import { cookies } from "next/headers";
import { InternationalizationProvider } from "@astryxdesign/core/i18n";
import zhCN from "@astryxdesign/core/locales/zh-CN.generated.js";
import { ToastViewport } from "@astryxdesign/core/Toast";
import { AppTheme } from "@/components/theme/app-theme";
import { parseThemeMode, THEME_COOKIE } from "@/lib/theme-mode";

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
  const mode = parseThemeMode((await cookies()).get(THEME_COOKIE)?.value);

  return (
    <html lang="zh-CN" dir="ltr">
      <body>
        <InternationalizationProvider
          locale="zh-CN"
          messages={{ "zh-CN": zhCN }}
        >
          <AppTheme initialMode={mode}>
            <ToastViewport position="bottomEnd" maxVisible={3}>
              {children}
            </ToastViewport>
          </AppTheme>
        </InternationalizationProvider>
      </body>
    </html>
  );
}
