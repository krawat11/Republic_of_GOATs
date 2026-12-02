/**
 * Dollar cost of a call, for ai_runs.cost_usd and the monthly budget. Prices are per million
 * tokens (Anthropic first-party list prices, December 2026). An unknown model is priced at the
 * most expensive known rate so the budget errs on the side of stopping early.
 */
type Price = { input: number; output: number; cacheRead?: number };

const PRICES: Record<string, Price> = {
  "claude-haiku-5-5": { input: 0.1, output: 0.5, cacheRead: 0.01 },
  "claude-sonnet-5-5": { input: 2, output: 10, cacheRead: 0.1 },
  "claude-opus-5-5": { input: 4, output: 20, cacheRead: 0.2 },
  "claude-fable-5-2": { input: 8, output: 40, cacheRead: 0.2 },
  "voyage-3.5": { input: 0.06, output: 0 },
  "voyage-3.5-lite": { input: 0.02, output: 0 },
  rules: { input: 0, output: 0 },
};
const FALLBACK: Price = { input: 10, output: 50 };

export type Usage = { inputTokens: number; outputTokens: number; cacheReadTokens?: number };

export function costUsd(model: string, usage: Usage): number {
  const price = PRICES[model] ?? FALLBACK;
  const cached = usage.cacheReadTokens ?? 0;
  const dollars =
    (usage.inputTokens * price.input + usage.outputTokens * price.output + cached * (price.cacheRead ?? price.input)) /
    1_000_000;
  return Math.round(dollars * 1_000_000) / 1_000_000;
}
