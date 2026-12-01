/**
 * createEngine: the Engine and EngineJobs contracts (src/contracts/engine.ts) over Postgres.
 * Dependencies are injected so tests run it against a throwaway database with a fixed clock,
 * fake Clerk and recorded events.
 */
import type { Engine, EngineJobs } from "@/contracts/engine";
import { askEligibility, publishBallotCandidate, submitQuestion } from "./asking";
import type { EngineDeps } from "./deps";
import { mergeAnswers, recomputeTallies, unmergeAnswer, writeSnapshots } from "./jobs";
import {
  categoryPage,
  landingRows,
  listArguments,
  listPollCards,
  listReplies,
  navigation,
  notifications,
  profile,
  rankHistory,
  resolveSlug,
  search,
  suggest,
  templates,
} from "./reads";
import { voice } from "./rules";
import { DEFAULT_SETTINGS, loadSettings } from "./settings";
import { one } from "./sql";
import { sql } from "drizzle-orm";
import type { Ctx } from "./tally";
import { myVote, pollView } from "./views";
import * as writes from "./writes";
import type { Env } from "./writes";

export type GoatsEngine = Engine & EngineJobs;

export function createEngine(deps: EngineDeps): GoatsEngine {
  const clock = deps.now ?? (() => new Date());
  const env = async (): Promise<Env> => ({
    deps,
    now: clock(),
    settings: deps.settings ?? (await loadSettings(deps.db)),
  });
  const read = async (): Promise<Ctx> => {
    const e = await env();
    return { tx: deps.db, now: e.now, settings: e.settings };
  };
  const viewerId = (viewer?: { userId: string } | null) => viewer?.userId ?? null;

  const engine: GoatsEngine = {
    // ----- Reads -----
    async getPollView(slug) {
      return pollView(await read(), slug);
    },
    async resolveSlug(slug) {
      return resolveSlug(await read(), slug);
    },
    async getLandingRows(viewer) {
      return landingRows(await read(), viewerId(viewer));
    },
    async getNavigation() {
      return navigation(await read());
    },
    async getCategoryPage(categorySlug, viewer) {
      return categoryPage(await read(), categorySlug, viewerId(viewer));
    },
    async getRankHistory(pollSlug) {
      return rankHistory(await read(), pollSlug);
    },
    async suggestAnswers(pollSlug, prefix) {
      return suggest(await read(), pollSlug, prefix);
    },
    async listArguments(pollSlug, options, viewer) {
      return listArguments(await read(), pollSlug, options, viewerId(viewer));
    },
    async listReplies(argumentId, options, viewer) {
      return listReplies(await read(), argumentId, options, viewerId(viewer));
    },
    async getProfile(username) {
      return profile(await read(), username);
    },
    async search(query) {
      return search(await read(), query);
    },
    async listTemplates() {
      return templates(await read());
    },
    async listPollCards(options) {
      return listPollCards(await read(), options);
    },

    // ----- Reads for a signed-in voter -----
    async getMyVote(pollSlug, actor) {
      const ctx = await read();
      const poll = await one<{ id: string }>(deps.db, sql`select id from public.polls where slug = ${pollSlug}`);
      return poll ? myVote(ctx, poll.id, actor.userId) : null;
    },
    async getAskEligibility(actor) {
      return askEligibility(await env(), actor.userId);
    },
    async listNotifications(actor, options) {
      return notifications(await read(), actor.userId, options);
    },

    // ----- Writes -----
    async castVote(actor, input, signals) {
      const e = await env();
      return writes.castVote(e, actor.userId, input, signals, (body) =>
        writes.postArgument(e, actor.userId, { pollSlug: input.pollSlug, body }, signals),
      );
    },
    async postArgument(actor, input, signals) {
      return writes.postArgument(await env(), actor.userId, input, signals);
    },
    async editArgument(actor, input) {
      return writes.editArgument(await env(), actor.userId, input);
    },
    async addArgumentUpdate(actor, input) {
      return writes.addArgumentUpdate(await env(), actor.userId, input);
    },
    async deleteArgument(actor, argumentId) {
      return writes.deleteArgument(await env(), actor.userId, argumentId);
    },
    async secondArgument(actor, argumentId, signals) {
      return writes.secondArgument(await env(), actor.userId, argumentId, signals);
    },
    async postReply(actor, input) {
      return writes.postReply(await env(), actor.userId, input);
    },
    async likeReply(actor, replyId) {
      return writes.likeReply(await env(), actor.userId, replyId);
    },
    async flagSameAs(actor, input) {
      return writes.flagSameAs(await env(), actor.userId, input);
    },
    async report(actor, input) {
      return writes.report(await env(), actor.userId, input);
    },
    async submitQuestion(actor, input) {
      return submitQuestion(await env(), actor.userId, input);
    },
    async setFollow(actor, input) {
      return writes.setFollow(await env(), actor.userId, input);
    },
    async markNotificationsRead(actor, ids) {
      return writes.markNotificationsRead(await env(), actor.userId, ids);
    },

    // ----- Pure rules -----
    voice(u, N) {
      return voice(u, N, (deps.settings ?? DEFAULT_SETTINGS).voice);
    },

    // ----- Jobs -----
    async recomputeTallies(options) {
      return recomputeTallies(await env(), options);
    },
    async writeSnapshots(date) {
      return writeSnapshots(await env(), date);
    },
    async mergeAnswers(input) {
      return mergeAnswers(await env(), input);
    },
    async unmergeAnswer(input) {
      return unmergeAnswer(await env(), input);
    },
    async publishBallotCandidate(candidateId) {
      return publishBallotCandidate(await env(), candidateId);
    },
  };
  return engine;
}
