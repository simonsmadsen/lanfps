// Is a map sound? node scripts/checkmap.js [map] [draw]
import { World } from '../src/sim/world.js';
import { Nav } from '../src/sim/nav.js';
import * as M from '../src/sim/map.js';
M.useMap(process.argv[2] || 'arena');
const w = new World(M.buildMap());
const t = performance.now();
const n = new Nav(w, [...M.spawns.atk, ...M.spawns.def]);
let bad = 0;
const no = (...a) => {
  bad++;
  console.log('  BAD', ...a);
};
console.log(
  M.map.name,
  '| boxes',
  w.map.boxes.length,
  'nodes',
  n.nodes.length,
  'reach',
  n.ok.reduce((a, b) => a + b),
  ((performance.now() - t) | 0) + 'ms',
);
const len = (p) => (p ? p.reduce((s, q, i) => (i ? s + Math.hypot(q.x - p[i - 1].x, q.z - p[i - 1].z) : 0), 0).toFixed(0) : 'NONE');
const P = ([x, z, y = 0]) => ({ x, y, z }),
  S = M.spawns.atk[2],
  V = M.spawns.def[2];
for (const s of ['A', 'B']) {
  const c = P(M.sites[s].center);
  console.log(s, 'atk', len(n.path(P(S), c)), 'def', len(n.path(P(V), c)));
  for (const r of M.routes[s]) {
    let a = P(S),
      l = [];
    for (const q of [...r.w, M.sites[s].center]) {
      l.push(len(n.path(a, P(q))));
      a = P(q);
    }
    if (l.includes('NONE')) no('route', r.name);
    console.log(
      '  ',
      r.name,
      l.join(' + '),
      '=',
      l.reduce((x, y) => x + +y, 0),
    );
  }
}
console.log('A-B', len(n.path(P(M.sites.A.center), P(M.sites.B.center))));
for (const t of ['def', 'atk'])
  for (const s in M.holds[t])
    for (const h of M.holds[t][s]) {
      const q = n.near(h.p[0], h.p[2] || 0, h.p[1]),
        d = q ? Math.hypot(q.x - h.p[0], q.z - h.p[1]) : 99;
      if (d > 1.2) no('hold far', t, s, h.p, d.toFixed(1));
      else {
        const r = Math.hypot(h.l[0] - q.x, h.l[1] - q.z),
          e = w.ray(q.x, q.y + 1.6, q.z, (h.l[0] - q.x) / r, 0, (h.l[1] - q.z) / r, r);
        if (e && e.t < Math.min(6, r * 0.5)) no('hold looks at a wall', t, s, h.p, h.l, e.t.toFixed(1));
      }
    }
for (const k in M.spawns)
  for (const [x, z] of M.spawns[k]) {
    const f = n.near(x, 0, z).y;
    if (w.overlap(x - 0.4, f + 0.1, z - 0.4, x + 0.4, f + 1.8, z + 0.4)) no('spawn blocked', k, x, z);
    if (!M.inRect(M.buyZones[k], x, z)) no('spawn outside its shop', k, x, z);
  }
for (const k in M.lobs)
  for (const [x, z, y = 0] of M.lobs[k]) {
    const q = n.near(x, y, z);
    if (!q || Math.hypot(q.x - x, q.z - z) > 2) no('lob', k, x, z);
  }
if (n.broken) no('ladder leads nowhere', JSON.stringify(n.broken));
for (const s of ['A', 'B']) {
  const S0 = M.sites[s],
    h = S0.center[2] || 0,
    L = n.nodes.filter((q) => n.ok[q.i] && M.inRect(S0, q.x, q.z) && Math.abs(q.y - h) < 0.3);
  console.log('site', s, L.length, 'free spots');
  if (L.length < 40) no('site is too full', s);
}
console.log(bad ? bad + ' problems' : 'sound');
if (process.argv[3]) {
  let out = '';
  for (let z = 0; z < 88; z++) {
    let r = '';
    for (let x = 0; x < 96; x++) {
      const c = n.cols[z * 96 + x];
      r += !c.length
        ? w.map.isOpen(x >> 1, z >> 1)
          ? '#'
          : ' '
        : c.length > 1
          ? '='
          : c[0].y > 1
            ? '^'
            : c[0].y < -2
              ? '~'
              : c[0].y < -0.1 || c[0].y > 0.1
                ? '/'
                : '.';
    }
    out += r + '\n';
  }
  console.log(out);
}
