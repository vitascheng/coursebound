import type { Plan, QuizDraft } from '@workspace/api-client-react';
import { normalizeDisplayMath } from '@workspace/course-content';
import { getTeachingFile, saveTeachingFile, type TeachingExportContext, type TeachingExportReceipt, type TeachingFileFormat } from './teaching-history';

export function planMarkdown(plan: Plan) {
  return [
    `# ${plan.title}`, '', `**Status:** ${plan.status}`, `**Topic:** ${plan.topic}`,
    `**Duration:** ${plan.totalMinutes} minutes`, '', `**Objective:** ${plan.objective}`, '',
    '## Timed agenda', '',
    ...plan.steps.map((step, index) => `${index + 1}. **${step.title} — ${step.minutes} minutes** (source: ${step.sourceId})\n\n${step.activity}\n`),
    '## Teaching materials', '', normalizeDisplayMath(plan.content), '', '---', '## Sources and provenance', '',
    plan.sourceIds.join(', '), '', plan.provenance,
  ].join('\n');
}

function saveBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url; link.download = filename;
  document.body.appendChild(link); link.click(); link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}

async function retainAndDownload(blob: Blob, filename: string, format: TeachingFileFormat, context: TeachingExportContext): Promise<TeachingExportReceipt> {
  if (!blob.size) throw new Error('The generated document is empty.');
  let receipt: TeachingExportReceipt;
  try {
    const record = await saveTeachingFile({ ...context, format, filename, blob });
    receipt = { historyId: record.id, saved: true };
  } catch (error) {
    receipt = {
      historyId: context.historyId ?? null, saved: false,
      warning: error instanceof Error ? error.message : 'Keep a downloaded copy somewhere safe.',
    };
  }
  // A quota or browser-permission failure must never prevent keeping a downloaded copy.
  saveBlob(blob, filename);
  return receipt;
}

export async function downloadSavedTeachingFile(historyId: string, format: TeachingFileFormat) {
  const file = await getTeachingFile(historyId, format);
  if (!file || !(file.blob instanceof Blob) || !file.blob.size) {
    throw new Error('This file is no longer in browser history. Open the saved draft and export it again; no AI generation is needed.');
  }
  saveBlob(file.blob, file.filename);
}

export async function downloadQuizDocx(quiz: QuizDraft, historyId?: string | null): Promise<TeachingExportReceipt> {
  const { quizDocxBlob } = await import('./quiz-docx');
  const filename = `${quiz.topic.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 65) || 'topic'}-10-minute-quiz.docx`;
  return retainAndDownload(await quizDocxBlob(quiz), filename, 'docx', {
    historyId, draft: { kind: 'quiz', title: quiz.title, summary: `${quiz.questions.length} question${quiz.questions.length === 1 ? '' : 's'} · 10 minutes`, payload: quiz },
  });
}

/** Capture the complete typeset material, not the visible scroll viewport. */
export async function downloadElementPdf(element: HTMLElement, filename: string, context: TeachingExportContext): Promise<TeachingExportReceipt> {
  // Freeze the clicked document before loading exporters/fonts. Opening another
  // history record during that await must not put its bytes under this record's metadata.
  const clone = element.cloneNode(true) as HTMLElement;
  const [{ default: html2canvas }, { jsPDF }] = await Promise.all([import('html2canvas-pro'), import('jspdf')]);
  await document.fonts.ready;
  const host = document.createElement('div');
  Object.assign(host.style, { position: 'fixed', left: '-12000px', top: '0', width: '794px', padding: '36px', boxSizing: 'border-box', background: '#ffffff', color: '#172033', zIndex: '-1' });
  host.setAttribute('aria-hidden', 'true');
  clone.querySelectorAll('[data-no-export],button,[role="status"]').forEach(node => node.remove());
  for (const node of [clone, ...Array.from(clone.querySelectorAll<HTMLElement>('*'))]) {
    // KaTeX uses precise inline heights/transforms for fractions and radicals.
    // Preserve them; only remove clipping on the surrounding material containers.
    if (!(node instanceof HTMLElement) || node.closest('.katex')) continue;
    node.style.maxHeight = 'none';
    // Empty answer lines need their fixed height even though prose containers
    // must grow to include their complete content.
    if (!node.hasAttribute('data-pdf-keep-height')) node.style.height = 'auto';
    node.style.overflow = 'visible';
    node.style.animation = 'none'; node.style.transform = 'none'; node.style.boxShadow = 'none';
  }
  clone.style.padding = '0'; clone.style.border = '0'; clone.style.background = '#ffffff'; clone.style.opacity = '1';
  host.appendChild(clone); document.body.appendChild(host);
  try {
    // A4-width capture at 2x gives readable equations without losing source/provenance footers.
    const pageBreaks: number[] = [];
    const canvas = await html2canvas(host, {
      scale: 2, backgroundColor: '#ffffff', useCORS: true, logging: false, windowWidth: 1100,
      onclone: (_doc, capturedHost) => {
        const top = capturedHost.getBoundingClientRect().top;
        capturedHost.querySelectorAll('[data-pdf-page-break-before]').forEach(node => {
          pageBreaks.push(Math.round((node.getBoundingClientRect().top - top) * 2));
        });
      },
    });
    if (!canvas.width || !canvas.height) throw new Error('The material could not be rendered for PDF.');
    const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4', compress: true });
    const margin = 12, width = 186, usableHeight = 269;
    const maxSlice = Math.floor(canvas.width * usableHeight / width);
    const canvasContext = canvas.getContext('2d')!;
    let top = 0, page = 0;
    while (top < canvas.height) {
      let height = Math.min(maxSlice, canvas.height - top);
      const nextBreak = pageBreaks.find(y => y > top && y <= top + height);
      if (nextBreak !== undefined) height = nextBreak - top;
      if (nextBreak === undefined && top + height < canvas.height) {
        // Prefer a nearby whitespace line to avoid slicing a line of text or an equation.
        const start = top + Math.floor(height * 0.82);
        const scan = canvasContext.getImageData(0, start, canvas.width, top + height - start);
        for (let y = scan.height - 1; y >= 0; y--) {
          let ink = 0;
          for (let x = 12; x < scan.width - 12; x += 3) {
            const offset = (y * scan.width + x) * 4;
            if (scan.data[offset] < 190 || scan.data[offset + 1] < 190 || scan.data[offset + 2] < 190) ink++;
          }
          if (ink < 3) { height = start + y - top; break; }
        }
      }
      const slice = document.createElement('canvas');
      slice.width = canvas.width; slice.height = height;
      slice.getContext('2d')!.drawImage(canvas, 0, top, canvas.width, height, 0, 0, canvas.width, height);
      if (page++) pdf.addPage();
      pdf.addImage(slice.toDataURL('image/png'), 'PNG', margin, margin, width, height * width / canvas.width, undefined, 'FAST');
      pdf.setFontSize(8); pdf.setTextColor(110); pdf.text(`CourseBound · Page ${page}`, margin, 289);
      top += height;
    }
    return await retainAndDownload(pdf.output('blob'), filename.endsWith('.pdf') ? filename : `${filename}.pdf`, 'pdf', context);
  } finally { host.remove(); }
}
