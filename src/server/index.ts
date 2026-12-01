/**
 * The one place pages, server actions and API routes get the engine and the Clerk from.
 * Owner: Lead.
 *
 * Until Gate C every page runs on fixtures. When the real engine is ready, flip GOATS_DATA to
 * "live" in the environment (or change the line below): nothing else in the app changes.
 */
import "server-only";
import type { Engine } from "@/contracts/engine";
import { fakeEngine } from "@fixtures/fake-engine";
import { realEngine } from "./engine";

export const dataSource: "fixtures" | "live" = process.env.GOATS_DATA === "live" ? "live" : "fixtures";

export const engine: Engine = dataSource === "live" ? realEngine : fakeEngine;
