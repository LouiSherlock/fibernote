import { ApiError } from "@/lib/api-client";

export function queryErrorMessage(error: unknown, fallback: string) {
  return error instanceof ApiError && error.message.trim()
    ? error.message
    : fallback;
}
