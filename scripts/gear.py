"""
What the muscle man can wear. Each item is a few primitives per bone, in the
resting sculpt's own axes (see build-figure-3d.py). Pieces sit on the right
half (x >= 0) and are mirrored.

build-gear.py bakes every item as its own layer, so any mix can be worn. An
item never covers a whole muscle group: the muscles are data.
"""
import numpy as np

MATERIALS = ['cloth', 'leather', 'wrap', 'buckle', 'band']
e = lambda n, c, r, tz=0, tx=0: ('e', n, c, r, tz, tx)
c = lambda n, a, b, r, r2=None: ('c', n, a, b, r, r if r2 is None else r2)
b = lambda n, p, h, tz=0, tx=0, k=.5: ('b', n, p, h, tz, tx, k)
ring = lambda f, n: [f(np.pi * i / (n - 1)) for i in range(n)]

SHAG = [e('hair:a', (1.9, 2.3, 4.6), (1.4, 1.7, 1.5), .5, .5), e('hair:b', (4.3, 2.9, 1.4), (1.6, 2, 1.8), .8, .1),
        e('hair:c', (1.5, 1.5, -.6), (1.6, 1.6, 2), .2), e('hair:d', (4.2, 3, -4), (1.8, 2, 2.2), .7, -.5)]


def shoe(upper, sole, h=0.):
    """Uppers and sole a hair bigger than the trainers they hide."""
    return [e(f'{upper}:heel', (6, 119.6 - h, -.2), (3.35, 3.5, 4.05)), e(f'{upper}:toe', (6.6, 121, 4.5), (3.6, 2.75, 6.3), 0, .12),
            e(f'{sole}:sole', (6.4, 123.3, 2.7), (3.9, 1.45, 8.3))]


