import { useEffect, useRef } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { getGetInsightsQueryKey, setContribution } from '@workspace/api-client-react';
import { useAppState } from '@/lib/app-state';
import { useFullChatSharing } from '@/lib/chat-sharing';
import { TAGS } from '@/lib/offline-data';

/** Keep aggregation independent of where its settings are displayed. No visible UI. */
export function ConceptTagSync({ tags }: { tags: string[] }) {
  const { local, simulated, onlineShared, setSimulated, setOnlineShared } = useAppState();
  const sharing = useFullChatSharing();
  const qc = useQueryClient();
  const current = local ? simulated : onlineShared;
  const latest = useRef(current);
  latest.current = current;
  const pendingReview = sharing.eligible && (!sharing.data || sharing.data.needsConfirmation);
  const combined = [...new Set([...current.tags, ...tags])]
    .filter((tag) => (TAGS as readonly string[]).includes(tag)).slice(0, 4);
  const signature = combined.join(',');

  useEffect(() => {
    if (!current.enabled || (!local && pendingReview) || !combined.length || signature === current.tags.join(',')) return;
    if (local) {
      setSimulated({ enabled: true, tags: combined });
      return;
    }
    let cancelled = false;
    const controller = new AbortController();
    void setContribution({ enabled: true, tags: combined }, { signal: controller.signal }).then((result) => {
      if (cancelled || !latest.current.enabled) return;
      setOnlineShared({ enabled: result.enabled, tags: result.tags });
      void qc.invalidateQueries({ queryKey: getGetInsightsQueryKey() });
    }).catch(() => {
      if (cancelled || !latest.current.enabled) return;
      setOnlineShared({
        ...latest.current,
        message: 'Concept labels could not sync. Your last confirmed contribution is unchanged; review your setting in Privacy before retrying.',
      });
    });
    return () => { cancelled = true; controller.abort(); };
    // A failed sync is not retried in a render loop; a new tag or setting retries.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signature, current.enabled, local, pendingReview, current.tags.join(',')]);
  return null;
}
