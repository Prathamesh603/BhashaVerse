// All sounds are synthesised at runtime: no recordings, so no licence obligations.
export class StationAudio {
  private ctx?: AudioContext;
  private master!: GainNode;
  private ambient!: GainNode;
  private noise!: AudioBuffer;
  private timer = 0;

  start(master: number, ambient: number) {
    if (this.ctx) { void this.ctx.resume(); return; }
    const ctx = (this.ctx = new AudioContext());
    this.master = ctx.createGain();
    this.ambient = ctx.createGain();
    this.ambient.connect(this.master).connect(ctx.destination);
    this.setVolume(master, ambient);
    this.noise = ctx.createBuffer(1, ctx.sampleRate * 4, ctx.sampleRate);
    const data = this.noise.getChannelData(0);
    let last = 0;
    for (let i = 0; i < data.length; i++) data[i] = last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02;
    this.loop(400, 0.7, 1.4); // hall rumble
    this.loop(900, 1.5, 0.5, 0.23); // crowd murmur
    this.timer = window.setInterval(() => (Math.random() < 0.5 ? this.chime() : this.horn()), 23000);
  }
  private loop(freq: number, q: number, gain: number, wobble = 0) {
    const ctx = this.ctx!;
    const src = new AudioBufferSourceNode(ctx, { buffer: this.noise, loop: true });
    const filter = new BiquadFilterNode(ctx, { type: 'bandpass', frequency: freq, Q: q });
    const level = new GainNode(ctx, { gain });
    src.connect(filter).connect(level).connect(this.ambient);
    if (wobble) {
      const lfo = new OscillatorNode(ctx, { frequency: wobble });
      lfo.connect(new GainNode(ctx, { gain: gain * 0.4 })).connect(level.gain);
      lfo.start();
    }
    src.start();
  }
  private tone(freq: number, at: number, length: number, gain: number, type: OscillatorType = 'sine') {
    const ctx = this.ctx!;
    const osc = new OscillatorNode(ctx, { type, frequency: freq });
    const env = new GainNode(ctx, { gain: 0 });
    env.gain.setValueAtTime(0, ctx.currentTime + at);
    env.gain.linearRampToValueAtTime(gain, ctx.currentTime + at + 0.05);
    env.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + at + length);
    osc.connect(env).connect(this.ambient);
    osc.start(ctx.currentTime + at);
    osc.stop(ctx.currentTime + at + length + 0.1);
  }
  private chime() { [659, 523, 587, 392].forEach((f, i) => this.tone(f, i * 0.45, 0.9, 0.12)); }
  private horn() { this.tone(277, 0, 2, 0.05, 'sawtooth'); this.tone(349, 0, 2, 0.04, 'sawtooth'); }
  footstep() {
    const ctx = this.ctx;
    if (!ctx) return;
    const src = new AudioBufferSourceNode(ctx, { buffer: this.noise, playbackRate: 1.6 + Math.random() * 0.5 });
    const env = new GainNode(ctx, { gain: 1.2 });
    env.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.09);
    src.connect(env).connect(this.master);
    src.start(0, Math.random() * 3, 0.1);
  }
  setVolume(master: number, ambient: number) {
    if (!this.ctx) return;
    this.master.gain.value = master;
    this.ambient.gain.value = ambient;
  }
  dispose() { clearInterval(this.timer); void this.ctx?.close(); }
}
