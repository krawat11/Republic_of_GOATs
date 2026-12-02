/**
 * An Engine made of fixtures. Implements the full contract in src/contracts/engine.ts with
 * in-memory state, so Interface can click through every flow (vote, "Did you mean", "Which
 * Ronaldo?", the lobby, too soon, seconds, cases) before the real engine exists.
 *
 * Owner: Lead. It is NOT the voting rules: numbers on the board never move here. The real
 * rules live in src/server/engine (Engine stream). State resets when the server restarts.
 *
 * Magic inputs for castVote, so every result branch can be reached from the UI:
 *   "ronaldo"   -> which_one          "christiano" -> did_you_mean
 *   "slur"      -> blocked/moderation "flip"       -> too_soon
 *   anything else is counted; a name not on the board lands in the lobby.
 */
import type {
  ArgumentView,
  MyVote,
  PollCard,
  PollView,
} from "@/contracts/domain";
import type { Actor, Engine } from "@/contracts/engine";
import { fixtures, pollFixtures, type PollFixture } from "./index";

const NOW = () => new Date().toISOString();
const uuid = () => crypto.randomUUID();
/** Stable UUID-shaped id from a string. Reads must not use randomness: Cache Components
 *  rejects crypto.randomUUID() while a page prerenders. */
const stableId = (seed: string) => {
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  for (let i = 0; i < seed.length; i++) {
    h1 = Math.imul(h1 ^ seed.charCodeAt(i), 0x01000193) >>> 0;
    h2 = Math.imul(h2 ^ seed.charCodeAt(i), 0x5bd1e995) >>> 0;
  }
  const hex = (h1.toString(16).padStart(8, "0") + h2.toString(16).padStart(8, "0")).repeat(2);
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-a${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
};
const norm = (s: string) =>
  s
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9 ]+/g, " ")
    .replace(/(^| )the( |$)/g, " ")
    .replace(/ +/g, " ")
    .trim();

function allCards(): PollCard[] {
  const l = fixtures.landing;
  const seen = new Map<string, PollCard>();
  for (const c of [
    ...l.daily,
    ...l.neckAndNeck,
    ...l.trending,
    ...l.movers,
    ...l.mostVoted,
    ...(l.forYou ?? []),
    ...fixtures.categoryFootball.stars,
    ...fixtures.categoryFootball.shelves.flatMap((s) => s.polls),
  ]) {
    seen.set(c.slug, c);
  }
  return [...seen.values()];
}

function pollBySlug(slug: string): PollFixture | undefined {
  return pollFixtures.find((p) => p.view.slug === slug);
}

/** A PollView for any card in the fixtures, so every card on the landing page opens. */
function viewFromCard(card: PollCard): PollView {
  const base = fixtures.pollBig.view;
  const leader = card.top[0];
  return {
    ...base,
    id: stableId(`poll:${card.slug}`),
    slug: card.slug,
    path: card.path,
    question: card.question,
    category: card.category,
    subtopic: null,
    tier: card.tier,
    isDaily: card.isDaily,
    askedBy: null,
    totals: { voters: card.voters, weighted: card.voters * 1.28, arguments: card.arguments },
    board: card.top,
    boardSize: card.top.length,
    belowLine: {
      answers: Math.max(0, card.answersInRunning - card.top.length),
      share: 0,
      names: Array.from({ length: Math.min(50, Math.max(0, card.answersInRunning - card.top.length)) }, (_, i) => `Write-in ${i + 1}`),
    },
    record: { merged: 0, removed: 0 },
    updatedAt: card.updatedAt,
    answerSentence: leader
      ? `As of 1 Dec 2026, ${card.voters.toLocaleString("en-GB")} voters rank ${leader.name} first (${Math.round(leader.share * 100)}%).`
      : "Nobody has voted yet. Be the first.",
  };
}

// In-memory state, keyed by `${userId}:${pollSlug}`.
const votes = new Map<string, MyVote>();
const seconds = new Map<string, Set<string>>(); // argumentId -> userIds
const extraArguments = new Map<string, ArgumentView[]>(); // pollSlug -> posted in this session

