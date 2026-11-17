/** Ephemeral browser fixture: seed/cleanup only its uniquely named accounts and resource. */
import { readFile, writeFile, unlink } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { and, eq } from 'drizzle-orm';
import {
  db, pool, usersTable, courseFileResources as resources, courseFileVersions as versions,
  courseFilePages as pages, courseFileManifests as manifests,
} from '@workspace/db';
import { createSession, deleteSession } from '../../../artifacts/api-server/src/lib/auth';
import { requestFileUpload, completeFileUpload, publishFileVersion } from '../../../artifacts/api-server/src/lib/course-file-writes';
import { courseFileManifest } from '../../../artifacts/api-server/src/lib/course-file-data';
import { courseStorage } from '../../../artifacts/api-server/src/lib/course-storage';

const path = '/tmp/coursebound-file-edit-fixture.json';
type Fixture = { teacherId: string; studentId: string; teacherToken: string; studentToken: string; resourceId: string; liveId: string; title: string };
function pdf() {
  const text = 'BT /F1 12 Tf 50 700 Td (QA source: The first positive integer is 1.) Tj ET';
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Count 1 /Kids [3 0 R] >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 5 0 R >> >> /Contents 4 0 R >>',
    `<< /Length ${Buffer.byteLength(text)} >>\nstream\n${text}\nendstream`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
  ];
  let content = '%PDF-1.4\n'; const offsets = [0];
  objects.forEach((o, i) => { offsets.push(Buffer.byteLength(content)); content += `${i + 1} 0 obj\n${o}\nendobj\n`; });
  const xref = Buffer.byteLength(content);
  content += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${offsets.slice(1).map(n => `${String(n).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
  return Buffer.from(content);
}

try {
  if (process.argv.includes('--cleanup')) {
    const f: Fixture = JSON.parse(await readFile(path, 'utf8'));
    const objects = await db.select({ path: versions.objectPath, generation: versions.generation }).from(versions).where(eq(versions.resourceId, f.resourceId));
    await db.transaction(async tx => {
      const [m] = await tx.select().from(manifests).where(eq(manifests.id, 'course')).for('update');
      if (m) await tx.update(manifests).set({ layout: m.layout.filter(p => p.id !== f.resourceId), revision: m.revision + 1 }).where(eq(manifests.id, m.id));
      await tx.delete(resources).where(and(eq(resources.id, f.resourceId), eq(resources.createdBy, f.teacherId)));
      await deleteSession(f.teacherToken, tx); await deleteSession(f.studentToken, tx);
      await tx.delete(usersTable).where(eq(usersTable.id, f.teacherId));
      await tx.delete(usersTable).where(eq(usersTable.id, f.studentId));
    });
    for (const o of new Map(objects.filter(o => o.path && o.generation).map(o => [`${o.path}:${o.generation}`, o])).values()) {
      const bound = await db.select({ id: versions.id }).from(versions).where(eq(versions.objectPath, o.path!)).limit(1);
      if (!bound.length) await courseStorage.removeGeneration(o.path!, o.generation!);
    }
    await unlink(path);
    console.log('Removed only the synthetic browser fixture and its file.');
  } else {
    const teacherId = randomUUID(), studentId = randomUUID(), suffix = randomUUID().slice(0, 8);
    const actor = { id: teacherId, role: 'instructor', mustChangePassword: false };
    const title = `QA editable published PDF ${suffix}`;
    await db.insert(usersTable).values([
      { id: teacherId, andrewId: `qaeditprof${suffix}`, role: 'instructor' },
      { id: studentId, andrewId: `qaeditstudent${suffix}`, role: 'student' },
    ]);
    const teacherToken = await createSession({ id: teacherId, credentialVersion: 1, mustChangePassword: false });
    const studentToken = await createSession({ id: studentId, credentialVersion: 1, mustChangePassword: false });
    const bytes = pdf();
    const ticket = await requestFileUpload(actor, { expectedAccountId: teacherId, title, description: 'Temporary synthetic browser verification; removed after testing.',
      name: 'qa-editable-source.pdf', contentType: 'application/pdf', size: bytes.length, category: 'QA verification' });
    const response = await fetch(ticket.uploadURL, { method: 'PUT', headers: { 'Content-Type': 'application/pdf' }, body: bytes });
    if (!response.ok) throw new Error(`Synthetic fixture upload failed (${response.status}).`);
    const v = await completeFileUpload(actor, ticket.version.id, { expectedAccountId: teacherId, expectedRevision: ticket.version.revision });
    await db.update(pages).set({ markdown: '# QA source\n\nThe first positive integer is $1$.', status: 'ready', tutorEligible: true }).where(eq(pages.versionId, v.id));
    const [prepared] = await db.update(versions).set({ status: 'ready', reviewedAt: new Date(), reviewedBy: teacherId, revision: v.revision + 1,
      directory: { sections: [{ title: 'QA source', startPage: 1, endPage: 1 }], problems: [], excludedTutorPages: [] } }).where(eq(versions.id, v.id)).returning();
    const m = await courseFileManifest(true);
    await publishFileVersion(actor, v.id, { expectedAccountId: teacherId, expectedRevision: prepared.revision, expectedManifestRevision: m.revision });
    await writeFile(path, JSON.stringify({ teacherId, studentId, teacherToken, studentToken, resourceId: ticket.resourceId, liveId: v.id, title } satisfies Fixture), { mode: 0o600 });
    console.log(`Synthetic published PDF is ready. Login fixture saved privately at ${path}.`);
  }
} finally { await pool.end(); }
