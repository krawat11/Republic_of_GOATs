-- Republic of GOATs: additions the Clerk stream asked for (contract PR from the Lead).

-- The Clerk drafts 10 Daily Ballot candidates and picks 2; mark its picks explicitly.
alter table public.ballot_candidates add column picked boolean not null default false;

-- Background AI jobs (merge review, ballot drafting) get a longer limit than inline checks,
-- and the embedding model is configurable. Claude has no embeddings API: Voyage, 1024 dims.
update public.app_settings
set value = value || '{"backgroundTimeoutMs": 30000, "embeddingModel": "voyage-3.5", "embeddingDimensions": 1024}'::jsonb,
    updated_at = now()
where key = 'ai';
