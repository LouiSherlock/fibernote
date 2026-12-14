import { createOpenAICompatible } from "@ai-sdk/openai-compatible";
import { z } from "zod";
import { AiError } from "@/lib/ai/errors";

/** Fixed OpenAI-compatible endpoint; the browser never supplies it. */
const DEFAULT_BASE_URL = "https://opencode.ai/inference/go/openai/v1";

/**
 * Models exposed in the picker. Embedding and decision-only models are left
 * out because they cannot answer a note conversation.
 */
export const DEFAULT_AI_MODELS = [
  "deepseek-v4.1-flash",
  "deepseek-v4-pro",
  "glm-5.3",
  "glm-5.3-flash",
  "grok-4.7",
  "gpt-6-luna",
  "gpt-5.6-luna",
  "claude-haiku-5-5",
  "kimi-k3",
  "kimi-k3.1-pro",
  "qwen3.8-max",
  "qwen3.8-flash",
  "qwen3.7-plus",
  "gemini-4-argon",
  "hy4",
  "hy4-flash",
  "minimax-m3",
  "minimax-m3.1-flash",
  "minimax-m4",
  "mimo-v2.6-pro",
  "mimo-v2.6-flash",
  "step-5",
  "longcat-2.5",
  "qwen4-max",
  "glm-5.4",
  "muse-spark-1.2-contributor",
  "muse-spark-1.3-contributor",
  "beam-contributor",
  "subq-savant-1.4-free",
  "muse-ember-1.1-free",
] as const;

export const DEFAULT_AI_MODEL = DEFAULT_AI_MODELS[0];

/*
 * The Go endpoint routes requests with an `x-opencode-session` header. A
 * per-process UUID is enough for routing; operators can pin one with
 * PROVIDER_SESSION if they want a stable session.
 */
const PROVIDER_SESSION =
  process.env.PROVIDER_SESSION?.trim() || crypto.randomUUID();

export const aiProvider = createOpenAICompatible({
  name: "fibernote",
  baseURL: process.env.PROVIDER_BASE_URL?.trim() || DEFAULT_BASE_URL,
  apiKey: process.env.PROVIDER_API_KEY?.trim() || "missing",
  headers: { "x-opencode-session": PROVIDER_SESSION },
});

const modelSchema = z.object({
  model: z.string().max(200).optional(),
});

export function isAiConfigured() {
  return Boolean(process.env.PROVIDER_API_KEY?.trim());
}

export function readProviderAPIKey(): string {
  const apiKey = process.env.PROVIDER_API_KEY?.trim();
  if (!apiKey) {
    throw new AiError(
      "config",
      "服务端尚未配置 AI 服务，请稍后再试。",
    );
  }
  return apiKey;
}

/** Models from `PROVIDER_MODELS` when present, else the curated defaults. */
export function listAiModels(): string[] {
  const configured = process.env.PROVIDER_MODELS?.split(",")
    .map((model) => model.trim())
    .filter(Boolean);
  return configured?.length ? configured : [...DEFAULT_AI_MODELS];
}

export function defaultAiModel(): string {
  const configured = process.env.PROVIDER_MODEL?.trim();
  const models = listAiModels();
  if (configured && models.includes(configured)) return configured;
  return models[0] ?? DEFAULT_AI_MODEL;
}

/**
 * Vision-capable models, from `PROVIDER_VISION_MODELS` (comma separated).
 * When unset the server lets the provider decide instead of blocking images.
 */
export function isVisionModel(model: string): boolean {
  const configured = process.env.PROVIDER_VISION_MODELS?.split(",")
    .map((entry) => entry.trim())
    .filter(Boolean);
  if (!configured?.length) return true;
  return configured.includes(model);
}

/**
 * Validates the browser-selected model against the server allowlist. Unknown
 * or missing values fall back to the server default.
 */
export function readModel(input: unknown): string {
  const parsed = modelSchema.safeParse(input ?? {});
  if (!parsed.success) throw new AiError("invalid-request");
  readProviderAPIKey();

  const requested = parsed.data.model?.trim();
  const models = listAiModels();
  if (requested && models.includes(requested)) return requested;
  return defaultAiModel();
}
