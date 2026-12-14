const HOUR_MS = 60 * 60 * 1000;
export const RELATIVE_TIME_WINDOW_MS = 24 * HOUR_MS;

function pad(value: number) {
  return String(value).padStart(2, "0");
}

/** Local-time `YYYY年MM月DD日 HH:mm:ss`, the format used past the 24h window. */
export function formatAbsoluteDateTime(value: string | number | Date): string {
  const date = value instanceof Date ? value : new Date(value);
  return [
    `${date.getFullYear()}年${pad(date.getMonth() + 1)}月${pad(date.getDate())}日`,
    `${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`,
  ].join(" ");
}

/** Local-time `YYYY年MM月DD日`, for date-only absolute timestamps. */
export function formatAbsoluteDate(value: string | number | Date): string {
  const date = value instanceof Date ? value : new Date(value);
  return `${date.getFullYear()}年${pad(date.getMonth() + 1)}月${pad(date.getDate())}日`;
}

/**
 * Whether a timestamp is old enough to leave relative wording behind.
 * Boundary is strict: exactly 24 hours still reads as relative.
 */
export function isOlderThanRelativeWindow(
  value: string | number | Date,
  now: number = Date.now(),
): boolean {
  const time = value instanceof Date ? value.getTime() : new Date(value).getTime();
  if (Number.isNaN(time)) return false;
  return now - time > RELATIVE_TIME_WINDOW_MS;
}
