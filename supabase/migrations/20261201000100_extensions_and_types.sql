-- Republic of GOATs: extensions and enum types.
-- Owner: Lead. Contract 1 (database schema). Change only through a contract PR.

create extension if not exists pg_trgm with schema extensions;
create extension if not exists unaccent with schema extensions;
create extension if not exists citext with schema extensions;
create extension if not exists vector with schema extensions;

-- Who someone is on the site. Owner = the Speaker (Keshav), moderator = marshals.
create type public.user_role as enum ('voter', 'moderator', 'owner');

-- Star polls are "landmark" polls in the UI, niche polls are "local" polls.
create type public.poll_tier as enum ('star', 'niche');

-- live: public. under_review: waiting for a human after the Clerk said "review".
-- rejected: never public. hidden: taken down after going live.
create type public.poll_status as enum ('live', 'under_review', 'rejected', 'hidden');

-- pending: below the line ("in the lobby"). listed: on the board ("won a seat").
-- merged: folded into another answer (merged_into_id). removed: blocked by moderation.
create type public.answer_status as enum ('pending', 'listed', 'merged', 'removed');

-- case: 80+ characters, can earn seconds and voice. comment: shorter, never adds voice.
create type public.argument_kind as enum ('case', 'comment');

create type public.report_target as enum ('poll', 'answer', 'argument', 'reply', 'user');
create type public.report_status as enum ('open', 'actioned', 'dismissed');

create type public.ai_task as enum (
  'review_question', 'moderate', 'merge_review', 'draft_ballot', 'score_ballot', 'write_playbook', 'embed'
);
create type public.ai_run_status as enum ('ok', 'timeout', 'error', 'over_budget');

create type public.ballot_status as enum ('proposed', 'approved', 'rejected', 'published');
create type public.request_status as enum ('open', 'approved', 'declined');
