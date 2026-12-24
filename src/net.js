// Where a friend was 130 ms ago, between two messages, so they move smoothly. o.buf: [{ at, s }], the result goes to o.s.
export function sample(o, now) {
  const at = now - 130, b = o.buf; if (!b.length) return;
  let i = b.length - 1; while (i > 0 && b[i].at > at) i--;
  const p = b[i], q = b[i + 1]; if (!q) { o.s = p.s; return; }
  const f = Math.max(0, Math.min(1, (at - p.at) / (q.at - p.at || 1))), far = Math.hypot(p.s[0] - q.s[0], p.s[1] - q.s[1], p.s[2] - q.s[2]) > 8;
  const turn = Math.atan2(Math.sin(q.s[3] - p.s[3]), Math.cos(q.s[3] - p.s[3]));
  o.s = far ? q.s : [0, 1, 2].map((n) => p.s[n] + (q.s[n] - p.s[n]) * f).concat(p.s[3] + turn * f, q.s.slice(4));
}

export class Net {
  constructor(handlers) { this.on = handlers; this.wanted = false; }
  connect(url, hello) {
    this.close(); this.url = url; this.hello = hello; this.wanted = true; this.tries = 0; this.joined = false; this.#open();
  }
  #open() {
    let ws; try { ws = new WebSocket(this.url); } catch { this.wanted = false; this.on.fail('That server address is not valid.'); return; }
    this.ws = ws; const slow = setTimeout(() => ws.close(), 15000);
    ws.onopen = () => { clearTimeout(slow); this.send(this.hello); };
    ws.onmessage = (e) => {
      if (this.ws !== ws) return; const m = JSON.parse(e.data);
      if (m.t === 'welcome') { this.joined = true; this.tries = 0; this.hello = { ...this.hello, t: 'join', code: m.code }; }
      // While reconnecting, the old seat may still be held for a few seconds.
      if (m.t === 'error' && this.joined && ++this.tries < 12) { ws.close(); return; }
      if (m.t === 'error') { this.close(); this.on.fail(m.msg); return; }
      this.on[m.t]?.(m);
    };
    ws.onclose = () => {
      clearTimeout(slow); if (this.ws !== ws || !this.wanted) return;
      // The free server sleeps when nobody plays, so the first try may only wake it up.
      if (++this.tries > (this.joined ? 15 : 4)) { this.close(); this.on.fail("Can't reach the game server. Check that it is running."); return; }
      if (this.joined) this.on.lost(); else this.on.waking(); this.timer = setTimeout(() => this.#open(), 2000);
    };
  }
  send(m) { if (this.ws?.readyState === 1) this.ws.send(JSON.stringify(m)); }
  close() { this.wanted = false; clearTimeout(this.timer); const ws = this.ws; this.ws = null; ws?.close(); }
}
