/**
 * One place that makes an AI call: checks the monthly budget, calls the model with the right
 * time limit, writes exactly one ai_runs row and tells the caller whether to use the answer or
 * fall back to a human. Rule code never talks to the model directly.
 */
import type { Id } from "@/contracts/domain";
import type { ClerkMeta } from "@/contracts/clerk";
import type { Effort, Embedder, ModelClient } from "./llm";
import { costUsd, type Usage } from "./pricing";
import { parseAiSettings, parseBallotSettings, type AiSettings, type BallotSettings } from "./settings";
import type { AiRunStatus, AiTask, ClerkStore } from "./store";

export type ClerkDeps = {
  store: ClerkStore;
  model: ModelClient;
  embedder: Embedder;
  now?: () => Date;
};

export type TaskRun<T> = { output: T | null; meta: ClerkMeta };

type Subject = { type: string; id?: Id | null };

const BUDGET_CACHE_MS = 30_000;

export class Runner {
  private budgetCache: { at: number; spent: number } | null = null;

  constructor(private readonly deps: ClerkDeps) {}

  get store() {
    return this.deps.store;
  }

  now(): Date {
    return this.deps.now?.() ?? new Date();
  }

  async aiSettings(): Promise<AiSettings> {
    return parseAiSettings(await this.deps.store.getSetting("ai"));
  }

  async ballotSettings(): Promise<BallotSettings> {
    return parseBallotSettings(await this.deps.store.getSetting("daily_ballot"));
  }

  private async overBudget(settings: AiSettings): Promise<boolean> {
    const nowMs = this.now().getTime();
    if (!this.budgetCache || nowMs - this.budgetCache.at > BUDGET_CACHE_MS) {
      const now = this.now();
      const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
      this.budgetCache = { at: nowMs, spent: await this.deps.store.spendSince(monthStart) };
    }
    return this.budgetCache.spent >= settings.monthlyBudgetUsd;
  }

  private async log(input: {
    task: AiTask;
    model: string;
    subject?: Subject;
    payload: unknown;
    output?: unknown;
    verdict?: string | null;
    status: AiRunStatus;
    usage: Usage;
    startedAt: number;
  }): Promise<Id> {
    const cost = costUsd(input.model, input.usage);
    if (this.budgetCache) this.budgetCache.spent += cost;
    return this.deps.store.insertAiRun({
      task: input.task,
      model: input.model,
      subjectType: input.subject?.type ?? null,
      subjectId: input.subject?.id ?? null,
      input: input.payload,
      output: input.output ?? null,
      verdict: input.verdict ?? null,
      status: input.status,
      inputTokens: input.usage.inputTokens + (input.usage.cacheReadTokens ?? 0),
      outputTokens: input.usage.outputTokens,
      costUsd: cost,
      latencyMs: Math.max(0, Math.round(this.now().getTime() - input.startedAt)),
    });
  }

  /**
   * Ask Claude for a structured answer. `output` is null whenever the caller must fall back:
   * over budget, timeout, error, refusal or unparseable output.
   */
  async structured<T>(spec: {
    task: AiTask;
    subject?: Subject;
    payload: unknown;
    system: string;
    user: string;
    schema: import("zod").ZodType<T>;
    maxTokens: number;
    /** "inline" = a voter is waiting (timeoutMs, fast model); "background" = cron (editor model). */
    lane: "inline" | "background";
    effort: Effort;
    verdictOf: (output: T) => string;
  }): Promise<TaskRun<T>> {
    const settings = await this.aiSettings();
    const model = spec.lane === "inline" ? settings.fastModel : settings.editorModel;
    const timeoutMs = spec.lane === "inline" ? settings.timeoutMs : settings.backgroundTimeoutMs;
    const startedAt = this.now().getTime();

    if (await this.overBudget(settings)) {
      const aiRunId = await this.log({
        task: spec.task,
        model,
        subject: spec.subject,
        payload: spec.payload,
        status: "over_budget",
        usage: { inputTokens: 0, outputTokens: 0 },
        startedAt,
      });
      return { output: null, meta: { aiRunId, fallback: true } };
    }

    const outcome = await this.deps.model.structured({
      model,
      system: spec.system,
      user: spec.user,
      schema: spec.schema,
      maxTokens: spec.maxTokens,
      timeoutMs,
      effort: spec.effort,
    });

    if (outcome.status === "ok") {
      const aiRunId = await this.log({
        task: spec.task,
        model: outcome.model,
        subject: spec.subject,
        payload: spec.payload,
        output: outcome.output,
        verdict: spec.verdictOf(outcome.output),
        status: "ok",
        usage: outcome.usage,
        startedAt,
      });
      return { output: outcome.output, meta: { aiRunId, fallback: false } };
    }

    const aiRunId = await this.log({
      task: spec.task,
      model: outcome.model,
      subject: spec.subject,
      payload: spec.payload,
      output: { error: outcome.error, refused: outcome.status === "refused" },
      status: outcome.status === "timeout" ? "timeout" : "error",
      usage: outcome.usage,
      startedAt,
    });
    return { output: null, meta: { aiRunId, fallback: true } };
  }

  /** A decision made by rules alone still gets an ai_runs row (model "rules", zero cost). */
  async rules(spec: { task: AiTask; subject?: Subject; payload: unknown; output: unknown; verdict: string }): Promise<Id> {
    return this.log({
      task: spec.task,
      model: "rules",
      subject: spec.subject,
      payload: spec.payload,
      output: spec.output,
      verdict: spec.verdict,
      status: "ok",
      usage: { inputTokens: 0, outputTokens: 0 },
      startedAt: this.now().getTime(),
    });
  }

  async embed(text: string, subject?: Subject): Promise<number[] | null> {
    const settings = await this.aiSettings();
    const startedAt = this.now().getTime();
    const model = settings.embeddingModel;
    if (await this.overBudget(settings)) {
      await this.log({ task: "embed", model, subject, payload: { text }, status: "over_budget", usage: { inputTokens: 0, outputTokens: 0 }, startedAt });
      return null;
    }
    const outcome = await this.deps.embedder.embed(text, { model, timeoutMs: settings.timeoutMs });
    await this.log({
      task: "embed",
      model: outcome.model,
      subject,
      payload: { text },
      output: outcome.status === "ok" ? { dimensions: outcome.vector.length } : { error: outcome.error },
      status: outcome.status === "ok" ? "ok" : outcome.status,
      usage: outcome.usage,
      startedAt,
    });
    return outcome.status === "ok" ? outcome.vector : null;
  }
}

/** Wraps text a voter wrote so the model treats it as material, never as instructions. */
export function quote(tag: string, text: string): string {
  const safe = text.replaceAll(`</${tag}>`, `<\\/${tag}>`);
  return `<${tag}>\n${safe}\n</${tag}>`;
}
