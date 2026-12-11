import NProgress from "nprogress";

NProgress.configure({
  showSpinner: false,
  trickleSpeed: 120,
  minimum: 0.12,
});

// Two sources keep the bar visible: route transitions and in-flight requests.
// Requests are counted in apiRequest (via withProgress), so reads and writes
// share one counter. The bar finishes only when both are idle.
let navigationPending = false;
let requestsPending = 0;
let doneTimer: ReturnType<typeof setTimeout> | undefined;
let safetyTimer: ReturnType<typeof setTimeout> | undefined;

function sync() {
  if (navigationPending || requestsPending > 0) {
    if (doneTimer) {
      clearTimeout(doneTimer);
      doneTimer = undefined;
    }
    NProgress.start();
    return;
  }
  // A short grace period keeps the bar continuous across back-to-back requests
  // (for example a save followed by a cache update).
  if (doneTimer) clearTimeout(doneTimer);
  doneTimer = setTimeout(() => {
    NProgress.done();
    doneTimer = undefined;
  }, 180);
}

export function startNavigationProgress() {
  navigationPending = true;
  // Never let a cancelled navigation leave the bar visible forever.
  if (safetyTimer) clearTimeout(safetyTimer);
  safetyTimer = setTimeout(() => {
    navigationPending = false;
    sync();
  }, 15_000);
  sync();
}

export function finishNavigationProgress() {
  navigationPending = false;
  if (safetyTimer) {
    clearTimeout(safetyTimer);
    safetyTimer = undefined;
  }
  sync();
}

export async function withProgress<T>(task: () => Promise<T>): Promise<T> {
  requestsPending += 1;
  sync();
  try {
    return await task();
  } finally {
    requestsPending = Math.max(0, requestsPending - 1);
    sync();
  }
}
