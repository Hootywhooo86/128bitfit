"""
Bake the exercise animations into lib/exercise-moves/frames/*.json.

    python3 scripts/build-exercise-moves.py            all of them
    python3 scripts/build-exercise-moves.py hack-squat only these
    PREVIEW=dir python3 ... writes contact sheets there instead of the frames

Requires numpy (and Pillow for previews); not a build step, so the JSON is
committed. Our own figure, our own poses. Like figure3d.json, a frame says what
is at a pixel and how lit it is, never a colour, so the app can paint a muscle
by the sets really logged.

Each move is a function of t: 0 is the start of the rep, 1 the far end. The app
plays the frames there and back. A walk goes round instead (`loop`).
"""
import json
import os
import sys
from concurrent.futures import ProcessPoolExecutor

import numpy as np

sys.path.insert(0, os.path.dirname(__file__))
from move_rig import *  # noqa: E402,F403
from move_rig import fig, _spec  # noqa: E402

WIDTH, HEIGHT = 176, 168
FRAMES = 8
MATS = fig.MATS + ['pad', 'metal', 'iron']
fig.MATS = MATS

mix = lambda a, b, t: a + (b - a) * t
D = lambda deg: np.radians(deg)
cap = lambda name, a, b, r, r2=None: ('c', name, tuple(a), tuple(b), r, r if r2 is None else r2)
box = lambda name, c, half, tz=0, tx=0, k=1.: ('b', name, tuple(c), tuple(half), tz, D(tx), k)


def disc(name, c, r, thick, axis='x'):
    """A weight plate or a wheel, lying across `axis`."""
    d = {'x': V(1, 0, 0), 'z': V(0, 0, 1)}[axis]
    return ('d', name, tuple(c), r, thick, tuple(d))


def prim(p, q):
    if p[0] != 'd': return fig_prim(p, q)
    l = q - np.array(p[2]); d = np.array(p[5]); a = np.abs(l @ d) - p[4]
    r = np.linalg.norm(l - (l @ d)[:, None] * d, axis=1) - p[3]
    return np.minimum(np.maximum(a, r), 0) + np.hypot(np.maximum(a, 0), np.maximum(r, 0)) - .3


import move_rig  # noqa: E402
fig_prim = move_rig.prim
move_rig.prim = prim
_reach = move_rig.reach
def reach(prims, fold):
    if prims[0][0] == 'd': return np.array(prims[0][2], float), np.hypot(prims[0][3], prims[0][4]) + 1
    return _reach(prims, fold)
move_rig.reach = reach


# ---- places for hands and feet
def flat(x=6.5, z=-.5, y=117, out=.14, knee=(.12, 0, 1)):
    return dict(ankle=(x, y, z), knee=knee, toe=(out, 0, 1), top=(0, -1, 0))


def on_ball(deg, x=6.2, z=6., y=124., knee=(.1, 0, 1)):
    """A foot turned about its ball by `deg`, heel up positive."""
    R = rot('x', D(-deg))
    a = V(x, y, z) + R @ (ANKLE - BALL)
    return dict(ankle=tuple(a), knee=knee, toe=tuple(R @ V(.1, 0, 1)), top=tuple(R @ V(0, -1, 0)))


def seated(hip_y, z=0., x=8.5, foot=25.):
    return flat(x=x, z=z + foot, knee=(.15, -.6, 1))


def arm(hand, elbow, palm):
    return dict(hand=tuple(hand), elbow=tuple(elbow), palm=tuple(palm))


SEAT = 93.
"""Hip height, sitting: thighs level, shins upright."""


def seat(z=0., hip=SEAT):
    """A stool under the hips."""
    return [box('pad:seat', (0, hip + 9.5, z + 4), (9.5, 2, 12)), box('metal:post', (0, (hip + 11 + FLOOR) / 2, z - 2), (2, (FLOOR - hip - 11) / 2, 2.4)),
            box('metal:foot', (0, FLOOR - 1, z), (9, 1.2, 14))]


def back_pad(body, lo=12, hi=60, z=-10.2):
    """A pad flat against the back of an upright, unbent trunk."""
    R = body.Rp
    c = R @ (V(0, (lo + hi) / 2, z) - PELVIS) + body.bones[0][4]
    tip = np.degrees(np.arctan2(-R[1, 2], R[2, 2]))
    return [box('pad:back', c, (9.5, (hi - lo) / 2, 1.8), 0, tip)]


