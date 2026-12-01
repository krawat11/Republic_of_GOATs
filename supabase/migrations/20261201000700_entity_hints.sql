-- Republic of GOATs: a short disambiguation line per entity, for "Which Ronaldo?"
-- ("Portugal, b. 1985"). Backs AnswerOption.hint. Requested by the Engine stream.
alter table public.entities add column hint text check (char_length(hint) <= 80);
