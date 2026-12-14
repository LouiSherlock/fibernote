"use client";

import { useSyncExternalStore } from "react";
import { Text } from "@astryxdesign/core/Text";
import { Timestamp, type TimestampProps } from "@astryxdesign/core/Timestamp";
import {
  formatAbsoluteDateTime,
  isOlderThanRelativeWindow,
} from "@/lib/datetime";

type NoteTimestampProps = Pick<
  TimestampProps,
  "value" | "format" | "type" | "size" | "color" | "weight" | "hasTooltip"
>;

const subscribeToHydration = () => () => {};

/**
 * True only after the client has hydrated, so the server and the first client
 * render agree; then the clock and the time zone are the client's.
 */
function useHasHydrated() {
  return useSyncExternalStore(
    subscribeToHydration,
    () => true,
    () => false,
  );
}

/**
 * Note dates read as "19小时前" while fresh, then switch to a precise
 * `YYYY年MM月DD日 HH:mm:ss` once older than 24 hours.
 */
export function NoteTimestamp({
  value,
  format = "relative_short",
  type,
  size,
  color,
  weight,
  hasTooltip,
}: NoteTimestampProps) {
  const hasHydrated = useHasHydrated();

  if (hasHydrated && isOlderThanRelativeWindow(value)) {
    return (
      <Text
        type={type ?? "supporting"}
        size={size}
        color={color ?? "secondary"}
        weight={weight}
      >
        {formatAbsoluteDateTime(value)}
      </Text>
    );
  }

  return (
    <Timestamp
      value={value}
      format={format}
      type={type}
      size={size}
      color={color}
      weight={weight}
      hasTooltip={hasTooltip}
    />
  );
}