def along(body, q):
    """A point given on the resting trunk, carried to where the pelvis has gone."""
    return body.Rp @ (V(*q) - PELVIS) + body.bones[0][4]


# ---- the moves: t -> (Body, equipment)
def hack(hip, foot_z=11., grip=True):
    """Body for a hack squat, in the sled's own frame: the pad is upright, the plate is level."""
    y = hip - 67
    b = Body((hip, -1), 0, arm((19.5, 22 + y, 11), (.8, .9, .15), (-1, 0, .1)), flat(x=8.5, z=foot_z, out=.2, knee=(.22, 0, 1)))
    sled = [box('pad:back', (0, 40 + y, -10.8), (10.5, 30, 1.9)), cap('pad:shoulder', (11.5, 20.4 + y, -9), (11.5, 20.4 + y, 6), 2.5),
            cap('metal:grip', (19.5, 14 + y, 11), (19.5, 27 + y, 11), 1.1), cap('metal:arm', (12, 13 + y, 8.5), (19.5, 14 + y, 11), 1.1), cap('metal:arm2', (12, 13 + y, 8.5), (11.5, 14 + y, -11), 1.1),
            box('metal:sled', (0, 38 + y, -14.6), (8, 34, 1.4)), disc('iron:plate', (17, 55 + y, -15), 9.5, 2.2, 'x')]
    return b, sled


RAIL = [box('metal:rail', (6, 72, -19), (1.4, 62, 1.4)), box('metal:deck', (0, 127, 10), (17, 1.8, 15)), box('metal:deckarm', (0, 129, -7), (6, 2.2, 13))]


def hack_squat(t):
    b, s = hack(mix(68.6, 95, t))
    return b, s + RAIL


def hack_calf(t):
    a = mix(-16, 34, t)
    f = on_ball(a, x=6.6, z=9., y=124.2)
    an = V(*f['ankle'])
    hip = an[1] - np.sqrt(49.6 ** 2 - (an[2] + 1) ** 2)
    b, s = hack(hip)
    b = Body((hip, -1), 0, arm((19.5, hip - 45, 11), (.8, .9, .15), (-1, 0, .1)), f)
    return b, s + [RAIL[0], box('metal:deck', (0, 127.2, 14), (17, 1.8, 6.5)), box('metal:deckarm', (0, 131, 0), (6, 2.2, 20))]


def chest_fly(t):
    b0 = SEAT - 67
    a = D(mix(-4, 101, t))
    sh = V(15.2, 28 + b0, 0)
    d = V(np.cos(a), .03, np.sin(a))
    h = sh + d * mix(41.5, 40, t)
    h[0] = max(h[0], 4)
    b = Body((SEAT, 0), 0, arm(h, (np.sin(a), .35, -np.cos(a)), (-np.sin(a), 0, np.cos(a))), seated(SEAT))
    top = (17, b0 - 4, -5)
    return b, seat() + back_pad(b) + [cap('metal:handle', h + V(0, -7, 0), h + V(0, 7, 0), 1.2), cap('metal:lever', h + V(0, -7, 0), h * V(1, 0, 1) + V(0, b0 - 4, 0), 1.2),
                                      cap('metal:swing', top, h * V(1, 0, 1) + V(0, b0 - 4, 0), 1.6), box('metal:mast', (0, 62, -16), (3, 62, 2)), box('metal:beam', (0, b0 - 4, -12), (17, 2, 3))]


def farmers_walk(t):
    """One full stride: t runs 0 to 1 round the loop."""
    def leg(ph):
        ph %= 1
        if ph < .6:  # on the floor, carried back under the body
            k = ph / .6
            z = mix(13, -13, k)
            heel = max(0, (k - .72) / .28)
            if heel > 0:
                f = on_ball(38 * heel, x=5.2, z=z + 6.5)
                return f
            return flat(x=5.2, z=z, out=.1, knee=(.05, 0, 1))
        k = (ph - .6) / .4
        ang = mix(38, -8, min(1, k * 1.25))
        f = on_ball(ang, x=5.2, z=mix(-6.5, 19.5, k), y=124 - 8 * np.sin(np.pi * k) ** 1.0)
        f['knee'] = (.05, 0, 1)
        return f
    bob = .8 * np.cos(4 * np.pi * (t - .05))
    hip = 70.6 + bob
    y = hip - 67
    h = (24, 71 + y, 1.5)
    a = arm(h, (.25, 0, -1), (-1, 0, 0))
    b = Body((hip, 0), 2, [a, a], [leg(t), leg(t + .5)])
    gear = []
    for s, n in ((1, 'a'), (-1, 'b')):
        g = V(s * 24, h[1], h[2])
        gear += [cap('metal:bar' + n, g + V(0, 0, -21), g + V(0, 0, 21), 1.2), disc('iron:front' + n, g + V(0, 0, 16), 9, 2.4, 'z'), disc('iron:back' + n, g + V(0, 0, -16), 9, 2.4, 'z')]
    return b, gear


