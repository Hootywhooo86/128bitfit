/**
 * The same movements with the muscle man in his Crawler gear. Baked with
 * OUTFIT=crawler by scripts/build-exercise-moves.py, loaded only when shown.
 */
import type { MoveFrames } from './paint';

/* eslint-disable @typescript-eslint/no-require-imports */
export const CRAWLER_FRAMES: Record<string, () => MoveFrames> = {
  'bayesian-curl': () => require('./frames-crawler/bayesian-curl.json') as MoveFrames,
  'bench-press': () => require('./frames-crawler/bench-press.json') as MoveFrames,
  'cable-crunch': () => require('./frames-crawler/cable-crunch.json') as MoveFrames,
  'chest-fly': () => require('./frames-crawler/chest-fly.json') as MoveFrames,
  'chest-press': () => require('./frames-crawler/chest-press.json') as MoveFrames,
  'farmers-walk': () => require('./frames-crawler/farmers-walk.json') as MoveFrames,
  'hack-calf-raise': () => require('./frames-crawler/hack-calf-raise.json') as MoveFrames,
  'hack-squat': () => require('./frames-crawler/hack-squat.json') as MoveFrames,
  'incline-press': () => require('./frames-crawler/incline-press.json') as MoveFrames,
  'lat-pulldown': () => require('./frames-crawler/lat-pulldown.json') as MoveFrames,
  'leg-press': () => require('./frames-crawler/leg-press.json') as MoveFrames,
  'machine-curl': () => require('./frames-crawler/machine-curl.json') as MoveFrames,
  'machine-row': () => require('./frames-crawler/machine-row.json') as MoveFrames,
  'pendulum-squat': () => require('./frames-crawler/pendulum-squat.json') as MoveFrames,
  'reverse-fly': () => require('./frames-crawler/reverse-fly.json') as MoveFrames,
  'romanian-deadlift': () => require('./frames-crawler/romanian-deadlift.json') as MoveFrames,
  'shoulder-press': () => require('./frames-crawler/shoulder-press.json') as MoveFrames,
  'single-arm-row': () => require('./frames-crawler/single-arm-row.json') as MoveFrames,
  'standing-calf-raise': () => require('./frames-crawler/standing-calf-raise.json') as MoveFrames,
  'triceps-pushdown': () => require('./frames-crawler/triceps-pushdown.json') as MoveFrames,
};
