// The meeting place: lists the servers people have made, and passes messages between browsers and matches.
// Every match runs in a thread of its own (room.js), so a busy one never slows another.
import { Worker } from 'node:worker_threads';
import { networkInterfaces, hostname } from 'node:os';
import { accept } from './ws.js';
import { MAPS } from '../src/sim/map.js';
const MOST = 8,
  SEATS = 16;
export const tidy = (s, n, or) =>
  String(s ?? '')
    .replace(/[^\p{L}\p{N} '’._-]/gu, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, n) || or;
export const addresses = (port) =>
  Object.values(networkInterfaces())
    .flat()
    .filter((i) => i.family === 'IPv4' && !i.internal && !i.address.startsWith('169.254.'))
    .map((i) => `http://${i.address}:${port}`);

export function attach(http, port) {
  const rooms = new Map(),
    people = new Set();
  let next = 1,
    soon = null;
  const list = () =>
    JSON.stringify({
      k: 'list',
      rooms: [...rooms.values()].map((r) => ({ id: r.id, name: r.name, map: r.map, host: r.hostName, n: r.people.size, seats: SEATS, ...r.info })),
      at: addresses(http.address()?.port || port),
      here: hostname().replace(/\.local$/, ''),
    });
  const tell = () => {
    if (soon) return;
    soon = setTimeout(() => {
      soon = null;
      const t = list();
      for (const c of people) if (!c.room) c.s.send(t);
    }, 60);
  };
  const end = (r) => {
    if (!rooms.delete(r.id)) return;
    clearTimeout(r.empty);
    for (const c of r.people.values()) {
      c.room = null;
      c.s.send(JSON.stringify({ k: 'left', why: 'The server has closed' }));
    }
    r.w.terminate();
    tell();
  };
  function make(name, map) {
    const r = { id: next++, name, map, people: new Map(), info: { play: 0, bots: 0, phase: 'warmup' }, hostName: '' };
    rooms.set(r.id, r);
    r.w = new Worker(new URL('./room.js', import.meta.url), { workerData: { name, map } });
    r.w.on('message', (m) => {
      if (m.s) {
        if (m.to) r.people.get(m.to)?.s.send(m.s);
        else for (const c of r.people.values()) c.s.send(m.s);
      }
      if (m.out) {
        const c = r.people.get(m.out);
        if (c) {
          drop(c);
          c.s.send(JSON.stringify({ k: 'left', why: m.why }));
          tell();
        }
      }
      if (m.info) {
        const { map: at, hostName, ...i } = m.info;
        r.map = at;
        r.hostName = hostName;
        r.info = i;
        tell();
      }
    });
    r.w.on('error', (e) => {
      console.error(`[${r.name}]`, e);
      end(r);
    });
    r.w.on('exit', () => end(r));
    return r;
  }
  function sit(c, r, who) {
    if (r.people.size >= SEATS) {
      c.s.send(JSON.stringify({ k: 'no', why: 'That server is full' }));
      return;
    }
    if (c.room) drop(c);
    clearTimeout(r.empty);
    c.room = r;
    r.people.set(c.id, c);
    r.w.postMessage({ k: 'in', id: c.id, name: tidy(who, 16, 'Stranger') });
    tell();
  }
  function drop(c) {
    const r = c.room;
    if (!r) return;
    c.room = null;
    r.people.delete(c.id);
    r.w.postMessage({ k: 'out', id: c.id });
    if (!r.people.size) r.empty = setTimeout(() => end(r), 20000);
    tell();
  } // time to reload the page

  http.on('upgrade', (req, sock) => {
    if (new URL(req.url, 'http://x').pathname !== '/play') return;
    const s = accept(req, sock);
    if (!s) return;
    const c = { id: next++, s, room: null };
    people.add(c);
    s.send(list());
    s.onclose = () => {
      people.delete(c);
      drop(c);
    };
    s.onmessage = (t) => {
      if (t[0] !== '{') return;
      let m;
      try {
        m = JSON.parse(t);
      } catch {
        return;
      }
      if (m.k === 'make') {
        if (rooms.size >= MOST) {
          s.send(JSON.stringify({ k: 'no', why: 'There are already ' + MOST + ' servers' }));
          return;
        }
        sit(c, make(tidy(m.name, 24, 'LAN FPS'), Object.hasOwn(MAPS, m.map) ? m.map : Object.keys(MAPS)[0]), m.who);
      } else if (m.k === 'join') {
        const r = rooms.get(m.id);
        if (r) sit(c, r, m.who);
        else s.send(JSON.stringify({ k: 'no', why: 'That server has closed' }));
      } else if (m.k === 'leave') {
        drop(c);
        s.send(list());
      } else if (c.room) c.room.w.postMessage({ k: 'm', id: c.id, m });
    };
  });
  const beat = setInterval(() => {
    for (const c of people) c.s.ping();
  }, 10000);
  beat.unref?.();
  http.on('close', () => {
    clearInterval(beat);
    for (const r of [...rooms.values()]) end(r);
  });
  return { rooms };
}
