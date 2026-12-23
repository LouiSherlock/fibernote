import { withProgress } from "@/lib/navigation-progress";

export type ShareMode = "off" | "public" | "password";
export type SharePreset = "1h" | "1d" | "7d" | "1m";

export interface ShareSettings {
  mode: ShareMode;
  token: string | null;
  shareUrl: string | null;
  hasPassword: boolean;
  password: string | null;
  updatedAt: string | null;
  expiresAt: string | null;
  isExpired: boolean;
}

export type ShareExpiryInput =
  | { preset: SharePreset }
  | { expiresAt: string };

export interface ShareMeta {
  title: string | null;
  ownerName: string | null;
  mode: "public" | "password";
  requiresPassword: boolean;
  updatedAt: string | null;
}

export interface SharedDocument {
  title: string;
  content: string;
  ownerName: string;
  updatedAt: string;
}

export type SharedContent =
  | { status: "locked" }
  | { status: "ready"; document: SharedDocument };

export const shareSettingsKey = (noteId: string) =>
  ["share", "settings", noteId] as const;
export const shareMetaKey = (token: string) => ["share", "meta", token] as const;
export const sharedContentKey = (token: string) =>
  ["share", "content", token] as const;

export class ShareRequestError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

async function requestJson<T>(
  url: string,
  init?: RequestInit,
  showProgress = false,
): Promise<T> {
  const request = async () => {
    const response = await fetch(url, { cache: "no-store", ...init });
    if (!response.ok) {
      const body = (await response.json().catch(() => null)) as {
        error?: string;
      } | null;
      throw new ShareRequestError(body?.error ?? "request_failed", response.status);
    }
    return (await response.json()) as T;
  };
  return showProgress ? withProgress(request) : request();
}

export function getShareSettings(noteId: string) {
  return requestJson<ShareSettings>(`/api/notes/${noteId}/share`);
}

export function saveShareSettings(
  noteId: string,
  input:
    | { mode: "off" }
    | { mode: "public"; expiry?: ShareExpiryInput; customToken?: string }
    | {
        mode: "password";
        password?: string;
        expiry?: ShareExpiryInput;
        customToken?: string;
      },
) {
  return requestJson<ShareSettings>(`/api/notes/${noteId}/share`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
}

export function getShareMeta(token: string) {
  return requestJson<ShareMeta>(`/api/share/${token}`, undefined, true);
}

function unlockStorageKey(token: string) {
  return `cloud-notes-share-unlock:${token}`;
}

function readUnlockToken(token: string) {
  return window.sessionStorage.getItem(unlockStorageKey(token));
}

export function getSharedContent(token: string): Promise<SharedContent> {
  const unlock = readUnlockToken(token);
  return withProgress(async () => {
    const response = await fetch(`/api/share/${token}/content`, {
      cache: "no-store",
      headers: unlock ? { Authorization: `Bearer ${unlock}` } : undefined,
    });

    if (response.status === 401) {
      window.sessionStorage.removeItem(unlockStorageKey(token));
      return { status: "locked" };
    }
    if (response.status === 410) {
      throw new ShareRequestError("share_expired", 410);
    }
    if (!response.ok) {
      throw new ShareRequestError("share_not_found", response.status);
    }
    return {
      status: "ready",
      document: (await response.json()) as SharedDocument,
    };
  });
}

export async function unlockShare(input: {
  token: string;
  password: string;
}) {
  const result = await requestJson<{ token: string }>(
    `/api/share/${input.token}/unlock`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ password: input.password }),
    },
  );
  window.sessionStorage.setItem(unlockStorageKey(input.token), result.token);
}
