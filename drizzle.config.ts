import { defineConfig } from "drizzle-kit";

// The SQL migrations in supabase/migrations are the source of truth.
// src/db/schema.ts is generated FROM the database, never edited by hand:
//   npx supabase start && npm run db:pull
export default defineConfig({
  dialect: "postgresql",
  out: "./src/db",
  schemaFilter: ["public"],
  dbCredentials: {
    url: process.env.DATABASE_URL ?? "postgresql://postgres:postgres@127.0.0.1:54322/postgres",
  },
  introspect: { casing: "camel" },
});
