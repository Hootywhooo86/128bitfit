/**
 * The muscle figure's anatomy, as shapes on a 64 × 128 canvas.
 *
 * Only the figure's left half (screen left) is written out; anything with
 * `mirror` is reflected across x = 32. Shapes paint in order, so a later shape
 * claims a pixel from an earlier one.
 *
 * `part` is a muscle group from lib/muscle-load, optionally with a `:head`
 * suffix that splits one group into separately shaded pieces (the three quad
 * heads, the two calf heads), or one of the non-muscle parts below. The six
 * abdominal blocks are `abs0`–`abs3` for the same reason.
 */
export const CANVAS_W = 64;
export const CANVAS_H = 128;

export type View = 'front' | 'back';

export type Shape =
  | { t: 'poly'; part: string; mirror: boolean; pts: [number, number][] }
  | { t: 'ellipse'; part: string; mirror: boolean; cx: number; cy: number; rx: number; ry: number; rot: number }
  | { t: 'capsule'; part: string; mirror: boolean; x1: number; y1: number; r1: number; x2: number; y2: number; r2: number };

/** Body that is not a muscle group. Never coloured by load. */
export const NON_MUSCLE = ['skin', 'head', 'hair', 'shorts'] as const;

type Pt = [number, number];

/** A closed smooth curve through `pts`, flattened to a polygon. */
function smooth(pts: Pt[], steps = 6): Pt[] {
  const n = pts.length;
  const out: Pt[] = [];
  for (let i = 0; i < n; i++) {
    const [p0, p1, p2, p3] = [pts[(i + n - 1) % n], pts[i], pts[(i + 1) % n], pts[(i + 2) % n]];
    for (let k = 0; k < steps; k++) {
      const t = k / steps;
      const at = (a: number) =>
        0.5 *
        (2 * p1[a] +
          (p2[a] - p0[a]) * t +
          (2 * p0[a] - 5 * p1[a] + 4 * p2[a] - p3[a]) * t * t +
          (3 * p1[a] - p0[a] - 3 * p2[a] + p3[a]) * t * t * t);
      out.push([at(0), at(1)]);
    }
  }
  return out;
}

/** Straight-edged piece. */
const P = (part: string, pts: Pt[]): Shape => ({ t: 'poly', part, mirror: true, pts });
/**
 * Curved piece. One that meets its twin on the centre line runs a little past
 * x = 32, so the join is straight rather than rounded off; only the left half
 * is ever sampled.
 */
const C = (part: string, pts: Pt[]): Shape => ({ t: 'poly', part, mirror: true, pts: smooth(pts) });
/** One curved piece across the centre line, from its left half, top to bottom. */
const S = (part: string, half: Pt[]): Shape => ({
  t: 'poly',
  part,
  mirror: false,
  pts: smooth([...half, ...half.filter(([x]) => x < 32).reverse().map(([x, y]): Pt => [CANVAS_W - x, y])]),
});
const E = (part: string, cx: number, cy: number, rx: number, ry: number, rot = 0): Shape => ({
  t: 'ellipse', part, mirror: true, cx, cy, rx, ry, rot,
});
const K = (part: string, x1: number, y1: number, r1: number, x2: number, y2: number, r2: number): Shape => ({
  t: 'capsule', part, mirror: true, x1, y1, r1, x2, y2, r2,
});

/**
 * The silhouette, about seven and a half heads tall. Each piece also says
 * which muscle its pixels belong to when no detail shape below claims them:
 * an arm is triceps unless it is biceps.
 */
