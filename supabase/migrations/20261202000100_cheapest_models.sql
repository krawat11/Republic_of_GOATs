-- Keshav's budget is bare minimum (2 December 2026): every Clerk call uses the cheapest model,
-- and the monthly AI spend cap drops to $5. Over budget means work queues for a human.
update public.app_settings
set value = value || '{"fastModel": "claude-haiku-5-5", "editorModel": "claude-haiku-5-5", "monthlyBudgetUsd": 5}'::jsonb
where key = 'ai';
