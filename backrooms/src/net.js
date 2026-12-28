import { G } from './g.js';

/**
 * Peer-to-peer co-op over WebRTC. One player hosts: their game runs the monsters and decides who picked up what.
 * Any mix of headsets, computers and phones can join, because everyone only sends a head, two hands and events.
 * PeerJS's free public server introduces players to each other; after that the game talks directly.
 * To use your own introduction server:  ?peer=my.host:9000   (add  &peersecure=1  for https)
 */
const PREFIX = 'noclip-field-team-', VERSION = 3, MAX = 4;

class Net {
  constructor() { this.reset(); this.handlers = {}; this.onStatus = () => {}; this.onDrop = () => {}; setInterval(() => this.beat(), 1000); }
  reset() { this.peer?.destroy(); this.peer = null; this.mode = 'solo'; this.id = 'h'; this.code = ''; this.conns = new Map(); this.host = null; this.count = 0; this.seen = new Map(); }
  on(t, f) { this.handlers[t] = f; }
  run(t, d, from) { this.handlers[t]?.(d, from); }
  get isHost() { return this.mode !== 'client'; }

  options() {
    const q = new URLSearchParams(location.search), p = q.get('peer'); if (!p) return { debug: 1 };
    const [host, port] = p.split(':'); return { host, port: +(port || 443), path: q.get('peerpath') || '/', secure: q.get('peersecure') === '1', debug: 1, config: { iceServers: [{ urls: 'stun:stun.l.google.com:19302' }] } };
  }

  openHost() {
    this.reset(); const L = 'ABCDEFGHJKLMNPQRSTUVWXYZ'; let code = ''; for (let i = 0; i < 4; i++) code += L[Math.floor(Math.random() * L.length)];
    return new Promise((res, rej) => {
      if (!window.Peer) return rej(new Error('Networking did not load.'));
      const p = this.peer = new window.Peer(PREFIX + code, this.options()); let ok = false; const to = setTimeout(() => { if (!ok) { this.reset(); rej(new Error('Could not reach the matchmaking server. Check your connection and try again.')); } }, 12000);
      p.on('open', () => { ok = true; clearTimeout(to); this.mode = 'host'; this.code = code; res(code); });
      p.on('error', e => { if (ok) { console.warn('peer', e.type); return; } clearTimeout(to); this.reset(); rej(new Error(e.type === 'unavailable-id' ? 'That room code is taken. Try again.' : 'Could not reach the matchmaking server (' + e.type + ').')); });
      p.on('disconnected', () => { if (this.peer === p && !p.destroyed) setTimeout(() => { try { p.reconnect(); } catch { /* gone */ } }, 1500); });
      p.on('connection', c => this.accept(c));
    });
  }
  accept(c) {
    c.on('open', () => { c.on('data', m => this.fromClient(c, m)); }); c.on('close', () => this.drop(c)); c.on('error', () => this.drop(c));
  }
  fromClient(c, m) {
    if (!m || typeof m.t !== 'string') return;
    if (m.t === 'hello' && !c.pid) {
      if (m.d.v !== VERSION) { c.send({ t: 'no', d: 'Different game version. Both players should reload the page.' }); return; }
      if (this.conns.size >= MAX - 1) { c.send({ t: 'no', d: 'That room is full.' }); return; }
      c.pid = 'p' + (++this.count); this.conns.set(c.pid, c); this.seen.set(c.pid, performance.now()); this.run('hello', m.d, c.pid); return;
    }
    if (!c.pid) return; this.seen.set(c.pid, performance.now());
    if (m.t === '_') return; if (m.t === 'p' || m.t === 'fx') this.relay(m.t, m.d, c.pid); this.run(m.t, m.d, c.pid);
  }
  relay(t, d, from) { for (const [id, c] of this.conns) if (id !== from) this.raw(c, { t, d, f: from }); }
  raw(c, m) { if (c.open) try { c.send(m); } catch (e) { console.warn('send', e); } }
  drop(c) { if (!c.pid || !this.conns.has(c.pid)) return; this.conns.delete(c.pid); try { c.close(); } catch { /* closed */ } this.run('left', {}, c.pid); this.all('gone', { id: c.pid }); }

  join(code, hello) {
    this.reset(); code = code.toUpperCase();
    return new Promise((res, rej) => {
      if (!window.Peer) return rej(new Error('Networking did not load.'));
      const p = this.peer = new window.Peer(this.options()); let done = false; const fail = s => { if (done) return; done = true; clearTimeout(to); this.reset(); rej(new Error(s)); }; const to = setTimeout(() => fail('No answer from room ' + code + '. Check the code, and that the host is still in the game.'), 15000);
      p.on('error', e => fail(e.type === 'peer-unavailable' ? 'No room called ' + code + '.' : 'Could not connect (' + e.type + ').'));
      p.on('open', () => {
        const c = p.connect(PREFIX + code, { reliable: true, serialization: 'json' }); this.host = c;
        c.on('open', () => c.send({ t: 'hello', d: { ...hello, v: VERSION } }));
        c.on('data', m => { this.seen.set('h', performance.now()); if (m.t === 'no') return fail(m.d); if (m.t === 'welcome') { done = true; clearTimeout(to); this.mode = 'client'; this.id = m.d.you; this.code = code; this.run('welcome', m.d, 'h'); return res(); } if (this.mode === 'client' && m.t !== '_') this.run(m.t, m.d, m.f || 'h'); });
        const lost = () => { if (!done) return fail('The host closed the connection.'); if (this.mode === 'client') { this.reset(); this.onDrop('Lost contact with the host.'); } }; c.on('close', lost); c.on('error', lost);
      });
    });
  }

  /** Ask the host to do something. Runs directly if we are the host. */
  ask(t, d) { if (this.isHost) this.run(t, d, 'h'); else if (this.host) this.raw(this.host, { t, d }); }
  /** Host: make something happen for everyone, us included. */
  all(t, d) { this.run(t, d, 'h'); for (const c of this.conns.values()) this.raw(c, { t, d }); }
  one(id, t, d) { if (id === 'h') this.run(t, d, 'h'); else { const c = this.conns.get(id); if (c) this.raw(c, { t, d }); } }
  /** Tell every other player (state updates, sounds, muzzle flashes). */
  cast(t, d) { if (this.mode === 'client') this.host && this.raw(this.host, { t, d }); else for (const c of this.conns.values()) this.raw(c, { t, d, f: 'h' }); }
  beat() {
    const n = performance.now(); if (this.mode === 'client' && this.host) { this.raw(this.host, { t: '_' }); if (n - (this.seen.get('h') ?? n) > 20000) { this.reset(); this.onDrop('Lost contact with the host.'); } }
    if (this.mode === 'host') for (const [id, c] of [...this.conns]) { this.raw(c, { t: '_' }); if (n - this.seen.get(id) > 20000) this.drop(c); }
  }
}
export const net = new Net(); G.net = net;
