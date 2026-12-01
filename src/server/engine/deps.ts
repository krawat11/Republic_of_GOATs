import type { Clerk, ModerateResult, ModerationKind } from "@/contracts/clerk";
import type { GoatsEventName, GoatsEvents } from "@/contracts/events";
import type { Settings } from "./settings";
import type { Executor } from "./sql";

export type Emit = <K extends GoatsEventName>(name: K, data: GoatsEvents[K]["data"]) => Promise<void>;

export type EngineDeps = {
  db: Executor;
  /** Only the calls the engine makes inline. Failures and timeouts are treated as "queue". */
  clerk: Pick<Clerk, "moderate" | "reviewQuestion">;
  /** Sends a background event after the transaction commits. */
  emit: Emit;
  now?: () => Date;
  /** Tests pin settings; production reads app_settings on every call. */
  settings?: Settings;
};

export type PendingEvent = { [K in GoatsEventName]: { name: K; data: GoatsEvents[K]["data"] } }[GoatsEventName];

/** Inline moderation. The Clerk's contract never silently allows; a crash here means "queue". */
export async function moderate(
  deps: EngineDeps,
  text: string,
  kind: ModerationKind,
  context?: { pollQuestion?: string },
): Promise<Pick<ModerateResult, "decision" | "reason">> {
  try {
    const result = await deps.clerk.moderate(text, kind, context);
    return { decision: result.decision, reason: result.reason };
  } catch (error) {
    console.warn("[engine] moderation unavailable, queueing for review:", (error as Error).message);
    return { decision: "queue", reason: "Moderation unavailable" };
  }
}

export async function flush(deps: EngineDeps, events: PendingEvent[]): Promise<void> {
  for (const event of events) {
    try {
      await deps.emit(event.name, event.data as never);
    } catch (error) {
      // Events are best effort: the nightly jobs pick up anything missed.
      console.warn(`[engine] could not send ${event.name}:`, (error as Error).message);
    }
  }
}
