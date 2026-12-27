/**
 * Zero-dependency Web Audio API synthesizer for authentic electronics lab tactile feedback:
 * - Crisp mechanical toggle switch click
 * - Automotive relay electromagnetic armature clack
 * - Digital multimeter continuity tester 2.4kHz BEEP
 * - Real piezo buzzer continuous tone modulated by simulated voltage/frequency
 * - Overcurrent / short-circuit spark pop
 */
export class LabAudioEngine {
  private ctx: AudioContext | null = null;
  private muted = false;

  // Continuous tones (continuity beep & piezo buzzer)
  private beepOsc: OscillatorNode | null = null;
  private beepGain: GainNode | null = null;
  private buzzerOsc: OscillatorNode | null = null;
  private buzzerGain: GainNode | null = null;
  private lastSparkTime = 0;

  private ensureContext(): AudioContext | null {
    if (this.muted) return null;
    if (!this.ctx && typeof window !== 'undefined') {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (AC) this.ctx = new AC();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (muted) {
      this.setContinuityBeep(false);
      this.setPiezoBuzzer(0, 2200);
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  /** Tactile metallic toggle switch click */
  public playSwitchClick(closed: boolean): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(closed ? 1400 : 950, now);
    osc.frequency.exponentialRampToValueAtTime(220, now + 0.032);
    gain.gain.setValueAtTime(0.14, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.035);
    osc.connect(gain).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.038);
  }

  /** Crisp automotive electromagnetic relay clack */
  public playRelayClack(energized: boolean): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(energized ? 520 : 340, now);
    osc.frequency.exponentialRampToValueAtTime(110, now + 0.025);
    gain.gain.setValueAtTime(0.09, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.028);
    osc.connect(gain).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.03);
  }

  /** Subtle wire snap connection pop */
  public playWireSnap(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(640, now);
    osc.frequency.exponentialRampToValueAtTime(1120, now + 0.045);
    gain.gain.setValueAtTime(0.08, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
    osc.connect(gain).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.055);
  }

  /** Electric overcurrent / short spark crackle */
  public playSparkPop(): void {
    const nowMs = performance.now();
    if (nowMs - this.lastSparkTime < 420) return;
    this.lastSparkTime = nowMs;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const bufferSize = Math.floor(ctx.sampleRate * 0.08);
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufferSize * 0.25));
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 1800;
    const gain = ctx.createGain();
    gain.gain.value = 0.16;
    noise.connect(filter).connect(gain).connect(ctx.destination);
    noise.start();
  }

  /** Victory chime when completing an interactive challenge */
  public playSuccessChime(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.08);
      gain.gain.setValueAtTime(0.001, now + idx * 0.08);
      gain.gain.linearRampToValueAtTime(0.1, now + idx * 0.08 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.08 + 0.28);
      osc.connect(gain).connect(ctx.destination);
      osc.start(now + idx * 0.08);
      osc.stop(now + idx * 0.08 + 0.3);
    });
  }

  /** Multimeter continuity tester 2.4kHz BEEP */
  public setContinuityBeep(active: boolean): void {
    if (!active || this.muted) {
      if (this.beepGain && this.ctx) {
        this.beepGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.015);
      }
      return;
    }
    const ctx = this.ensureContext();
    if (!ctx) return;
    if (!this.beepOsc) {
      this.beepOsc = ctx.createOscillator();
      this.beepGain = ctx.createGain();
      this.beepOsc.type = 'sine';
      this.beepOsc.frequency.value = 2400;
      this.beepGain.gain.value = 0;
      this.beepOsc.connect(this.beepGain).connect(ctx.destination);
      this.beepOsc.start();
    }
    this.beepGain!.gain.setTargetAtTime(0.045, ctx.currentTime, 0.015);
  }

  /** Live Piezo Buzzer oscillator driven by real simulated voltage across buzzer pins */
  public setPiezoBuzzer(volume01: number, freqHz = 2100): void {
    if (volume01 <= 0.02 || this.muted) {
      if (this.buzzerGain && this.ctx) {
        this.buzzerGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.02);
      }
      return;
    }
    const ctx = this.ensureContext();
    if (!ctx) return;
    if (!this.buzzerOsc) {
      this.buzzerOsc = ctx.createOscillator();
      this.buzzerGain = ctx.createGain();
      this.buzzerOsc.type = 'sawtooth';
      this.buzzerGain.gain.value = 0;
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 3800;
      this.buzzerOsc.connect(lp).connect(this.buzzerGain).connect(ctx.destination);
      this.buzzerOsc.start();
    }
    this.buzzerOsc.frequency.setTargetAtTime(Math.max(300, Math.min(4000, freqHz)), ctx.currentTime, 0.02);
    this.buzzerGain!.gain.setTargetAtTime(Math.min(0.055, volume01 * 0.055), ctx.currentTime, 0.02);
  }
}