def cable_crunch(t):
    legs = dict(ankle=(6, 119.2, -26), knee=(.05, .6, 1), toe=(0, .12, -1), top=(0, 1, .12))
    tip, bend = mix(10, 20, t), mix(0, 66, t)
    hip = (96.2, -6)
    probe = Body(hip, tip, arm((9, 60, 20), (1, 0, 0), (0, 0, -1)), legs, bend=bend, nod=mix(4, 18, t))
    h = probe.head((8.6, 9, 9.5))
    b = Body(hip, tip, arm(h, probe.Rc @ V(.5, 1, .75), (-1, 0, 0)), legs, bend=bend, nod=mix(4, 18, t))
    knot = probe.head((0, -3, 13.5))
    top = V(0, 14, 56)
    return b, [cap('pad:rope', h + V(0, 3, 0), h - V(0, 3, 0), 1.2), cap('pad:rope2', h - V(0, 3, 0), knot, .95), cap('metal:cable', knot, top, .6),
               box('metal:mast', (0, 69, 62), (3, 56, 2.4)), disc('iron:wheel', top + V(0, 0, 1), 4, 1.2, 'x'), box('pad:mat', (0, 126.4, -10), (15, 1.2, 28))]


def pushdown(t):
    a = D(mix(112, 6, t))
    b0 = Body((67.4, -2), 9, arm((18, 70, 10), (0, 0, -1), (0, 1, 0)), flat(x=7, z=-1))
    sh = b0.joints['shoulder']
    e = sh + UP_ARM * unit(V(.12, 1, .06))
    h = e + FORE * unit(V(-.24, np.cos(a), np.sin(a)))
    b = Body((67.4, -2), 9, arm(h, (.2, .1, -1), (0, np.sin(a) * .9 + .15, -np.cos(a))), flat(x=7, z=-1))
    mid = h * V(0, 1, 1)
    up = V(0, 4, 38)
    return b, [cap('metal:bar', V(-1, h[1], h[2]), h + V(3.5, 0, 0), 1.15), cap('metal:cable', mid, up, .6), disc('iron:wheel', up, 4, 1.2, 'x'), box('metal:mast', (0, 64, 45), (3, 61, 2.4)), box('metal:foot', (0, 125, 40), (14, 1.4, 12))]


def press(tip, start, end, hip=SEAT, elbow=(1, .75, -.7), pivot=None):
    """A seated machine press. Hands are given on the trunk, so a recline carries them."""
    def move(t):
        b0 = Body((hip, 0), tip, arm((20, 60, 20), (1, 0, 0), (0, 1, 0)), seated(hip))
        h = along(b0, V(*start) + (V(*end) - V(*start)) * t)
        b = Body((hip, 0), tip, arm(h, b0.Rp @ V(*elbow), b0.Rp @ V(0, *((1, .15) if end[2] > 20 else (0, 1)))), seated(hip))
        piv = V(*pivot)
        back = -46 if tip < -20 else -17
        o = h + V(7.5, 0, 0)
        return b, seat(hip=hip) + back_pad(b) + [cap('metal:handle', h - V(4, 0, 0), o, 1.2), cap('metal:lever', o, V(o[0], *piv[1:]), 1.5), disc('iron:hub', V(o[0] + 1, *piv[1:]), 4, 1.6, 'x'),
                                                  box('metal:mast', (0, (piv[1] + FLOOR) / 2, back), (3, (FLOOR - piv[1]) / 2, 2)), cap('metal:beam', (0, piv[1], back), (o[0], *piv[1:]), 1.6)]
    return move


