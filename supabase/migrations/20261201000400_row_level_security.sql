-- Republic of GOATs: row-level security.
-- Owner: Lead. Contract 1 (database schema).
--
-- The rule: guests and signed-in browsers can READ public things and NOTHING else.
-- There are no insert/update/delete policies for anon or authenticated anywhere. Every write goes
-- through server code with the service role, so all voting rules live in one place (the engine).

-- 1. RLS on, everywhere.
do $$
declare t text;
begin
  for t in select tablename from pg_tables where schemaname = 'public' loop
    execute format('alter table public.%I enable row level security', t);
  end loop;
end $$;

-- 2. Browsers never write. Belt and braces on top of "no write policies".
revoke insert, update, delete, truncate on all tables in schema public from anon, authenticated;
revoke usage on all sequences in schema public from anon, authenticated;
alter default privileges in schema public revoke insert, update, delete, truncate on tables from anon, authenticated;

-- 3. Public reads.

create policy "public read" on public.groups for select to anon, authenticated using (true);
create policy "public read" on public.categories for select to anon, authenticated using (is_active);
create policy "public read" on public.subtopics for select to anon, authenticated using (true);
create policy "public read" on public.templates for select to anon, authenticated using (is_active);
create policy "public read" on public.entities for select to anon, authenticated using (true);
create policy "public read" on public.entity_aliases for select to anon, authenticated using (true);

create policy "live polls" on public.polls for select to anon, authenticated
  using (status = 'live');

-- Authors can see their own question while it waits for review or after a rejection.
create policy "own polls" on public.polls for select to authenticated
  using (author_id = (select auth.uid()));

create policy "redirects of live polls" on public.slug_redirects for select to anon, authenticated
  using (exists (select 1 from public.polls p where p.id = poll_id and p.status = 'live'));

-- Board and below-the-line answers are public. Merged and removed ones are not.
create policy "answers of live polls" on public.answers for select to anon, authenticated
  using (status in ('pending', 'listed')
         and exists (select 1 from public.polls p where p.id = poll_id and p.status = 'live'));

create policy "tallies of live polls" on public.poll_tallies for select to anon, authenticated
  using (exists (select 1 from public.polls p where p.id = poll_id and p.status = 'live'));

create policy "snapshots of live polls" on public.poll_snapshots for select to anon, authenticated
  using (exists (select 1 from public.polls p where p.id = poll_id and p.status = 'live'));

create policy "visible arguments" on public.arguments for select to anon, authenticated
  using (removed_at is null and deleted_at is null
         and exists (select 1 from public.polls p where p.id = poll_id and p.status = 'live'));

create policy "visible replies" on public.replies for select to anon, authenticated
  using (removed_at is null and deleted_at is null
         and exists (select 1 from public.polls p where p.id = poll_id and p.status = 'live'));

-- Who seconded what is not public; you can see your own seconds and likes.
create policy "own seconds" on public.argument_upvotes for select to authenticated
  using (user_id = (select auth.uid()));
create policy "own reply likes" on public.reply_likes for select to authenticated
  using (user_id = (select auth.uid()));

-- Votes are private: a voter's answer is only shown on their arguments, never as a list.
create policy "own votes" on public.votes for select to authenticated
  using (user_id = (select auth.uid()));
create policy "own vote history" on public.vote_history for select to authenticated
  using (user_id = (select auth.uid()));

create policy "own follows" on public.follows for select to authenticated
  using (user_id = (select auth.uid()));
create policy "own notifications" on public.notifications for select to authenticated
  using (user_id = (select auth.uid()));
create policy "own strikes" on public.strikes for select to authenticated
  using (user_id = (select auth.uid()));

-- Passports are public, but only these columns. Strikes, trust and ban flags stay server-side.
create policy "public passports" on public.users for select to anon, authenticated using (true);
revoke select on public.users from anon, authenticated;
grant select (id, username, display_name, voter_number, role, created_at) on public.users to anon, authenticated;

-- 4. Server-only tables (no policy = no browser access):
--    strikes (except own), account_signals, category_requests, answer_flags, poll_daily_stats,
--    ballot_candidates, ballot_scores, editor_playbook, reports, mod_actions, ai_runs, app_settings.
--    The engine and the Clerk reach them with the service role, which bypasses RLS.

-- 5. Helper functions are not callable from browsers.
revoke all on function public.touch_updated_at() from public, anon, authenticated;
