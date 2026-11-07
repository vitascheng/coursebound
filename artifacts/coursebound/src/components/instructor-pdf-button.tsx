import { useState } from 'react';
import { Download, Loader2 } from 'lucide-react';
import type { InstructorPdfDocument } from '@/lib/instructor-pdf-document';

export function InstructorPdfButton({ document, testId }: { document: InstructorPdfDocument; testId: string }) {
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<{ error: boolean; text: string } | null>(null);
  const download = async () => {
    if (busy) return;
    setBusy(true);
    setStatus(null);
    try {
      const { downloadInstructorPdf } = await import('@/lib/download-instructor-pdf');
      await downloadInstructorPdf(document);
      setStatus({ error: false, text: 'PDF download started.' });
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
