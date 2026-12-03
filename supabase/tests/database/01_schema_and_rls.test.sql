-- Gate A checks for contract 1: the schema exists, RLS is on, guests read only public things,
-- browsers can never write, and sign-up creates a voter row.
-- Run with: npx supabase test db   (needs a local stack: npx supabase start)
begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;

select plan(36);

-- Every table in public has row-level security on.
select is(
  (select count(*)::int from pg_tables where schemaname = 'public' and not rowsecurity),
  0,
  'every public table has RLS enabled'
);

select has_table('public', t, 'table ' || t || ' exists') from unnest(array[
  'users', 'categories', 'templates', 'polls', 'entities', 'entity_aliases', 'answers', 'votes',
  'vote_history', 'arguments', 'argument_upvotes', 'replies', 'poll_tallies', 'poll_snapshots',
  'reports', 'mod_actions', 'ai_runs', 'groups', 'subtopics', 'slug_redirects', 'follows', 'notifications'
]) as t;

-- Normalising matches src/lib/normalise.ts.
select is(public.normalise('  Cristiano  Ronaldo! '), 'cristiano ronaldo', 'normalise strips punctuation and spaces');
select is(public.normalise('The Beatles'), 'beatles', 'normalise drops "the"');
select is(public.normalise('Pelé'), 'pele', 'normalise strips accents');

-- Fixture rows, written as the service owner.
insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data)
values ('00000000-0000-0000-0000-0000000000a1', 'leo.fan@example.com', now(), '{"name":"Leo Fan"}');

select is(
  (select username::text from public.users where id = '00000000-0000-0000-0000-0000000000a1'),
  'leo_fan',
  'sign-up creates a voter row with a username'
);

-- Start from no polls: a local stack loads the 160 launch polls from the seed. Rolled back below.
delete from public.polls;

insert into public.polls (id, slug, question, category_id, status, tier, is_house)
select '00000000-0000-0000-0000-0000000000b1', 'greatest-footballer-of-all-time',
       'Who is the greatest footballer of all time?', id, 'live', 'star', true
from public.categories where slug = 'football';
insert into public.polls (id, slug, question, category_id, status)
select '00000000-0000-0000-0000-0000000000b2', 'hidden-poll', 'Who is the greatest hidden thing?', id, 'under_review'
from public.categories where slug = 'football';
insert into public.answers (id, poll_id, display_name, normalised, status)
values ('00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000b1', 'Lionel Messi', 'lionel messi', 'listed');
insert into public.votes (poll_id, user_id, answer_id, raw_input)
values ('00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000a1',
        '00000000-0000-0000-0000-0000000000c1', 'messi');

-- Guests.
set local role anon;
select is((select count(*)::int from public.polls), 1, 'guests see live polls only');
select is((select count(*)::int from public.answers), 1, 'guests see answers of live polls');
select is((select count(*)::int from public.votes), 0, 'guests cannot read votes');
select is((select count(*)::int from public.categories), 20, 'guests see the 20 launch categories');
select throws_ok(
  $$ insert into public.polls (slug, question, category_id) select 'x-poll', 'Who is the greatest x of all time?', id from public.categories limit 1 $$,
  '42501', null, 'guests cannot insert polls'
);
select throws_ok(
  $$ select strikes from public.users limit 1 $$,
  '42501', null, 'guests cannot read private user columns'
);
select lives_ok($$ select username, voter_number from public.users $$, 'guests can read public passport columns');
reset role;

-- A signed-in voter.
set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000a1', true);
select is((select count(*)::int from public.votes), 1, 'voters can read their own vote');
select throws_ok(
  $$ update public.votes set raw_input = 'pele' $$,
  '42501', null, 'voters cannot write votes directly'
);
reset role;

select * from finish();
rollback;