incline_press = press(-33, (24, 33, 11), (18, 24, 41), pivot=(0, -4, -16))
chest_press = press(-6, (24, 36, 11), (18, 34, 41), pivot=(0, 24, -10))
shoulder_press = press(-7, (24, 20, 5), (17, -13.5, 2), elbow=(1, .8, .25), pivot=(0, 52, -40))


def leg_press(t):
    """The seat slides away from a fixed plate."""
    z = -mix(24.5, 47.6, 1 - t) - 0
    hip = 92.
    legs = dict(ankle=(8.5, 86, 0), knee=(.2, -1, .1), toe=(.16, -1, 0), top=(0, 0, -1))
    b0 = Body((hip, z), -28, arm((19, hip, z), (0, 0, -1), (-1, 0, 0)), legs)
    h = V(18.5, hip + 2, z + 5)
    b = Body((hip, z), -28, arm(h, (.5, .1, -1), (-1, 0, 0)), legs)
    return b, back_pad(b) + [box('pad:seat', (0, hip + 9, z + 5), (10, 1.9, 10)), box('metal:sled', (0, hip + 13, z - 4), (7, 2, 20)), cap('metal:grip', h + V(0, 0, -5), h + V(0, 0, 5), 1.2), cap('metal:gripleg', h + V(0, 0, 5), h + V(-7, 11, 5), 1.2),
                             box('metal:rail', (0, 112, -32), (4, 1.8, 48)), box('metal:foot', (0, 118, -72), (9, 6, 2)), box('metal:foot2', (0, 118, 10), (12, 6, 2)), box('metal:plate', (0, 82, 9.6), (18, 21, 1.9)), box('metal:brace', (0, 105, 12), (3, 9, 2))]


def machine_curl(t):
    hip = SEAT
    legs = seated(hip, x=11)
    b0 = Body((hip, -4), 8, arm((15, 80, 20), (0, 1, 0), (0, 0, 1)), legs)
    sh = b0.joints['shoulder']
    u = unit(V(-.05, np.cos(D(52)), np.sin(D(52))))
    e = sh + UP_ARM * u
    a = D(mix(52 + 12, 52 + 128, t))
    v = V(0, np.cos(a), np.sin(a))
    h = e + FORE * v
    b = Body((hip, -4), 8, arm(h, (0, u[2], -u[1]), (0, -np.sin(a), np.cos(a))), legs)
    n = V(0, u[2], -u[1])  # under the upper arm
    c = sh + u * 15 + n * 6.0
    tip = np.degrees(np.arctan2(u[2], u[1]))
    return b, seat(-4) + [box('pad:arm', c * V(0, 1, 1), (19, 9.5, 1.9), 0, tip), box('metal:post', (0, 98, c[2] + 5), (2.4, 26, 2.2)), cap('metal:handle', h - V(5, 0, 0), h + V(6, 0, 0), 1.2), cap('metal:lever', h + V(6, 0, 0), e + V(8, 0, 0), 1.4), disc('iron:hub', e + V(9, 0, 0), 4, 1.5, 'x')]


def bench_press(t):
    hip = 86.
    legs = flat(x=13, z=21, out=.3, knee=(.35, -1, .25))
    # Down to the lower chest, up to over the shoulders.
    y = hip - mix(42.8, 12.6, 1 - t)
    z0 = -39.
    h = V(25, y, mix(-39.5, -31, 1 - t))
    b = Body((hip, 0), -90, arm(h, (1, .4, .75), (0, 0, 1)), legs)
    bar = [cap('metal:bar', (0, h[1], h[2]), (56, h[1], h[2]), 1.05), disc('iron:plate', (47, h[1], h[2]), 14, 2, 'x'), disc('metal:collar', (42, h[1], h[2]), 2.2, 1.2, 'x')]
    return b, bar + [box('pad:bench', (0, 97.4, -30), (8.5, 2.2, 38)), box('metal:legA', (0, 112, -58), (6, 12.5, 2)), box('metal:legB', (0, 112, -2), (6, 12.5, 2))]


