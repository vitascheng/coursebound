-- Additive, idempotent upgrade. Account deletion/provisioning is a separate,
-- explicit owner operation; this migration never truncates user or post data.
BEGIN;
ALTER TABLE public.users
  ADD COLUMN IF NOT EXISTS andrew_id varchar(32),
  ADD COLUMN IF NOT EXISTS password_hash text,
  ADD COLUMN IF NOT EXISTS role text NOT NULL DEFAULT 'student',
  ADD COLUMN IF NOT EXISTS must_change_password boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS credential_version integer NOT NULL DEFAULT 1;
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = 'public.users'::regclass AND conname = 'users_andrew_id_unique') THEN
    ALTER TABLE public.users ADD CONSTRAINT users_andrew_id_unique UNIQUE (andrew_id);
  END IF;
END $$;
CREATE TABLE IF NOT EXISTS public.auth_rate_limits (
  key varchar(80) PRIMARY KEY,
  attempts integer NOT NULL,
  reset_at timestamptz NOT NULL
);
CREATE INDEX IF NOT EXISTS auth_rate_limits_reset ON public.auth_rate_limits (reset_at);
-- Keep historical shared posts when a legacy account is removed.
DO $$
DECLARE table_name text; old_constraint text;
BEGIN
  FOREACH table_name IN ARRAY ARRAY['classroom_threads', 'classroom_replies'] LOOP
    IF to_regclass(format('public.%I', table_name)) IS NULL THEN CONTINUE; END IF;
    EXECUTE format('ALTER TABLE public.%I ALTER COLUMN author_id DROP NOT NULL', table_name);
    FOR old_constraint IN
      SELECT c.conname FROM pg_constraint c
      JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = ANY(c.conkey)
      WHERE c.conrelid = format('public.%I', table_name)::regclass
        AND c.contype = 'f' AND a.attname = 'author_id'
    LOOP
      EXECUTE format('ALTER TABLE public.%I DROP CONSTRAINT %I', table_name, old_constraint);
    END LOOP;
    EXECUTE format('ALTER TABLE public.%I ADD CONSTRAINT %I FOREIGN KEY (author_id) REFERENCES public.users(id) ON DELETE SET NULL',
      table_name, table_name || '_author_id_users_id_fk');
  END LOOP;
END $$;
COMMIT;
