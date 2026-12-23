import type { ReactNode } from "react";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { dehydrate, HydrationBoundary } from "@tanstack/react-query";
import { NotesWorkspace } from "@/components/notes/notes-workspace";
import { QueryProvider } from "@/components/query-provider";
import { auth } from "@/lib/auth";
import { makeQueryClient } from "@/lib/query-client";
import { getWorkspace } from "@/lib/workspace-server";
import { workspaceKey } from "@/lib/workspace-query";

export const instant = false;

export default async function DashboardLayout({
  children,
}: {
  children: ReactNode;
}) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) redirect("/auth/sign-in");

  // Prefetch on the server so the first HTML already contains the workspace.
  // The client hydrates this cache instead of showing a loading state.
  const queryClient = makeQueryClient();
  await queryClient.prefetchQuery({
    queryKey: workspaceKey,
    queryFn: () => getWorkspace(session.user.id),
  });

  return (
    <QueryProvider accountId={session.user.id}>
      <HydrationBoundary state={dehydrate(queryClient)}>
        <NotesWorkspace
          accountId={session.user.id}
          accountName={session.user.name || "我的账号"}
          accountEmail={session.user.email}
        />
        {children}
      </HydrationBoundary>
    </QueryProvider>
  );
}
