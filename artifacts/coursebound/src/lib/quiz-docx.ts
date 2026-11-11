import {
  AlignmentType, BorderStyle, Document, Footer, Header, ImportedXmlComponent,
  Packer, PageNumber, Paragraph, TextRun,
} from 'docx';
import katex from 'katex';
import { mml2omml } from 'mathml2omml';
import type { QuizDraft } from '@workspace/api-client-react';

function paragraph(text: string, options: { bold?: boolean; size?: number; center?: boolean } = {}) {
  if (text.replace(/\\\$/g, '').replace(/\$\$[\s\S]*?\$\$|\$[^$\n]+?\$/g, '').includes('$')) {
    throw new Error('Close every $...$ or $$...$$ equation before downloading Word.');
  }
  const result = new Paragraph({
    alignment: options.center ? AlignmentType.CENTER : AlignmentType.LEFT,
    spacing: { after: 140, line: 280 },
  });
  const pattern = /\$\$([\s\S]*?)\$\$|\$([^$\n]+?)\$/g;
  let position = 0;
  const addText = (value: string) => {
    for (const chunk of value.split(/(\*\*[^*]+\*\*|\*[^*]+\*)/g)) {
      if (!chunk) continue;
      const bold = /^\*\*.+\*\*$/.test(chunk), italic = !bold && /^\*.+\*$/.test(chunk);
      result.addChildElement(new TextRun({
        text: bold ? chunk.slice(2, -2) : italic ? chunk.slice(1, -1) : chunk,
        bold: options.bold || bold, italics: italic, size: options.size ?? 22,
        font: 'Times New Roman',
      }));
    }
  };
  for (const match of text.matchAll(pattern)) {
    addText(text.slice(position, match.index));
    const rendered = katex.renderToString(match[1] ?? match[2], {
      output: 'mathml', displayMode: match[1] !== undefined, throwOnError: true, strict: 'error',
    });
    const mathml = rendered.match(/<math[\s\S]*?<\/math>/)?.[0]?.replace(/<annotation[\s\S]*?<\/annotation>/g, '');
    if (!mathml) throw new Error('Could not prepare an editable equation for Word.');
    result.addChildElement(ImportedXmlComponent.fromXmlString(mml2omml(mathml)));
    position = match.index! + match[0].length;
  }
  addText(text.slice(position));
  return result;
}

function markdownParagraphs(markdown: string) {
  // Keep display math together while splitting prose into real editable Word paragraphs.
  const blocks = markdown.replace(/\r/g, '').split(/(\$\$[\s\S]*?\$\$)/g);
  return blocks.flatMap(block => {
    if (block.startsWith('$$')) return [paragraph(block, { center: true })];
    return block.split(/\n\s*\n|\n(?=(?:[-*] |[a-z0-9]+[.)] ))/i).filter(text => text.trim()).map(text => {
      const heading = text.trim().match(/^#{1,6}\s+([\s\S]*)$/);
      return paragraph(heading ? heading[1] : text.trim().replace(/\n/g, ' '), { bold: !!heading });
    });
  });
}

/** Real DOCX, not renamed HTML: body text and OMML equations remain editable in Word. */
export async function quizDocxBlob(quiz: QuizDraft) {
  if (!quiz.title.trim() || quiz.questions.length < 1 || quiz.questions.length > 2 || quiz.questions.some(question => !question.prompt.trim())) {
    throw new Error('A quiz needs one or two nonempty questions before download.');
  }
  const body: Paragraph[] = [
    paragraph(quiz.title, { bold: true, size: 32, center: true }),
    paragraph(`${quiz.durationMinutes} minutes  |  ${quiz.totalPoints} points`, { center: true }),
    paragraph('Name: ____________________________________     Date: __________________'),
    ...markdownParagraphs(quiz.studentInstructions),
  ];
  quiz.questions.forEach((question, index) => {
    body.push(new Paragraph({
      pageBreakBefore: index > 0, spacing: { before: 180, after: 140 },
      children: [new TextRun({ text: `Question ${index + 1} (${question.points} points; ${question.minutes} minutes)`, bold: true, size: 24 })],
    }));
    body.push(...markdownParagraphs(question.prompt), paragraph('Write your reasoning below:', { size: 20 }));
    for (let line = 0; line < question.answerLines; line++) {
      body.push(new Paragraph({
        children: [new TextRun(' ')], spacing: { before: 0, after: 0, line: 300 },
        border: { bottom: { color: 'D6D6D6', style: BorderStyle.SINGLE, size: 2, space: 1 } },
      }));
    }
  });
  const document = new Document({
    creator: 'CourseBound', title: quiz.title, description: 'Editable ten-minute student quiz; instructor review required.',
    styles: { default: { document: { run: { font: 'Times New Roman', size: 22 } } } },
    sections: [{
      properties: { page: { size: { width: 11906, height: 16838 }, margin: { top: 1000, bottom: 1300, left: 1100, right: 1100 } } },
      headers: { default: new Header({ children: [paragraph('MATH 128 · CourseBound · Short quiz', { size: 18 })] }) },
      footers: { default: new Footer({ children: [
        paragraph(quiz.attribution, { size: 14 }),
        new Paragraph({ alignment: AlignmentType.RIGHT, children: [new TextRun({ text: 'Page ', size: 16 }), new TextRun({ children: [PageNumber.CURRENT], size: 16 })] }),
      ] }) },
      children: body,
    }],
  });
  return Packer.toBlob(document);
}
