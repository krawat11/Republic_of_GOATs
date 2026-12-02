-- Republic of GOATs: keep public.users in step with auth.users.
-- Owner: Lead. Contract 1 (database schema).

-- Pick a free username from the email (or Google name), e.g. "lionel_fan" or "lionel_fan_4821".
create or replace function public.pick_username(seed text)
returns text
language plpgsql
volatile
set search_path = ''
as $$
declare
  base text;
  candidate text;
  attempt int := 0;
begin
  base := lower(public.normalise(coalesce(seed, '')));
  base := regexp_replace(base, '[^a-z0-9]+', '_', 'g');
  base := btrim(base, '_');
  base := left(base, 18);
  if char_length(base) < 3 then
    base := 'voter';
  end if;
  candidate := base;
  while exists (select 1 from public.users u where u.username = candidate::extensions.citext) loop
    attempt := attempt + 1;
    candidate := left(base, 18) || '_' || lpad((floor(random() * 10000))::int::text, 4, '0');
    if attempt > 20 then
      candidate := 'voter_' || replace(gen_random_uuid()::text, '-', '')::text;
      candidate := left(candidate, 24);
    end if;
  end loop;
  return candidate;
end;
$$;

create or replace function public.handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.users (id, username, display_name, email_verified_at)
  values (
    new.id,
    public.pick_username(coalesce(new.raw_user_meta_data ->> 'name', split_part(coalesce(new.email, ''), '@', 1))),
    left(coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name'), 60),
    new.email_confirmed_at
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_auth_user();

-- Email verification can arrive later (magic link at Gate C). Mirror it.
create or replace function public.handle_auth_user_updated()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.email_confirmed_at is distinct from old.email_confirmed_at then
    update public.users set email_verified_at = new.email_confirmed_at where id = new.id;
  end if;
  return new;
end;
$$;

create trigger on_auth_user_updated
  after update of email_confirmed_at on auth.users
  for each row execute function public.handle_auth_user_updated();

revoke all on function public.handle_new_auth_user() from public, anon, authenticated;
revoke all on function public.handle_auth_user_updated() from public, anon, authenticated;
revoke all on function public.pick_username(text) from public, anon, authenticated;
