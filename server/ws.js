// A small WebSocket server, enough for text messages between browsers and this machine. No packages needed.
import { createHash } from 'node:crypto';
const MAX = 65536;
const frame = (op, data) => {
  const n = data.length,
    h = Buffer.alloc(n < 126 ? 2 : n < 65536 ? 4 : 10);
  h[0] = 0x80 | op;
  if (n < 126) h[1] = n;
  else if (n < 65536) {
    h[1] = 126;
    h.writeUInt16BE(n, 2);
  } else {
    h[1] = 127;
    h.writeBigUInt64BE(BigInt(n), 2);
  }
  return Buffer.concat([h, data]);
};

export class Socket {
  constructor(s) {
    this.s = s;
    this.open = true;
    this.buf = Buffer.alloc(0);
    this.parts = null;
    this.onmessage = this.onclose = () => {};
    this.alive = true;
    s.setNoDelay(true);
    s.setTimeout(0);
    s.on('data', (d) => {
      try {
        this.read(d);
      } catch {
        this.close(1002);
      }
    });
    s.on('close', () => this.gone());
    s.on('error', () => this.gone());
  }
  gone() {
    if (!this.open) return;
    this.open = false;
    this.s.destroy();
    this.onclose();
  }
  send(t) {
    if (!this.open) return;
    if (this.s.writableLength > 8e6) {
      this.gone();
      return;
    }
    this.s.write(frame(1, Buffer.from(t)));
  } // far behind: let go
  ping() {
    if (!this.alive) {
      this.gone();
      return;
    }
    this.alive = false;
    if (this.open) this.s.write(frame(9, Buffer.alloc(0)));
  }
  close(code = 1000) {
    if (!this.open) return;
    const b = Buffer.alloc(2);
    b.writeUInt16BE(code);
    this.s.write(frame(8, b));
    this.gone();
  }
  read(d) {
    this.buf = this.buf.length ? Buffer.concat([this.buf, d]) : d;
    while (this.open && this.buf.length >= 2) {
      const b = this.buf,
        fin = b[0] & 128,
        op = b[0] & 15;
      let n = b[1] & 127,
        at = 2;
      if (!(b[1] & 128) || b[0] & 0x70) return this.close(1002);
      if (n === 126) {
        if (b.length < 4) return;
        n = b.readUInt16BE(2);
        at = 4;
      } else if (n === 127) return this.close(1009);
      if (n > MAX) return this.close(1009);
      if (b.length < at + 4 + n) return;
      const m = b.subarray(at, at + 4),
        p = Buffer.from(b.subarray(at + 4, at + 4 + n));
      for (let i = 0; i < n; i++) p[i] ^= m[i & 3];
      this.buf = b.subarray(at + 4 + n);
      this.alive = true;
      if (op === 8) return this.close();
      if (op === 9) {
        this.s.write(frame(10, p));
        continue;
      }
      if (op === 10) continue;
      if (op === 1 || op === 2) this.parts = [p];
      else if (op === 0 && this.parts) this.parts.push(p);
      else return this.close(1002);
      if (this.parts.reduce((a, q) => a + q.length, 0) > MAX) return this.close(1009);
      if (fin) {
        const t = Buffer.concat(this.parts).toString();
        this.parts = null;
        this.onmessage(t);
      }
    }
  }
}
// answers the browser's request to switch to a socket, but only for pages that came from this same server
export function accept(req, s) {
  const key = req.headers['sec-websocket-key'],
    from = req.headers.origin;
  let host = '';
  try {
    host = new URL(from).host;
  } catch {
    /* no page */
  }
  if (!key || host !== req.headers.host) {
    s.end('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n');
    return null;
  }
  s.write(
    'HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ' +
      createHash('sha1')
        .update(key + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11')
        .digest('base64') +
      '\r\n\r\n',
  );
  return new Socket(s);
}