export const fakeEngine: Engine = {
  async getPollView(slug) {
    const fixture = pollBySlug(slug);
    if (fixture) return fixture.view;
    const card = allCards().find((c) => c.slug === slug);
    return card ? viewFromCard(card) : null;
  },

  async resolveSlug(slug) {
    if (slug === "best-footballer-ever") {
      return { slug: fixtures.pollBig.view.slug, path: fixtures.pollBig.view.path };
    }
    return null;
  },

  async getLandingRows(viewer) {
    const { forYou, ...rest } = fixtures.landing;
    return viewer ? { ...rest, forYou } : rest;
  },

  async getNavigation() {
    return fixtures.navigation;
  },

  async getCategoryPage(categorySlug, viewer) {
    if (categorySlug === "football") {
      return { ...fixtures.categoryFootball, following: Boolean(viewer) && fixtures.categoryFootball.following };
    }
    const ref = fixtures.navigation.flatMap((g) => g.categories).find((c) => c.slug === categorySlug);
    if (!ref) return null;
    const group = fixtures.navigation.find((g) => g.slug === ref.groupSlug);
    const cards = allCards().filter((c) => c.category.slug === categorySlug);
    return {
      category: { ...ref, description: null, groupName: group?.name ?? "" },
      totals: { voters: cards.reduce((n, c) => n + c.voters, 0), polls: cards.length },
      stars: cards.filter((c) => c.tier === "star").slice(0, 6),
      shelves: [],
      following: false,
    };
  },

  async getRankHistory(pollSlug) {
    return pollBySlug(pollSlug)?.history ?? null;
  },

  async suggestAnswers(pollSlug, prefix) {
    const q = norm(prefix);
    if (!q) return [];
    const fixture = pollBySlug(pollSlug);
    const fromBoard = (fixture?.view.board ?? []).map((b) => ({
      answerId: b.answerId,
      entityId: null,
      name: b.name,
      hint: null,
      source: "poll" as const,
    }));
    const library = fixtures.pollBig.options?.typeahead ?? [];
    const seen = new Set<string>();
    return [...fromBoard, ...library]
      .filter((o) => norm(o.name).includes(q))
      .filter((o) => (seen.has(o.name) ? false : (seen.add(o.name), true)))
      .sort((a, b) => Number(!norm(a.name).startsWith(q)) - Number(!norm(b.name).startsWith(q)))
      .slice(0, 5);
  },

  async listArguments(pollSlug, options, viewer) {
    const fixture = pollBySlug(pollSlug);
    let items = [...(extraArguments.get(pollSlug) ?? []), ...(fixture?.arguments ?? [])];
    if (options.answerId) items = items.filter((a) => a.answer.answerId === options.answerId);
    if (options.sort === "top") items.sort((a, b) => b.seconds - a.seconds);
    if (options.sort === "new") items.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    if (options.sort === "other_side" && viewer) {
      const mine = votes.get(`${viewer.userId}:${pollSlug}`)?.answerId ?? fixture?.myVote?.answerId;
      items = items.filter((a) => a.answer.answerId !== mine);
    }
    items = items.map((a) => {
      const set = seconds.get(a.id);
      return { ...a, seconds: a.seconds + (set?.size ?? 0), secondedByMe: Boolean(viewer && set?.has(viewer.userId)) };
    });
    const limit = options.limit ?? 20;
    const start = options.cursor ? Number(options.cursor) : 0;
    const page = items.slice(start, start + limit);
    return { items: page, nextCursor: start + limit < items.length ? String(start + limit) : null };
  },

  async listReplies(argumentId) {
    const replies = pollFixtures.flatMap((p) => p.replies ?? []).filter((r) => r.argumentId === argumentId);
    return { items: replies, nextCursor: null };
  },

  async getProfile(username) {
    return username === fixtures.profile.username ? fixtures.profile : null;
  },

  async search(query) {
    const q = norm(query);
    if (!q) return { query, polls: [], categories: [], askSuggestion: null };
    const polls = allCards().filter(
      (c) => norm(c.question).includes(q) || c.top.some((t) => norm(t.name).includes(q)),
    );
    const categories = fixtures.navigation.flatMap((g) => g.categories).filter((c) => norm(c.name).includes(q));
    return {
      query,
      polls,
      categories,
      askSuggestion:
        polls.length || categories.length
          ? null
          : { templateKey: "greatest-of-all-time", slotValues: [query], question: `Who is the greatest ${query} of all time?` },
    };
  },

  async listTemplates() {
    return fixtures.templates;
  },

  async listPollCards(options) {
    let cards = allCards();
    if (options.categorySlug) cards = cards.filter((c) => c.category.slug === options.categorySlug);
    return { items: cards.slice(0, options.limit ?? 100), nextCursor: null };
  },

  async getMyVote(pollSlug, actor) {
    return votes.get(`${actor.userId}:${pollSlug}`) ?? pollBySlug(pollSlug)?.myVote ?? null;
  },

  async getAskEligibility() {
    return { isDelegate: true, votesNeeded: 0, dailyLimit: 1, remainingToday: 1 };
  },

  async listNotifications() {
    return {
      items: [
        {
          id: stableId("notification:welcome"),
          kind: "seconds_received",
          text: "Your case got 12 seconds. Your voice now counts ×4.5",
          path: fixtures.pollBig.view.path,
          readAt: null,
          createdAt: "2026-12-01T12:00:00.000Z",
        },
      ],
      nextCursor: null,
    };
  },

  async castVote(actor, input) {
    const view = await this.getPollView(input.pollSlug);
    if (!view) return { kind: "blocked", reason: "poll_not_live", message: "This poll isn't open." };
    const text = norm(input.text);
    const options = fixtures.pollBig.options;
    if (!input.answerId && !input.entityId) {
      if (text === "ronaldo" && options) return { kind: "which_one", options: options.whichOne };
      if (text === "christiano" && options && !input.confirmNew) return { kind: "did_you_mean", options: options.whichOne.slice(0, 1) };
      if (text === "slur") return { kind: "blocked", reason: "moderation", message: "That answer can't go on the ballot." };
      if (text === "flip") return { kind: "too_soon", retryAt: new Date(Date.now() + 86_400_000).toISOString() };
    }
    const key = `${actor.userId}:${input.pollSlug}`;
    const previous = votes.get(key);
    const onBoard = view.board.find(
      (b) => b.answerId === input.answerId || norm(b.name) === text,
    );
    const name = onBoard?.name ?? input.text.trim();
    if (previous && previous.name === name) return { kind: "same_answer", vote: previous };
    const vote: MyVote = {
      answerId: onBoard?.answerId ?? input.answerId ?? uuid(),
      name,
      voice: 1,
      listed: Boolean(onBoard),
      votesToBoard: onBoard ? null : Math.max(1, Math.ceil(view.totals.voters * 0.02) - 1),
      canChangeAt: new Date(Date.now() + 86_400_000).toISOString(),
      castAt: NOW(),
    };
    votes.set(key, vote);
    let argumentId: string | null = null;
    if (input.argument?.trim()) {
      const posted = await this.postArgument(actor, { pollSlug: input.pollSlug, body: input.argument });
      if (posted.kind === "posted") argumentId = posted.argument.id;
    }
    return { kind: "counted", vote, switched: Boolean(previous), argumentId };
  },

  async postArgument(actor, input) {
    const vote = await this.getMyVote(input.pollSlug, actor);
    if (!vote) return { kind: "must_vote_first" };
    const now = new Date();
    const argument: ArgumentView = {
      id: uuid(),
      pollSlug: input.pollSlug,
      author: { username: fixtures.viewer.signedIn.username, voterNumber: fixtures.viewer.signedIn.voterNumber },
      answer: { answerId: vote.answerId, name: vote.name },
      switchedTo: null,
      kind: input.body.trim().length >= 80 ? "case" : "comment",
      body: input.body.trim(),
      updateNote: null,
      updateNoteAt: null,
      seconds: 0,
      authorVoice: vote.voice,
      replyCount: 0,
      createdAt: now.toISOString(),
      editableUntil: new Date(now.getTime() + 15 * 60_000).toISOString(),
      secondedByMe: false,
      isMine: true,
    };
    extraArguments.set(input.pollSlug, [argument, ...(extraArguments.get(input.pollSlug) ?? [])]);
    return { kind: "posted", argument };
  },

  async editArgument(_actor, input) {
    for (const list of extraArguments.values()) {
      const i = list.findIndex((a) => a.id === input.argumentId);
      if (i >= 0) {
        if (Date.parse(list[i].editableUntil) < Date.now()) return { kind: "locked", lockedAt: list[i].editableUntil };
        list[i] = { ...list[i], body: input.body };
        return { kind: "edited", argument: list[i] };
      }
    }
    return { kind: "not_found" };
  },

  async addArgumentUpdate() {
    return { kind: "ok" };
  },

  async deleteArgument(_actor, argumentId) {
    for (const [slug, list] of extraArguments) {
      extraArguments.set(slug, list.filter((a) => a.id !== argumentId));
    }
    return { kind: "ok" };
  },

  async secondArgument(actor, argumentId) {
    const all = [...pollFixtures.flatMap((p) => p.arguments), ...[...extraArguments.values()].flat()];
    const argument = all.find((a) => a.id === argumentId);
    if (!argument) return { kind: "not_found" };
    if (argument.isMine) return { kind: "own_argument" };
    const set = seconds.get(argumentId) ?? new Set<string>();
    if (set.has(actor.userId)) set.delete(actor.userId);
    else set.add(actor.userId);
    seconds.set(argumentId, set);
    return { kind: "ok", seconds: argument.seconds + set.size, counted: true, secondedByMe: set.has(actor.userId) };
  },

  async postReply(_actor, input) {
    return {
      kind: "posted",
      reply: {
        id: uuid(),
        argumentId: input.argumentId,
        author: { username: fixtures.viewer.signedIn.username, voterNumber: fixtures.viewer.signedIn.voterNumber },
        body: input.body,
        likes: 0,
        likedByMe: false,
        createdAt: NOW(),
      },
    };
  },

  async likeReply() {
    return { kind: "ok" };
  },
  async flagSameAs() {
    return { kind: "ok" };
  },
  async report() {
    return { kind: "ok" };
  },

  async submitQuestion(_actor, input) {
    const template = fixtures.templates.find((t) => t.key === input.templateKey);
    if (!template) return { kind: "rejected", reason: "That template doesn't exist." };
    const question = input.slotValues.reduce((q, v, i) => q.replace(`{${i}}`, v), template.pattern);
    const duplicate = allCards().find((c) => norm(c.question) === norm(question));
    if (duplicate) return { kind: "duplicate", existing: duplicate };
    const slug = norm(question).replace(/ /g, "-");
    const category = fixtures.navigation.flatMap((g) => g.categories).find((c) => c.slug === input.categorySlug);
    if (!category) return { kind: "rejected", reason: "Pick a category." };
    return {
      kind: "live",
      poll: {
        slug,
        path: `/${category.slug}/${slug}`,
        question,
        category,
        tier: "niche",
        isDaily: false,
        top: [],
        answersInRunning: 0,
        voters: 0,
        arguments: 0,
        badge: null,
        updatedAt: NOW(),
      },
    };
  },

  async setFollow() {
    return { kind: "ok" };
  },
  async markNotificationsRead() {
    return { kind: "ok" };
  },

  voice(u, N) {
    return 1 + Math.min(Math.sqrt(Math.max(0, u)), 0.1 * Math.max(0, N));
  },
};

/** Handy for stories and tests: a stable signed-in actor. */
export const fakeActor: Actor = { userId: fixtures.viewer.signedIn.userId };
