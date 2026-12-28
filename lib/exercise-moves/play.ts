/**
 * The order the frames play in. A rep goes there and back, resting a moment at
 * each end; a walk goes round.
 */
export function playOrder(frames: number, loop: boolean): number[] {
  const there = Array.from({ length: frames }, (_, i) => i);
  if (loop) return there;
  const last = frames - 1;
  return [0, 0, ...there, last, last, ...there.slice(1, -1).reverse()];
}

export const FRAME_MS = 120;
