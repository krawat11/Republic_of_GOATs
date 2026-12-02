-- Republic of GOATs: core schema.
-- Owner: Lead. Contract 1 (database schema). Change only through a contract PR.
--
-- Raw facts (votes, argument_upvotes) are the source of truth. poll_tallies and the counters on
-- polls/arguments are derived and can always be rebuilt by the nightly recompute.
-- Every write goes through server code (the engine, using the service role). Browsers never write.

-- ---------------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------------

-- Answer normalising, shared by SQL (indexes, seed) and the engine (src/lib/normalise.ts must match).
-- lowercase, strip accents, punctuation to spaces, drop the word "the", collapse whitespace.
create or replace function public.normalise(input text)
returns text
language sql
immutable
parallel safe
set search_path = ''
as $$
  select btrim(
    regexp_replace(
      regexp_replace(
        regexp_replace(
          lower(extensions.unaccent('extensions.unaccent'::regdictionary, coalesce(input, ''))),
          '[^a-z0-9 ]+', ' ', 'g'),
        '(^| )the( |$)', ' ', 'g'),
      ' +', ' ', 'g'));
$$;

create or replace function public.touch_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- People
-- ---------------------------------------------------------------------------

-- Our fields for a signed-up voter. Identity (email, Google) lives in auth.users.
-- A row is created automatically on sign-up (see the auth migration).
create table public.users (
  id uuid primary key references auth.users (id) on delete cascade,
  username extensions.citext not null unique
    check (username::text ~ '^[a-z0-9_]{3,24}$'),
  display_name text check (char_length(display_name) <= 60),
  voter_number bigint generated always as identity unique,   -- "Voter #00,412"
  role public.user_role not null default 'voter',
  email_verified_at timestamptz,
  trust_level smallint not null default 0,                   -- 0 new, raised by engine trust rules
  strikes smallint not null default 0,                       -- cached count of strikes in the last 90 days
  is_banned boolean not null default false,                  -- proven fake account: no voting at all
  posting_banned_until timestamptz,                          -- 3 strikes in 90 days: 7-day posting ban
  rulebook_seen_at timestamptz,                              -- null = show the Rulebook once after first sign-up
  email_digest boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger users_touch before update on public.users
  for each row execute function public.touch_updated_at();

create table public.strikes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users (id) on delete cascade,
  reason text not null,
  argument_id uuid,                                          -- the removed argument, when there is one
  created_by uuid references public.users (id) on delete set null,
  created_at timestamptz not null default now()
);
create index strikes_user_recent on public.strikes (user_id, created_at desc);

-- Device and IP fingerprints for one-person-many-accounts checks. Hashes only, never raw IPs.
create table public.account_signals (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.users (id) on delete cascade,
  kind text not null check (kind in ('sign_up', 'vote', 'second', 'argument')),
  ip_hash text,
  device_hash text,
  created_at timestamptz not null default now()
);
create index account_signals_user on public.account_signals (user_id, created_at desc);
create index account_signals_ip on public.account_signals (ip_hash) where ip_hash is not null;
create index account_signals_device on public.account_signals (device_hash) where device_hash is not null;

-- ---------------------------------------------------------------------------
-- Places: groups (regions) > categories (states) > subtopics (districts)
-- ---------------------------------------------------------------------------

create table public.groups (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9-]+$'),
  name text not null,
  sort_order smallint not null default 0
);

create table public.categories (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups (id) on delete restrict,
  slug text not null unique check (slug ~ '^[a-z0-9-]+$'),
  name text not null,
  description text,
  sort_order smallint not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);
create index categories_group on public.categories (group_id, sort_order);

create table public.subtopics (
  id uuid primary key default gen_random_uuid(),
  category_id uuid not null references public.categories (id) on delete cascade,
  slug text not null check (slug ~ '^[a-z0-9-]+$'),
  name text not null,
  sort_order smallint not null default 0,
  unique (category_id, slug)
);

create table public.follows (
  user_id uuid not null references public.users (id) on delete cascade,
  category_id uuid not null references public.categories (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, category_id)
);

create table public.category_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.users (id) on delete set null,
  name text not null check (char_length(name) between 2 and 60),
  note text check (char_length(note) <= 500),
  cluster_key text,                                          -- set by the Clerk when it groups similar requests
  status public.request_status not null default 'open',
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Questions
-- ---------------------------------------------------------------------------

-- Pattern uses {0}, {1} for blanks: "Who is the greatest {0} of all time?"
-- slot_specs: [{ "label": "thing", "kind": "noun", "min": 2, "max": 40, "example": "footballer" }]
create table public.templates (
  id uuid primary key default gen_random_uuid(),
  key text not null unique check (key ~ '^[a-z0-9-]+$'),
  pattern text not null,
  slot_specs jsonb not null default '[]'::jsonb check (jsonb_typeof(slot_specs) = 'array'),
  example text,
  is_active boolean not null default true,
  sort_order smallint not null default 0,
  created_at timestamptz not null default now()
);

