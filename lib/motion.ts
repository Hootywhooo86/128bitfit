import { useEffect, useState } from 'react';
import { AccessibilityInfo } from 'react-native';
import { fxPrefsNow, loadFxPrefs, subscribeFxPrefs } from './fx-prefs';

/**
 * Whether to hold animations still: the phone asks for less motion, or the
 * app's own Reduce motion setting is on (Settings → Motion). Every pixel
 * animation in the app checks this and shows its last frame instead: the
 * information is the same, only the movement goes.
 *
 * The phone's answer starts false and corrects itself after one read. An
 * animation that briefly plays before the answer arrives is harmless; one
 * that never plays because the read is slow would make the setting the
 * default for everyone. The app's setting is held in memory once read, so
 * after the first screen it is known on the first frame.
 */
export function useReduceMotion(): boolean {
  const os = useOsReduceMotion();
  const [app, setApp] = useState(() => fxPrefsNow().reduceMotion);
  useEffect(() => {
    let alive = true;
    const unsubscribe = subscribeFxPrefs((p) => setApp(p.reduceMotion));
    void loadFxPrefs().then((p) => alive && setApp(p.reduceMotion));
    return () => {
      alive = false;
      unsubscribe();
    };
  }, []);
  return os || app;
}

/** The phone's own Reduce motion alone, for Settings to say it is already on. */
export function useOsReduceMotion(): boolean {
  const [reduce, setReduce] = useState(false);
  useEffect(() => {
    let alive = true;
    AccessibilityInfo.isReduceMotionEnabled()
      .then((r) => alive && setReduce(r))
      .catch(() => undefined);
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduce);
    return () => {
      alive = false;
      sub.remove();
    };
  }, []);
  return reduce;
}

/**
 * A frame counter for sprite animation: 0, 1, 2 … every `ms`, while `running`.
 * Stops at `count - 1` when `loop` is false. Pixel art animates in whole
 * frames, never tweens, so this is a timer and not an Animated value.
 */
export function useFrames(count: number, ms: number, running = true, loop = true): number {
  const [frame, setFrame] = useState(0);
  useEffect(() => {
    if (!running) return;
    setFrame(0);
    const t = setInterval(() => {
      setFrame((f) => {
        if (f + 1 < count) return f + 1;
        if (loop) return 0;
        clearInterval(t);
        return f;
      });
    }, ms);
    return () => clearInterval(t);
  }, [count, ms, running, loop]);
  return frame;
}
