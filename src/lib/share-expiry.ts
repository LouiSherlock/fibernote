import { z } from "zod";

export const SHARE_EXPIRY_PRESETS = ["1h", "1d", "7d", "1m"] as const;
export const SHARE_MAX_EXPIRY_DAYS = 365;
export const SHARE_MAX_EXPIRY_MS =
  SHARE_MAX_EXPIRY_DAYS * 24 * 60 * 60 * 1000;

export type SharePreset = (typeof SHARE_EXPIRY_PRESETS)[number];

export const shareExpirySchema = z.union([
  z.object({ preset: z.enum(SHARE_EXPIRY_PRESETS) }),
  z.object({ expiresAt: z.string().datetime({ offset: true }) }),
]);

export type ShareExpiryInput = z.infer<typeof shareExpirySchema>;

/**
 * Resolves a preset or an absolute time to the instant the link stops working.
 * Returns null when a custom time is not in the future or exceeds the limit.
 */
export function resolveShareExpiry(
  input: ShareExpiryInput,
  now = new Date(),
): Date | null {
  if ("expiresAt" in input) {
    const expiresAt = new Date(input.expiresAt);
    const time = expiresAt.getTime();
    return time > now.getTime() && time <= now.getTime() + SHARE_MAX_EXPIRY_MS
      ? expiresAt
      : null;
  }

  switch (input.preset) {
    case "1h":
      return new Date(now.getTime() + 60 * 60 * 1000);
    case "1d":
      return new Date(now.getTime() + 24 * 60 * 60 * 1000);
    case "7d":
      return new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
    case "1m": {
      const expiresAt = new Date(now);
      const day = expiresAt.getDate();
      // Set day to 1 before shifting the month to avoid JS date overflow
      // (e.g. Jan 31 -> Mar 3), then clamp to the target month's last day.
      expiresAt.setDate(1);
      expiresAt.setMonth(expiresAt.getMonth() + 1);
      const daysInTargetMonth = new Date(
        expiresAt.getFullYear(),
        expiresAt.getMonth() + 1,
        0,
      ).getDate();
      expiresAt.setDate(Math.min(day, daysInTargetMonth));
      return expiresAt;
    }
  }
}

export function isShareExpired(
  expiresAt: Date | null | undefined,
  now = new Date(),
) {
  return Boolean(expiresAt && expiresAt.getTime() <= now.getTime());
}
