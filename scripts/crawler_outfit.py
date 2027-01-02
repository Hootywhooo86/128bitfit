"""
The crawler's gear, for the optional Crawler style: headband, wraps, belt,
ragged cloth and boots, added to the sculpt in build-figure-3d.py.

Set OUTFIT=crawler when running either figure script. Nothing here covers a
muscle group: the figure's muscles are data, and have to stay visible.
Pieces sit on the right half (x >= 0) and are mirrored, like the sculpt.
"""
MATERIALS = ['cloth', 'leather', 'wrap', 'buckle', 'band']


def dress(fig):
    T = [p for p in fig.T if p[1] not in ('shoe', 'sole', 'sock')]
    T += [
        # Headband, with two tails from a knot at the back.
        ('e', 'band', (0, 6.5, -.3), (6.75, 1.25, 7.75), 0, .05),
        ('c', 'band:tail', (.7, 7, -7.6), (2.6, 13.5, -10.2), 1, .7), ('c', 'band:tail2', (.6, 7.2, -7.6), (1.2, 16.5, -9.4), .9, .6),
        # Hair that has not seen a comb in weeks, and a beard to match.
        ('e', 'hair:a', (1.9, 2.3, 4.6), (1.4, 1.7, 1.5), .5, .5), ('e', 'hair:b', (4.3, 2.9, 1.4), (1.6, 2, 1.8), .8, .1),
        ('e', 'hair:c', (1.5, 1.5, -.6), (1.6, 1.6, 2), .2, 0), ('e', 'hair:d', (4.2, 3, -4), (1.8, 2, 2.2), .7, -.5),
        ('e', 'hair:beard', (0, 16.1, 3.1), (4, 2.5, 4.5), 0, -.1), ('e', 'hair:burn', (4.6, 12.9, 1.9), (.8, 3, 1.5), .12, 0),
        # Leather yoke along the collarbone, and a tooth on a cord.
        ('c', 'leather:yoke', (2.2, 25.4, 3.9), (12.6, 24, 1.5), 1.15, 1.35),
        ('c', 'leather:cord', (2, 25.6, 4.6), (.2, 30, 7.1), .45, .45), ('e', 'wrap:tooth', (0, 31.8, 7.5), (.95, 2.2, .8), 0, 0),
        # Belt over the top of the shorts, buckle in front, pouch at the hip.
        ('e', 'leather:belt', (0, 61, -.3), (12.3, 2.3, 9), 0, 0),
        ('b', 'buckle', (0, 61, 8.3), (2.2, 2, .8), 0, 0, .5),
        ('b', 'leather:pouch', (9.9, 65.2, 3.6), (1.9, 2.7, 1.7), .1, 0, 1.1), ('b', 'buckle:stud', (10, 64.6, 5.4), (.55, .55, .4), 0, 0, .3),
        # Torn strips hanging from the belt, front and back.
        ('c', 'cloth:f', (1.2, 64, 7.4), (1, 76.5, 7.6), 1.5, .5), ('c', 'cloth:g', (3.7, 64, 6.9), (4.2, 72.5, 7.4), 1.5, .4),
        ('c', 'cloth:h', (6.1, 64, 6.1), (6.9, 74.5, 7), 1.4, .4), ('c', 'cloth:b', (1.3, 64, -8.4), (1.5, 70, -9.2), 1.5, .5),
        # Boots: a tall foot, a folded cuff and a strap.
        ('c', 'leather:boot', (5.7, 112.6, -.6), (5.8, 119.2, -.3), 3.05, 3.4), ('e', 'leather:cuff', (5.7, 112.4, -.6), (3.9, 1.5, 3.9), 0, 0),
        ('e', 'leather:toe', (6.6, 121, 4.4), (3.5, 2.7, 6.2), 0, .12), ('e', 'sole', (6.4, 123.4, 2.7), (3.8, 1.3, 8.2), 0, 0),
        ('e', 'buckle:strap', (6.2, 118.6, 1.6), (3.6, .8, 3.6), 0, .5),
    ]
    fig.T = T
    # Wraps on the wrist only, so the forearm above them still shows its sets.
    wraps = [('c', f'wrap:{i}', (21.75 + i * .27, 60.6 + i * 2.1, 1.0 + i * .18), (21.9 + i * .27, 61.5 + i * 2.1, 1.1 + i * .18), 2.75 - i * .12, 2.7 - i * .12) for i in range(3)]
    fig.F = fig.F[:-1] + wraps + fig.F[-1:]
    fig.MATS += MATERIALS
    for m in MATERIALS: fig.NON[m] = m
