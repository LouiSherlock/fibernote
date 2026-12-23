export type AiAssistantMessageStatus =
  | "streaming"
  | "waiting_for_tool"
  | "completed"
  | "aborted"
  | "failed";

type AssistantMessageLike = {
  parts?: unknown;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function hasPendingToolCall(message: AssistantMessageLike) {
  if (!Array.isArray(message.parts)) return false;
  return message.parts.some((part) => {
    if (!isRecord(part) || typeof part.type !== "string") return false;
    const isTool = part.type === "dynamic-tool" || part.type.startsWith("tool-");
    return (
      isTool &&
      (part.state === "input-streaming" || part.state === "input-available")
    );
  });
}

export function settleAbortedMessageParts<T>(parts: T[]): T[] {
  return parts.flatMap((part) => {
    if (!isRecord(part) || typeof part.type !== "string") return [part];
    const isTool = part.type === "dynamic-tool" || part.type.startsWith("tool-");
    if (
      (isTool && part.state === "input-streaming") ||
      (part.type === "reasoning" && part.state === "streaming")
    ) {
      return [];
    }
    if (part.type === "text" && part.state === "streaming") {
      return [{ ...part, state: "done" } as T];
    }
    return [part];
  });
}

export function isPendingToolPart(part: unknown): boolean {
  if (!isRecord(part) || typeof part.type !== "string") return false;
  const isTool = part.type === "dynamic-tool" || part.type.startsWith("tool-");
  if (!isTool) return false;
  return (
    part.state !== "output-available" &&
    part.state !== "output-error" &&
    part.state !== "output-denied"
  );
}

/** Converts every non-terminal tool part into an explicit error output. */
export function failPendingToolParts<T>(parts: T[], errorText: string): T[] {
  return parts.map((part) => {
    if (!isPendingToolPart(part)) return part;
    return {
      ...(part as Record<string, unknown>),
      state: "output-error",
      errorText,
    } as T;
  });
}

/** Normalizes unfinished tool calls on assistant messages (e.g. on history load). */
export function settleConversationToolParts<
  T,
  M extends { role: string; parts: T[] },
>(messages: M[], errorText: string): M[] {
  return messages.map((message) => {
    if (message.role !== "assistant") return message;
    if (!message.parts.some((part) => isPendingToolPart(part))) return message;
    return { ...message, parts: failPendingToolParts(message.parts, errorText) };
  });
}

export function hasPendingAssistantToolParts(
  messages: Array<{ role: string; parts: readonly unknown[] }>,
): boolean {
  return messages.some(
    (message) =>
      message.role === "assistant" &&
      message.parts.some((part) => isPendingToolPart(part)),
  );
}

export function getAssistantMessageStatus(input: {
  isAborted: boolean;
  isCancelled?: boolean;
  outcome: "completed" | "failed" | "aborted" | "unknown";
  message: AssistantMessageLike;
}): AiAssistantMessageStatus {
  if (
    input.isAborted ||
    input.isCancelled ||
    input.outcome === "aborted" ||
    input.outcome === "unknown"
  ) {
    return "aborted";
  }
  if (input.outcome === "failed") return "failed";
  return hasPendingToolCall(input.message) ? "waiting_for_tool" : "completed";
}
