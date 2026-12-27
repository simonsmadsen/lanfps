// Bots against bots, as fast as the machine goes. node scripts/sim.js [matches] [skill]
import { World } from '../src/sim/world.js';
import { Nav } from '../src/sim/nav.js';
import { Game } from '../src/sim/game.js';
import { spawns, useMap, buildMap } from '../src/sim/map.js';
useMap(process.env.MAP || 'arena');
const N = +(process.argv[2] || 4),
  skill = +(process.argv[3] || 1),
  world = new World(buildMap()),
  nav = new Nav(world, [...spawns.atk, ...spawns.def]);
const why = {},
  how = {},
  side = { atk: 0, def: 0 },
  plant = { A: 0, B: 0 },
  part = {},
  buys = {};
let rounds = 0,
  len = 0,
  stuck = 0,
  clock = 0,
  worst = 0;
const t0 = performance.now();
for (let m = 0; m < N; m++) {
  const g = new Game({ seed: 100 + m, world, nav, skill });
  const still = new Map();
  g.on = (e) => {
    if (e.type === 'end') {
      why[e.why] = (why[e.why] || 0) + 1;
      side[e.team]++;
      rounds++;
      len += g.time - g.liveAt;
    }
    if (e.type === 'kill') {
      how[e.how] = (how[e.how] || 0) + 1;
      if (e.part) part[e.part] = (part[e.part] || 0) + 1;
    }
    if (e.type === 'planted') plant[e.site]++;
    if (e.type === 'buy') buys[e.id] = (buys[e.id] || 0) + 1;
  };
  let steps = 0;
  while (g.phase !== 'over' && steps++ < 64 * 60 * 90) {
    const a = performance.now();
    g.step(1 / 64);
    const b = performance.now() - a;
    if (b > worst) worst = b;
    clock += 1 / 64;
    if (g.phase === 'live' && steps % 64 === 0)
      for (const p of g.players)
        if (p.alive && p.brain.stuck > 3) {
          stuck++;
          if (process.argv[4]) console.log('stuck', p.team, p.x.toFixed(1), p.y.toFixed(1), p.z.toFixed(1), JSON.stringify(p.brain.goal));
        }
  }
  console.log(
    `match ${m}: ${g.score.join('-')} in ${g.round} rounds; top ${g.players
      .slice()
      .sort((a, b) => b.k - a.k)
      .slice(0, 2)
      .map((p) => `${p.name} ${p.k}/${p.d}`)
      .join(', ')}`,
  );
}
console.log({
  rounds,
  side,
  why,
  plant,
  how,
  part,
  buys,
  avgRound: (len / rounds).toFixed(1),
  stuck,
  speed: (clock / ((performance.now() - t0) / 1000)).toFixed(0) + 'x',
  worstMs: worst.toFixed(1),
});
