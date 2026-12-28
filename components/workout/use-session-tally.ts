import { useEffect, useState } from 'react';
import { InteractionManager } from 'react-native';
import { getSessionMuscleTally } from '@/db/muscle-queries';
import type { MuscleTally } from '@/lib/muscle-load';

/**
 * Sets per muscle in one workout, read again whenever `version` changes. The
 * muscle map and the figure doing the exercise both use this, so their colours
 * cannot disagree. Waits for the screen to settle: logging never waits on it.
 */
export function useSessionTally(sessionId: string, version: string): { tally: MuscleTally | null; failed: boolean } {
  const [tally, setTally] = useState<MuscleTally | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let alive = true;
    const task = InteractionManager.runAfterInteractions(() => {
      getSessionMuscleTally(sessionId)
        .then((t) => {
          if (!alive) return;
          setTally(t);
          setFailed(false);
        })
        .catch(() => alive && setFailed(true));
    });
    return () => {
      alive = false;
      task.cancel();
    };
  }, [sessionId, version]);

  return { tally, failed };
}
