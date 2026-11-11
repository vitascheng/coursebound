import { Link } from 'wouter';
import { useGetCourseFileProblem, getGetCourseFileProblemQueryKey } from '@workspace/api-client-react';
import { BookOpenCheck } from 'lucide-react';
import { problemHref } from '@/lib/course-files';
import { statusOf } from '@/lib/tutor-topics';

/** Saved topics bound to a version-specific exercise resolve through the server, not the bundled problem set. */
export function NewProblemTopicLink({ problemId, chatId }: { problemId: string; chatId: string }) {
  const q = useGetCourseFileProblem(problemId, { query: { queryKey: getGetCourseFileProblemQueryKey(problemId), retry: (n, e) => n < 1 && ![401, 403, 404].includes(statusOf(e) ?? 0) } });
  if (q.isLoading) return <span className="inline-block h-3 w-28 animate-pulse rounded bg-muted" />;
  if (!q.data) return <span data-testid="text-topic-exercise-unavailable" className="inline-flex items-center gap-1 text-muted-foreground"><BookOpenCheck className="h-3 w-3" />Exercise {problemId} · {statusOf(q.error) === 404 ? 'no longer published' : 'unavailable'}</span>;
  return (
    <Link href={`${problemHref(q.data.versionId, q.data.id)}&chat=${chatId}`} data-testid="link-topic-exercise" className="inline-flex items-center gap-1 font-medium text-accent hover:underline">
      <BookOpenCheck className="h-3 w-3" />{q.data.label} · page {q.data.page}
    </Link>
  );
}
