import { pool } from '@workspace/db';

// Additive only: preserve file layout, every course file, and all private tutor histories.
try {
  await pool.query(`BEGIN;
    ALTER TABLE course_file_manifests ADD COLUMN IF NOT EXISTS handout_revision integer NOT NULL DEFAULT 1;
    ALTER TABLE course_file_manifests ADD COLUMN IF NOT EXISTS handout_draft jsonb;
    ALTER TABLE course_file_manifests ADD COLUMN IF NOT EXISTS handout_published jsonb;
    ALTER TABLE course_file_manifests ADD COLUMN IF NOT EXISTS handout_published_at timestamptz;
    ALTER TABLE tutor_conversations ADD COLUMN IF NOT EXISTS handout_context jsonb;
    COMMIT;`);
  console.log('Handout editor schema is ready; existing files and chats were retained.');
} finally { await pool.end(); }