export function silhouette(view: View): Shape[] {
  const front = view === 'front';
  // Front torso left over after chest and abs is the obliques, which the
  // exercise data files under abdominals. From behind it is lats.
  const torso = front ? 'abdominals:obliques' : 'lats';
  return [
    front
      ? C('skin', [[23.2, 115.5], [27.8, 115.5], [28.9, 119.5], [29, 123], [27, 124.4], [21.5, 124.4], [19.4, 123], [20.8, 119.5]])
      : C('skin', [[23.4, 115.5], [27.6, 115.5], [28.6, 120], [28.6, 123.4], [26, 124.4], [22.4, 124.2], [20.4, 122.6], [22, 119.5]]),
    C('calves', [[21.6, 92], [19.9, 101], [20.9, 108.5], [23, 117], [27.8, 117], [28.9, 109], [29.9, 101], [28.6, 92]]),
    C(front ? 'quadriceps' : 'hamstrings', [
      [19.6, 60], [17, 69], [17, 78], [19.4, 88], [21.2, 94], [28.8, 94], [30.2, 86], [31.6, 77], [33, 67], [28, 60],
    ]),
    K('triceps', 13.6, 33, 5.1, 10.2, 48.6, 3.4),
    C('forearms', [[7.4, 46.4], [14, 47], [14.2, 53.5], [11.8, 61.5], [9.2, 68], [5.8, 67.6], [5, 60], [5.4, 52]]),
    // A relaxed hand: thumb in front, three finger lines showing.
    C('skin', [[5.6, 67], [9.3, 67.4], [10, 70.5], [9.4, 73.4], [4.4, 73.2], [4.2, 70]]),
    K('skin:finger1', 5, 73, 1, 5.1, 76.6, 0.8),
    K('skin:finger2', 6.8, 73, 1, 6.8, 77.8, 0.8),
    K('skin:finger3', 8.5, 73, 0.9, 8.2, 77, 0.7),
    K('skin:thumb', 9.6, 69.4, 1.1, 11, 73.6, 0.8),
    C(torso, [[34, 22], [24, 23.4], [15.4, 26], [14.8, 33], [17.2, 40.5], [20.8, 48.5], [21.2, 53.4], [19.4, 60], [18.4, 65], [24, 67], [34, 68]]),
    S('neck', [[32, 12], [28, 14], [27.8, 19.5], [26, 23.6], [32, 26]]),
    E('skin', 25.1, 10.6, 1.2, 2.1, 0.1),
    S(front ? 'head' : 'hair', [[32, 1.6], [27.8, 2.6], [25.4, 6], [25.3, 10.4], [26.3, 14], [28.8, 17.4], [32, 18.2]]),
  ];
}

/** The deltoid cap, shared by both views; each view splits it differently. */
const DELTOID: Pt[] = [[20.6, 25], [15, 23.6], [10.4, 26.4], [8.6, 32], [10.2, 38.6], [13.6, 36], [17.2, 31]];

