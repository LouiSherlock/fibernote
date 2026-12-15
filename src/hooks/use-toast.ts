"use client";

import { useCallback } from "react";
import {
  useToast as useAstryxToast,
  type ShowToastFn,
  type ToastOptions,
} from "@astryxdesign/core/Toast";

/** Every app toast dismisses itself after this long, including errors. */
export const TOAST_AUTO_HIDE_DURATION = 2500;

export function useToast(): ShowToastFn {
  const showToast = useAstryxToast();

  return useCallback(
    (options: ToastOptions) =>
      showToast({
        ...options,
        isAutoHide: true,
        autoHideDuration: TOAST_AUTO_HIDE_DURATION,
      }),
    [showToast],
  );
}