create table public.polls (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9-]+$'),   -- never changes once live; renames go to slug_redirects
  question text not null check (char_length(question) between 8 and 160),
  template_id uuid references public.templates (id) on delete set null,
  slot_values text[] not null default '{}',
  category_id uuid not null references public.categories (id) on delete restrict,
  subtopic_id uuid references public.subtopics (id) on delete set null,
  secondary_category_id uuid references public.categories (id) on delete set null,
  tier public.poll_tier not null default 'niche',
  author_id uuid references public.users (id) on delete set null,   -- null for house polls and seeds
  is_house boolean not null default false,                         -- Daily Ballot / seeded by us
  status public.poll_status not null default 'under_review',
  review_reason text,                                              -- the Clerk's or a moderator's reason
  embedding extensions.vector(1024),                               -- duplicate-question search (Clerk)
  -- Derived counters, maintained by the engine in the same transaction as the raw write.
  voter_count integer not null default 0,
  weighted_total numeric(14, 4) not null default 0,
  argument_count integer not null default 0,
  power_frozen_until timestamptz,                                  -- brigade freeze: voice changes paused
  published_at timestamptz,
  star_since timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (secondary_category_id is distinct from category_id)
);
create trigger polls_touch before update on public.polls
  for each row execute function public.touch_updated_at();
create index polls_category on public.polls (category_id, tier, status);
create index polls_subtopic on public.polls (subtopic_id) where subtopic_id is not null;
create index polls_secondary on public.polls (secondary_category_id) where secondary_category_id is not null;
create index polls_author on public.polls (author_id) where author_id is not null;
create index polls_live_recent on public.polls (published_at desc) where status = 'live';
create index polls_question_trgm on public.polls using gin (question extensions.gin_trgm_ops);
create index polls_question_fts on public.polls using gin (to_tsvector('simple', question));
create index polls_embedding on public.polls using hnsw (embedding extensions.vector_cosine_ops);

