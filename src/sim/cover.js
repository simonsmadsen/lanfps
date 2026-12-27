// Where can you hide? Every walkable spot knows from which sides it is sheltered, standing and kneeling.
const DIRS = 16,
  TAU = Math.PI * 2,
  STAND = 1.45,
  KNEEL = 0.8,
  EYE = 1.6;

export class Cover {
  constructor(nav) {
    this.nav = nav;
    const { nodes, ok, world } = nav,
      n = nodes.length;
    this.hi = new Uint16Array(n);
    this.lo = new Uint16Array(n);
    const D = Array.from({ length: DIRS }, (_, k) => [Math.sin((k / DIRS) * TAU), Math.cos((k / DIRS) * TAU)]);
    for (const q of nodes)
      if (ok[q.i])
        for (let k = 0; k < DIRS; k++) {
          if (world.ray(q.x, q.y + STAND, q.z, D[k][0], 0, D[k][1], 1.2, true)) this.hi[q.i] |= 1 << k;
          if (world.ray(q.x, q.y + KNEEL, q.z, D[k][0], 0, D[k][1], 1.2, true)) this.lo[q.i] |= 1 << k;
        }
    this.cost = new Float32Array(n);
    this.seen = new Int32Array(n);
    this.run = 0;
  }
  dir(dx, dz) {
    return (Math.round((Math.atan2(dx, dz) / TAU) * DIRS) + DIRS) % DIRS;
  }
  // 2: something tall stands between you and that side, 1: something low, 0: nothing
  side(i, dx, dz) {
    const b = 1 << this.dir(dx, dz);
    return this.hi[i] & b ? 2 : this.lo[i] & b ? 1 : 0;
  }
  // all spots within so many steps, nearest first. f may return true to stop
  around(p, far, f) {
    const { nodes } = this.nav,
      s = this.nav.near(p.x, p.y, p.z);
    if (!s) return;
    const run = ++this.run,
      L = [s.i];
    this.cost[s.i] = 0;
    this.seen[s.i] = run;
    for (let h = 0; h < L.length; h++) {
      const a = nodes[L[h]],
        c = this.cost[a.i];
      if (f(a, c)) return;
      for (let k = 0; k < a.e.length; k++) {
        const j = a.e[k],
          w = c + a.c[k];
        if (w > far) continue;
        if (this.seen[j] === run) {
          if (w < this.cost[j]) this.cost[j] = w;
          continue;
        }
        this.seen[j] = run;
        this.cost[j] = w;
        L.push(j);
      }
    }
  }
  sees(f, x, y, z) {
    return this.nav.world.clear(f.x, f.y + EYE, f.z, x, y, z);
  }
  // 0: open, 1: hidden when you kneel, 2: hidden
  hidden(n, foes) {
    let best = 2;
    for (const f of foes) {
      const up = this.sees(f, n.x, n.y + 1.55, n.z),
        dn = this.sees(f, n.x, n.y + 0.85, n.z);
      if (dn) return 0;
      if (up) {
        best = 1;
        continue;
      }
      const d = Math.hypot(f.x - n.x, f.z - n.z) || 1,
        sx = ((f.z - n.z) / d) * 0.34,
        sz = (-(f.x - n.x) / d) * 0.34;
      if (this.sees(f, n.x + sx, n.y + 1.2, n.z + sz) || this.sees(f, n.x - sx, n.y + 1.2, n.z - sz)) return 0;
    }
    return best;
  }
  // a hiding place close by, and the step from which you can look back out
  find(p, foes, { far = 8, taken = [], rand = Math.random, peek = true } = {}) {
    let best = null,
      bs = far + 3;
    const { nodes } = this.nav,
      f0 = foes[0],
      d0 = Math.hypot(f0.x - p.x, f0.z - p.z);
    this.around(p, far, (n, c) => {
      if (c >= bs) return false;
      let s = c + rand() * 1.2;
      for (const f of foes) {
        const d = Math.hypot(f.x - n.x, f.z - n.z);
        if (d < 6) s += (6 - d) * 1.6;
      }
      if (Math.hypot(f0.x - n.x, f0.z - n.z) < d0 - 2) s += 2.5;
      for (const t of taken) if (Math.hypot(t.x - n.x, t.z - n.z) < 1.7) s += 6;
      if (s >= bs) return false;
      const h = this.hidden(n, foes);
      if (!h) return false;
      let out = null;
      if (h === 1) out = n;
      else if (peek) {
        let od = 9;
        for (const j of n.e)
          for (const q of [nodes[j], ...nodes[j].e.map((k) => nodes[k])]) {
            const d = Math.hypot(q.x - n.x, q.z - n.z);
            if (d < od && d > 0.5 && Math.abs(q.y - n.y) < 0.6 && this.sees(f0, q.x, q.y + 1.5, q.z)) {
              od = d;
              out = q;
            }
          }
      }
      if (!out) s += 3;
      if (s < bs) {
        bs = s;
        best = { hide: n, peek: out, low: h === 1 };
      }
      return false;
    });
    return best;
  }
  // the best place to watch something from, near a given point: beside an edge or behind something low, with a free view
  post(at, look, { far = 3.4, taken = [], rand = Math.random } = {}) {
    const w = this.nav.world,
      s = this.nav.near(at.x, at.y ?? 0, at.z);
    if (!s) return null;
    const gy = this.nav.near(look.x, look.y ?? 0, look.z)?.y ?? 0;
    const view = (n) => {
      const dx = look.x - n.x,
        dy = gy + 1.3 - n.y - 1.55,
        dz = look.z - n.z,
        l = Math.hypot(dx, dy, dz) || 1,
        h = w.ray(n.x, n.y + 1.55, n.z, dx / l, dy / l, dz / l, l);
      return h ? h.t : l;
    };
    const need = view(s) * 0.85;
    let best = s,
      bs = -1e9;
    this.around(s, far, (n, c) => {
      const k = this.dir(look.x - n.x, look.z - n.z),
        bit = (j) => 1 << ((k + j + DIRS) % DIRS),
        hi = this.hi[n.i],
        lo = this.lo[n.i];
      let v = -c * 0.55 + rand() * 0.8;
      if (hi & bit(0)) return false;
      if (lo & bit(0)) v += 2.6;
      const L = hi & (bit(2) | bit(3)) ? 1 : 0,
        R = hi & (bit(-2) | bit(-3)) ? 1 : 0;
      v += L + R === 1 ? 2 : L + R ? 1 : 0;
      if (hi & bit(8)) v += 0.4;
      for (const t of taken) if (Math.hypot(t.x - n.x, t.z - n.z) < 1.8) v -= 5;
      if (v > bs && view(n) >= need) {
        bs = v;
        best = n;
      }
      return false;
    });
    return best;
  }
}
