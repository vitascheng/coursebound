import { useEffect } from 'react';
import { useGetCourse, getGetCourseQueryKey, type Course } from '@workspace/api-client-react';
import { useAppState, errorText } from '@/lib/app-state';
import { BUNDLED_COURSE } from '@/lib/offline-data';

export function useCourse(): { course: Course; loading: boolean; bundled: boolean } {
  const { local, enterFallback } = useAppState();
  const q = useGetCourse({ query: { queryKey: getGetCourseQueryKey(), enabled: !local, retry: 1, staleTime: 60000 } });
  useEffect(() => {
    if (q.isError && !local) enterFallback(`course: ${errorText(q.error)}`);
  }, [q.isError, q.error, local, enterFallback]);
  if (local || !q.data) return { course: BUNDLED_COURSE, loading: !local && q.isLoading, bundled: true };
  return { course: q.data, loading: false, bundled: false };
}
