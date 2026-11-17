import { pool } from '@workspace/db';

// Additive lineage only. Never rewrite published pages or original file objects.
try {
  await pool.query('ALTER TABLE course_file_versions ADD COLUMN IF NOT EXISTS edit_source_version_id uuid');
  console.log('File editing draft schema is ready; published files were retained.');
} finally { await pool.end(); }
