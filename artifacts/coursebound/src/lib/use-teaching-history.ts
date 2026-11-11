import { useCallback, useEffect, useRef, useState } from 'react';
import { listTeachingHistory, subscribeTeachingHistory, type TeachingHistoryKind, type TeachingHistoryRecord } from './teaching-history';

export function useTeachingHistory(kind: TeachingHistoryKind) {
  const [records, setRecords] = useState<TeachingHistoryRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const generation = useRef(0);
  const refresh = useCallback(() => {
    const current = ++generation.current;
    setLoading(true);
    void listTeachingHistory(kind).then(result => {
      if (current === generation.current) { setRecords(result); setError(null); }
    }).catch(reason => {
      if (current === generation.current) setError(reason instanceof Error ? reason.message : 'Could not read browser history.');
    }).finally(() => { if (current === generation.current) setLoading(false); });
  }, [kind]);
  useEffect(() => {
    refresh();
    const unsubscribe = subscribeTeachingHistory(refresh);
    window.addEventListener('focus', refresh);
    return () => { generation.current++; unsubscribe(); window.removeEventListener('focus', refresh); };
  }, [refresh]);
  return { records, loading, error, refresh };
}
