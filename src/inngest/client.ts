/**
 * The Inngest client. Event names and payloads are fixed in src/contracts/events.ts. The engine
 * sends events with `sendEvent` after its transaction commits; the Clerk's functions handle them.
 * Needs INNGEST_EVENT_KEY and INNGEST_SIGNING_KEY in production (the Dev Server needs neither).
 */
import { Inngest } from "inngest";
import type { GoatsEventName, GoatsEvents } from "@/contracts/events";

export const inngest = new Inngest({ id: "republic-of-goats" });

/** Typed send, so a wrong payload fails the type check instead of a background job. */
export function sendEvent<K extends GoatsEventName>(name: K, data: GoatsEvents[K]["data"]) {
  return inngest.send({ name, data });
}
