import { cleanupCourseFiles } from './course-file-cleanup';
import { logger } from './logger';

export const COURSE_FILE_CLEANUP_INTERVAL_MS = 15 * 60 * 1000;

export function startCourseFileMaintenance() {
  let running = false;
  const tick = async () => {
    if (running) return;
    running = true;
    try {
      const result = await cleanupCourseFiles();
      if (result.status === 'failed' || result.status === 'partial') logger.warn({ cleanup: result }, 'Course file cleanup needs another attempt');
      else logger.info({ cleanup: result }, 'Course file cleanup finished');
    } catch {
      logger.warn('Course file cleanup could not run');
    } finally { running = false; }
  };
  // Delay startup so maintenance cannot prevent the API from serving requests.
  const initial = setTimeout(() => { void tick(); }, 30_000);
  const interval = setInterval(() => { void tick(); }, COURSE_FILE_CLEANUP_INTERVAL_MS);
  initial.unref(); interval.unref();
  return () => { clearTimeout(initial); clearInterval(interval); };
}
