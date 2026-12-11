import { QueryClient } from "@tanstack/react-query";

export function makeQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: {
        // The workspace is small and mutated mostly by this client, so a short
        // freshness window avoids refetching on every focus or navigation.
        staleTime: 30_000,
        retry: 1,
      },
      mutations: {
        retry: 0,
      },
    },
  });
}

let browserClient: QueryClient | undefined;
let browserAccountId: string | undefined;

// One client per browser session. Passing a different accountId replaces the
// client entirely, so a cache filled for one account can never be rendered for
// another, even if the previous account was never signed out.
export function getBrowserQueryClient(accountId?: string) {
  if (typeof window === "undefined") return makeQueryClient();
  if (!browserClient || (accountId && accountId !== browserAccountId)) {
    browserClient?.clear();
    browserClient = makeQueryClient();
    browserAccountId = accountId ?? browserAccountId;
  }
  return browserClient;
}

export function getBrowserAccountId() {
  return browserAccountId;
}
