import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { supplementaryDocuments, supplementaryReadingSets } from '@workspace/course-content';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const args = process.argv.slice(2).filter(arg => arg !== '--');
if (args.length !== 1) {
  throw new Error('Provide the directory containing both genuine supplementary PDF uploads.');
}

const sourceDir = resolve(args[0]);
const targetDir = resolve(root, 'artifacts/coursebound/src/assets/supplementary');
// Re-uploading adds new timestamps and sometimes a numeric prefix. Match the
// recorded bytes, not the browser's new filename.
const candidates = readdirSync(sourceDir, { withFileTypes: true })
  .filter(entry => entry.isFile() && /\.pdf$/i.test(entry.name))
  .map(entry => resolve(sourceDir, entry.name))
  .filter(source => statSync(source).size <= 5 * 1024 * 1024)
  .map(source => {
    const bytes = readFileSync(source);
    return { bytes, sha256: createHash('sha256').update(bytes).digest('hex') };
  });

// Verify both originals before writing anything. Existing study notes are
// provenance evidence, not input from which replacement PDFs can be generated.
const sources = supplementaryDocuments.map(document => {
  const expected = supplementaryReadingSets[document.id]?.sourceSha256;
  const candidate = expected && candidates.find(item => item.sha256 === expected);
  if (!candidate || !candidate.bytes.subarray(0, 1024).includes(Buffer.from('%PDF-'))) {
    throw new Error(`No matching genuine original PDF (up to 5 MB): ${document.filename}. No files have been restored.`);
  }
  return { bytes: candidate.bytes, filename: document.filename };
});

mkdirSync(targetDir, { recursive: true });
for (const { bytes, filename } of sources) {
  const target = resolve(targetDir, filename);
  writeFileSync(target, bytes);
  console.log(`Restored verified original: ${filename}`);
}
