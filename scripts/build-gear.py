"""
Bake what the muscle man wears into lib/gear-layers/, one layer per item.

    python3 scripts/build-gear.py [item ...]
    PREVIEW=dir python3 scripts/build-gear.py ...   writes pictures instead

An item is drawn alone, laid over the body by depth, and only the pixels it
changed are kept. So every item follows every pose and exercise, hides behind
what is in front of it, and can be worn with any other. Layers reach PAD pixels
past the frame on each side, for hats.

Run after editing gear.py, the sculpt or a movement. Requires numpy.
"""
import importlib.util
import json
import os
import sys
from concurrent.futures import ProcessPoolExecutor

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
_s = importlib.util.spec_from_file_location('moves', os.path.join(HERE, 'build-exercise-moves.py'))
moves = importlib.util.module_from_spec(_s)
sys.modules['moves'] = moves
_s.loader.exec_module(moves)
from gear import GEAR, MATERIALS  # noqa: E402
from move_rig import Scene, fig, render  # noqa: E402

PAD = 20
fig.MATS += MATERIALS  # also build-exercise-moves' list: the body's materials keep their numbers
for m in MATERIALS + ['iron']: fig.NON[m] = m
BODY_PARTS = fig.parts
fig_render = fig.render
bake = fig.bake


def worn_scene(body, item):
    """Only the item, hung from the same bones."""
    left = dict(GEAR[item])
    bones = []
    for bone in body.bones:
        if bone[0] in left: bones.append((bone[0], left[bone[0]], *bone[2:]))
    body.bones = bones
    return Scene(body, [], body.sym)


def figure_frame(pose, k, item=None):
    if item:
        prims = GEAR[item]
        trunk = [p for bone, ps in prims.items() if bone != 'fore' for p in ps]
        fig.parts = lambda _: (trunk, [], [], prims.get('fore', []))
    else: fig.parts = BODY_PARTS
    return fig_render(-2 * np.pi * k / fig.FRAMES, pose, PAD)


def move_frame(name, k, fit, item=None):
    t = moves.steps(name)[k]
    scene = worn_scene(moves.MOVES[name][0](t)[0], item) if item else moves.scene_at(name, t)
    return render(scene, moves.camera(name).T, moves.WIDTH + 2 * PAD, moves.HEIGHT + 2 * PAD, *fit)


def draw(r):
    fig.render = lambda *a: r
    return bake(('stand', 0))


def layer(body, gear):
    """[x, y, width, runs] of the pixels the item changes, or 0 when it is out of sight."""
    over = (gear['part'] != '') & ((body['part'] == '') | (gear['z'] > body['z']))
    if not over.any(): return 0
    ys, xs = np.where(over)
    h, w = over.shape
    y0, y1, x0, x1 = max(ys.min() - 3, 0), min(ys.max() + 4, h), max(xs.min() - 3, 0), min(xs.max() + 4, w)
    cut = lambda r: {k: (v if k == 'w' else v[y0:y1, x0:x1]) for k, v in r.items()}
    b, g, o = cut(body), cut(gear), over[y0:y1, x0:x1]
    mix = {k: (x1 - x0 if k == 'w' else np.where(o[..., None] if k == 's' else o, g[k], b[k])) for k in b}
    was, now = draw(b), draw(mix)
    now[was == now] = 0
    now[[0, -1], :] = 0; now[:, [0, -1]] = 0
    return [int(x0) - PAD, int(y0) - PAD, int(x1 - x0), fig.pack(now)]


def job(j):
    kind, name, k, fit, items = j
    body = figure_frame(name, k) if kind == 'figure' else move_frame(name, k, fit)
    return [layer(body, figure_frame(name, k, i) if kind == 'figure' else move_frame(name, k, fit, i)) for i in items]


if __name__ == '__main__':
    items = sys.argv[1:] or list(GEAR)
    only = os.environ.get('ONLY', 'figure,moves').split(',')
    with ProcessPoolExecutor(int(os.environ.get('JOBS', '4'))) as ex:
        names = list(moves.MOVES)
        jobs = [('figure', p, k, None, items) for p in ('stand', 'flex') for k in range(fig.FRAMES)] if 'figure' in only else []
        if 'moves' in only:
            fits = list(ex.map(moves.fit, names, [moves.WIDTH] * len(names), [moves.HEIGHT] * len(names)))
            jobs += [('moves', n, k, f, items) for n, f in zip(names, fits) for k in range(moves.FRAMES)]
        out = list(ex.map(job, jobs))
    folder = os.path.join(HERE, '..', 'lib', 'gear-layers')
    os.makedirs(folder, exist_ok=True)
    size = 0
    for i, item in enumerate(items):
        for kind in only:
            frames = {}
            for j, o in zip(jobs, out):
                if j[0] == kind: frames.setdefault(j[1], []).append(o[i])
            to = os.path.join(folder, f'{item}.{kind}.json')
            with open(to, 'w', encoding='utf-8') as f: json.dump(frames, f, ensure_ascii=False, separators=(',', ':'))
            size += os.path.getsize(to)
    with open(os.path.join(folder, 'materials.json'), 'w') as f: json.dump(fig.MATS, f)
    print(len(items), 'items,', size // 1024, 'KB')
