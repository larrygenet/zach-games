const FREQ = [261.63, 293.66, 329.63, 392, 440, 523.25, 587.33, 659.25, 783.99];

export class AudioEngine {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private music: GainNode | null = null;
  private sfx: GainNode | null = null;
  private noise: AudioBuffer | null = null;
  private timer = 0;
  private next = 0;
  private step = 0;
  private running = false;
  private muted = false;
  private pattern: number[] = [0, 2, 4, 7];
  private bpm = 110;

  unlock() {
    const Ctx =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return;
    if (!this.ctx) this.ctx = new Ctx({ latencyHint: "interactive" });
    if (this.ctx.state === "suspended") void this.ctx.resume();
    this.ensure();
  }

  setMuted(muted: boolean) {
    this.muted = muted;
    if (!this.master || !this.ctx) return;
    this.master.gain.setTargetAtTime(muted ? 0 : 0.9, this.ctx.currentTime, 0.02);
  }

  startMusic(bpm: number, scale: number[]) {
    this.unlock();
    this.bpm = bpm;
    this.pattern = scale;
    this.step = 0;
    if (!this.ctx) return;
    this.next = this.ctx.currentTime + 0.06;
    if (this.running) return;
    this.running = true;
    this.loop();
  }

  stop() {
    this.running = false;
    if (this.timer) window.clearTimeout(this.timer);
    this.timer = 0;
  }

  jump() {
    this.blip(620, 0.07, "square", 0.08);
  }
  pad() {
    this.blip(420, 0.09, "sawtooth", 0.07);
    this.blip(840, 0.12, "square", 0.04);
  }
  coin() {
    this.blip(880, 0.06, "square", 0.05);
    this.blip(1320, 0.1, "square", 0.04);
  }
  close() {
    this.blip(990, 0.08, "triangle", 0.06);
  }
  portal() {
    this.blip(240, 0.14, "sawtooth", 0.05);
    this.blip(720, 0.16, "triangle", 0.04);
  }
  flip() {
    this.blip(360, 0.08, "square", 0.05);
  }
  die() {
    this.noiseBurst(0.28, 180);
    this.blip(140, 0.22, "sawtooth", 0.08);
  }
  win() {
    [523, 659, 784, 1046].forEach((f, i) => {
      this.blip(f, 0.18, "square", 0.05, i * 0.09);
    });
  }

  private ensure() {
    if (!this.ctx || this.master) return;
    const ctx = this.ctx;
    this.master = ctx.createGain();
    this.music = ctx.createGain();
    this.sfx = ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.9;
    this.music.gain.value = 0.34;
    this.sfx.gain.value = 0.55;
    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 2600;
    this.music.connect(filter);
    filter.connect(this.master);
    this.sfx.connect(this.master);
    this.master.connect(ctx.destination);
    const buf = ctx.createBuffer(1, ctx.sampleRate * 0.4, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    this.noise = buf;
  }

  private loop = () => {
    if (!this.running || !this.ctx) return;
    const horizon = this.ctx.currentTime + 0.28;
    const eighth = 60 / this.bpm / 2;
    while (this.next < horizon) {
      this.schedule(this.next, this.step % 16);
      this.step++;
      this.next += eighth;
    }
    this.timer = window.setTimeout(this.loop, 60);
  };

  private schedule(time: number, step: number) {
    if (step % 4 === 0) this.kick(time);
    if (step % 2 === 0) this.hat(time, step % 4 === 2 ? 0.03 : 0.055);
    const bassIdx = this.pattern[Math.floor(step / 2) % this.pattern.length] ?? 0;
    if (step % 2 === 0) this.tone(time, (FREQ[bassIdx] ?? 220) / 2, 0.16, "square", 0.045, this.music);
    if (step % 2 === 1) {
      const lead = this.pattern[step % this.pattern.length] ?? 0;
      this.tone(time, FREQ[lead] ?? 440, 0.12, "triangle", 0.03, this.music);
    }
  }

  private kick(time: number) {
    if (!this.ctx || !this.music) return;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(150, time);
    osc.frequency.exponentialRampToValueAtTime(48, time + 0.12);
    g.gain.setValueAtTime(0.16, time);
    g.gain.exponentialRampToValueAtTime(0.001, time + 0.14);
    osc.connect(g);
    g.connect(this.music);
    osc.start(time);
    osc.stop(time + 0.15);
  }

  private hat(time: number, vol: number) {
    if (!this.ctx || !this.noise || !this.music) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noise;
    const filter = this.ctx.createBiquadFilter();
    filter.type = "highpass";
    filter.frequency.value = 5000;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol, time);
    g.gain.exponentialRampToValueAtTime(0.001, time + 0.04);
    src.connect(filter);
    filter.connect(g);
    g.connect(this.music);
    src.start(time);
    src.stop(time + 0.05);
  }

  private blip(freq: number, dur: number, type: OscillatorType, vol: number, delay = 0) {
    if (!this.ctx) return;
    this.tone(this.ctx.currentTime + delay, freq, dur, type, vol, this.sfx);
  }

  private tone(
    time: number,
    freq: number,
    dur: number,
    type: OscillatorType,
    vol: number,
    bus: GainNode | null,
  ) {
    if (!this.ctx || !bus) return;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, time);
    g.gain.setValueAtTime(vol, time);
    g.gain.exponentialRampToValueAtTime(0.001, time + dur);
    osc.connect(g);
    g.connect(bus);
    osc.start(time);
    osc.stop(time + dur + 0.02);
  }

  private noiseBurst(dur: number, freq: number) {
    if (!this.ctx || !this.noise || !this.sfx) return;
    const time = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noise;
    const filter = this.ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.setValueAtTime(freq, time);
    filter.frequency.exponentialRampToValueAtTime(80, time + dur);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.12, time);
    g.gain.exponentialRampToValueAtTime(0.001, time + dur);
    src.connect(filter);
    filter.connect(g);
    g.connect(this.sfx);
    src.start(time);
    src.stop(time + dur);
  }
}
