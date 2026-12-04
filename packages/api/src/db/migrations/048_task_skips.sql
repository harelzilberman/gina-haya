-- 048_task_skips.sql
-- Run manually in the Supabase SQL Editor (the whole file, once). Safe to re-run:
-- every statement is IF NOT EXISTS / DROP … IF EXISTS.
--
-- PURPOSE: old overdue tasks.
--   1. garden_tasks.skipped_at / skip_reason — when and why a task was skipped:
--        'user'         = the user skipped it (single or bulk, POST /api/tasks/bulk-status)
--        'auto_overdue' = a pending BIODYNAMIC task more than 7 days in the past,
--                         skipped automatically when the user's tasks are read
--      NULL on tasks skipped before this migration.
--   2. garden_task_dismissals — prep tasks (500 / 501 / CPP) the user skipped or
--      deleted on a date, so nothing automatic recreates them for that date.
--   3. An index for the per-user status/date reads (auto-skip, overdue banner).
--
-- The API works before this runs (it retries without the new columns and
-- treats the missing table as empty), but auto-skips are only marked as such
-- once it has run.

-- ── 1. garden_tasks: skip metadata ───────────────────────────────────────────
ALTER TABLE public.garden_tasks
  ADD COLUMN IF NOT EXISTS skipped_at  timestamptz,
  ADD COLUMN IF NOT EXISTS skip_reason text;

ALTER TABLE public.garden_tasks
  DROP CONSTRAINT IF EXISTS garden_tasks_skip_reason_check;
ALTER TABLE public.garden_tasks
  ADD CONSTRAINT garden_tasks_skip_reason_check
  CHECK (skip_reason IS NULL OR skip_reason IN ('user', 'auto_overdue'));

CREATE INDEX IF NOT EXISTS idx_garden_tasks_user_status_date
  ON public.garden_tasks (user_id, status, date);

-- ── 2. Dismissed prep tasks ─────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.garden_task_dismissals (
  id         uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    uuid        NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  date       date        NOT NULL,
  prep_code  text        NOT NULL CHECK (prep_code IN ('BD500', 'BD501', 'CPP')),
  reason     text        NOT NULL CHECK (reason IN ('skipped', 'deleted')),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, date, prep_code)
);

-- Server-only table (the API uses the service role): RLS on, no policies.
ALTER TABLE public.garden_task_dismissals ENABLE ROW LEVEL SECURITY;

-- ── Verification (run after applying) ────────────────────────────────────────
-- SELECT column_name FROM information_schema.columns
--  WHERE table_schema = 'public' AND table_name = 'garden_tasks'
--    AND column_name IN ('skipped_at', 'skip_reason');          -- expect 2 rows
-- SELECT to_regclass('public.garden_task_dismissals');         -- expect garden_task_dismissals
