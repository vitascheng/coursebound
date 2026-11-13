import { TEXTBOOK, SLIDES, textbookPages } from '@workspace/course-content';
import { useCourse } from '@/hooks/use-course';

/** Source credits and preparation details belong with the privacy disclosures. */
export function MaterialSourceNotice() {
  const { course } = useCourse();
  const slideCount = course.materials.filter(material => /^s\d/.test(material.id)).length;

  return (
    <div data-testid="text-material-source-notice">
      <p className="leading-relaxed">{course.description}</p>
      <p>
        <strong>{TEXTBOOK.title}</strong> by {TEXTBOOK.author}, v{TEXTBOOK.version}. {textbookPages.length} indexed pages.{' '}
        <a href={TEXTBOOK.website} target="_blank" rel="noreferrer" className="text-primary underline">Author's website</a> ·{' '}
        <a href={TEXTBOOK.licenseUrl} target="_blank" rel="noreferrer" className="text-primary underline">{TEXTBOOK.license}</a>.
        {' '}Adaptations here (typesetting, section structure, AI reference solutions) are shared under the same licence and are not endorsed by the author or course faculty.
      </p>
      <p>
        <strong>{SLIDES.title}</strong> by {SLIDES.instructors}. {SLIDES.course} · {SLIDES.term}. {slideCount} indexed slides;
        {' '}cite as sC-pN. Rights remain with the instructors.
      </p>
      <p>
        Supplementary PDFs have AI-organized, LaTeX-typeset study pages with source-page references and an unchanged original PDF to download.
        {' '}Original rights remain with their authors; the summaries are not author-approved.
        {' '}They are reading resources, not new tutor citation sources or generated answer sets.
      </p>
      <p className="text-muted-foreground">
        Readable view: the raw PDF text was re-typeset into Markdown with LaTeX by Claude (claude-fable-5-1) and rendered with KaTeX.
        {' '}Each page keeps an "Original extraction" toggle and lists any reconstruction that should be verified against the PDF.
      </p>
    </div>
  );
}
