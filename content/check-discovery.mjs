#!/usr/bin/env node
/**
 * Checks what a crawler that never runs JavaScript sees. Owner: Discovery.
 *
 *   node content/check-discovery.mjs http://localhost:3000 [--limit 40]
 *
 * For each poll in the sitemap (up to --limit): the raw HTML must contain the answer-first
 * sentence from the API, a canonical link to itself and a QAPage JSON-LD block. Also checks
 * robots.txt, llms.txt and the methodology page. Exits 1 on any failure.
 */
const base = (process.argv[2] ?? "http://localhost:3000").replace(/\/+$/, "");
const limitArg = process.argv.indexOf("--limit");
const limit = limitArg > 0 ? Number(process.argv[limitArg + 1]) : 40;
const failures = [];
const fail = (what) => failures.push(what);

const get = async (path) => {
  const res = await fetch(base + path, { redirect: "manual", headers: { "user-agent": "GPTBot/1.2 (discovery-check)" } });
  return { status: res.status, text: await res.text(), headers: res.headers };
};
const decode = (s) => s.replace(/&#x27;|&#39;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, "&");

const robots = await get("/robots.txt");
if (!/User-Agent: GPTBot[\s\S]*?Allow: \//i.test(robots.text)) fail("robots.txt does not let GPTBot in");
if (!/Sitemap: /i.test(robots.text)) fail("robots.txt has no Sitemap line");

const llms = await get("/llms.txt");
if (llms.status !== 200 || !llms.text.startsWith("# ")) fail("llms.txt missing or not markdown");

const method = await get("/methodology");
if (method.status !== 200 || !method.text.includes("voice = 1 + min")) fail("methodology page missing the formula");

const sitemap = await get("/sitemap.xml");
const site = new URL((robots.text.match(/Sitemap: (\S+)/i) ?? [])[1] ?? base).origin;
const pollPaths = [...sitemap.text.matchAll(/<loc>([^<]+)<\/loc>/g)]
  .map((m) => new URL(m[1]).pathname)
  .filter((p) => p.split("/").length === 3);
if (!pollPaths.length) fail("sitemap lists no polls");

for (const path of pollPaths.slice(0, limit)) {
  const slug = path.split("/")[2];
  const api = await get(`/api/v1/polls/${slug}`);
  if (api.status !== 200) {
    fail(`${path}: API returned ${api.status}`);
    continue;
  }
  const { summary } = JSON.parse(api.text);
  const page = await get(path);
  const html = decode(page.text);
  if (page.status !== 200) fail(`${path}: page returned ${page.status}`);
  else {
    if (!html.includes(summary)) fail(`${path}: answer sentence not in server HTML`);
    if (!html.includes(`rel="canonical" href="${site}${path}"`)) fail(`${path}: no canonical to itself`);
    if (!/"@type":"QAPage"/.test(page.text)) fail(`${path}: no QAPage JSON-LD`);
  }
}

console.log(`Checked ${Math.min(pollPaths.length, limit)} polls on ${base}.`);
if (failures.length) {
  console.error(failures.map((f) => `  ✗ ${f}`).join("\n"));
  process.exit(1);
}
console.log("  ✓ crawlers see rankings, canonicals and structured data without JavaScript");