def rdl(t):
    tip = mix(3, 72, t)
    hip = (mix(67.4, 71.5, t), mix(-1, -15.5, t))
    legs = flat(x=6.5, z=-1)
    b0 = Body(hip, tip, arm((18, 71, 6), (0, 0, -1), (0, 0, -1)), legs, nod=mix(0, -22, t))
    sh = b0.joints['shoulder']
    z = mix(8.6, 8.2, t)
    x = 19.
    y = sh[1] + np.sqrt(44 ** 2 - (z - sh[2]) ** 2 - (x - sh[0]) ** 2)
    h = V(x, y, z)
    b = Body(hip, tip, arm(h, (.5, 0, -1), (0, 0, -1)), legs, nod=mix(0, -22, t))
    return b, [cap('metal:bar', (0, y, z), (54, y, z), 1.05), disc('iron:plate', (44, y, z), 14, 2, 'x'), disc('metal:collar', (40, y, z), 2.2, 1.1, 'x')]


def pulldown(t):
    hip = SEAT
    legs = seated(hip, x=9)
    tip = mix(-4, -14, t)
    b0 = Body((hip, 0), tip, arm((30, 30, 5), (1, 1, 0), (0, 0, 1)), legs)
    sh = b0.joints['shoulder']
    h = V(mix(33, 31, t), mix(sh[1] - 40, sh[1] - 1.5, t), mix(5, sh[2] + 13.5, t))
    b = Body((hip, 0), tip, arm(h, (mix(1, .7, t), 1, mix(.1, -.55, t)), (0, .25, 1)), legs, nod=mix(-10, -2, t))
    y, z = h[1], h[2]
    top = V(0, -6, 6)
    return b, seat() + [cap('metal:bar', (0, y, z), (30, y, z), 1.1), cap('metal:barend', (30, y, z), (39, y + 5, z), 1.1), cap('metal:cable', (0, y, z), top, .6), disc('iron:wheel', top, 4, 1.2, 'x'),
                         cap('pad:thigh', (0, hip - 9.8, 17), (17, hip - 9.8, 17), 3), box('metal:mast', (0, 59, 36), (3, 66, 2.4)), box('metal:beam', (0, -7, 20), (3, 2, 18)), box('metal:thigharm', (0, hip - 9.8, 27), (2, 1.6, 9))]


def row_body(hands, legs, hip=SEAT, turn=0):
    return Body((hip, 0), 4, hands, legs, turn=turn)


def iso_row(t):
    legs = seated(SEAT, x=12, foot=23)
    y = SEAT - 67
    h = V(mix(17, 21, t), y + mix(37, 47, t), mix(43, 6, t))
    b = row_body(arm(h, (mix(.4, .5, t), 1, -.7), (-1, 0, 0)), legs)
    piv = V(24, 122, 48)
    top = h + V(5, 0, 0)
    return b, seat() + [box('pad:chest', (0, y + 39, 12.6), (7.5, 11, 2)), box('metal:mast', (0, 95, 20), (2.6, 30, 2)), cap('metal:handle', h - V(0, 6, 0), h + V(0, 6, 0), 1.2), cap('metal:join', h + V(0, 6, 0), h + V(4, 9, 3), 1.2), cap('metal:lever', h + V(4, 9, 3), piv, 1.5), disc('iron:hub', piv, 4, 1.6, 'x')]


def single_row(t, swap=False):
    leg = seated(SEAT, x=12, foot=23)
    y = SEAT - 67
    h = V(mix(17, 20, t), y + mix(37, 47, t), mix(43, 5, t))
    hold = V(13, y + 44, 21)
    b = row_body([arm(h, (.45, 1, -.7), (-1, 0, 0)), arm(hold, (1, .8, -.3), (-1, 0, 0))][::-1 if swap else 1], [leg, leg])
    pul = V(17, y + 40, 78)
    return b, seat() + [box('pad:chest', (0, y + 39, 12.6), (7.5, 11, 2)), box('metal:mast', (0, 95, 20), (2.6, 30, 2)), cap('metal:peg', hold * V(-1, 1, 1) - V(0, 6, 0), hold * V(-1, 1, 1) + V(0, 6, 0), 1.2), cap('metal:pegarm', hold * V(-1, 1, 1) + V(0, 6, 0), (0, y + 54, 20), 1.2),
                         cap('metal:handle', h - V(0, 5, 0), h + V(0, 5, 0), 1.2), cap('metal:yokea', h - V(0, 5, 0), h + V(0, 0, 9), .8), cap('metal:yokeb', h + V(0, 5, 0), h + V(0, 0, 9), .8), cap('metal:cable', h + V(0, 0, 9), pul, .6), disc('iron:wheel', pul, 4, 1.2, 'x'), box('metal:tower', (17, 84, 84), (3, 41, 2.4))]


