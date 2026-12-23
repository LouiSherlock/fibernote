import {
  APICallError,
  createDownload,
  generateText,
  RetryError,
  streamText,
  type ModelMessage,
  type StopCondition,
  type ToolSet,
} from "ai";
import { AiError } from "@/lib/ai/errors";
import { MAX_IMAGE_BYTES } from "@/lib/ai/image-utils";
import { createProxyFetch } from "@/lib/ai/proxy-fetch";
import { aiProvider, readProviderAPIKey } from "@/lib/ai/settings";
import { getStorageProxyUrl } from "@/lib/storage";

const proxyUrl = getStorageProxyUrl();
// Our whitelisted image parts may point at private S3 signed URLs; the AI SDK
// downloads them server-side before sending them to vision models. Reuse the
// storage proxy locally and bound each download to the image upload limit.
const aiDownload = createDownload({
  maxBytes: MAX_IMAGE_BYTES,
  ...(proxyUrl ? { fetch: createProxyFetch(proxyUrl) } : {}),
});

export type ChatMessage = {
  role: "system" | "user" | "assistant";
  content: string;
};

type ChatOptions = {
  messages: ChatMessage[];
  /** Ask the provider for a JSON object response. */
  json?: boolean;
  timeoutMs?: number;
  /** Caller's abort signal (client disconnect, page navigation). */
  signal?: AbortSignal;
  tools?: ToolSet;
  stopWhen?: StopCondition<ToolSet>;
};

function failure(status: number): AiError {
  if (status === 401 || status === 403) {
    return new AiError(
      "config",
      `AI 服务鉴权失败（HTTP ${status}），请检查服务端配置。`,
    );
  }
  if (status === 429) {
    return new AiError(
      "upstream",
      "AI 服务限流（HTTP 429），请稍后重试。",
      503,
    );
  }
  return new AiError(
    "upstream",
    `AI 服务请求失败（HTTP ${status}），请稍后重试。`,
  );
}

function transportError(error: unknown): AiError {
  const name = error instanceof Error ? error.name : "";
  if (name === "TimeoutError" || name === "AbortError") {
    return new AiError("timeout", "AI 服务响应超时，请稍后重试。");
  }
  return new AiError(
    "upstream",
    "无法连接 AI 服务，请检查网络后重试。",
  );
}

/** Maps AI SDK provider failures to the errors the routes already speak. */
function providerError(error: unknown): AiError {
  if (RetryError.isInstance(error)) return providerError(error.lastError);
  if (APICallError.isInstance(error)) {
    return typeof error.statusCode === "number"
      ? failure(error.statusCode)
      : new AiError("upstream", "无法连接 AI 服务，请稍后重试。");
  }
  return transportError(error);
}

/** Recognizes provider transport failures without masking unrelated errors. */
export function asAiError(error: unknown): AiError | null {
  if (RetryError.isInstance(error)) return asAiError(error.lastError);
  if (APICallError.isInstance(error)) return providerError(error);
  if (error instanceof Error) {
    if (error.name === "TimeoutError" || error.name === "AbortError") {
      return transportError(error);
    }
  }
  return null;
}

/**
 * One chat completion through the AI SDK's OpenAI-compatible provider. The
 * provider key stays on the server; only the selected model varies.
 */
export async function chatCompletion(
  model: string,
  options: ChatOptions,
): Promise<{ content: string }> {
  readProviderAPIKey();

  const system = options.messages
    .filter((message) => message.role === "system")
    .map((message) => message.content)
    .filter(Boolean)
    .join("\n\n");
  const messages = options.messages
    .filter((message) => message.role !== "system")
    .map((message) => ({
      role: message.role as "user" | "assistant",
      content: message.content,
    }));

  let result: Awaited<ReturnType<typeof generateText>>;
  try {
    result = await generateText({
      model: aiProvider.chatModel(model),
      ...(system ? { system } : {}),
      messages,
      ...(options.json ? { responseFormat: { type: "json" as const } } : {}),
      maxRetries: 0,
      timeout: options.timeoutMs ?? 60_000,
      experimental_download: aiDownload,
      ...(options.signal ? { abortSignal: options.signal } : {}),
    });
  } catch (error) {
    throw providerError(error);
  }

  if (!result.text.trim()) {
    throw new AiError("invalid-output", "AI 没有返回内容，请稍后重试。");
  }
  return { content: result.text };
}

export function streamChatCompletion(
  model: string,
  messages: ModelMessage[],
  options: Omit<ChatOptions, "messages" | "json"> = {},
) {
  readProviderAPIKey();

  const system = messages
    .filter(
      (message) => message.role === "system" && typeof message.content === "string",
    )
    .map((message) => message.content)
    .filter(Boolean)
    .join("\n\n");
  const chatMessages = messages.filter((message) => message.role !== "system");

  try {
    return streamText({
      model: aiProvider.chatModel(model),
      ...(system ? { system } : {}),
      messages: chatMessages,
      // The provider occasionally drops an idle upstream connection before the
      // first chunk. The SDK only retries attempts without output, so this is
      // safe even with client-side tool calls.
      maxRetries: 1,
      timeout: options.timeoutMs ?? 60_000,
      experimental_download: aiDownload,
      ...(options.signal ? { abortSignal: options.signal } : {}),
      ...(options.tools ? { tools: options.tools } : {}),
      ...(options.stopWhen ? { stopWhen: options.stopWhen } : {}),
      onError: ({ error }) => providerError(error),
    });
  } catch (error) {
    throw providerError(error);
  }
}
