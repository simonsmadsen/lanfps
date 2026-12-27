// What the host can do from the host menu (J). Everything is checked here, on the side that runs the match.
import { MAPS } from '../sim/map.js';
const NAME = { atk: 'the attackers', def: 'the defenders' },
  some = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
export function hostDo(room, me, m) {
  const say = (t) => room.out(me, t),
    no = (t) => room.out(me, t, true),
    g = room.g,
    one = () => room.people.get(m.c),
    side = m.v === 'atk' || m.v === 'def' ? m.v : null;
  switch (m.a) {
    case 'start': {
      const n = Math.round(+m.n);
      if (!(n >= 1 && n <= 30)) return;
      for (const t of ['atk', 'def'])
        if (!room.count(t).length) return no(`${t === 'atk' ? 'The attackers' : 'The defenders'} have nobody yet. Add a bot first.`);
      room.start(n);
      return say(`The match has started. First to ${n + 1} rounds.`);
    }
    case 'warmup':
      room.warmup();
      return say('Back to the warm-up.');
    case 'map':
      if (!Object.hasOwn(MAPS, m.v) || m.v === room.map) return;
      room.open(m.v);
      return;
    case 'skill':
      if (!room.SKILL[m.n]) return;
      room.skill = g.skill = m.n;
      for (const p of g.players) if (p.brain) p.brain.sharpen();
      room.info();
      return say(`Bots are now on ${room.SKILL[m.n].name.toLowerCase()}.`);
    case 'add': {
      const p = room.addBot(side);
      room.info();
      return p ? say(`${p.name} joins ${NAME[p.team]}.`) : no('There is no room for more.');
    }
    case 'fill': {
      let n = 0;
      while (room.addBot(null)) n++;
      room.info();
      return say(n ? `Added ${some(n, 'bot')}.` : 'Both sides are already full.');
    }
    case 'kill': {
      const L = room.bots().filter((p) => p.alive && p.brain);
      for (const p of L) g.hurt(p, null, p.hp, 'host');
      return say(L.length ? `Killed ${some(L.length, 'bot')}.` : 'No bots are alive.');
    }
    case 'clear': {
      const L = room.bots();
      for (const p of L) room.lose(p);
      room.settle();
      return say(L.length ? `Removed ${some(L.length, 'bot')}.` : 'There are no bots.');
    }
    case 'lose': {
      const p = room.bots().find((p) => p.id === m.p);
      if (!p) return;
      room.lose(p);
      room.settle();
      return say(`Removed ${p.name}.`);
    }
    case 'kick': {
      const c = one();
      if (!c || c === me) return;
      room.kick(c, 'The host removed you from the server');
      return say(`Kicked ${c.name}.`);
    }
    case 'move': {
      const c = one();
      if (!c || !side) return;
      room.sit(c, side);
      return;
    }
    case 'host': {
      const c = one();
      if (!c || c === me) return;
      room.host = c.id;
      for (const q of room.people.values()) room.tellRoom(q);
      room.note(`${c.name} runs the server now`);
      room.info();
    }
  }
}
