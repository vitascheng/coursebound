import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import remarkMath from 'remark-math';
import rehypeKatex from 'rehype-katex';
import { pdfPageSlices, type InstructorPdfDocument, type PdfProtectedRange } from './instructor-pdf-document';

const WIDTH = 760;
const CSS = `
.cb-instructor-pdf{width:760px;box-sizing:border-box;margin:0;padding:0;background:#fff;color:#182c46;font:15px/1.6 Arial,sans-serif;overflow:visible;}
.cb-instructor-pdf *{box-sizing:border-box;}
.cb-instructor-pdf h1{font-size:28px;line-height:1.25;margin:6px 0 14px;}
.cb-instructor-pdf h2{font-size:21px;line-height:1.4;margin:22px 0 9px;}
.cb-instructor-pdf h3,.cb-instructor-pdf h4{font-size:17px;line-height:1.4;margin:18px 0 7px;}
.cb-instructor-pdf p{margin:8px 0;overflow-wrap:anywhere;}
.cb-instructor-pdf ul,.cb-instructor-pdf ol{margin:8px 0;padding-left:25px;}
.cb-instructor-pdf li{margin:5px 0;}
.cb-instructor-pdf .cb-pdf-brand{font-size:12px;letter-spacing:2px;color:#92402b;margin:0;}
.cb-instructor-pdf .cb-pdf-details{font-size:11px;line-height:1.55;color:#475569;border-top:1px solid #cbd5e1;border-bottom:1px solid #cbd5e1;padding:8px 0;margin-bottom:18px;}
.cb-instructor-pdf .cb-pdf-details p{margin:3px 0;}
.cb-instructor-pdf table{width:100%;border-collapse:collapse;font-size:13px;margin:12px 0;}
.cb-instructor-pdf td,.cb-instructor-pdf th{border:1px solid #cbd5e1;padding:6px;text-align:left;overflow-wrap:anywhere;}
.cb-instructor-pdf th{background:#f1f5f9;}
.cb-instructor-pdf pre{font-size:12px;line-height:1.5;white-space:pre-wrap;overflow-wrap:anywhere;background:#f1f5f9;padding:10px;}
.cb-instructor-pdf blockquote{margin:12px 0;border-left:3px solid #92402b;padding-left:12px;}
.cb-instructor-pdf a{color:#182c46;text-decoration:underline;overflow-wrap:anywhere;}
.cb-instructor-pdf .katex-display{margin:12px 0;overflow:visible;}
`;

function protectedRanges(root: HTMLElement, pageHeight: number): PdfProtectedRange[] {
  const top = root.getBoundingClientRect().top;
  const ranges: PdfProtectedRange[] = [];
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if (!node.textContent?.trim()) continue;
    const range = document.createRange();
    range.selectNodeContents(node);
    for (const rect of range.getClientRects()) {
      if (rect.height) ranges.push({ start: rect.top - top - 2, end: rect.bottom - top + 2 });
    }
  }
  for (const node of root.querySelectorAll('tr,pre,.katex-display,h1,h2,h3,h4')) {
    const rect = node.getBoundingClientRect();
    const after = /^H[1-4]$/.test(node.tagName) ? 36 : 2;
    if (rect.height + after < pageHeight) ranges.push({ start: rect.top - top - 2, end: rect.bottom - top + after });
  }
  return ranges;
}

/** Local export only: no upload, server storage, or extra AI request. */
export async function downloadInstructorPdf(doc: InstructorPdfDocument): Promise<Blob> {
  if (!doc.markdown.trim()) throw new Error('There is no generated content to export yet.');
  const [{ default: html2canvas }, { jsPDF }] = await Promise.all([import('html2canvas-pro'), import('jspdf')]);
  const host = document.createElement('div');
  host.setAttribute('aria-hidden', 'true');
  host.style.cssText = 'position:absolute;left:-10000px;top:0;width:760px;pointer-events:none;';
  const style = document.createElement('style');
  style.textContent = CSS;
  document.head.append(style);
  document.body.append(host);
  const root = createRoot(host);
  try {
    flushSync(() => root.render(
      <article className="cb-instructor-pdf">
        <p className="cb-pdf-brand">COURSEBOUND · INSTRUCTOR</p>
        <h1>{doc.title}</h1>
        <div className="cb-pdf-details">{doc.details.map((line, i) => <p key={i}>{line}</p>)}</div>
        <ReactMarkdown remarkPlugins={[remarkGfm, remarkMath]}
          rehypePlugins={[[rehypeKatex, { strict: false, throwOnError: false, output: 'html' }]]}
          components={{ img: ({ alt }) => <span>[Image: {alt || 'not included in PDF export'}]</span> }}>
          {doc.markdown}
        </ReactMarkdown>
      </article>,
    ));
    await document.fonts.ready;
    await new Promise<void>(resolve => requestAnimationFrame(() => resolve()));
    const element = host.firstElementChild as HTMLElement;
    const pdf = new jsPDF({ unit: 'mm', format: 'a4', compress: true });
    pdf.setProperties({ title: doc.title, author: 'CourseBound', subject: 'Instructor document with source and data provenance' });
    const contentWidth = 178;
    const pageHeight = Math.floor(265 * WIDTH / contentWidth);
    const pages = pdfPageSlices(element.scrollHeight, pageHeight, protectedRanges(element, pageHeight));
    for (const [i, page] of pages.entries()) {
      if (i) pdf.addPage();
      const canvas = await html2canvas(element, {
        backgroundColor: '#ffffff', scale: 2, width: WIDTH, height: page.height, x: 0, y: page.top,
        windowWidth: 1024, windowHeight: Math.max(1024, element.scrollHeight),
        logging: false, allowTaint: false, useCORS: false,
      });
      pdf.addImage(canvas.toDataURL('image/png'), 'PNG', 16, 16, contentWidth, page.height * contentWidth / WIDTH, undefined, 'FAST');
      pdf.setFontSize(8);
      pdf.setTextColor('#64748b');
      pdf.text(`CourseBound | ${i + 1} / ${pages.length}`, 16, 290);
    }
    const blob = pdf.output('blob');
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = doc.filename.replace(/[^a-zA-Z0-9_.-]/g, '-');
    document.body.append(a);
    try { a.click(); } finally { a.remove(); setTimeout(() => URL.revokeObjectURL(url), 30000); }
    return blob;
  } finally {
    root.unmount();
    host.remove();
    style.remove();
  }
}
