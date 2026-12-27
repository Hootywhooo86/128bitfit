"""
A skeleton for the muscle figure, and the ray-marcher that draws a posed one.

build-figure-3d.py holds the sculpt, standing at rest. Here every piece of it
hangs from a bone, hands and feet are placed on their targets and the elbows
and knees are solved from there, so a foot on a plate stays on the plate.

World axes: x to the figure's side, y DOWN, z the way it faces. Floor is
y = 124.6. One unit is about 1.45 cm.
"""
import importlib.util
import os

import numpy as np

_spec = importlib.util.spec_from_file_location('figure3d', os.path.join(os.path.dirname(__file__), 'build-figure-3d.py'))
fig = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(fig)
rot, prim = fig.rot, fig.prim

V = lambda *a: np.array(a, float)
unit = lambda v: v / np.linalg.norm(v)
FLOOR = 124.6
SH, EL, WR, GRIP = V(15.2, 28, 0), V(20.2, 49, 0), V(22.6, 66.5, 1.6), V(22.9, 71.6, 2.2)
HIP, KNEE, ANKLE, BALL = V(6.6, 67, 0), V(6.1, 93.5, 0), V(5.7, 117, -.5), V(6.5, 124, 6)
PELVIS, LUMBAR, THORAX, NECK = V(0, 67, 0), V(0, 59, -2), V(0, 49, -2), V(0, 20, -1)
UP_ARM, FORE = np.linalg.norm(EL - SH), np.linalg.norm(GRIP - EL)
THIGH, SHANK = np.linalg.norm(KNEE - HIP), np.linalg.norm(ANKLE - KNEE)

lean = lambda deg: rot('x', -np.radians(deg))
"""Rotation that tips the figure forward by `deg`; negative tips it back."""


def bone(name):
    return [p for g in (fig.T,) for p in g if p[1] in name or p[1].split(':')[0] in name]


def split_torso():
    """Which bone each piece of the trunk and leg belongs to."""
    out = {k: [] for k in ('head', 'neck', 'chest', 'mid', 'pelvis', 'glute', 'thigh', 'knee', 'shank', 'foot')}
    for p in fig.T:
        g = p[1].split(':')[0]
        y = p[2][1]
        if g in ('head', 'hair'): k = 'head'
        elif g == 'neck': k = 'neck'
        elif p[1] == 'skin:knee' or p[1] == 'skin:cap': k = 'knee'
        elif g in ('thigh', 'quadriceps', 'hamstrings', 'adductors'): k = 'thigh'
        elif g == 'shorts': k = 'pelvis' if p[0] == 'e' else 'thigh'
        elif g in ('glutes', 'abductors'): k = 'glute'
        elif g in ('calves', 'sock'): k = 'shank'
        elif g in ('shoe', 'sole'): k = 'foot'
        elif p[1] in ('abs2', 'abs3', 'abdominals:obl') or (g == 'core' and y > 45): k = 'mid'
        else: k = 'chest'
        out[k].append(p)
    out['pelvis'].append(('e', 'shorts', (5.4, 66, 0), (5.6, 5.6, 6.2), 0, 0))
    out['glute'].append(('e', 'shorts', (6.6, 66.5, .4), (5.6, 5.8, 6), 0, 0))
    # Keeps the small of the back closed when the spine bends.
    out['mid'].append(('c', 'lower back', (2.4, 47, -4.4), (2.5, 63, -4.2), 2.2, 2.7))
    return out


PARTS = split_torso()
FIST = fig.FIST


def frame(d, f):
    """Columns: along, front, across. `f` need not be square to `d`."""
    d = unit(d)
    f = unit(f - (f @ d) * d)
    return np.stack([d, f, np.cross(d, f)], 1)


def between(d0, f0, d1, f1):
    return frame(d1, f1) @ frame(d0, f0).T


def part_way(R, k):
    """`k` of the way through a rotation."""
    a = np.arccos(np.clip((np.trace(R) - 1) / 2, -1, 1))
    if a < 1e-4: return np.eye(3)
    v = V(R[2, 1] - R[1, 2], R[0, 2] - R[2, 0], R[1, 0] - R[0, 1])
    v = v / (np.linalg.norm(v) + 1e-9)
    K = V(0, -v[2], v[1], v[2], 0, -v[0], -v[1], v[0], 0).reshape(3, 3)
    return np.eye(3) + np.sin(a * k) * K + (1 - np.cos(a * k)) * K @ K


