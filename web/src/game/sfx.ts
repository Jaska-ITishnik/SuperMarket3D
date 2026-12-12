/** Tiny synthesized sound effects (no audio files). */
export class Sfx {
  private ctx: AudioContext | null = null;
  enabled = true;

  private ac(): AudioContext | null {
    if (!this.enabled) return null;
    try {
      this.ctx ??= new AudioContext();
      if (this.ctx.state === 'suspended') void this.ctx.resume();
      return this.ctx;
    } catch {
      return null;
    }
  }

  private tone(freq: number, dur: number, type: OscillatorType = 'sine', gain = 0.12, delay = 0) {
    const ac = this.ac();
    if (!ac) return;
    const t = ac.currentTime + delay;
    const o = ac.createOscillator();
    const g = ac.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(ac.destination);
    o.start(t);
    o.stop(t + dur + 0.02);
  }

  take() {
    this.tone(660, 0.09, 'triangle');
    this.tone(990, 0.12, 'triangle', 0.1, 0.06);
  }
  back() {
    this.tone(520, 0.1, 'triangle', 0.1);
    this.tone(390, 0.12, 'triangle', 0.08, 0.06);
  }
  /** Till scanner beep; gain 0..1 (distance falloff from the caller). */
  scan(gain = 1) {
    if (gain > 0.02) this.tone(1850, 0.07, 'square', 0.05 * gain);
  }
  paid() {
    [523, 659, 784, 1046].forEach((f, i) => this.tone(f, 0.18, 'triangle', 0.09, i * 0.09));
  }
  step() {
    this.tone(90 + Math.random() * 30, 0.05, 'sine', 0.03);
  }
  unlock() {
    this.ac();
  }
}