def reverse_fly(t):
    legs = seated(SEAT, x=12, foot=23)
    y = SEAT - 67
    a = D(mix(84, -6, t))
    d = V(np.cos(a), .06, np.sin(a))
    b0 = row_body(arm((20, y + 30, 40), (1, 0, 0), (0, 1, 0)), legs)
    sh = b0.joints['shoulder']
    h = sh + d * 42
    b = row_body(arm(h, (np.sin(a) * .8, .75, -np.cos(a)), (-np.sin(a), 0, np.cos(a))), legs)
    ty = y - 2
    end = V(h[0], ty, h[2])
    return b, seat() + [box('pad:chest', (0, y + 39, 12.6), (7.5, 11, 2)), box('metal:mast', (0, 72, 20), (2.6, 53, 2)), cap('metal:handle', h - V(0, 6, 0), h + V(0, 6, 0), 1.2), cap('metal:lever', h - V(0, 6, 0), end, 1.2), cap('metal:swing', end, (sh[0], ty, 4), 1.6), cap('metal:beam', (sh[0], ty, 4), (0, ty, 20), 1.8)]


def standing_calf(t):
    f = on_ball(mix(-16, 34, t), x=6.6, z=6.)
    an = V(*f['ankle'])
    hip = an[1] - 49.7
    y = hip - 67
    h = V(20, 24 + y, 13)
    b = Body((hip, an[2] + 1), 0, arm(h + V(0, 0, an[2] + 1), (.8, .9, .1), (-1, 0, 0)), f)
    z = an[2] + 1
    return b, [cap('pad:shoulder', (12, 19.6 + y, z - 8), (12, 19.6 + y, z + 9), 2.9), cap('metal:handle', (20, 17 + y, z + 13), (20, 30 + y, z + 13), 1.2), cap('metal:yoke', (12, 17.5 + y, z + 9), (20, 17 + y, z + 13), 1.3), cap('metal:lever', (12, 18 + y, z + 9), (6, 24, 46), 1.8),
               box('metal:mast', (0, 72, 48), (5, 57, 2.6)), box('metal:step', (0, 126.6, 11), (16, 2, 6.5)), box('metal:base', (0, 131.6, 20), (13, 1.8, 30))]


def pendulum(t):
    """The pad swings on a long arm: hips go down and back, and the trunk comes up as they do."""
    P = V(0, 56.5, -66.)  # the pivot, behind
    ang = 28. * t
    hip = rot('x', D(ang)).T @ (V(0, 66, 1) - P) + P
    tip = -30 + ang
    legs = flat(x=8.5, z=16, out=.2, knee=(.2, -.2, 1))
    legs.update(ankle=(8.5, 113, 16), toe=(.18, -.3, .95), top=(0, -.95, -.3))
    probe = Body((hip[1], hip[2]), tip, arm((20, 30, 5), (.8, .9, .1), (-1, 0, 0)), legs)
    h = along(probe, (19.5, 23, 11))
    b = Body((hip[1], hip[2]), tip, arm(h, probe.Rp @ V(.8, .9, .1), (-1, 0, 0)), legs)
    on = lambda *q: along(b, q)
    return b, back_pad(b, 10, 68, -10.8) + [cap('pad:shoulder', on(11.5, 20.4, -9), on(11.5, 20.4, 6), 2.5), cap('metal:grip', on(19.5, 15, 11), on(19.5, 28, 11), 1.1), cap('metal:gripa', on(19.5, 15, 11), on(12, 14, 8), 1.1), cap('metal:gripb', on(12, 14, 8), on(11, 14, -11), 1.1),
                                              cap('metal:arm', on(0, 50, -14), P, 2.2), disc('iron:hub', P, 5, 4, 'x'), box('metal:mast', (0, 92, -70), (4, 36, 2.6)), box('metal:base', (0, 129, -22), (6, 1.8, 48)), box('metal:deck', (0, 120.6, 21), (17, 1.8, 13), 0, 17)]


