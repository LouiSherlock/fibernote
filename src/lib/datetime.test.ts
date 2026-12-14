import { describe, expect, it } from "vitest";
import {
  formatAbsoluteDate,
  formatAbsoluteDateTime,
  isOlderThanRelativeWindow,
  RELATIVE_TIME_WINDOW_MS,
} from "./datetime";

describe("formatAbsoluteDate", () => {
  it("renders only the local year, month and day", () => {
    const date = new Date(2026, 0, 2, 3, 4, 5);

    expect(formatAbsoluteDate(date)).toBe("2026年01月02日");
  });
});

describe("formatAbsoluteDateTime", () => {
  it("renders the local time with zero padding", () => {
    const date = new Date(2026, 0, 2, 3, 4, 5);

    expect(formatAbsoluteDateTime(date)).toBe("2026年01月02日 03:04:05");
  });

  it("keeps two-digit values and the hour in 24-hour time", () => {
    const date = new Date(2026, 11, 24, 18, 9, 30);

    expect(formatAbsoluteDateTime(date)).toBe("2026年12月24日 18:09:30");
  });

  it("accepts ISO strings", () => {
    const date = new Date(2026, 5, 7, 23, 59, 59);

    expect(formatAbsoluteDateTime(date.toISOString())).toBe(
      "2026年06月07日 23:59:59",
    );
  });
});

describe("isOlderThanRelativeWindow", () => {
  const now = new Date(2026, 5, 10, 12, 0, 0).getTime();

  it("keeps recent timestamps relative", () => {
    const justNow = new Date(now - 19 * 60 * 60 * 1000);

    expect(isOlderThanRelativeWindow(justNow, now)).toBe(false);
  });

  it("treats exactly 24 hours as relative", () => {
    const boundary = new Date(now - RELATIVE_TIME_WINDOW_MS);

    expect(isOlderThanRelativeWindow(boundary, now)).toBe(false);
  });

  it("switches past 24 hours", () => {
    const older = new Date(now - RELATIVE_TIME_WINDOW_MS - 1000);

    expect(isOlderThanRelativeWindow(older, now)).toBe(true);
  });

  it("ignores invalid dates", () => {
    expect(isOlderThanRelativeWindow("not-a-date", now)).toBe(false);
  });
});
