import { pool } from '@workspace/db';
import { cleanupCourseFiles, lastCourseFileCleanup } from '../lib/course-file-cleanup';
import { logger } from '../lib/logger';

try {
  const args = process.argv.slice(2);
  if (args.length > 1 || (args.length === 1 && args[0] !== '--status')) throw new Error('Unsupported maintenance argument.');
  if (args[0] === '--status') {
    logger.info({ cleanup: await lastCourseFileCleanup() }, 'Latest course file cleanup');
  } else {
    const result = await cleanupCourseFiles();
    logger.info({ cleanup: result }, 'Course file cleanup finished');
    if (result.status === 'failed' || result.status === 'partial') process.exitCode = 1;
  }
} catch {
  logger.error('Course file cleanup unavailable. Check the database schema and storage configuration.');
  process.exitCode = 1;
} finally { await pool.end(); }