GEAR = {
    # head
    'headband': {'head': SHAG + [e('band', (0, 6.5, -.3), (6.75, 1.25, 7.75), 0, .05), c('band:t', (.7, 7, -7.6), (2.6, 13.5, -10.2), 1, .7), c('band:u', (.6, 7.2, -7.6), (1.2, 16.5, -9.4), .9, .6)]},
    'horned-helm': {'head': [e('iron:dome', (0, 3.9, -.4), (7, 4.9, 8)), e('buckle:rim', (0, 6, -.3), (7.35, 1.15, 8.35)), c('buckle:nose', (0, 6, 7.9), (0, 10.6, 8.5), .75, .6), c('buckle:crest', (0, -.6, 3), (0, -.4, -4), .9),
                             c('wrap:h', (6.4, 4.4, -.2), (10.4, 2.6, .3), 1.8, 1.35), c('wrap:i', (10.4, 2.6, .3), (11.9, -3.4, 1), 1.35, .35)]},
    'wizard-hat': {'head': [e('cloth:brim', (0, 4.9, -.4), (10.6, 1.05, 11.2), 0, .05), c('cloth:cone', (0, 3.6, -.4), (0, -2.6, -1.1), 5.9, 3.3), c('cloth:tip', (0, -2.6, -1.1), (0, -6.6, -4.6), 3.1, .7), e('leather:hb', (0, 3.2, -.4), (6.7, 1.1, 6.8)),
                            b('buckle:hb', (0, 3.2, 6.3), (1.3, 1.1, .5))]},
    'crown': {'head': [e('buckle:band', (0, 4.7, -.4), (6.95, 1.6, 8.05))] + ring(lambda a: c('buckle:s', (6.4 * np.sin(a), 4.2, -.4 + 7.4 * np.cos(a)), (6.9 * np.sin(a), -.6, -.4 + 7.9 * np.cos(a)), 1.1, .35), 6)
              + [e('band:gem', (0, 4.6, 7.7), (1, 1.1, .7)), e('wrap:gem', (4.9, 4.6, 5.6), (.8, .8, .8))]},
    # face
    'beard': {'head': [e('hair:beard', (0, 16.1, 3.1), (4, 2.5, 4.5), 0, -.1), e('hair:burn', (4.6, 12.9, 1.9), (.8, 3, 1.5), .12)]},
    'goggles': {'head': [e('leather:strap', (0, 8.7, -.3), (6.6, .95, 7.7)), e('buckle:rim', (2.6, 9.3, 6.7), (2.5, 2.2, 1.2)), e('band:glass', (2.6, 9.3, 7.6), (1.6, 1.4, .75))]},
    'iron-jaw': {'head': [e('iron:jaw', (0, 14.3, 2.9), (4.75, 3.9, 5.35)), c('leather:js', (5.2, 12.4, 1.5), (5.9, 8.5, -3.5), .7), *[e('buckle:g', (x, 14.6, z), (.38, 1.5, .5)) for x, z in ((.9, 8.05), (2.3, 7.35))]]},
    # neck
    'tooth': {'chest': [c('leather:cord', (3.6, 24.4, 3.4), (.2, 30, 7.1), .5), e('wrap:tooth', (0, 31.8, 7.5), (.95, 2.2, .8))]},
    'chain': {'chest': [e('buckle:l%d' % i, (x, y, z), (1.05, 1.15, .9)) for i, (x, y, z) in enumerate(((4.6, 24.2, 3), (3.7, 26, 4.6), (2.7, 27.8, 6), (1.6, 29.4, 7), (.5, 30.6, 7.4)))] + [b('buckle:tag', (0, 33, 7.5), (1.3, 1.6, .5))]},
    'skull-pendant': {'chest': [c('leather:cord', (3.6, 24.4, 3.4), (.3, 29.6, 7.1), .5), e('wrap:sk', (0, 31.4, 7.5), (2.1, 2, 1.4)), b('wrap:jaw', (0, 33.5, 7.5), (1.15, .9, .8)), e('hair:eye', (.9, 31.5, 8.8), (.55, .6, .4))]},
    # wrists
    'wraps': {'fore': [c(f'wrap:{i}', (21.75 + i * .27, 60.6 + i * 2.1, 1 + i * .18), (21.9 + i * .27, 61.5 + i * 2.1, 1.1 + i * .18), 2.75 - i * .12, 2.7 - i * .12) for i in range(3)]},
    'bracers': {'fore': [c('iron:br', (21.75, 60.6, 1), (22.45, 65.6, 1.5), 2.95, 2.6), c('buckle:r1', (21.7, 60.3, 1), (21.75, 60.7, 1), 3.2), c('buckle:r2', (22.45, 65.6, 1.5), (22.5, 66, 1.5), 2.85), e('buckle:st', (24.6, 63, 1.3), (.6, .8, .8))]},
    'spiked-cuffs': {'fore': [c('leather:cf', (21.95, 61.8, 1.1), (22.4, 65.2, 1.5), 2.9, 2.65)] + [c('buckle:sp', (22.2 + 2.4 * np.cos(a), 63.5, 1.3 + 2.4 * np.sin(a)), (22.2 + 4.6 * np.cos(a), 63.4, 1.3 + 4.6 * np.sin(a)), .75, .15) for a in (0, 1.1, 2.2, -1.1, -2.2)]},
    # belt
    'rag-belt': {'pelvis': [e('leather:belt', (0, 61, -.3), (12.3, 2.3, 9)), b('buckle', (0, 61, 8.3), (2.2, 2, .8)), b('leather:pouch', (9.9, 65.2, 3.6), (1.9, 2.7, 1.7), .1, 0, 1.1), b('buckle:stud', (10, 64.6, 5.4), (.55, .55, .4), k=.3),
                            c('cloth:f', (1.2, 64, 7.4), (1, 76.5, 7.6), 1.5, .5), c('cloth:g', (3.7, 64, 6.9), (4.2, 72.5, 7.4), 1.5, .4), c('cloth:h', (6.1, 64, 6.1), (6.9, 74.5, 7), 1.4, .4), c('cloth:b', (1.3, 64, -8.4), (1.5, 70, -9.2), 1.5, .5)]},
    'lifting-belt': {'pelvis': [e('leather:lb', (0, 60.6, -.5), (12.4, 3.5, 9.2)), b('buckle:a', (1.7, 60.6, 8.4), (1.1, 2.5, .6)), b('buckle:b', (4.6, 60.6, 8), (.5, 1.9, .5)), b('leather:pad', (0, 60.2, -9.2), (4.2, 3.4, .8), k=1.)]},
    'champion-belt': {'pelvis': [e('leather:cb', (0, 61, -.3), (12.3, 2.6, 9)), e('buckle:plate', (0, 61.2, 8.4), (4.7, 3.9, 1.1)), e('iron:in', (0, 61.2, 9.1), (3.2, 2.5, .8)), e('buckle:star', (0, 61.2, 9.7), (1.4, 1.3, .6)), e('buckle:side', (8.6, 61, 6.2), (2, 2.3, 1.3), 0, 0)]},
    # feet
    'boots': {'shank': [c('leather:boot', (5.7, 112.6, -.6), (5.75, 117, -.5), 3.05, 3.2), e('leather:cuff', (5.7, 112.4, -.6), (3.9, 1.5, 3.9))], 'foot': shoe('leather', 'sole') + [e('buckle:strap', (6.2, 118.6, 1.6), (3.75, .8, 3.9), 0, .5)]},
    'squat-shoes': {'foot': shoe('band', 'wrap') + [e('wrap:st', (6.4, 119.4, 3.2), (3.5, .75, 3.6), 0, .55), e('leather:wedge', (6.1, 122.6, -1.4), (3.6, 1.5, 3.7))]},
    'iron-boots': {'shank': [c('iron:ib', (5.7, 110.6, -.6), (5.75, 117, -.5), 3.4, 3.35), e('buckle:ic', (5.7, 110.2, -.6), (4.2, 1.1, 4.2)), e('buckle:im', (5.7, 114.2, -.6), (3.75, .6, 3.8))], 'foot': shoe('iron', 'buckle') + [e('buckle:cap', (6.7, 120.9, 8.4), (2.9, 2.2, 2.6))]},
}
