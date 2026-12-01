// CI: is src/db (committed) the same schema as what `npm run db:pull` just produced?
// drizzle-kit lists tables, keys and relations in no stable order, so compare the files as
// sorted multisets of lines. Any added, removed or changed column, index or key still shows up.
// Usage: node scripts/db-drift-check.mjs <committed-dir> <fresh-dir>
import { readFileSync } from "node:fs";

const [committed, fresh] = process.argv.slice(2);
let drift = false;
for (const file of ["schema.ts", "relations.ts"]) {
  const lines = (dir) => readFileSync(`${dir}/${file}`, "utf8").split("\n").map((l) => l.trim()).filter(Boolean).sort();
  const a = lines(committed);
  const b = lines(fresh);
  const count = (xs) => xs.reduce((m, x) => m.set(x, (m.get(x) ?? 0) + 1), new Map());
  const ca = count(a);
  const cb = count(b);
  for (const [line, n] of cb) if ((ca.get(line) ?? 0) < n) { drift = true; console.log(`${file} + ${line}`); }
  for (const [line, n] of ca) if ((cb.get(line) ?? 0) < n) { drift = true; console.log(`${file} - ${line}`); }
}
if (drift) {
  console.log("\nsrc/db is out of date with supabase/migrations: run `npm run db:start && npm run db:pull` and commit.");
  process.exit(1);
}
console.log("src/db matches the migrations.");