/** Muscle detail, painted only where the silhouette already is. */
export const DETAIL: Record<View, Shape[]> = {
  front: [
    S('hair', [[32, 0], [27, 1], [24.4, 5.5], [24.9, 9.4], [26.1, 8.8], [26.8, 6.2], [29.4, 4.9], [32, 5.4]]),
    C('traps', [[28.2, 18], [26.2, 21.4], [18.6, 24.6], [22, 25.4], [27, 24.6], [28.8, 22]]),
    // Collarbone, between the traps and the chest.
    C('skin:collarbone', [[31.4, 26], [27.4, 24.4], [21, 25.2], [18, 26.4], [21, 28.6], [31.4, 28.4]]),
    // Torso, from the armpit down: lat, the serratus fingers, the ab wall.
    C('lats', [[15.6, 34], [17.4, 37.6], [20, 43.6], [21, 49.6], [18.6, 45.5], [16, 39]]),
    E('abdominals:serratus1', 21.2, 42, 2.4, 1.3, 0.55),
    E('abdominals:serratus2', 22, 45.2, 2.4, 1.3, 0.55),
    E('abdominals:serratus3', 22.8, 48.4, 2.3, 1.3, 0.55),
    P('abs0', [[26.4, 40.6], [32, 40.2], [32, 45.2], [26.2, 45.4]]),
    P('abs1', [[26.2, 45.9], [32, 45.8], [32, 50.1], [26.3, 50.3]]),
    P('abs2', [[26.4, 50.8], [32, 50.7], [32, 55.2], [26.8, 55.4]]),
    P('abs3', [[26.9, 55.9], [32, 55.8], [32, 66], [29.6, 63]]),
    C('chest', [[34, 26.8], [25, 26.4], [19.4, 28], [16.4, 31.4], [17, 36], [20.6, 39.4], [26, 40.4], [30.4, 39.4], [34, 37]]),
    C('shoulders', DELTOID),
    C('shoulders:front', [[20.6, 25.6], [16.4, 25.6], [13.2, 29], [11.9, 34], [12.2, 37.6], [15, 34.6], [18, 30.6]]),
    C('biceps', [[17.4, 32.6], [13.6, 35.4], [11.2, 40.4], [10.6, 46], [12, 49], [14.6, 47], [17, 42], [18.6, 36.4]]),
    C('forearms:brachioradialis', [[9, 46.8], [6, 51], [5.2, 57], [6.2, 63.5], [8.4, 61], [10.2, 55], [11.2, 50]]),
    // Hips: trunks cut high so the hip and the top of the quads still show.
    S('shorts', [[32, 60.6], [26, 60.4], [18.4, 59], [18, 63.4], [20.6, 66.4], [24.4, 69.4], [28.6, 72], [32, 71]]),
    C('abductors', [[18.4, 62.8], [16.4, 67], [16.6, 73], [18.6, 75.6], [21, 72], [22.2, 67.6], [20.4, 65.8]]),
    C('quadriceps:lateralis', [[17, 75.4], [16.2, 79], [18.6, 86], [21.2, 91], [22.6, 87], [21.8, 80], [20, 75]]),
    C('quadriceps:medialis', [[27.8, 79], [26.4, 84], [26.4, 89], [28, 91.6], [30, 89], [30.4, 84], [29.2, 80]]),
    C('adductors', [[34, 72], [29.6, 71], [27.2, 69.6], [27, 73.6], [28.8, 79], [30.6, 84], [34, 80]]),
    C('skin', [[22.8, 92], [22.6, 94.6], [24, 96.6], [26.4, 96.6], [27.7, 94.6], [27.4, 92], [25, 91]]),
    C('calves:tibialis', [[22.4, 97.6], [21.3, 103], [22.8, 110], [24.4, 116], [25.4, 110], [25.4, 103], [24.8, 98.4]]),
  ],
  back: [
    S('skin', [[32, 14.6], [28.6, 14], [27.6, 18], [28, 24], [32, 25]]),
    C('middle back', [[24, 27.6], [18.4, 29], [15.8, 32.6], [17, 36.4], [21.6, 38], [27, 39.6], [31, 43], [29, 34]]),
    C('abdominals:obliques', [[20.2, 50], [19.6, 55], [18, 61], [23.6, 61], [24.6, 57.4], [22.6, 53.6]]),
    C('lower back', [[34, 47], [30.4, 47], [28.2, 52], [27.2, 58], [28.6, 62], [34, 62.4]]),
    C('traps', [[34, 15.6], [29.4, 17.4], [27, 21.8], [18, 25], [21.4, 28.2], [26.6, 32.4], [29.6, 39], [32, 47], [34, 48]]),
    C('shoulders', DELTOID),
    C('shoulders:rear', [[21.6, 26.4], [16.6, 25.8], [13.2, 29], [11.7, 34], [12, 38], [15.4, 35], [19, 31]]),
    C('triceps:long', [[17.8, 32.6], [14.2, 36], [12, 41], [11.8, 46], [13.6, 46.4], [16.6, 42], [18.8, 36.4]]),
    E('skin', 10.4, 49.3, 1.5, 1.8, 0.2),
    C('forearms:extensors', [[9, 50.6], [6, 52.6], [5.2, 58], [6.2, 64], [8.4, 61.5], [9.8, 56], [10.4, 52]]),
    C('quadriceps:lateralis', [[17.6, 68], [15.8, 74], [17.4, 84], [20, 90.4], [19.4, 83], [19, 75]]),
    C('hamstrings:biceps', [[19.6, 74], [18.8, 80], [20.2, 88], [21.4, 94], [23.4, 92], [24.4, 86], [24.4, 76]]),
    C('adductors', [[34, 74], [30, 75], [28.8, 78], [29.6, 84], [30.8, 87.6], [34, 80]]),
    C('abductors', [[22.6, 59.6], [18.6, 61], [16.8, 66], [18.2, 70], [20.6, 66], [24.4, 62.6], [27.6, 61.4]]),
    C('glutes', [[34, 62.6], [27.6, 61.6], [22, 64.4], [18.6, 69], [19, 73.4], [23, 76.4], [28.4, 76.4], [34, 74]]),
    C('skin', [[23.4, 92.6], [22.8, 95], [25, 96.4], [27.4, 95], [27, 92.6], [25, 91.8]]),
    C('calves:lateral', [[21.8, 95.4], [19.4, 101], [20.4, 107.4], [23, 110.4], [24.8, 107], [25, 98]]),
    C('calves:medial', [[28.2, 95.4], [25.2, 98], [25.2, 108], [27.2, 112], [29.4, 107.6], [30.2, 101]]),
    P('skin', [[24.8, 111], [26, 111], [26.8, 118], [24.2, 118]]),
  ],
};