def two_bone(a, b, la, lb, pole):
    """The joint between `a` and `b`, bent towards `pole`. Reaches as far as it can."""
    d = b - a
    full = np.linalg.norm(d)
    L = min(max(full, abs(la - lb) + .5), la + lb - .02)
    u = d / full
    n = unit(pole - (pole @ u) * u)
    x = (la * la - lb * lb + L * L) / (2 * L)
    j = a + u * x + n * np.sqrt(max(la * la - x * x, 0))
    return j, a + u * L, full - L


class Body:
    """
    A posed figure.

    hip: where the pelvis is (y, z). tip: degrees the pelvis leans forward.
    bend: degrees the spine rounds forward. nod: the head on top of that.
    arms / legs: one dict for both sides, or a pair (viewer-right half first).
    """

    def __init__(self, hip, tip, arms, legs, bend=0, nod=0, turn=0, shrug=(0, 0)):
        Rp = lean(tip) if not turn else rot('y', np.radians(turn)) @ lean(tip)
        at = V(0, *hip)
        self.bones, self.miss = [], []
        place = lambda c, R0, c0: R0 @ (c - c0) + at
        Rm, Rc = Rp @ lean(bend * .5), Rp @ lean(bend)
        lum = Rp @ (LUMBAR - PELVIS) + at
        tho = Rm @ (THORAX - LUMBAR) + lum
        self.chest = lambda q: Rc @ (np.asarray(q, float) - THORAX) + tho
        self.Rc, self.Rp = Rc, Rp
        nk = self.chest(NECK)
        Rh = Rc @ lean(nod)
        self.head = lambda q: Rh @ (np.asarray(q, float) - NECK) + nk
        add = lambda k, prims, R, c0, c1, side: self.bones.append((k, prims, R, c0, c1, side))
        add('pelvis', PARTS['pelvis'], Rp, PELVIS, at, 0)
        add('mid', PARTS['mid'], Rm, LUMBAR, lum, 0)
        add('chest', PARTS['chest'], Rc, THORAX, tho, 0)
        add('neck', PARTS['neck'], Rc @ lean(nod * .5), NECK, nk, 0)
        add('head', PARTS['head'], Rh, NECK, nk, 0)
        self.sym = isinstance(arms, dict) and isinstance(legs, dict) and not turn
        A = [arms, arms] if isinstance(arms, dict) else arms
        G = [legs, legs] if isinstance(legs, dict) else legs
        for i, s in enumerate((1, -1)[:1 if self.sym else 2]):
            M = np.diag([s, 1., 1.])
            # Each side is solved as if it were the x > 0 half, then mirrored.
            loc = lambda q: M @ q
            a = A[i]
            sh = loc(self.chest(V(s, 1, 1) * (SH + V(0, *shrug))))
            Rcs = M @ Rc @ M
            e, h, miss = two_bone(sh, V(*a['hand']), UP_ARM, FORE, V(*a['elbow']))
            if miss > .3: self.miss.append(('arm', s, round(miss, 1)))
            u, v = unit(e - sh), unit(h - e)
            back = V(*a['elbow'])
            Ru = between(EL - SH, V(0, 0, 1), u, -back)
            hinge = Ru @ (unit(np.cross(EL - SH, V(0, 0, 1))))
            Rf0 = between(GRIP - EL, V(0, 0, 1), v, np.cross(hinge, v))
            Rh1 = between(GRIP - EL, V(-1, 0, 0), v, V(*a['palm']))
            Rf = Rf0 @ part_way(Rf0.T @ Rh1, .5)
            add('delt', fig.D, Rcs @ part_way(Rcs.T @ Ru, .62), SH, sh, s)
            add('upper', fig.A, Ru, SH, sh, s)
            add('fore', fig.F[:-1], Rf, EL, e, s)
            add('hand', FIST, Rh1, EL, e, s)
            g = G[i]
            hp = loc(Rp @ (V(s, 1, 1) * HIP - PELVIS) + at)
            Rps = M @ Rp @ M
            k, an, miss = two_bone(hp, V(*g['ankle']), THIGH, SHANK, V(*g['knee']))
            if miss > .3: self.miss.append(('leg', s, round(miss, 1)))
            Rt = between(KNEE - HIP, V(0, 0, 1), k - hp, V(*g['knee']))
            hinge = Rt @ unit(np.cross(KNEE - HIP, V(0, 0, 1)))
            Rs = between(ANKLE - KNEE, V(0, 0, 1), an - k, np.cross(hinge, unit(an - k)))
            Rk = Rt @ part_way(Rt.T @ Rs, .5)
            add('glute', PARTS['glute'], Rps @ part_way(Rps.T @ Rt, .4), HIP, hp, s)
            add('thigh', PARTS['thigh'], Rt, HIP, hp, s)
            add('knee', PARTS['knee'], Rk, KNEE, k, s)
            add('shank', PARTS['shank'], Rs, KNEE, k, s)
            add('foot', PARTS['foot'], between(V(0, 0, 1), V(0, -1, 0), V(*g['toe']), V(*g['top'])), ANKLE, an, s)
            if s == 1: self.joints = dict(shoulder=sh, elbow=e, hand=h, hip=hp, knee=k, ankle=an)


