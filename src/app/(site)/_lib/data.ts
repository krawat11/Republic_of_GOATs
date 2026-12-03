import "server-only";
import { cacheLife } from "next/cache";
import { engine } from "@/server";

/**
 * Guest-view reads, cached. Pages render these for everyone (and for crawlers); anything
 * personal is fetched on the client once the viewer is known. Gate C: the Lead adds cacheTag()
 * per poll so the engine can revalidate on a tally change.
 */
export async function getLanding() {
  "use cache";
  cacheLife("minutes");
  const [rows, nav] = await Promise.all([engine.getLandingRows(null), engine.getNavigation()]);
  return { rows, nav };
}

export async function getNav() {
  "use cache";
  cacheLife("hours");
  return engine.getNavigation();
}

export async function getPoll(slug: string) {
  "use cache";
  cacheLife("minutes");
  const view = await engine.getPollView(slug, null);
  if (!view) return null;
  const [history, args] = await Promise.all([
    engine.getRankHistory(slug),
    engine.listArguments(slug, { sort: "top", limit: 10 }, null),
  ]);
  return { view, history, args };
}

/** Where a renamed poll lives now. Cached so its clock read doesn't break rendering an unknown address. */
export async function getMovedPath(slug: string) {
  "use cache";
  cacheLife("minutes");
  const moved = await engine.resolveSlug(slug);
  return moved?.path ?? null;
}

export async function getCategory(slug: string) {
  "use cache";
  cacheLife("minutes");
  return engine.getCategoryPage(slug, null);
}

export async function getProfile(username: string) {
  "use cache";
  cacheLife("minutes");
  return engine.getProfile(username);
}

export async function getTemplates() {
  "use cache";
  cacheLife("hours");
  return engine.listTemplates();
}

export async function getAllCards() {
  "use cache";
  cacheLife("minutes");
  return (await engine.listPollCards({ limit: 500 })).items;
}
