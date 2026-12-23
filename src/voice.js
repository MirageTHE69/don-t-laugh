// Voices travel directly between players (WebRTC). The room server only introduces them to each other.
import { audio } from './sound.js';
import { loudness } from './mic.js';

export const VOICE_RANGE = 36;
export class Voice {
  constructor(send) { this.send = send; this.peers = new Map(); this.ice = []; this.track = null; }
  #peer(id) {
    let p = this.peers.get(id); if (p) return p;
    const pc = new RTCPeerConnection({ iceServers: this.ice }); p = { pc, waiting: [], level: 0, muted: false, queue: Promise.resolve() }; this.peers.set(id, p);
    pc.onicecandidate = (e) => { if (e.candidate) this.send({ t: 'rtc', to: id, d: { ice: e.candidate.toJSON() } }); };
    pc.ontrack = (e) => this.#listen(p, e.streams[0] ?? new MediaStream([e.track]));
    pc.onconnectionstatechange = () => { if (pc.connectionState === 'failed' && p.caller) this.#offer(id, p, true); };
    return p;
  }
  #listen(p, stream) {
    const { ac, out } = audio(); if (!ac || p.gain) return;
    // Chrome only delivers the sound to Web Audio when an element is also playing it.
    p.el = new Audio(); p.el.srcObject = stream; p.el.muted = true; p.el.play().catch(() => {});
    p.src = ac.createMediaStreamSource(stream); p.meter = ac.createAnalyser(); p.meter.fftSize = 512; p.buf = new Float32Array(512);
    p.far = ac.createBiquadFilter(); p.far.type = 'lowpass'; p.pan = ac.createStereoPanner(); p.gain = ac.createGain(); p.gain.gain.value = 0;
    p.src.connect(p.meter); p.src.connect(p.far).connect(p.pan).connect(p.gain).connect(out);
  }
  async #offer(id, p, restart = false) {
    try { await p.pc.setLocalDescription(await p.pc.createOffer({ iceRestart: restart })); this.send({ t: 'rtc', to: id, d: { sdp: p.pc.localDescription.toJSON() } }); } catch (e) { console.warn('voice offer', e); }
  }
  // The player who joins calls everyone already in the room.
  call(id) { const p = this.#peer(id); p.caller = true; p.sender = p.pc.addTransceiver(this.track ?? 'audio', { direction: 'sendrecv' }).sender; this.#offer(id, p); }
  // Messages are handled strictly in order.
  receive(id, d) { const p = this.#peer(id); p.queue = p.queue.then(() => this.#handle(id, p, d)).catch((e) => console.warn('voice', e)); }
  async #handle(id, p, d) {
    if (p.pc.signalingState === 'closed') return;
    if (d.sdp) {
      await p.pc.setRemoteDescription(d.sdp);
      for (const c of p.waiting.splice(0)) await p.pc.addIceCandidate(c);
      if (d.sdp.type === 'offer') {
        const t = p.pc.getTransceivers()[0]; t.direction = 'sendrecv'; p.sender = t.sender; await p.sender.replaceTrack(this.track);
        await p.pc.setLocalDescription(await p.pc.createAnswer()); this.send({ t: 'rtc', to: id, d: { sdp: p.pc.localDescription.toJSON() } });
      }
    } else if (d.ice) { if (p.pc.remoteDescription) await p.pc.addIceCandidate(d.ice); else p.waiting.push(d.ice); }
  }
  setTrack(track) { this.track = track; for (const p of this.peers.values()) p.sender?.replaceTrack(track).catch(() => {}); }
  // right: -1 (left ear) to 1 (right ear). Returns how loudly this friend is talking.
  place(id, distance, right, dt) {
    const p = this.peers.get(id); if (!p?.gain) return 0; const now = audio().ac.currentTime, near = Math.max(0, 1 - Math.max(0, distance - 4) / (VOICE_RANGE - 4));
    p.gain.gain.setTargetAtTime(p.muted ? 0 : near * near * 1.6, now, 0.08); p.pan.pan.setTargetAtTime(right * Math.min(0.8, distance / 8), now, 0.08); p.far.frequency.setTargetAtTime(900 + 13000 * near * near, now, 0.1);
    const l = p.muted || near === 0 ? 0 : loudness(p.meter, p.buf); p.level = Math.max(l, p.level - dt * 0.5); return p.level;
  }
  state(id) { return this.peers.get(id)?.pc.connectionState ?? 'none'; }
  mute(id, on) { const p = this.peers.get(id); if (p) p.muted = on; }
  isMuted(id) { return !!this.peers.get(id)?.muted; }
  drop(id) { const p = this.peers.get(id); if (!p) return; this.peers.delete(id); p.pc.close(); if (p.el) { p.el.pause(); p.el.srcObject = null; } p.src?.disconnect(); p.gain?.disconnect(); }
}
