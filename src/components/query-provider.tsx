"use client";

import { QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { getBrowserQueryClient } from "@/lib/query-client";

export function QueryProvider({
  accountId,
  children,
}: {
  accountId: string;
  children: ReactNode;
}) {
  const client = getBrowserQueryClient(accountId);
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}
