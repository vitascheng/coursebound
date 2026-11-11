import { randomUUID } from 'node:crypto';
import { db, pool } from '@workspace/db';

// Database-backed tests get a private schema, not fake people or public posts
// in the application's real course tables. No row data is copied.
export async function startAuthTestSchema() {
  const schema = `qa_test_${randomUUID().replace(/-/g, '')}`;
  const admin = await pool.connect();
  try {
    await admin.query(`create schema "${schema}"`);
    for (const name of ['users', 'sessions', 'classroom_threads', 'classroom_replies', 'auth_rate_limits', 'password_recoveries', 'email_registrations', 'class_updates', 'concept_contributions', 'tutor_conversations', 'tutor_exchanges', 'tutor_memories', 'chat_sharing', 'shared_chats', 'shared_chat_exchanges', 'course_file_resources', 'course_file_versions', 'course_file_pages', 'course_file_manifests', 'course_file_cleanup_state', 'course_file_cleanup_runs']) {
      await admin.query(`create table "${schema}".${name} (like public.${name} including all)`);
    }
    await admin.query(`alter table "${schema}".classroom_threads add foreign key (author_id) references "${schema}".users(id) on delete set null`);
    await admin.query(`alter table "${schema}".classroom_replies add foreign key (author_id) references "${schema}".users(id) on delete set null`);
    await admin.query(`alter table "${schema}".classroom_replies add foreign key (thread_id) references "${schema}".classroom_threads(id) on delete cascade`);
    await admin.query(`alter table "${schema}".password_recoveries add foreign key (user_id) references "${schema}".users(id) on delete cascade`);
    await admin.query(`alter table "${schema}".class_updates add foreign key (updated_by) references "${schema}".users(id) on delete set null`);
    await admin.query(`alter table "${schema}".tutor_conversations add foreign key (user_id) references "${schema}".users(id) on delete cascade`);
    await admin.query(`alter table "${schema}".tutor_exchanges add foreign key (conversation_id) references "${schema}".tutor_conversations(id) on delete cascade`);
    await admin.query(`alter table "${schema}".tutor_memories add foreign key (conversation_id) references "${schema}".tutor_conversations(id) on delete cascade`);
    await admin.query(`alter table "${schema}".chat_sharing add foreign key (user_id) references "${schema}".users(id) on delete cascade`);
    await admin.query(`alter table "${schema}".shared_chats add foreign key (user_id) references "${schema}".users(id) on delete cascade`);
    await admin.query(`alter table "${schema}".shared_chats add foreign key (tutor_conversation_id) references "${schema}".tutor_conversations(id) on delete cascade`);
    await admin.query(`alter table "${schema}".shared_chat_exchanges add foreign key (conversation_id) references "${schema}".shared_chats(id) on delete cascade`);
    await admin.query(`alter table "${schema}".shared_chat_exchanges add foreign key (tutor_exchange_id) references "${schema}".tutor_exchanges(id) on delete cascade`);
    await admin.query(`alter table "${schema}".course_file_resources add foreign key (created_by) references "${schema}".users(id) on delete set null`);
    await admin.query(`alter table "${schema}".course_file_versions add foreign key (resource_id) references "${schema}".course_file_resources(id) on delete cascade`);
    await admin.query(`alter table "${schema}".course_file_versions add foreign key (created_by) references "${schema}".users(id) on delete set null`);
    await admin.query(`alter table "${schema}".course_file_versions add foreign key (reviewed_by) references "${schema}".users(id) on delete set null`);
    await admin.query(`alter table "${schema}".course_file_pages add foreign key (version_id) references "${schema}".course_file_versions(id) on delete cascade`);
    await admin.query(`alter table "${schema}".course_file_manifests add foreign key (updated_by) references "${schema}".users(id) on delete set null`);
    await admin.query(`set search_path to "${schema}", public`);
  } finally { admin.release(); }
  pool.on('connect', client => { void client.query(`set search_path to "${schema}", public`); });
  return async () => {
    await db.execute(`drop schema "${schema}" cascade`);
    await pool.end();
  };
}