def ball_of(bones_foot, side=1):
    _, _, R, c0, c1, _ = bones_foot
    return R @ (BALL - c0) + c1


def reach(prims, fold):
    """A sphere round some pieces, so far-off points can skip them."""
    P, r = [], []
    for p in prims:
        if p[0] == 'c': P += [p[2], p[3]]; r += [p[4], p[5]]
        else: P.append(p[2]); r.append(np.linalg.norm(p[3]))
    P = np.array(P, float); r = np.array(r)
    if fold: P = np.concatenate([P, P * [-1, 1, 1]]); r = np.concatenate([r, r])
    c = (P.min(0) + P.max(0)) / 2
    return c, (np.linalg.norm(P - c, axis=1) + r).max()


K = .55


class Scene:
    """A body and the equipment round it, as one distance field."""

    def __init__(self, body, gear, sym):
        self.sym = sym and body.sym
        self.groups = []
        self.labels = []
        self.owner = []
        for (name, prims, R, c0, c1, side) in body.bones:
            c, r = reach(prims, side == 0)
            self.groups.append((prims, R, c0, c1, side, c, r))
            for p in prims: self.labels.append(p[1]); self.owner.append(len(self.groups) - 1)
        self.nbody = len(self.labels)
        # One group per piece of kit: they are far apart, so culling pays.
        for p in gear:
            c, r = reach([p], False)
            self.groups.append(([p], np.eye(3), V(0, 0, 0), V(0, 0, 0), None, c, r))
            self.labels.append(p[1]); self.owner.append(len(self.groups) - 1)

    def local(self, q, gi):
        prims, R, c0, c1, side, _, _ = self.groups[gi]
        if side == -1: q = q * [-1, 1, 1]
        l = (q - c1) @ R + c0
        if side == 0: l = np.abs(l * [1, 0, 0]) + l * [0, 1, 1]
        return l

    def field(self, q):
        if self.sym: q = np.abs(q * [1, 0, 0]) + q * [0, 1, 1]
        n = len(q)
        out = np.empty((len(self.labels), n))
        row = 0
        bounds, locs = [], []
        for gi, (prims, R, c0, c1, side, c, r) in enumerate(self.groups):
            l = self.local(q, gi)
            locs.append(l)
            bounds.append(np.linalg.norm(l - c, axis=1) - r)
        B = np.array(bounds)
        # Whatever is nearest is at most this far off: past it nothing can matter.
        cap = np.maximum((B + 2 * np.array([g[6] for g in self.groups])[:, None]).min(0), 0) + 4
        for gi, g in enumerate(self.groups):
            m = len(g[0])
            out[row:row + m] = np.maximum(B[gi], .5) + 3
            near = B[gi] < np.minimum(cap, 6)
            far = ~near
            out[row:row + m, far] = np.maximum(B[gi][far], .5)
            if near.any():
                l = locs[gi][near]
                for k, p in enumerate(g[0]): out[row + k, near] = prim(p, l)
            row += m
        return out

    def sdf(self, q):
        d = self.field(q)
        b = d[:self.nbody]
        m = b.min(0)
        s = m - K * np.log(np.exp(-np.minimum((b - m) / K, 50)).sum(0))
        if self.nbody < len(d): s = np.minimum(s, d[self.nbody:].min(0))
        return s, d


