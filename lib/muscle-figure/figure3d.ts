/**
 * The muscle figure you can turn: sixteen angles standing, sixteen flexing.
 *
 * scripts/build-figure-3d.py ray-marches a 3D model once and stores what is at
 * each pixel and how lit it is. This colours those frames from the sets really
 * logged, by the same scale as the flat map.
 */
import { loadLevel, MUSCLE_GROUPS, type MuscleGroup, type MuscleTally } from '@/lib/muscle-load';
import { OUTLINE, rampFor, type Paint } from './colour';
import { currentLook } from '@/lib/look';
import data from './figure3d.json';

export type Pose = 'stand' | 'flex';

type PoseData = { width: number; frames: string[] };
type FigureData = { materials: string[]; poses: Record<Pose, PoseData> };

const CLASSIC = data as FigureData;
/** The figure in the app's style. Both are baked at the same size and turns. */
function figure(): FigureData {
  // Read only once the Crawler style is on: most people never load it.
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  return currentLook() === 'crawler' ? (require('./figure3d-crawler.json') as FigureData) : CLASSIC;
}
const POSES = CLASSIC.poses;
/** Muscles come first in the list of materials. */
const MUSCLE_COUNT = MUSCLE_GROUPS.length;
export const FRAME_COUNT = POSES.stand.frames.length;
export const FRAME_H = data.height;
export const frameWidth = (pose: Pose): number => POSES[pose].width;

/** Any whole number of steps round, either way, as a frame. */
export const wrapFrame = (n: number): number => ((Math.round(n) % FRAME_COUNT) + FRAME_COUNT) % FRAME_COUNT;

export type Paths = { colour: string; d: string }[];
let cached = { key: '', frames: new Map<string, Paths>() };

/**
 * One SVG path per colour for a frame. Every angle is kept until the colours
 * change, so turning the figure round again costs nothing.
 */
export function framePaths(pose: Pose, frame: number, tally: Partial<MuscleTally>): Paths {
  const key = currentLook() + MUSCLE_GROUPS.map((m) => loadLevel(tally[m] ?? 0)).join();
  if (cached.key !== key) cached = { key, frames: new Map() };
  const id = `${pose}${frame}`;
  let paths = cached.frames.get(id);
  if (!paths) cached.frames.set(id, (paths = drawFrame(pose, frame, tally)));
  return paths;
}

function drawFrame(pose: Pose, frame: number, tally: Partial<MuscleTally>): Paths {
  const { materials, poses } = figure();
  const { width, frames } = poses[pose];
  const packed = frames[frame];
  const ramps = materials.map((name, i) => {
    if (i >= MUSCLE_COUNT) return name === 'line' ? null : rampFor(name as Paint);
    const level = loadLevel(tally[name as MuscleGroup] ?? 0);
    return rampFor(level === 'none' ? 'muscle' : level);
  });

  return runsToPaths(packed, width, data.tones, ramps);
}

/** Unpacks a baked frame into one path per colour. A null ramp is the outline. */
export function runsToPaths(packed: string, width: number, tones: number, ramps: (string[] | null)[]): Paths {
  // Runs waiting to be written, by where they start, so one that repeats on
  // the next row grows downwards instead of becoming a second rectangle.
  type Run = { len: number; y: number; h: number; colour: string };
  const open: (Run | undefined)[] = new Array(width);
  const by = new Map<string, string[]>();
  const write = (x: number, r: Run) => {
    let list = by.get(r.colour);
    if (!list) by.set(r.colour, (list = []));
    list.push(`M${x} ${r.y}h${r.len}v${r.h}h${-r.len}z`);
  };

  let at = 0;
  for (let i = 0; i < packed.length; i += 2) {
    const value = packed.charCodeAt(i) - 48;
    let left = packed.charCodeAt(i + 1) - 48;
    while (left > 0) {
      const x = at % width;
      const y = (at - x) / width;
      const len = Math.min(left, width - x);
      at += len;
      left -= len;
      if (value === 0) continue;
      const tone = (value - 1) % tones;
      const colour = ramps[(value - 1 - tone) / tones]?.[tone] ?? OUTLINE;
      const above = open[x];
      if (above && above.y + above.h === y && above.len === len && above.colour === colour) {
        above.h++;
      } else {
        if (above) write(x, above);
        open[x] = { len, y, h: 1, colour };
      }
    }
  }
  open.forEach((r, x) => r && write(x, r));
  return [...by].map(([colour, parts]) => ({ colour, d: parts.join('') }));
}

/** How far, in figure pixels, a tap may miss a muscle and still find it. */
const TAP_SLOP = 5;

/** The muscle nearest a tap on a frame, or null when nothing is close. */
export function muscleAtFrame(pose: Pose, frame: number, px: number, py: number): MuscleGroup | null {
  const { materials, poses } = figure();
  const { width, frames } = poses[pose];
  const packed = frames[frame];
  const tx = Math.floor(px);
  const ty = Math.floor(py);
  let nearest = TAP_SLOP * TAP_SLOP + 1;
  let found: MuscleGroup | null = null;
  let at = 0;
  for (let i = 0; i < packed.length; i += 2) {
    const material = Math.floor((packed.charCodeAt(i) - 49) / data.tones);
    let left = packed.charCodeAt(i + 1) - 48;
    while (left > 0) {
      const x = at % width;
      const y = (at - x) / width;
      const len = Math.min(left, width - x);
      at += len;
      left -= len;
      if (y > ty + TAP_SLOP) return found;
      if (material < 0 || material >= MUSCLE_COUNT || y < ty - TAP_SLOP) continue;
      const dx = tx < x ? x - tx : tx >= x + len ? tx - (x + len - 1) : 0;
      const d = dx * dx + (y - ty) * (y - ty);
      if (d < nearest) {
        nearest = d;
        found = materials[material] as MuscleGroup;
      }
    }
  }
  return found;
}
