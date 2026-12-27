// A server made on the website: the match runs here, in a worker of this browser, and the others connect straight to it over the WiFi.
// The site only introduces us. Where a network will not let two machines talk, the site passes the messages on instead.
const SEATS = 16,
  WAIT = 5000,
  ICE = { iceServers: [{ urls: 'stun:stun.cloudflare.com:3478' }] };
const tidy = (s, or) =>
  String(s ?? '')
    .replace(/[^\p{L}\p{N} '’._-]/gu, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 16) || or;
export const direct = () => typeof RTCPeerConnection === 'function';

export class Hosting {
  constructor(net, { name, map, who }) {
    this.net = net;
    this.name = name;
    this.map = map;
    this.people = new Map();
    this.calls = new Map();
    this.info = { play: 0, bots: 0, phase: 'warmup' };
    this.host = who;
    const w = (this.w = new Worker(new URL('./room.worker.js', import.meta.url), { type: 'module' }));
    w.postMessage({ k: 'begin', name, map });
    w.onmessage = ({ data: m }) => {
      if (m.s) {
        if (m.to) this.people.get(m.to)?.send(m.s);
        else for (const p of this.people.values()) p.send(m.s);
      }
      if (m.out) {
        this.people.get(m.out)?.send(JSON.stringify({ k: 'left', why: m.why }));
        this.drop(m.out, true);
      }
      if (m.info) {
        const { map: at, hostName, ...i } = m.info;
        this.map = at;
        this.host = hostName;
        this.info = i;
        this.tell();
      }
    };
    w.onerror = (e) => {
      console.error(e.message);
      net.lost('The server stopped');
    };
    this.sit(1, who, { send: (s) => net.take(s), close() {} });
  }
  about() {
    return { name: this.name, map: this.map, host: this.host, n: this.people.size, info: this.info };
  }
  tell() {
    this.soon ||= setTimeout(() => {
      this.soon = 0;
      if (!this.over) this.net.site({ k: 'info', ...this.about() });
    }, 400);
  }
  sit(id, who, link) {
    if (this.over) return;
    if (this.people.size >= SEATS) {
      link.send(JSON.stringify({ k: 'left', why: 'That server is full' }));
      return;
    }
    this.people.set(id, link);
    this.w.postMessage({ k: 'in', id, name: tidy(who, 'Stranger') });
    this.tell();
  }
  // the site was away for a moment: those who hear us through it have missed something, so tell them everything again
  back() {
    for (const [id, p] of this.people) if (p.relay) this.w.postMessage({ k: 'm', id, m: { k: 'ready' } });
  }
  from(id, m) {
    const p = this.people.get(id);
    if (p) p.heard = performance.now();
    if (m.k === 'leave') this.drop(id);
    else if (this.people.has(id)) this.w.postMessage({ k: 'm', id, m });
  }
  drop(id, soft) {
    const p = this.people.get(id);
    if (!p) return;
    this.people.delete(id);
    this.w.postMessage({ k: 'out', id });
    setTimeout(() => p.close(), soft ? 500 : 0);
    this.tell();
  }
  // someone wants in: call them, and let the site pass messages on if no straight line opens
  call(id, who) {
    const relay = () => {
        if (this.over || !this.calls.delete(id)) return;
        clearTimeout(t);
        pc?.close();
        this.sit(id, who, { relay: true, send: (s) => this.net.site({ k: 'rel', to: id, s }), close() {} });
      },
      t = setTimeout(relay, WAIT);
    let pc = null;
    this.calls.set(id, { relay });
    if (!direct()) return relay();
    pc = new RTCPeerConnection(ICE);
    const dc = pc.createDataChannel('match');
    this.calls.get(id).pc = pc;
    pc.onicecandidate = (e) => {
      if (e.candidate) this.net.site({ k: 'sig', to: id, d: { ice: e.candidate } });
    };
    dc.onopen = () => {
      if (!this.calls.delete(id)) return;
      clearTimeout(t);
      this.sit(id, who, {
        pc,
        send: (s) => {
          if (dc.readyState === 'open') {
            if (dc.bufferedAmount > 4e6) this.drop(id);
            else dc.send(s);
          }
        },
        close: () => pc.close(),
      });
    };
    dc.onmessage = (e) => {
      let m;
      try {
        m = JSON.parse(e.data);
      } catch {
        return;
      }
      this.from(id, m);
    };
    const gone = () => {
      if (this.people.get(id)?.pc === pc) this.drop(id);
    };
    dc.onclose = gone;
    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'failed') {
        gone();
        relay();
      }
    };
    pc.createOffer()
      .then((o) => pc.setLocalDescription(o))
      .then(() => this.net.site({ k: 'sig', to: id, d: { sdp: pc.localDescription } }))
      .catch(relay);
  }
  async signal(id, d) {
    const c = this.calls.get(id),
      pc = c?.pc || this.people.get(id)?.pc;
    if (d.no) return c?.relay();
    if (!pc) return;
    try {
      if (d.sdp) {
        await pc.setRemoteDescription(d.sdp);
        for (const i of pc.held || []) await pc.addIceCandidate(i);
        pc.held = null;
      } else if (d.ice) {
        if (pc.remoteDescription) await pc.addIceCandidate(d.ice);
        else (pc.held ||= []).push(d.ice);
      }
    } catch (e) {
      console.warn(e.message);
    }
  }
  gone(id) {
    const p = this.people.get(id);
    if (!p) {
      const c = this.calls.get(id);
      this.calls.delete(id);
      c?.pc?.close();
    } else {
      const t = performance.now();
      setTimeout(() => {
        if (!(p.heard > t + 500) && this.people.get(id) === p) this.drop(id);
      }, 5000);
    }
  }
  close(why = 'The server has closed') {
    if (this.over) return;
    const s = JSON.stringify({ k: 'left', why });
    for (const [id, p] of this.people)
      if (id !== 1) {
        p.send(s);
        setTimeout(() => p.close(), 500);
      }
    this.over = true;
    for (const c of this.calls.values()) c.pc?.close();
    this.w.terminate();
  }
}