def render(scene, view, w, h, scale, centre, fast=False):
    """What is at each pixel and how lit it is. `view` turns view space into the world."""
    X, Y = np.meshgrid((np.arange(w) + .5 - w / 2) / scale + centre[0], (np.arange(h) + .5 - h / 2) / scale + centre[1])
    n = X.size
    D = 95.
    o = np.stack([X.ravel(), Y.ravel(), np.full(n, D)], 1)
    z = np.full(n, D); live = np.ones(n, bool); hit = np.zeros(n, bool)
    for _ in range(110):
        i = np.where(live)[0]
        if not len(i): break
        p = o[i].copy(); p[:, 2] = z[i]
        d = scene.sdf(p @ view.T)[0]
        hit[i[d < .04]] = True
        z[i] -= np.maximum(d * .85, .03)
        live[i] = (d >= .04) & (z[i] > -D)
    if fast: return hit.reshape(h, w)
    i = np.where(hit)[0]
    p = o[i].copy(); p[:, 2] = z[i]
    f = lambda q: scene.sdf(q @ view.T)[0]
    e = .12
    g = np.stack([f(p + np.eye(3)[k] * e) - f(p - np.eye(3)[k] * e) for k in range(3)], 1)
    N = g / np.maximum(np.linalg.norm(g, axis=1, keepdims=True), 1e-9)
    q = p @ view.T
    lab = scene.sdf(q)[1].argmin(0)
    L = unit(V(-.5, -.62, .6)); Bk = unit(V(.85, -.15, -.35))
    ao = np.ones(len(i))
    for k in (1, 2.2, 4): ao -= np.clip(k - f(p + N * k), 0, None) / k * .26
    sh = np.ones(len(i)); t = np.full(len(i), 1.2)
    for _ in range(14):
        hh = f(p + N * .3 + L * t[:, None]); sh = np.minimum(sh, np.clip(.35 + 5 * hh / t, 0, 1)); t += np.clip(hh, .7, 4)
    lit = .12 + .80 * np.clip(N @ L, 0, 1) * (.55 + .45 * sh) + .10 * np.clip(-N[:, 1] * .5 + .5, 0, 1) + .34 * np.clip(N @ Bk, 0, 1) ** 1.5
    lit *= np.clip(ao, .3, 1)
    names = np.array(scene.labels, object); own = np.array(scene.owner)
    P = names[lab]
    s = np.zeros((len(i), 3)); sd = np.full(len(i), '', object)
    qq = q.copy()
    if scene.sym: qq[:, 0] = np.abs(qq[:, 0])
    for gi in np.unique(own[lab]):
        m = own[lab] == gi
        s[m] = scene.local(qq[m], gi)
        side = scene.groups[gi][4]
        if side is None: continue
        if scene.sym or side == 0:
            _, R, _, c1, _, _, _ = scene.groups[gi]
            sd[m] = np.where(((q[m] - c1) @ R)[:, 0] > 0 if side == 0 else q[m][:, 0] > 0, 'L', 'R')
        else: sd[m] = 'L' if side == 1 else 'R'
    P[(P == 'core') & (s[:, 2] > -1.2) & (s[:, 1] < 38)] = 'chest'; P[(P == 'core') & (s[:, 2] > -1.2)] = 'abdominals:obl'; P[P == 'core'] = 'lats:side'
    P[(P == 'thigh') & (s[:, 2] > 0)] = 'quadriceps:rf'; P[P == 'thigh'] = 'hamstrings:bf'
    face = (P == 'hair') & (s[:, 2] > 1.6) & (s[:, 1] > 4.9) & (s[:, 1] < 13); P[face] = 'head'
    P[(P == 'head') & (s[:, 2] <= .4) & (s[:, 1] < 13.5)] = 'hair'
    full = lambda v, fill, dt=float: _grid(n, i, v, fill, dt, h, w)
    out_s = np.zeros((n, 3)); out_s[i] = s
    return dict(w=w, part=full(P, '', object), side=full(sd, '', object), light=full(lit, 0.), z=full(p[:, 2], -999.), s=out_s.reshape(h, w, 3))


def _grid(n, i, v, fill, dt, h, w):
    a = np.full(n, fill, dt); a[i] = v
    return a.reshape(h, w)
