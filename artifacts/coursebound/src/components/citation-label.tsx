import { useGetCourseFileSource, getGetCourseFileSourceQueryKey } from '@workspace/api-client-react';
import { isNewSourceId } from '@/lib/course-files';
import { statusOf } from '@/lib/tutor-topics';

const pageOf = (id: string) => /-p(\d+)$/.exec(id)?.[1];

/** Short readable label for an uploaded-file citation cf-VERSION-pN; the exact ID stays in the title and link. */
export function FileCitationLabel({ id }: { id: string }) {
  const q = useGetCourseFileSource(id, { query: { queryKey: getGetCourseFileSourceQueryKey(id), staleTime: 300000, retry: (n, e) => n < 1 && ![401, 403, 404].includes(statusOf(e) ?? 0) } });
  const title = q.data?.title?.trim();
  const short = title ? (title.length > 36 ? `${title.slice(0, 35)}…` : title) : 'File';
  const page = q.data?.page ?? pageOf(id);
  return <span title={id} data-testid={`text-citation-label-${id}`}>{short}{page ? ` · page ${page}` : ''}</span>;
}

/** Chip contents: readable label for uploaded files, monospace ID plus section for bundled sources. */
export function CitationChipLabel({ id, section }: { id: string; section: string }) {
  if (isNewSourceId(id)) return <span className="text-accent"><FileCitationLabel id={id} /></span>;
  return <><span className="font-mono text-accent">{id}</span> {section}</>;
}
