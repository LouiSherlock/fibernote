import type { ModelMessage } from "ai";

export const MAX_MODEL_CONTEXT_MESSAGES = 40;

/**
 * Keeps a trailing window of ModelMessages for the model call, starting on a
 * user message boundary so assistant tool calls and their subsequent tool
 * results are never split across the cut point.
 * Stored conversation history in Postgres and the UI is unaffected.
 */
export function selectModelContextWindow(
  messages: ModelMessage[],
  maxMessages: number = MAX_MODEL_CONTEXT_MESSAGES,
): ModelMessage[] {
  if (maxMessages < 1 || messages.length <= maxMessages) return messages;

  const startIndex = messages.length - maxMessages;
  for (let index = startIndex; index < messages.length; index++) {
    if (messages[index].role === "user") return messages.slice(index);
  }

  // No user message inside the tail window: back up to the nearest user
  // boundary rather than cutting between a tool call and its result.
  for (let index = startIndex - 1; index >= 0; index--) {
    if (messages[index].role === "user") return messages.slice(index);
  }

  return messages.slice(-maxMessages);
}
