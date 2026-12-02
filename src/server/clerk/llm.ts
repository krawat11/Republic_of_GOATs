/**
 * The two outside services the Clerk talks to, behind small interfaces so every rule can be
 * tested with a fake: Claude (structured answers) and an embedding model (duplicate search).
 *
 * Claude has no embeddings endpoint; Anthropic recommends Voyage AI, whose voyage-3.5 model
 * returns the 1024-dimension vectors polls.embedding expects.
 */
import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import type { z } from "zod";
import type { Usage } from "./pricing";

export type Effort = "low" | "medium" | "high";

export type StructuredRequest<T> = {
  model: string;
  /** Stable instructions. Cached, so keep anything per-call out of it. */
  system: string;
  /** The per-call material, already wrapped in tags. */
  user: string;
  schema: z.ZodType<T>;
  maxTokens: number;
  timeoutMs: number;
  effort: Effort;
};

export type ModelOutcome<T> =
  | { status: "ok"; output: T; usage: Usage; model: string }
  | { status: "timeout" | "error" | "refused"; usage: Usage; model: string; error: string };

export interface ModelClient {
  structured<T>(request: StructuredRequest<T>): Promise<ModelOutcome<T>>;
}

export type EmbedOutcome =
  | { status: "ok"; vector: number[]; usage: Usage; model: string }
  | { status: "timeout" | "error"; usage: Usage; model: string; error: string };

export interface Embedder {
  embed(text: string, options: { model: string; timeoutMs: number }): Promise<EmbedOutcome>;
}

const NO_USAGE: Usage = { inputTokens: 0, outputTokens: 0 };

// ---------------------------------------------------------------------------
// Claude
// ---------------------------------------------------------------------------

export function anthropicModelClient(apiKey: string): ModelClient {
  // No SDK retries: a retry would blow the 3-second limit. A failure goes to a human instead.
  const client = new Anthropic({ apiKey, maxRetries: 0 });

  return {
    async structured<T>(request: StructuredRequest<T>): Promise<ModelOutcome<T>> {
      const { model } = request;
      try {
        const response = await client.messages.parse(
          {
            model,
            max_tokens: request.maxTokens,
            system: [{ type: "text", text: request.system, cache_control: { type: "ephemeral" } }],
            messages: [{ role: "user", content: request.user }],
            output_config: { format: zodOutputFormat(request.schema), effort: request.effort },
          },
          { timeout: request.timeoutMs },
        );
        const usage: Usage = {
          inputTokens: response.usage.input_tokens + (response.usage.cache_creation_input_tokens ?? 0),
          outputTokens: response.usage.output_tokens,
          cacheReadTokens: response.usage.cache_read_input_tokens ?? 0,
        };
        if (response.stop_reason === "refusal") {
          return { status: "refused", usage, model: response.model, error: "model declined" };
        }
        if (response.stop_reason === "max_tokens" || response.parsed_output == null) {
          return { status: "error", usage, model: response.model, error: `no parsed output (${response.stop_reason})` };
        }
        return { status: "ok", output: response.parsed_output as T, usage, model: response.model };
      } catch (error) {
        if (error instanceof Anthropic.APIConnectionTimeoutError) {
          return { status: "timeout", usage: NO_USAGE, model, error: "timed out" };
        }
        const message = error instanceof Error ? error.message : String(error);
        return { status: "error", usage: NO_USAGE, model, error: message.slice(0, 500) };
      }
    },
  };
}

// ---------------------------------------------------------------------------
// Voyage embeddings
// ---------------------------------------------------------------------------

export function voyageEmbedder(apiKey: string): Embedder {
  return {
    async embed(text, { model, timeoutMs }) {
      try {
        const response = await fetch("https://api.voyageai.com/v1/embeddings", {
          method: "POST",
          headers: { "content-type": "application/json", authorization: `Bearer ${apiKey}` },
          body: JSON.stringify({ input: [text], model, input_type: "document", output_dimension: 1024 }),
          signal: AbortSignal.timeout(timeoutMs),
        });
        if (!response.ok) {
          return { status: "error", usage: NO_USAGE, model, error: `voyage ${response.status}` };
        }
        const body = (await response.json()) as { data?: { embedding?: number[] }[]; usage?: { total_tokens?: number } };
        const vector = body.data?.[0]?.embedding;
        const usage: Usage = { inputTokens: body.usage?.total_tokens ?? 0, outputTokens: 0 };
        if (!vector || vector.length !== 1024) {
          return { status: "error", usage, model, error: "embedding missing or not 1024 dimensions" };
        }
        return { status: "ok", vector, usage, model };
      } catch (error) {
        const timedOut = error instanceof DOMException && (error.name === "TimeoutError" || error.name === "AbortError");
        return {
          status: timedOut ? "timeout" : "error",
          usage: NO_USAGE,
          model,
          error: error instanceof Error ? error.message.slice(0, 500) : String(error),
        };
      }
    },
  };
}
