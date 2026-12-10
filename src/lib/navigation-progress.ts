import NProgress from "nprogress";

NProgress.configure({ showSpinner: false });

export function startNavigationProgress() {
  NProgress.start();
}

export function finishNavigationProgress() {
  NProgress.done();
}
