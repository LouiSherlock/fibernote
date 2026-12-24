"use client";

import {
  useCallback,
  useEffect,
  useState,
  useSyncExternalStore,
  type MouseEventHandler,
} from "react";
import { Avatar, type AvatarProps } from "@astryxdesign/core/Avatar";

const STORAGE_PREFIX = "fibernote-avatar-seed:";
const CHANGE_EVENT = "fibernote:avatar-seed-change";
const memorySeeds = new Map<string, string>();

function storageKey(userId: string) {
  return `${STORAGE_PREFIX}${userId}`;
}

function readAvatarSeed(userId: string) {
  if (typeof window === "undefined") return userId;
  try {
    return window.localStorage.getItem(storageKey(userId)) || userId;
  } catch {
    return memorySeeds.get(userId) ?? userId;
  }
}

function subscribeSeedChanges(callback: () => void) {
  if (typeof window === "undefined") return () => {};
  window.addEventListener("storage", callback);
  window.addEventListener(CHANGE_EVENT, callback);
  return () => {
    window.removeEventListener("storage", callback);
    window.removeEventListener(CHANGE_EVENT, callback);
  };
}

function createSeed() {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
}

/** Rolls a new avatar seed for the account and notifies all mounted avatars. */
export function refreshUserAvatarSeed(userId: string) {
  const nextSeed = createSeed();
  memorySeeds.set(userId, nextSeed);
  try {
    window.localStorage.setItem(storageKey(userId), nextSeed);
  } catch {
    // Private browsing may disable storage; memory state still updates.
  }
  window.dispatchEvent(new Event(CHANGE_EVENT));
}

type UserAvatarProps = Omit<AvatarProps, "src" | "name"> & {
  userId: string;
  name: string;
  /** Roll a new seed when clicked unless a consumer provides onClick. */
  changeOnClick?: boolean;
};

/**
 * Deterministic DiceBear critters avatar seeded by the user id. The default
 * seed is the user id; a new random seed can be saved per account locally.
 */
export function UserAvatar({
  userId,
  name,
  size = "sm",
  className,
  changeOnClick = true,
  onClick,
  alt,
  tooltip,
  ...props
}: UserAvatarProps) {
  const getSnapshot = useCallback(() => readAvatarSeed(userId), [userId]);
  const getServerSnapshot = useCallback(() => userId, [userId]);
  const seed = useSyncExternalStore(
    subscribeSeedChanges,
    getSnapshot,
    getServerSnapshot,
  );

  const [src, setSrc] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    void import("@/lib/avatar-generator")
      .then((mod) => mod.createAvatarDataUri(seed))
      .then((uri) => {
        if (!cancelled) setSrc(uri);
      })
      .catch((error: unknown) => {
        console.error("Failed to generate avatar:", error);
      });
    return () => {
      cancelled = true;
    };
  }, [seed]);

  const handleClick: MouseEventHandler<HTMLElement> | undefined =
    onClick ??
    (changeOnClick ? () => refreshUserAvatarSeed(userId) : undefined);

  return (
    <Avatar
      {...props}
      src={src ?? undefined}
      name={name}
      alt={alt ?? `${name}的头像`}
      size={size}
      tooltip={tooltip ?? (changeOnClick ? "点击更换头像" : name)}
      className={className}
      onClick={handleClick}
    />
  );
}
