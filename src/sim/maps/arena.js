// A plain test map with everything a map can have: two bomb sites, three ways in, a covered passage, stairs, a ladder and crates.
// Copy this file to make your own map, then add it to MAPS in ../map.js. Check it with: npm run check
import { Kit, toSun, GW } from '../kit.js';

export const id = 'arena';
export const name = 'Arena';
export const about = 'A plain test map with two sites';

// The plan is a grid of 2 metre cells. Everything not listed here is solid.
// name, [x0, z0, x1, z1] in cells, floor height in metres, floor material, ceiling height (leave out for open sky)
export const carves = [
  ['Attack Spawn', [16, 37, 32, 43], 0, 'floor'],
  ['West Road', [5, 37, 16, 41], 0, 'floor'],
  ['Long A', [5, 19, 10, 37], 0, 'floor'],
  ['Site A', [4, 7, 18, 19], 0, 'floor2'],
  ['Short A', [14, 19, 18, 24], 0, 'floor', 3.4],
  ['East Road', [32, 37, 43, 41], 0, 'floor'],
  ['Long B', [38, 19, 43, 37], 0, 'floor'],
  ['Site B', [30, 7, 44, 19], 0, 'floor2'],
  ['Short B', [30, 19, 34, 24], 0, 'floor', 3.4],
  ['Mid South', [20, 30, 24, 37], 0, 'floor'],
  ['Mid', [18, 20, 30, 30], 0, 'floor'],
  ['Mid North', [24, 7, 28, 20], 0, 'floor'],
  ['Defence Spawn', [16, 1, 32, 7], 0, 'floor'],
  ['Link A', [12, 2, 16, 5], 0, 'floor'],
  ['Link A', [12, 5, 15, 7], 0, 'floor'],
  ['Link B', [32, 2, 36, 5], 0, 'floor'],
  ['Link B', [33, 5, 36, 7], 0, 'floor'],
];

// From here on everything is in metres. Points are [x, z], or [x, z, height] for places above the ground.
export const sites = {
  A: { name: 'Site A', x0: 15, z0: 20, x1: 29, z1: 32, center: [22, 26] },
  B: { name: 'Site B', x0: 67, z0: 20, x1: 81, z1: 32, center: [74, 26] },
};
// at least five places for each team
export const spawns = {
  atk: [
    [40, 78],
    [44, 79],
    [48, 78],
    [52, 79],
    [56, 78],
    [42, 82],
    [54, 82],
  ],
  def: [
    [40, 7],
    [44, 6],
    [48, 7],
    [52, 6],
    [56, 7],
    [42, 10],
    [54, 10],
  ],
};
export const facing = { atk: 0, def: Math.PI };
// where the shop is open
export const buyZones = { atk: { x0: 32, z0: 74, x1: 64, z1: 86 }, def: { x0: 32, z0: 2, x1: 64, z1: 14 } };
// the way to the sun, for light and shadows
export const sunDir = toSun(-0.5, 1, 0.35);

// The east half is the west half in a mirror, so the bots' places are written once.
const W = GW * 2;
const flip = ([x, z, ...h]) => [W - x, z, ...h];
const east = (list) => list.map(({ p, l }) => ({ p: flip(p), l: flip(l) }));

// Places bots like to hold: p is where they stand, l is where they look.
const guardA = [
  { p: [22, 17], l: [32, 37] },
  { p: [33.5, 17], l: [16, 40] },
  { p: [10, 26], l: [15, 44] },
  { p: [33.5, 30], l: [16, 38] },
  { p: [16.5, 19], l: [15, 44] },
];
const keepA = [
  { p: [10, 30], l: [27, 16] },
  { p: [15, 46], l: [22, 28] },
  { p: [33.5, 32], l: [27, 16] },
  { p: [18, 36], l: [27, 15] },
  { p: [33.5, 18], l: [32, 37] },
];
export const holds = {
  // defenders, before the bomb is planted. M is the middle
  def: {
    A: [{ p: [11, 17, 1.2], l: [15, 44] }, ...guardA],
    B: [{ p: [85, 17, 2.6], l: [80, 40] }, ...east(guardA)],
    M: [
      { p: [54, 30], l: [50, 44] },
      { p: [50, 36], l: [48, 46] },
      { p: [38, 42], l: [44, 58] },
      { p: [58, 42], l: [47, 58] },
    ],
  },
  // attackers, once it is planted
  atk: { A: keepA, B: east(keepA) },
};
// Ways to each site: points to pass on the way. A slow round gathers at the first one.
export const routes = {
  A: [
    {
      name: 'West Road',
      w: [
        [16, 78],
        [15, 46],
      ],
    },
    {
      name: 'Mid',
      w: [
        [44, 68],
        [40, 50],
        [32, 44],
      ],
    },
    {
      name: 'Around Mid',
      w: [
        [44, 68],
        [56, 56],
        [54, 44],
        [32, 44],
      ],
    },
  ],
  B: [
    {
      name: 'East Road',
      w: [
        [80, 78],
        [81, 46],
      ],
    },
    {
      name: 'Mid',
      w: [
        [44, 68],
        [56, 56],
        [64, 44],
      ],
    },
    {
      name: 'Around Mid',
      w: [
        [44, 68],
        [40, 50],
        [42, 44],
        [64, 44],
      ],
    },
  ],
};
// Where attackers like to land grenades when they go in.
const lobsA = [
  [25, 18],
  [22, 26],
  [32, 30],
  [12, 24],
  [30, 20],
];
export const lobs = { A: lobsA, B: lobsA.map(flip) };

export function build() {
  const K = new Kit(carves);
  K.floors();
  K.style([0, 0, GW, 44], 6, 'wall');
  K.walls();
  // ceilings
  for (const [, r, , , roof] of carves) if (roof) K.box(r[0] * 2, roof, r[1] * 2, r[2] * 2, 6, r[3] * 2, 'wall');

  // Site A: a low platform with stairs. Site B: a high one with a ladder
  K.box(8, 0, 14, 14, 1.2, 20, 'block');
  K.stairs(8, 20, 12, 22.4, 'z', 1.2, 0, 'stairs');
  K.box(82, 0, 14, 88, 2.6, 20, 'block');
  K.ladder(82, 17, -1, 0, 0, 2.6);

  // Things to hide behind. Shots pass through k: 'wood' at half the damage
  const crate = (x, z, s = 1.6, y = 0) => K.at(x, z, y, s, s, s, 'crate', { k: 'wood' });
  for (const side of [(x) => x, (x) => W - x]) {
    crate(side(18.5), 30.5);
    crate(side(26.5), 22.5);
    crate(side(24), 33.5, 1.2);
    crate(side(30), 26, 2.2);
    crate(side(18.8), 52, 1.8);
    crate(side(11.2), 62, 1.8);
    crate(side(24), 80.6, 1.8);
  }
  K.box(45, 0, 48, 51, 2.8, 52, 'block');
  crate(38, 56);
  crate(58, 47.5);
  crate(41, 64, 1.2);
  crate(55, 24, 1.4);
  crate(49, 18, 1.4);
  crate(36, 76);
  crate(60, 76);
  crate(48, 12, 1.4);
  return K.finish();
}