// the other end: answers the host's call
export class Guest {
  constructor(net, host) {
    this.net = net;
    this.host = host;
    this.held = [];
    this.still = 0;
    this.watch = setInterval(() => {
      if (++this.still > (this.way ? 5 : 14)) net.lost(this.way ? 'The server has closed' : 'No answer from that server');
    }, 1000);
  }
  back() {
    if (this.way === 'relay') this.send(JSON.stringify({ k: 'ready' }));
  }
  async signal(d) {
    const say = (d) => this.net.site({ k: 'sig', to: this.host, d });
    if (!direct()) {
      if (d.sdp) say({ no: 1 });
      return;
    }
    try {
      if (d.sdp) {
        const pc = (this.pc = new RTCPeerConnection(ICE));
        pc.onicecandidate = (e) => {
          if (e.candidate) say({ ice: e.candidate });
        };
        pc.ondatachannel = ({ channel: dc }) => {
          this.dc = dc;
          dc.onmessage = (e) => {
            if (this.over) return;
            this.still = 0;
            this.way = 'direct';
            this.net.take(e.data);
          };
          dc.onclose = () => {
            if (this.way === 'direct' && !this.over) this.net.lost();
          };
        };
        pc.onconnectionstatechange = () => {
          if (pc.connectionState === 'failed' && this.way === 'direct' && !this.over) this.net.lost();
        };
        await pc.setRemoteDescription(d.sdp);
        await pc.setLocalDescription(await pc.createAnswer());
        say({ sdp: pc.localDescription });
        for (const i of this.held) await pc.addIceCandidate(i);
        this.held = [];
      } else if (d.ice) {
        if (this.pc?.remoteDescription) await this.pc.addIceCandidate(d.ice);
        else this.held.push(d.ice);
      }
    } catch (e) {
      console.warn(e.message);
      say({ no: 1 });
    }
  }
  relayed(s) {
    if (this.over) return;
    this.still = 0;
    this.way = 'relay';
    this.net.take(s);
  }
  send(s) {
    if (this.way === 'relay') this.net.site({ k: 'rel', to: this.host, s });
    else if (this.dc?.readyState === 'open') this.dc.send(s);
  }
  close() {
    this.over = true;
    clearInterval(this.watch);
    setTimeout(() => this.pc?.close(), 300);
  }
}
