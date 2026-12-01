/**
 * Tunable rules, read from app_settings (seeded in the reference-data migration and edited from
 * the admin panel). The defaults below are the launch values and are only used when a key is
 * missing, so a half-seeded database still behaves sensibly.
 */
import { sql } from "drizzle-orm";
import type { Executor } from "./sql";
import { rows } from "./sql";

export type Settings = {
  voice: { exponent: number; capShareOfVoters: number };
  secondsEligibility: { minAccountAgeDays: number; requireVerifiedEmail: boolean; mustHaveVotedInPoll: boolean };
  board: {
    joinShare: number;
    joinPeople: number;
    smallPollVoters: number;
    smallPollJoinPeople: number;
    exitShare: number;
    exitDays: number;
    boardLength: number;
  };
  arguments: { minCaseLength: number; editMinutes: number };
  votes: { changeCooldownHours: number };
  asking: { delegateMinVotes: number; dailyLimitNew: number; dailyLimitProven: number; provenPollVoters: number };
  stars: { maxPerCategory: number; promoteAfterDays: number; promoteTopN: number };
  neckAndNeck: { maxGapShare: number };
  strikes: { windowDays: number; banAfter: number; banDays: number };
  founding: { badgeVoters: number };
};

export const DEFAULT_SETTINGS: Settings = {
  voice: { exponent: 0.5, capShareOfVoters: 0.1 },
  secondsEligibility: { minAccountAgeDays: 3, requireVerifiedEmail: true, mustHaveVotedInPoll: true },
  board: {
    joinShare: 0.02,
    joinPeople: 5,
    smallPollVoters: 50,
    smallPollJoinPeople: 3,
    exitShare: 0.015,
    exitDays: 7,
    boardLength: 10,
  },
  arguments: { minCaseLength: 80, editMinutes: 15 },
  votes: { changeCooldownHours: 24 },
  asking: { delegateMinVotes: 5, dailyLimitNew: 1, dailyLimitProven: 3, provenPollVoters: 50 },
  stars: { maxPerCategory: 6, promoteAfterDays: 30, promoteTopN: 3 },
  neckAndNeck: { maxGapShare: 0.03 },
  strikes: { windowDays: 90, banAfter: 3, banDays: 7 },
  founding: { badgeVoters: 1000 },
};

/** app_settings key -> Settings field. */
const KEYS: Record<string, keyof Settings> = {
  voice: "voice",
  seconds_eligibility: "secondsEligibility",
  board: "board",
  arguments: "arguments",
  votes: "votes",
  asking: "asking",
  stars: "stars",
  neck_and_neck: "neckAndNeck",
  strikes: "strikes",
  founding: "founding",
};

export async function loadSettings(db: Executor): Promise<Settings> {
  const found = await rows<{ key: string; value: unknown }>(db, sql`select key, value from public.app_settings`);
  const settings = structuredClone(DEFAULT_SETTINGS) as Record<keyof Settings, Record<string, unknown>>;
  for (const row of found) {
    const field = KEYS[row.key];
    if (field && row.value && typeof row.value === "object") {
      settings[field] = { ...settings[field], ...(row.value as Record<string, unknown>) };
    }
  }
  return settings as unknown as Settings;
}