def bayesian_curl(t, swap=False):
    legs = [flat(x=6.5, z=-9), flat(x=6.5, z=9)]
    tip = 6
    b0 = Body((69., 0), tip, [arm((18, 70, 0), (0, 0, -1), (-1, 0, 0))] * 2, legs)
    sh = b0.joints['shoulder']
    u = unit(V(.12, 1, mix(-.48, -.34, t)))
    e = sh + UP_ARM * u
    a = D(mix(-18, 118, t))
    v = unit(V(.06, np.cos(a), np.sin(a)))
    h = e + FORE * v
    f = V(0, -np.sin(a), np.cos(a))
    y = sh[1] - 28
    b = Body((69., 0), tip, [arm(h, (.1, -u[2], -1), f), arm((18.5, 70 + y, 5), (.2, 0, -1), (-1, 0, 0))][::-1 if swap else 1], legs)
    pul = V(21, 112, -62)
    ring = h - unit(h - pul) * 6
    return b, [cap('metal:handle', h - V(4.5, 0, 0), h + V(4.5, 0, 0), 1.1), cap('metal:yokea', h - V(4.5, 0, 0), ring, .8), cap('metal:yokeb', h + V(4.5, 0, 0), ring, .8), cap('metal:cable', ring, pul, .6), disc('iron:wheel', pul, 4, 1.2, 'x'), box('metal:mast', (21, 62, -69), (3, 64, 2.4)), box('metal:foot', (21, 125, -62), (9, 1.4, 12))]


def other_side(move):
    """The same movement with the other arm, the one nearer the camera."""
    def flipped(t):
        b, gear = move(t, True)
        flip = lambda q: (-q[0], *q[1:])
        return b, [(p[0], p[1], flip(p[2]), *((flip(p[3]), *p[4:]) if p[0] == 'c' else p[3:])) for p in gear]
    return flipped


# name: (move, turn of the figure, camera height, roll of a tilted machine[, goes round])
MOVES = {
    'hack-squat': (hack_squat, 62, 8, -38),
    'hack-calf-raise': (hack_calf, 62, 8, -38),
    'chest-fly': (chest_fly, 24, 14, 0),
    'farmers-walk': (farmers_walk, 48, 8, 0, True),
    'cable-crunch': (cable_crunch, 66, 8, 0),
    'triceps-pushdown': (pushdown, 58, 8, 0),
    'incline-press': (incline_press, 48, 10, 0),
    'leg-press': (leg_press, 104, 14, 0),
    'machine-curl': (machine_curl, 52, 10, 0),
    'bench-press': (bench_press, 28, 26, 0),
    'romanian-deadlift': (rdl, 128, 10, 0),
    'lat-pulldown': (pulldown, 150, 8, 0),
    'chest-press': (chest_press, 52, 10, 0),
    'shoulder-press': (shoulder_press, 38, 8, 0),
    'machine-row': (iso_row, 122, 12, 0),
    'single-arm-row': (other_side(single_row), 122, 12, 0),
    'reverse-fly': (reverse_fly, 154, 16, 0),
    'standing-calf-raise': (standing_calf, 112, 8, 0),
    'pendulum-squat': (pendulum, 66, 8, 0),
    'bayesian-curl': (other_side(bayesian_curl), 58, 8, 0),
}


# What the previews light up. The app uses each exercise's own muscles.
_q, _p, _r = (['quadriceps'], ['glutes', 'hamstrings', 'calves']), (['chest'], ['shoulders', 'triceps']), (['lats', 'middle back'], ['biceps', 'forearms', 'shoulders'])
LIT = {'hack-squat': _q, 'pendulum-squat': _q, 'leg-press': _q, 'hack-calf-raise': (['calves'], []), 'standing-calf-raise': (['calves'], []), 'chest-fly': (['chest'], ['shoulders']),
       'farmers-walk': (['forearms'], ['traps', 'abdominals', 'glutes', 'quadriceps']), 'cable-crunch': (['abdominals'], []), 'triceps-pushdown': (['triceps'], []), 'incline-press': _p, 'chest-press': _p,
       'bench-press': _p, 'shoulder-press': (['shoulders'], ['triceps']), 'machine-curl': (['biceps'], ['forearms']), 'bayesian-curl': (['biceps'], ['forearms']), 'romanian-deadlift': (['hamstrings'], ['glutes', 'lower back']),
       'lat-pulldown': _r, 'machine-row': _r, 'single-arm-row': _r, 'reverse-fly': (['shoulders'], ['middle back', 'traps'])}


