"use client";

import { useEffect, useState } from "react";

/** Avoid flashing a loading indicator for requests that finish immediately. */
export function useDelayedLoading(isLoading: boolean, delayMs = 150) {
  const [isVisible, setIsVisible] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(
      () => setIsVisible(isLoading),
      isLoading ? delayMs : 0,
    );
    return () => window.clearTimeout(timer);
  }, [delayMs, isLoading]);

  return isLoading && isVisible;
}
