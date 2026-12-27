// What you hold yourself, in the corner of the screen: sway, kick, reload, swing and draw.
import * as THREE from 'three';
import { W } from '../sim/weapons.js';
import { makeWeapon } from './weapons.js';

const skin = new THREE.MeshLambertMaterial({ color: 0xe3b48f }),
  cube = new THREE.BoxGeometry(1, 1, 1);

export class Hands {
  constructor(scene) {
    this.root = new THREE.Group();
    scene.add(this.root);
    this.all = {};
    this.current = null;
    this.kick = 0;
    this.swayX = this.swayY = 0;
    this.walk = 0;
  }
  get(id) {
    if (this.all[id]) return this.all[id];
    const w = makeWeapon(id);
    const hand = (x) => {
      const m = new THREE.Mesh(cube, skin);
      m.scale.set(0.05, 0.06, 0.09);
      m.position.set(x, -0.06, 0.03);
      w.group.add(m);
    };
    if (id === 'dual') {
      hand(-0.08);
      hand(0.08);
    } else if (id !== 'shield') hand(0);
    w.group.visible = false;
    this.root.add(w.group);
    return (this.all[id] = w);
  }
  shot(w) {
    this.kick = Math.min(1, this.kick + Math.min(1, 0.25 + w.kick[0] * 0.18));
  }
  // dx, dy: how far you looked since the last picture
  update(g, p, dt, dx, dy) {
    const it = g.held(p),
      id = it?.id;
    if (this.current?.id !== id) {
      if (this.current) this.current.group.visible = false;
      this.current = id ? this.get(id) : null;
      if (this.current) this.current.group.visible = true;
    }
    if (!this.current) return;
    const w = W[id],
      t = g.time,
      o = this.current.group,
      melee = w.mode === 'melee';
    this.kick *= Math.exp(-dt * 11);
    const ease = Math.min(1, dt * 12);
    this.swayX += (Math.max(-0.05, Math.min(0.05, dx * 0.5)) - this.swayX) * ease;
    this.swayY += (Math.max(-0.05, Math.min(0.05, dy * 0.5)) - this.swayY) * ease;
    const speed = p.ground ? Math.hypot(p.vx, p.vz) : 0;
    this.walk += speed * dt * 1.7;
    const bob = Math.min(1, speed / 6) * 0.008;

    let x = 0.2,
      y = -0.2,
      z = -0.45,
      rx = 0,
      ry = 0.04,
      rz = 0;
    if (id === 'dual') x = 0.02;
    if (melee || w.mode === 'throw' || w.mode === 'grenade') {
      x = 0.24;
      rx = 0.35;
    }
    if (w.mode === 'bow' && !w.beam) {
      x = 0.12;
      rz = -0.3;
      z -= 0.12;
    }
    if (id === 'shield') {
      x = 0;
      y = -0.14;
      z = -0.95;
      ry = 0;
    }
    if (id === 'lasse') {
      x = 0.27;
      y = -0.27;
      z = -0.6;
    }
    if (w.mode === 'build') {
      x = 0.3;
      y = -0.3;
      z = -0.75;
    }
    // taking it out, putting in a new magazine, and planting or defusing: down and up again
    const out = Math.min(1, Math.max(0, (t - p.drawAt) / 0.28));
    y -= (1 - out) ** 2 * 0.3;
    if (p.reloadEnd > t) {
      const k = (t - p.reloadStart) / (p.reloadEnd - p.reloadStart),
        s = Math.sin(Math.min(1, Math.max(0, k)) * Math.PI);
      y -= s * 0.13;
      rx -= s * 0.5;
      rz += s * 0.4;
    }
    if (p.use) {
      y -= 0.16;
      rx -= 0.5;
    }
    // a swing: across for a light blow, from above for a heavy one
    if (melee) {
      const since = t - p.shotAt,
        len = p.heavy ? 0.42 : 0.28;
      if (since >= 0 && since < len) {
        const s = Math.sin((since / len) * Math.PI);
        if (p.heavy) {
          rx -= s * 1.3;
          z -= s * 0.2;
        } else {
          ry += s * 1.1;
          x -= s * 0.22;
          z -= s * 0.14;
        }
      }
    }
    const d = p.draw || 0;
    if (w.mode === 'bow') {
      z += d * 0.08;
      x -= d * 0.03;
    }
    if (w.mode === 'throw' || w.mode === 'grenade') {
      z += d * 0.14;
      y += d * 0.1;
      rx += d * 0.5;
    }
    o.position.set(x + this.swayX + Math.sin(this.walk) * bob, y - this.swayY + Math.abs(Math.cos(this.walk)) * bob, z + this.kick * 0.07);
    o.rotation.set(rx + this.kick * 0.16, ry + this.swayX, rz);
  }
}
