import assert from 'node:assert/strict';
import test from 'node:test';
import { spawnSync } from 'node:child_process';
import { quizDocxBlob } from '../../artifacts/coursebound/src/lib/quiz-docx.ts';

test('student Word export has editable equations, work lines and no teacher-only notes', async () => {
  const quiz = {
    title: 'Edited function quiz', topic: 'Functions', durationMinutes: 10, totalPoints: 10,
    studentInstructions: 'Justify each conclusion and show your reasoning.',
    status: 'Teacher review', mode: 'live', difficultyRationale: 'TEACHER_ONLY_DIFFICULTY',
    attribution: 'Adapted course material, CC BY-SA 4.0.',
    questions: [1, 2].map(number => ({
      id: `q${number}`, prompt: String.raw`For $n\in\mathbb{N}$ consider $f(n)=\frac{19n+1}{n+2}$. Determine whether $f$ is injective, and justify the conclusion from the definition.`,
      points: 5, minutes: 5, answerLines: 16,
      inspirationIds: ['TEACHER_ONLY_SOURCE_ID'], adaptationNote: 'TEACHER_ONLY_ADAPTATION',
    })),
  };
  const blob = await quizDocxBlob(quiz);
  assert.ok(blob.size > 1000);
  const check = spawnSync('python', ['-c', `
import io,sys,json,zipfile,xml.etree.ElementTree as E
with zipfile.ZipFile(io.BytesIO(sys.stdin.buffer.read())) as z:
 s=z.read('word/document.xml').decode()
 root=E.fromstring(s)
 ns={'m':'http://schemas.openxmlformats.org/officeDocument/2006/math','w':'http://schemas.openxmlformats.org/wordprocessingml/2006/main'}
 print(json.dumps({'body':s,'math':len(root.findall('.//m:oMath',ns)),'fractions':len(root.findall('.//m:f',ns)),'lines':len(root.findall('.//w:pBdr',ns)),'breaks':len(root.findall('.//w:pageBreakBefore',ns))}))
`], { input: Buffer.from(await blob.arrayBuffer()), encoding: 'utf8' });
  assert.equal(check.status, 0, check.stderr);
  const result = JSON.parse(check.stdout);
  assert.match(result.body, /Edited function quiz/);
  assert.doesNotMatch(result.body, /TEACHER_ONLY|<undefined>|\$\$/);
  assert.ok(result.math >= 4);
  assert.equal(result.fractions, 2);
  assert.equal(result.lines, 32);
  assert.equal(result.breaks, 1);
});
