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