def steps(name):
    n = FRAMES
    return [k / n for k in range(n)] if len(MOVES[name]) > 4 else [.5 - .5 * np.cos(np.pi * k / (n - 1)) for k in range(n)]


def camera(name):
    _, turn, high, tilt = MOVES[name][:4]
    return rot('x', D(-high)) @ rot('y', D(turn)) @ lean(tilt)


def scene_at(name, t):
    b, gear = MOVES[name][0](t)
    if b.miss: print(f'  {name} t={t:.2f} out of reach: {b.miss}')
    return Scene(b, gear, b.sym)


def fit(name, w, h):
    """The scale and centre that hold the whole movement, kit included."""
    C = camera(name); lo, hi = V(1e9, 1e9), V(-1e9, -1e9)
    for t in steps(name)[::3] + [steps(name)[-1]]:
        m = render(scene_at(name, t), C.T, 150, 150, .5, (C @ V(0, 75, 0))[:2], fast=True)
        ys, xs = np.where(m); c = (C @ V(0, 75, 0))[:2]
        lo = np.minimum(lo, [(xs.min() - 75) / .5 + c[0], (ys.min() - 75) / .5 + c[1]])
        hi = np.maximum(hi, [(xs.max() + 1 - 75) / .5 + c[0], (ys.max() + 1 - 75) / .5 + c[1]])
    return min((w - 4) / (hi[0] - lo[0]), (h - 4) / (hi[1] - lo[1]), 1.75), tuple((lo + hi) / 2)


def job(j):
    name, k, w, h, sc, c = j
    r = render(scene_at(name, steps(name)[k]), camera(name).T, w, h, sc, c)
    fig.render = lambda *a: r
    return fig.bake(('stand', 0))


def sheet(name, frames, main, helper):
    from PIL import Image
    ramps = {m: (58, 58, 58) for m in fig.MUSCLES}
    ramps.update(skin=(106, 106, 106), hair=(31, 31, 31), shorts=(36, 36, 36), shoe=(52, 52, 58), sole=(180, 180, 184), line=(0, 0, 0), pad=(70, 62, 56), metal=(120, 126, 134), iron=(48, 52, 58), cloth=(58, 64, 80), leather=(94, 70, 54), wrap=(154, 149, 138), buckle=(140, 146, 154), band=(52, 74, 92))
    for m in main: ramps[m] = (167, 139, 250)
    for m in helper: ramps[m] = (104, 88, 150)
    lut = [(22, 22, 22)]
    for m in MATS:
        for t in range(fig.TONES): lut.append(tuple(int(min(255, v * (.35 + .24 * t))) for v in ramps[m]) if m != 'line' else (0, 0, 0))
    lut = np.array(lut, np.uint8)
    im = np.concatenate([lut[f] for f in frames], 1)
    return Image.fromarray(im)


if __name__ == '__main__':
    names = sys.argv[1:] or list(MOVES)
    prev = os.environ.get('PREVIEW')
    w, h = (int(v) for v in os.environ.get('SIZE', f'{WIDTH}x{HEIGHT}').split('x'))
    pick = [int(v) for v in os.environ['PICK'].split(',')] if 'PICK' in os.environ else range(FRAMES)
    with ProcessPoolExecutor(int(os.environ.get('JOBS', '4'))) as ex:
        fits = list(ex.map(fit, names, [w] * len(names), [h] * len(names)))
        jobs = [(n, k, w, h, *f) for n, f in zip(names, fits) for k in pick]
        out = list(ex.map(job, jobs))
    size = 0
    for i, n in enumerate(names):
        fs = out[i * len(pick):(i + 1) * len(pick)]
        if prev:
            sheet(n, fs, *LIT.get(n, ([], []))).save(f'{prev}/{n}.png')
            continue
        to = os.path.join(os.path.dirname(__file__), '..', 'lib', 'exercise-moves', 'frames-crawler' if os.environ.get('OUTFIT') == 'crawler' else 'frames', n + '.json')
        os.makedirs(os.path.dirname(to), exist_ok=True)
        with open(to, 'w', encoding='utf-8') as f:
            json.dump({'width': w, 'height': h, 'tones': fig.TONES, 'materials': MATS, 'frames': [fig.pack(a) for a in fs]}, f, ensure_ascii=False, separators=(',', ':'))
        size += os.path.getsize(to)
    if not prev: print(len(names), 'moves,', size // 1024, 'KB')
