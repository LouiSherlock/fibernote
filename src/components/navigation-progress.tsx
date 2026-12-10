"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { finishNavigationProgress } from "@/lib/navigation-progress";

export function NavigationProgress() {
  const pathname = usePathname();

  useEffect(() => {
    finishNavigationProgress();
  }, [pathname]);

  return null;
}
