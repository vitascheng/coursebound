import { pool } from '@workspace/db';

// An additive display field only: preserve resource roles, files, versions and layouts.
try {
  await pool.query('ALTER TABLE course_file_resources ADD COLUMN IF NOT EXISTS category text');
  console.log('File category schema is ready; existing course data was retained.');
} finally { await pool.end(); }
