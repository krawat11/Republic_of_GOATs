# Setup: accounts and keys for Gate A

Gate A needs Google sign-in working on a Vercel preview. That takes four free accounts and about
30 minutes. Keys go straight into Supabase, Vercel and GitHub settings. **Never paste a key into
the repo or into chat.**

## 1. Supabase project

1. Sign in at [supabase.com](https://supabase.com) with GitHub. New project:
   - Name `republic-of-goats`. Skip "Connect GitHub" (our Deploy migrations workflow does that job).
   - Database password: letters and numbers only (symbols must be percent-encoded in
     `DATABASE_URL`). Save it in your password manager.
   - Region: the live project is in West EU (Ireland), `eu-west-1`. `vercel.json` pins Vercel
     functions to Dublin (`dub1`) so they sit next to the database. If you ever move the
     database, change that region to match.
   - Data access: tick all three (Data API, grant API access to new tables, RLS on new tables).
     Without the grant, the server cannot read `users` and sign-in fails. Our migrations
     revoke every browser write anyway.
   - Leave Advanced configuration alone.
2. Note the **project ref**: the `xxxx` in `https://xxxx.supabase.co`. This one is not secret.
3. Project Settings > API keys: you will copy the **publishable** key and the **secret** key in step 4.
4. Connect (top bar) > ORMs or Connection string > **Transaction pooler** (port 6543). This is `DATABASE_URL`.
5. Authentication > URL Configuration:
   - Site URL: `https://republicofgoats.com`
   - Redirect URLs: add `http://localhost:3000/**`, `https://*-krawat11s-projects.vercel.app/**`
     (use the preview domain Vercel shows you if it differs) and `https://republicofgoats.com/**`

## 2. Google sign-in

1. [console.cloud.google.com](https://console.cloud.google.com) > new project `Republic of GOATs`.
2. APIs & Services > OAuth consent screen (Google Auth Platform): External, app name
   `Republic of GOATs`, your support email, authorised domain `republicofgoats.com` (Google
   rejects `supabase.co`; it isn't needed). Branding needs a home page, `/privacy` and `/terms`
   link before Publish unlocks. Scopes: `openid`, `email`, `profile` only. Publish the app
   (testing mode only lets listed test users sign in). Done 2026-12-02: project `republic-of-goats`.
3. Credentials > Create credentials > OAuth client ID > Web application.
   - Authorised JavaScript origins: `https://republicofgoats.com`, `http://localhost:3000`
   - Authorised redirect URI: `https://<project-ref>.supabase.co/auth/v1/callback`
4. Copy the client ID and secret into Supabase > Authentication > Sign In / Providers > Google,
   and enable it. They stay in Supabase; the app never sees them.

## 3. Vercel

1. [vercel.com](https://vercel.com) > Add New > Project > import `krawat11/Republic_of_GOATs`.
   Framework: Next.js. No build settings to change.
2. Settings > Environment Variables, for Production and Preview:

   | Name | Value |
   | --- | --- |
   | `NEXT_PUBLIC_SUPABASE_URL` | `https://<project-ref>.supabase.co` |
   | `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | the publishable key |
   | `SUPABASE_SECRET_KEY` | the secret key (mark as Sensitive) |
   | `DATABASE_URL` | the transaction pooler string with your password (Sensitive) |
   | `NEXT_PUBLIC_SITE_URL` | `https://republicofgoats.com` |

3. Domains: add `republicofgoats.com` and follow Vercel's DNS steps at your registrar.

## 4. Apply the schema

Easiest: step 5, then re-run the "Deploy migrations" workflow from the Actions tab.
By hand instead: `npx supabase link --project-ref <ref>` then `npx supabase db push --remote --include-seed` (the seed adds the 160 launch polls and is safe to re-run).

## 5. GitHub settings

1. Settings > Secrets and variables > Actions > New repository secret, three times:
   - `SUPABASE_ACCESS_TOKEN`: from supabase.com > Account > Access Tokens
   - `SUPABASE_PROJECT_REF`: the project ref
   - `SUPABASE_DB_PASSWORD`: the database password from step 1
2. Settings > Branches > add a rule for `main`: require a pull request, require the
   `Types, lint, tests, build` and `Migrations, RLS tests, schema drift` checks.

## 6. Check Gate A

Open the Vercel preview of the foundation PR, press **Register to vote**, continue with Google.
You should land back on the home page showing `Voter #1 · @yourname`. Then, in Supabase > Table
Editor > `users`, set your `role` to `owner`: that makes you the Speaker.

## 7. The Clerk (after Gate A)

Add these to Vercel (Production and Preview, all marked Sensitive). Until they exist, every AI
check falls back to "queue for a human", so nothing breaks.

| Name | Where to get it |
| --- | --- |
| `ANTHROPIC_API_KEY` | [console.anthropic.com](https://console.anthropic.com) > API keys. Set a monthly spend limit there too (the app caps itself at $50 a month by default). |
| `VOYAGE_API_KEY` | [voyageai.com](https://www.voyageai.com) > API keys. Used only for spotting duplicate questions. |
| `INNGEST_EVENT_KEY`, `INNGEST_SIGNING_KEY` | Easiest: Vercel > Integrations > Inngest, which adds both. Otherwise [app.inngest.com](https://app.inngest.com) > your app > Manage. |

## Later phases

Upstash and Cloudflare Turnstile
(Engine, week 8), Resend (email links, Gate C), Sentry and PostHog (week 8). The Lead will send
steps for each when the stream that needs it starts.
