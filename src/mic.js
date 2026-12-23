// One microphone, two uses: a loudness meter for Pip (stays on this PC) and a track for voice chat.
let stream, ctx, meter, data, level = 0, opening = null;
export let sendTrack = null;
export function startMic() {
  if (stream) return Promise.resolve();
  return (opening ??= (async () => {
    if (!navigator.mediaDevices) throw new Error('needs https');
    stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: false } });
    sendTrack = stream.getAudioTracks()[0].clone(); sendTrack.enabled = false; // silent until you choose to talk
    ctx = new AudioContext(); meter = ctx.createAnalyser(); meter.fftSize = 1024; data = new Float32Array(1024); ctx.createMediaStreamSource(stream).connect(meter);
  })().finally(() => { opening = null; }));
}
export function stopMic() { stream?.getTracks().forEach((t) => t.stop()); sendTrack?.stop(); ctx?.close(); stream = sendTrack = ctx = null; level = 0; }
export function loudness(analyser, buf) { analyser.getFloatTimeDomainData(buf); let sum = 0; for (const v of buf) sum += v * v; return Math.sqrt(sum / buf.length); }
export function micLevel(dt) {
  if (!ctx) return 0;
  const now = Math.min(1, Math.max(0, (loudness(meter, data) - 0.025) * 7)); level = now > level ? now : Math.max(now, level - dt * 1.5); return level;
}