function mirrored(s: Shape): Shape {
  switch (s.t) {
    case 'poly':
      return { ...s, pts: s.pts.map(([x, y]) => [CANVAS_W - x, y]) };
    case 'ellipse':
      return { ...s, cx: CANVAS_W - s.cx, rot: -s.rot };
    case 'capsule':
      return { ...s, x1: CANVAS_W - s.x1, x2: CANVAS_W - s.x2 };
  }
}

/** Every shape with its side: 'L', 'R', or '' for the centre line. */
export function expand(shapes: Shape[]): (Shape & { side: string })[] {
  const out: (Shape & { side: string })[] = [];
  for (const s of shapes) {
    if (!s.mirror) out.push({ ...s, side: '' });
    else out.push({ ...s, side: 'L' }, { ...mirrored(s), side: 'R' });
  }
  return out;
}

/** A box the shape fits inside: left, top, right, bottom. */
export function bounds(s: Shape): [number, number, number, number] {
  switch (s.t) {
    case 'ellipse': {
      const r = Math.max(s.rx, s.ry);
      return [s.cx - r, s.cy - r, s.cx + r, s.cy + r];
    }
    case 'capsule': {
      const r = Math.max(s.r1, s.r2);
      return [Math.min(s.x1, s.x2) - r, Math.min(s.y1, s.y2) - r, Math.max(s.x1, s.x2) + r, Math.max(s.y1, s.y2) + r];
    }
    case 'poly': {
      const xs = s.pts.map((p) => p[0]);
      const ys = s.pts.map((p) => p[1]);
      return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
    }
  }
}

export function contains(s: Shape, x: number, y: number): boolean {
  switch (s.t) {
    case 'ellipse': {
      const c = Math.cos(s.rot);
      const sn = Math.sin(s.rot);
      const dx = x - s.cx;
      const dy = y - s.cy;
      const u = (dx * c + dy * sn) / s.rx;
      const v = (-dx * sn + dy * c) / s.ry;
      return u * u + v * v <= 1;
    }
    case 'capsule': {
      const vx = s.x2 - s.x1;
      const vy = s.y2 - s.y1;
      const t = Math.max(0, Math.min(1, ((x - s.x1) * vx + (y - s.y1) * vy) / (vx * vx + vy * vy)));
      const r = s.r1 + (s.r2 - s.r1) * t;
      return (x - (s.x1 + vx * t)) ** 2 + (y - (s.y1 + vy * t)) ** 2 <= r * r;
    }
    case 'poly': {
      let inside = false;
      const p = s.pts;
      for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
        const [xi, yi] = p[i];
        const [xj, yj] = p[j];
        if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
      }
      return inside;
    }
  }
}
