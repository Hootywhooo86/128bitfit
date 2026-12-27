import React, { useMemo } from 'react';
import { ExerciseMove } from '@/components/ExerciseMove';
import { heatPaint } from '@/lib/exercise-moves/paint';
import type { Move } from '@/lib/exercise-moves/moves';
import { emptyTally } from '@/lib/muscle-load';
import { useSessionTally } from './use-session-tally';

/** The exercise in hand, its muscles coloured by the sets ticked so far in this workout. */
export function LiveMove({ move, sessionId, version }: { move: Move; sessionId: string; version: string }) {
  const { tally } = useSessionTally(sessionId, version);
  const paint = useMemo(() => heatPaint(tally ?? emptyTally()), [tally]);
  return <ExerciseMove move={move} paint={paint} width={176} />;
}
