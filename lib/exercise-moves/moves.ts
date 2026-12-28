/**
 * The exercises our muscle man can show, with short form notes in our own words.
 *
 * Found by name, not id: the same machine comes from different libraries, and
 * the user may have added it by hand. Only whole names match, so a "Barbell
 * Hack Squat" never shows the machine.
 *
 * Frames are baked by scripts/build-exercise-moves.py and loaded only when shown.
 */
import type { MoveFrames } from './paint';

export type Move = {
  id: string;
  title: string;
  /** Goes round, like a walk, instead of there and back. */
  loop?: true;
  names: string[];
  cues: string[];
  mistakes: string[];
  load: () => MoveFrames;
};

/* eslint-disable @typescript-eslint/no-require-imports */
export const MOVES: Move[] = [
  {
    id: 'hack-squat',
    title: 'Hack squat',
    names: [
      'hack squat',
      'machine hack squat',
      'sled hack squat',
    ],
    cues: [
      'Back and hips flat on the pad, feet shoulder width, toes slightly out.',
      'Lower until your thighs are about level with the plate, or as deep as your hips stay down.',
      'Push through the whole foot and stop just short of locking your knees.',
    ],
    mistakes: [
      'Hips curling off the pad at the bottom.',
      'Knees falling inwards.',
      'Heels lifting off the plate.',
    ],
    load: () => require('./frames/hack-squat.json') as MoveFrames,
  },
  {
    id: 'hack-calf-raise',
    title: 'Hack squat calf raise',
    names: [
      'hack squat calf raise',
      'hack squat machine calf raise',
    ],
    cues: [
      'Balls of your feet on the lower edge of the plate, heels hanging off.',
      'Let your heels drop below the plate until your calves stretch.',
      'Rise as high as you can and hold for a second.',
    ],
    mistakes: [
      'Bouncing out of the bottom.',
      'Bending your knees to help.',
      'Cutting the top short.',
    ],
    load: () => require('./frames/hack-calf-raise.json') as MoveFrames,
  },
  {
    id: 'chest-fly',
    title: 'Machine chest fly',
    names: [
      'machine chest fly',
      'machine chest flye',
      'machine fly',
      'chest fly machine',
      'pec deck',
      'pec deck fly',
      'butterfly',
    ],
    cues: [
      'Set the seat so the handles are level with your chest.',
      'Keep a small, fixed bend in your elbows.',
      'Bring the handles together in a wide arc, then open slowly.',
    ],
    mistakes: [
      'Turning it into a press by bending your elbows.',
      'Shoulders rolling forward off the pad.',
      'Letting the weight pull your arms far behind you.',
    ],
    load: () => require('./frames/chest-fly.json') as MoveFrames,
  },
  {
    id: 'farmers-walk',
    title: "Farmer's walk",
    loop: true,
    names: [
      "farmer's walk",
      'farmers carry',
      "dumbbell farmer's walk",
    ],
    cues: [
      'Stand tall, ribs down, shoulders level.',
      'Grip hard and let the weights hang at your sides.',
      'Take short, quick, even steps.',
    ],
    mistakes: [
      'Leaning back or to one side.',
      'Shrugging your shoulders to your ears.',
      'Long steps that make the weights swing.',
    ],
    load: () => require('./frames/farmers-walk.json') as MoveFrames,
  },
  {
    id: 'cable-crunch',
    title: 'Cable crunch',
    names: [
      'cable crunch',
      'kneeling cable crunch',
    ],
    cues: [
      'Kneel facing the cable with your hands beside your head.',
      'Keep your hips still and curl your ribs towards them.',
      'Bring your elbows to the middle of your thighs, then uncurl slowly.',
    ],
    mistakes: [
      'Sitting back on your heels to move the weight.',
      'Pulling with your arms.',
      'Bending at the hips with a flat back.',
    ],
    load: () => require('./frames/cable-crunch.json') as MoveFrames,
  },
  {
    id: 'triceps-pushdown',
    title: 'Cable pushdown',
    names: [
      'cable tricep pushdown',
      'cable triceps pushdown',
      'triceps pushdown',
      'tricep pushdown',
    ],
    cues: [
      'Elbows pinned to your sides, chest up.',
      'Push down until your arms are straight.',
      'Let the bar rise only until your forearms pass level.',
    ],
    mistakes: [
      'Elbows drifting forward or out.',
      'Leaning your weight over the bar.',
      'Letting the bar snap back up.',
    ],
    load: () => require('./frames/triceps-pushdown.json') as MoveFrames,
  },
  {
    id: 'incline-press',
    title: 'Incline chest press',
    names: [
      'leverage incline chest press',
      'machine incline chest press',
      'incline machine chest press',
      'incline chest press machine',
    ],
    cues: [
      'Handles start level with your upper chest.',
      'Shoulder blades back against the pad.',
      'Press up and forward, stop just short of locking out.',
    ],
    mistakes: [
      'Shoulders rolling forward at the top.',
      'Elbows flared straight out to the sides.',
      'Lower back arching off the pad.',
    ],
    load: () => require('./frames/incline-press.json') as MoveFrames,
  },
  {
    id: 'leg-press',
    title: 'Horizontal leg press',
    names: [
      'horizontal leg press',
      'seated leg press',
      'machine leg press',
    ],
    cues: [
      'Feet shoulder width in the middle of the plate.',
      'Bend until your knees are at about a right angle, or a little deeper.',
      'Push through your whole foot and keep a slight bend at the end.',
    ],
    mistakes: [
      'Lower back rounding off the pad.',
      'Snapping your knees straight.',
      'Knees falling inwards.',
    ],
    load: () => require('./frames/leg-press.json') as MoveFrames,
  },
  {
    id: 'machine-curl',
    title: 'Machine curl',
    names: [
      'machine bicep curl',
      'machine biceps curl',
      'machine preacher curl',
      'machine preacher curls',
    ],
    cues: [
      'Upper arms flat on the pad, elbows in line with the pivot.',
      'Curl up without lifting your elbows.',
      'Lower slowly until your arms are nearly straight.',
    ],
    mistakes: [
      'Elbows sliding off the pad.',
      'Shoulders hunching to help.',
      'Dropping the last part of the way down.',
    ],
    load: () => require('./frames/machine-curl.json') as MoveFrames,
  },
  {
    id: 'bench-press',
    title: 'Barbell bench press',
    names: [
      'barbell bench press',
      'barbell bench press medium grip',
      'bench press',
    ],
    cues: [
      'Feet flat, shoulder blades squeezed together, grip just wider than your shoulders.',
      'Lower the bar to your mid or lower chest with your elbows tucked a little.',
      'Press up and slightly back until it is over your shoulders.',
    ],
    mistakes: [
      'Bouncing the bar off your chest.',
      'Elbows flared straight out.',
      'Hips lifting off the bench.',
    ],
    load: () => require('./frames/bench-press.json') as MoveFrames,
  },
  {
    id: 'romanian-deadlift',
    title: 'Romanian deadlift',
    names: [
      'romanian deadlift',
      'barbell romanian deadlift',
    ],
    cues: [
      'Soft knees, flat back, bar against your legs.',
      'Push your hips back and let the bar slide down your thighs.',
      'Stop when your hamstrings are tight, then drive your hips forward.',
    ],
    mistakes: [
      'Rounding your back.',
      'Squatting it by bending your knees more and more.',
      'The bar drifting away from your legs.',
    ],
    load: () => require('./frames/romanian-deadlift.json') as MoveFrames,
  },
  {
    id: 'lat-pulldown',
    title: 'Lat pulldown',
    names: [
      'wide-grip lat pulldown',
      'lat pulldown',
      'front pulldown',
      'front lat pulldown',
      'cable lat pulldown',
    ],
    cues: [
      'Thighs snug under the pad, hands wider than your shoulders.',
      'Lead with your elbows, down and slightly back.',
      'Bring the bar to your upper chest, then let your arms go long.',
    ],
    mistakes: [
      'Swinging back to move the weight.',
      'Pulling the bar behind your neck.',
      'Stopping short of a full stretch.',
    ],
    load: () => require('./frames/lat-pulldown.json') as MoveFrames,
  },
  {
    id: 'chest-press',
    title: 'Machine chest press',
    names: [
      'machine chest press',
      'leverage chest press',
      'seated machine chest press',
    ],
    cues: [
      'Set the seat so the handles are level with mid chest.',
      'Shoulder blades back against the pad.',
      'Press until your arms are nearly straight, then return slowly.',
    ],
    mistakes: [
      'Shoulders rolling forward.',
      'Elbows flared up level with your shoulders.',
      'Letting the weights touch down between reps.',
    ],
    load: () => require('./frames/chest-press.json') as MoveFrames,
  },
  {
    id: 'shoulder-press',
    title: 'Machine shoulder press',
    names: [
      'machine shoulder press',
      'leverage shoulder press',
      'machine shoulder military press',
    ],
    cues: [
      'Handles start at shoulder height, wrists over elbows.',
      'Back and head against the pad.',
      'Press overhead until your arms are nearly straight.',
    ],
    mistakes: [
      'Arching your lower back.',
      'Shrugging at the top.',
      'Lowering only halfway.',
    ],
    load: () => require('./frames/shoulder-press.json') as MoveFrames,
  },
  {
    id: 'machine-row',
    title: 'Machine row',
    names: [
      'leverage iso row',
      'iso lateral row',
      'machine row',
      'seated machine row',
    ],
    cues: [
      'Set the seat so the handles are at chest height.',
      'Chest on the pad, let your shoulders reach forward first.',
      'Drive your elbows back and squeeze your shoulder blades.',
    ],
    mistakes: [
      'Chest coming off the pad.',
      'Shrugging up instead of pulling back.',
      'Curling the handles with your arms.',
    ],
    load: () => require('./frames/machine-row.json') as MoveFrames,
  },
  {
    id: 'single-arm-row',
    title: 'Single arm row',
    names: [
      'chest supported single arm row',
      'single arm chest supported row',
      'chest supported single arm cable row',
    ],
    cues: [
      'Chest on the pad, free hand holding on.',
      'Reach forward, then drive your elbow back past your side.',
      'Keep your chest square and lower slowly.',
    ],
    mistakes: [
      'Twisting your body to finish the rep.',
      'Shoulder hiking up to your ear.',
      'Rushing the way back.',
    ],
    load: () => require('./frames/single-arm-row.json') as MoveFrames,
  },
  {
    id: 'reverse-fly',
    title: 'Reverse machine fly',
    names: [
      'reverse machine flyes',
      'reverse machine fly',
      'reverse pec deck',
      'rear delt machine fly',
      'machine reverse fly',
    ],
    cues: [
      'Chest on the pad, handles level with your shoulders.',
      'Keep a small, fixed bend in your elbows.',
      'Sweep your arms out and back until they are level with your body.',
    ],
    mistakes: [
      'Shrugging your shoulders.',
      'Bending your elbows and turning it into a row.',
      'Swinging the weight.',
    ],
    load: () => require('./frames/reverse-fly.json') as MoveFrames,
  },
  {
    id: 'standing-calf-raise',
    title: 'Standing calf raise',
    names: [
      'standing calf raise',
      'standing calf raises',
      'machine standing calf raise',
      'standing calf raise machine',
    ],
    cues: [
      'Balls of your feet on the step, knees almost straight.',
      'Let your heels drop until your calves stretch.',
      'Rise as high as you can and hold for a second.',
    ],
    mistakes: [
      'Bouncing out of the bottom.',
      'Bending your knees to help.',
      'Cutting the top short.',
    ],
    load: () => require('./frames/standing-calf-raise.json') as MoveFrames,
  },
  {
    id: 'pendulum-squat',
    title: 'Pendulum squat',
    names: [
      'pendulum squat',
      'pendulum squat machine',
    ],
    cues: [
      'Back and hips flat on the pad, feet shoulder width.',
      'Follow the arc down and back as deep as you can control.',
      'Drive the platform away through your whole foot.',
    ],
    mistakes: [
      'Hips curling off the pad at the bottom.',
      'Heels lifting.',
      'Dropping into the bottom.',
    ],
    load: () => require('./frames/pendulum-squat.json') as MoveFrames,
  },
  {
    id: 'bayesian-curl',
    title: 'Bayesian cable curl',
    names: [
      'bayesian cable curl',
      'bayesian curl',
      'bayesian bicep curl',
      'bayesian cable bicep curl',
    ],
    cues: [
      'Face away from a low cable with your arm behind you.',
      'Keep your elbow behind your body as you curl.',
      'Lower slowly until your arm is long behind you.',
    ],
    mistakes: [
      'Elbow swinging forward.',
      'Leaning forward to finish the rep.',
      'Standing too close, so the cable goes slack.',
    ],
    load: () => require('./frames/bayesian-curl.json') as MoveFrames,
  },
];
/* eslint-enable @typescript-eslint/no-require-imports */

/** "Wide-Grip Lat Pulldown" and "wide grip lat pulldown" are the same name. */
export const plainName = (name: string): string =>
  name
    .toLowerCase()
    .replace(/['\u2019]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

const BY_NAME = new Map(MOVES.flatMap((m) => m.names.map((n) => [plainName(n), m] as const)));

export function moveFor(name: string): Move | null {
  return BY_NAME.get(plainName(name)) ?? null;
}