-- Old slug -> poll. Pages 301 from old_slug to the poll's current slug.
create table public.slug_redirects (
  old_slug text primary key,
  poll_id uuid not null references public.polls (id) on delete cascade,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Answers and the answer library
-- ---------------------------------------------------------------------------

-- A shared thing across polls ("Lionel Messi").
create table public.entities (
  id uuid primary key default gen_random_uuid(),
  canonical_name text not null,
  normalised text not null,
  category_id uuid references public.categories (id) on delete set null,
  wikidata_id text,
  created_at timestamptz not null default now()
);
create index entities_normalised_trgm on public.entities using gin (normalised extensions.gin_trgm_ops);
create index entities_name_fts on public.entities using gin (to_tsvector('simple', canonical_name));

-- Aliases belong to an entity within a category. Ambiguous ones ("ronaldo") are never auto-merged.
create table public.entity_aliases (
  id uuid primary key default gen_random_uuid(),
  entity_id uuid not null references public.entities (id) on delete cascade,
  category_id uuid references public.categories (id) on delete cascade,
  alias_normalised text not null,
  is_ambiguous boolean not null default false,
  unique nulls not distinct (entity_id, category_id, alias_normalised)
);
create index entity_aliases_lookup on public.entity_aliases (category_id, alias_normalised);
create index entity_aliases_trgm on public.entity_aliases using gin (alias_normalised extensions.gin_trgm_ops);

create table public.answers (
  id uuid primary key default gen_random_uuid(),
  poll_id uuid not null references public.polls (id) on delete cascade,
  entity_id uuid references public.entities (id) on delete set null,
  display_name text not null check (char_length(display_name) between 1 and 80),
  normalised text not null,
  status public.answer_status not null default 'pending',
  merged_into_id uuid references public.answers (id) on delete set null,
  created_by uuid references public.users (id) on delete set null,
  listed_at timestamptz,
  below_exit_since timestamptz,          -- first moment a listed answer fell under the 1.5% exit line
  created_at timestamptz not null default now(),
  check ((status = 'merged') = (merged_into_id is not null))
);
-- One active answer per normalised text per poll. Merged/removed rows keep their text for undo.
create unique index answers_active_unique on public.answers (poll_id, normalised)
  where status in ('pending', 'listed');
create index answers_poll on public.answers (poll_id, status);
create index answers_entity on public.answers (entity_id) where entity_id is not null;
create index answers_normalised_trgm on public.answers using gin (normalised extensions.gin_trgm_ops);

-- Community "Same as..." flags. Three matching flags send the pair to the merge queue.
create table public.answer_flags (
  id uuid primary key default gen_random_uuid(),
  answer_id uuid not null references public.answers (id) on delete cascade,
  same_as_answer_id uuid not null references public.answers (id) on delete cascade,
  user_id uuid not null references public.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (answer_id, user_id),
  check (answer_id <> same_as_answer_id)
);

-- ---------------------------------------------------------------------------
-- Votes
-- ---------------------------------------------------------------------------

create table public.votes (
  id uuid primary key default gen_random_uuid(),
  poll_id uuid not null references public.polls (id) on delete cascade,
  user_id uuid not null references public.users (id) on delete cascade,
  answer_id uuid not null references public.answers (id) on delete restrict,
  raw_input text not null check (char_length(raw_input) between 1 and 120),   -- kept so merges can be undone
  created_at timestamptz not null default now(),
  changed_at timestamptz,                                                   -- last switch; drives the 24-hour rule
  unique (poll_id, user_id)
);
create index votes_answer on public.votes (answer_id);
create index votes_user on public.votes (user_id, created_at desc);
create index votes_poll_recent on public.votes (poll_id, created_at desc);

create table public.vote_history (
  id bigint generated always as identity primary key,
  vote_id uuid not null references public.votes (id) on delete cascade,
  poll_id uuid not null references public.polls (id) on delete cascade,
  user_id uuid not null references public.users (id) on delete cascade,
  from_answer_id uuid references public.answers (id) on delete set null,
  to_answer_id uuid not null references public.answers (id) on delete cascade,
  reason text not null default 'switch' check (reason in ('switch', 'merge', 'unmerge')),
  changed_at timestamptz not null default now()
);
create index vote_history_vote on public.vote_history (vote_id, changed_at desc);

-- ---------------------------------------------------------------------------
-- Arguments ("cases"), seconds and replies
-- ---------------------------------------------------------------------------

create table public.arguments (
  id uuid primary key default gen_random_uuid(),
  poll_id uuid not null references public.polls (id) on delete cascade,
  user_id uuid not null references public.users (id) on delete cascade,
  answer_id uuid not null references public.answers (id) on delete restrict,
  kind public.argument_kind not null default 'case',
  body text not null check (char_length(body) between 1 and 2000),
  edit_until timestamptz not null default now() + interval '15 minutes',  -- body locked after this
  update_note text check (char_length(update_note) <= 1000),             -- dated "Update:" under a locked case
  update_note_at timestamptz,
  -- Derived counters, maintained by the engine.
  seconds_count integer not null default 0,            -- visible count, every second
  eligible_seconds integer not null default 0,         -- u in the voice formula
  reply_count integer not null default 0,
  removed_at timestamptz,                              -- moderation (author gets a strike)
  removed_reason text,
  deleted_at timestamptz,                              -- author deleted it
  created_at timestamptz not null default now(),
  check (kind = 'comment' or char_length(body) >= 80)
);
-- One case per answer per person per poll. Short comments are not limited by this.
create unique index arguments_one_case on public.arguments (poll_id, user_id, answer_id)
  where kind = 'case' and deleted_at is null and removed_at is null;
create index arguments_poll_top on public.arguments (poll_id, seconds_count desc)
  where removed_at is null and deleted_at is null;
create index arguments_poll_new on public.arguments (poll_id, created_at desc)
  where removed_at is null and deleted_at is null;
create index arguments_user on public.arguments (user_id);

-- Plan name kept: an "upvote" in the schema is a "second" in the product.
create table public.argument_upvotes (
  argument_id uuid not null references public.arguments (id) on delete cascade,
  user_id uuid not null references public.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (argument_id, user_id)
);
create index argument_upvotes_user on public.argument_upvotes (user_id);

create table public.replies (
  id uuid primary key default gen_random_uuid(),
  argument_id uuid not null references public.arguments (id) on delete cascade,
  poll_id uuid not null references public.polls (id) on delete cascade,
  user_id uuid not null references public.users (id) on delete cascade,
  body text not null check (char_length(body) between 1 and 1000),
  likes_count integer not null default 0,
  removed_at timestamptz,
  deleted_at timestamptz,
  created_at timestamptz not null default now()
);
create index replies_argument on public.replies (argument_id, created_at);

create table public.reply_likes (
  reply_id uuid not null references public.replies (id) on delete cascade,
  user_id uuid not null references public.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (reply_id, user_id)
);

-- ---------------------------------------------------------------------------
-- Tallies and history (derived)
-- ---------------------------------------------------------------------------

-- What pages read. Updated by the engine in the same transaction as every vote, switch and second.
create table public.poll_tallies (
  poll_id uuid not null references public.polls (id) on delete cascade,
  answer_id uuid not null references public.answers (id) on delete cascade,
  people integer not null default 0,
  weighted numeric(14, 4) not null default 0,
  share numeric(7, 6) not null default 0,             -- weighted share, 0..1
  headcount_share numeric(7, 6) not null default 0,   -- one person, one vote, 0..1
  rank integer,                                       -- by weighted, listed answers only; null below the line
  listed boolean not null default false,
  updated_at timestamptz not null default now(),
  primary key (poll_id, answer_id)
);
create index poll_tallies_board on public.poll_tallies (poll_id, weighted desc);

create table public.poll_snapshots (
  poll_id uuid not null references public.polls (id) on delete cascade,
  snapshot_date date not null,
  answer_id uuid not null references public.answers (id) on delete cascade,
  people integer not null,
  weighted numeric(14, 4) not null,
  share numeric(7, 6) not null,
  rank integer,
  primary key (poll_id, snapshot_date, answer_id)
);

-- Daily traffic counters for the Daily Ballot score (vote-through rate, shares).
create table public.poll_daily_stats (
  poll_id uuid not null references public.polls (id) on delete cascade,
  stat_date date not null,
  card_views integer not null default 0,
  page_views integer not null default 0,
  votes integer not null default 0,
  arguments integer not null default 0,
  shares integer not null default 0,
  primary key (poll_id, stat_date)
);

-- ---------------------------------------------------------------------------
-- Daily Ballot (the Clerk's house questions)
-- ---------------------------------------------------------------------------

create table public.ballot_candidates (
  id uuid primary key default gen_random_uuid(),
  ballot_date date not null,
  question text not null,
  template_id uuid references public.templates (id) on delete set null,
  slot_values text[] not null default '{}',
  category_id uuid not null references public.categories (id) on delete cascade,
  predicted_score numeric(6, 3),
  reason text,
  status public.ballot_status not null default 'proposed',
  poll_id uuid references public.polls (id) on delete set null,     -- set when published
  decided_by uuid references public.users (id) on delete set null,
  decided_at timestamptz,
  created_at timestamptz not null default now()
);
create index ballot_candidates_date on public.ballot_candidates (ballot_date, status);

create table public.ballot_scores (
  poll_id uuid not null references public.polls (id) on delete cascade,
  score_date date not null,
  debate_score numeric(6, 3) not null,
  components jsonb not null default '{}'::jsonb,
  primary key (poll_id, score_date)
);

create table public.editor_playbook (
  id uuid primary key default gen_random_uuid(),
  body text not null,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Moderation, notifications, audit
-- ---------------------------------------------------------------------------

create table public.reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid references public.users (id) on delete set null,   -- null when raised by the Clerk
  target_type public.report_target not null,
  target_id uuid not null,
  reason text not null check (char_length(reason) between 1 and 500),
  source text not null default 'user' check (source in ('user', 'clerk', 'system')),
  status public.report_status not null default 'open',
  resolved_by uuid references public.users (id) on delete set null,
  resolved_at timestamptz,
  created_at timestamptz not null default now()
);
create index reports_queue on public.reports (status, created_at) where status = 'open';
create unique index reports_one_per_user on public.reports (reporter_id, target_type, target_id)
  where reporter_id is not null;

create table public.mod_actions (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references public.users (id) on delete set null,      -- null = the Clerk or the system
  actor_kind text not null default 'human' check (actor_kind in ('human', 'clerk', 'system')),
  action text not null,               -- e.g. merge_answers, unmerge_answer, remove_argument, freeze_poll
  target_type public.report_target not null,
  target_id uuid not null,
  poll_id uuid references public.polls (id) on delete set null,
  reason text,
  meta jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index mod_actions_poll on public.mod_actions (poll_id, created_at desc) where poll_id is not null;

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users (id) on delete cascade,
  kind text not null,                 -- see NotificationKind in src/contracts/domain.ts
  payload jsonb not null default '{}'::jsonb,
  read_at timestamptz,
  emailed_at timestamptz,
  created_at timestamptz not null default now()
);
create index notifications_inbox on public.notifications (user_id, created_at desc);

-- Every AI decision, with its cost. Written by the Clerk.
create table public.ai_runs (
  id uuid primary key default gen_random_uuid(),
  task public.ai_task not null,
  model text not null,
  subject_type text,
  subject_id uuid,
  input jsonb not null,
  output jsonb,
  verdict text,
  status public.ai_run_status not null,
  input_tokens integer not null default 0,
  output_tokens integer not null default 0,
  cost_usd numeric(10, 6) not null default 0,
  latency_ms integer,
  created_at timestamptz not null default now()
);
create index ai_runs_recent on public.ai_runs (task, created_at desc);

-- Tunable rules. Read by the engine and the Clerk; edited from the admin panel.
create table public.app_settings (
  key text primary key,
  value jsonb not null,
  description text,
  updated_at timestamptz not null default now()
);
