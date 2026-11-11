import { useState } from 'react';
import { Download, Loader2 } from 'lucide-react';
import type { InstructorPdfDocument } from '@/lib/instructor-pdf-document';
import { saveTeachingFile } from '@/lib/teaching-history';

export function InstructorPdfButton({ document, testId }: { document: InstructorPdfDocument; testId: string }) {
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<{ error: boolean; text: string } | null>(null);
  const download = async () => {
    if (busy) return;
    setBusy(true);
    setStatus(null);
    try {
      const { downloadInstructorPdf } = await import('@/lib/download-instructor-pdf');
      const blob = await downloadInstructorPdf(document);
      if (document.historyDraft && blob) {
        try {
          await saveTeachingFile({ draft: document.historyDraft, format: 'pdf', filename: document.filename, blob });
          setStatus({ error: false, text: 'PDF downloaded and saved in browser report history.' });
        } catch {
          setStatus({ error: true, text: 'PDF downloaded, but browser history could not be saved. Keep your downloaded copy.' });
        }
      } else setStatus({ error: false, text: 'PDF download started.' });
    } catch {
      setStatus({ error: true, text: 'PDF could not be generated. Please retry; the original response is still available.' });
    } finally {
      setBusy(false);
    }
  };
  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      <button type="button" data-testid={testId} onClick={() => void download()} disabled={busy}
        aria-busy={busy} className="inline-flex items-center gap-1.5 rounded-md border border-border bg-card px-3 py-1.5 text-sm font-semibold transition hover:border-primary disabled:opacity-50">
        {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
        {busy ? 'Preparing PDF…' : 'Download PDF'}
      </button>
      {status && <span role={status.error ? 'alert' : 'status'} className={`text-xs ${status.error ? 'text-destructive' : 'text-muted-foreground'}`}>{status.text}</span>}
    </span>
  );
}
