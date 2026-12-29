/**
 * Procedural Automotive Web Audio Engine + Haptic Feedback:
 * Generates zero-asset, realistic interactive car shop acoustics:
 * - Continuous 4-cylinder DOHC engine note scaling dynamically with RPM & misfire stutter
 * - Starter solenoid metallic "CLACK" + rhythmic cranking lugging sound
 * - 9Hz ABS electro-hydraulic pump chatter & locked tire skid screech
 * - Pneumatic impact-wrench ratchet ("brrrt-CLANK!") on part replacement
 * - OBD-II scanner radar chirp, CAN arbitration ping, cash register & victory fanfare
 */
class AutoSoundEngineImpl {
  private ctx: AudioContext | null = null;
  private muted = false;
  private unlocked = false;

  // Continuous engine synthesizer nodes (active only when Module 01 EMS is running & unmuted)
  private engOscMain: OscillatorNode | null = null;
  private engOscSub: OscillatorNode | null = null;
  private engFilter: BiquadFilterNode | null = null;
  private engGain: GainNode | null = null;
  private engRunning = false;

  // Periodic loop timers for cranking / ABS chatter
  private lastCrankTick = 0;
  private lastAbsTick = 0;
  private lastSkidTick = 0;

  constructor() {
    try {
      const saved = localStorage.getItem('autolab_3d_muted_v1');
      if (saved === '1') this.muted = true;
    } catch { /* ignore */ }
    if (typeof window !== 'undefined') {
      const unlockOnce = () => {
        this.unlocked = true;
        this.ensureContext();
        window.removeEventListener('pointerdown', unlockOnce);
        window.removeEventListener('keydown', unlockOnce);
      };
      window.addEventListener('pointerdown', unlockOnce, { passive: true });
      window.addEventListener('keydown', unlockOnce, { passive: true });
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setMuted(m: boolean): void {
    this.muted = m;
    try { localStorage.setItem('autolab_3d_muted_v1', m ? '1' : '0'); } catch { /* ignore */ }
    if (m) {
      this.stopEngineLoop();
    }
  }

  public toggleMute(): boolean {
    this.setMuted(!this.muted);
    if (!this.muted) this.playUiClick(true);
    return this.muted;
  }

  public vibrate(pattern: number | number[]): void {
    try {
      if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
        navigator.vibrate(pattern);
      }
    } catch { /* ignore */ }
  }

  private ensureContext(): AudioContext | null {
    if (this.muted || !this.unlocked || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  /** Smoothly updates live 4-cylinder engine sound with RPM, throttle load & misfire rough idle */
  public updateEngineSound(active: boolean, rpm: number, throttlePct: number, misfiring: boolean): void {
    if (!active || this.muted || !this.unlocked || rpm < 80) {
      this.stopEngineLoop();
      return;
    }
    const ctx = this.ensureContext();
    if (!ctx) return;

    if (!this.engRunning) {
      const oscMain = ctx.createOscillator();
      const oscSub = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();

      oscMain.type = 'sawtooth';
      oscSub.type = 'triangle';
      filter.type = 'lowpass';
      filter.Q.value = 3.2;
      gain.gain.value = 0.001;

      oscMain.connect(filter);
      oscSub.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);

      oscMain.start();
      oscSub.start();

      this.engOscMain = oscMain;
      this.engOscSub = oscSub;
      this.engFilter = filter;
      this.engGain = gain;
      this.engRunning = true;
    }

    const now = ctx.currentTime;
    // Inline-4 firing frequency = (RPM / 60) * 2 Hz
    const firingHz = Math.max(20, (rpm / 60) * 2);
    const sputter = misfiring ? (Math.sin(now * 28) > 0.35 ? 0.84 : 1.0) : 1.0;
    const throttleBoost = 1 + (throttlePct / 100) * 0.85;

    this.engOscMain!.frequency.setTargetAtTime(firingHz * 1.5 * sputter, now, 0.05);
    this.engOscSub!.frequency.setTargetAtTime(firingHz * 0.75, now, 0.05);
    this.engFilter!.frequency.setTargetAtTime(140 + (rpm / 6200) * 860 * throttleBoost, now, 0.06);

    // Keep volume tasteful & comfortable (never harsh or loud!)
    const vol = (0.022 + (rpm / 6200) * 0.036) * (misfiring ? 0.85 + 0.3 * Math.abs(Math.sin(now * 16)) : 1);
    this.engGain!.gain.setTargetAtTime(vol, now, 0.06);
  }

  public stopEngineLoop(): void {
    if (!this.engRunning) return;
    try {
      this.engOscMain?.stop();
      this.engOscSub?.stop();
      this.engOscMain?.disconnect();
      this.engOscSub?.disconnect();
      this.engFilter?.disconnect();
      this.engGain?.disconnect();
    } catch { /* ignore */ }
    this.engOscMain = null;
    this.engOscSub = null;
    this.engFilter = null;
    this.engGain = null;
    this.engRunning = false;
  }

  /** Crisp starter solenoid magnetic clack */
  public playSolenoidClack(): void {
    const ctx = this.ensureContext();
    this.vibrate(18);
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(220, now);
    osc.frequency.exponentialRampToValueAtTime(58, now + 0.055);
    g.gain.setValueAtTime(0.14, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
    osc.connect(g);
    g.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.065);
  }

  /** Rhythmic starter motor cranking pulse ("wuh-wuh-wuh") — slows down when battery voltage sags! */
  public tickCranking(voltage: number): void {
    const nowMs = performance.now();
    const interval = voltage < 9.5 ? 290 : 195;
    if (nowMs - this.lastCrankTick < interval) return;
    this.lastCrankTick = nowMs;

    const ctx = this.ensureContext();
    this.vibrate(12);
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const flt = ctx.createBiquadFilter();
    const g = ctx.createGain();
    osc.type = 'sawtooth';
    const baseHz = voltage < 9.5 ? 62 : 92;
    osc.frequency.setValueAtTime(baseHz, now);
    osc.frequency.linearRampToValueAtTime(baseHz * 1.38, now + 0.08);
    osc.frequency.linearRampToValueAtTime(baseHz * 0.85, now + 0.16);
    flt.type = 'bandpass';
    flt.frequency.value = 340;
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.085, now + 0.03);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.17);
    osc.connect(flt);
    flt.connect(g);
    g.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.18);
  }

  /** Authentic 9Hz ABS electro-hydraulic solenoid chatter ("BRRR-BRRR!") */
  public tickAbsChatter(): void {
    const nowMs = performance.now();
    if (nowMs - this.lastAbsTick < 105) return;
    this.lastAbsTick = nowMs;
    const ctx = this.ensureContext();
    this.vibrate(10);
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(165, now);
    osc.frequency.exponentialRampToValueAtTime(75, now + 0.055);
    g.gain.setValueAtTime(0.075, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
    osc.connect(g);
    g.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.065);
  }

  /** Tire lockup / skid screech burst when a wheel is locked on ice or asphalt */
  public tickTireScreech(): void {
    const nowMs = performance.now();
    if (nowMs - this.lastSkidTick < 220) return;
    this.lastSkidTick = nowMs;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(1380, now);
    osc.frequency.linearRampToValueAtTime(1180, now + 0.18);
    g.gain.setValueAtTime(0.024, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.19);
    osc.connect(g);
    g.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.2);
  }

  /** Satisfying pneumatic impact-wrench ratchet ("zzzt-zzzt-CLANK!") for replacing 3D parts */
  public playImpactWrench(upgraded = false): void {
    const ctx = this.ensureContext();
    this.vibrate(upgraded ? [18, 25, 18, 35] : [22, 35, 22, 35, 30]);
    if (!ctx) return;
    const now = ctx.currentTime;
    const pulses = upgraded ? [0, 0.09, 0.18] : [0, 0.13, 0.26, 0.39];
    pulses.forEach((offset, idx) => {
      const t0 = now + offset;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sawtooth';
      const f = upgraded ? 440 + idx * 55 : 310 + idx * 35;
      osc.frequency.setValueAtTime(f, t0);
      osc.frequency.exponentialRampToValueAtTime(f * 0.45, t0 + 0.065);
      g.gain.setValueAtTime(0.09, t0);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.07);
      osc.connect(g);
      g.connect(ctx.destination);
      osc.start(t0);
      osc.stop(t0 + 0.075);
    });

    // Final crisp metallic torque-lock "CLANK!"
    const tEnd = now + (upgraded ? 0.3 : 0.52);
    const lock = ctx.createOscillator();
    const lg = ctx.createGain();
    lock.type = 'triangle';
    lock.frequency.setValueAtTime(920, tEnd);
    lock.frequency.exponentialRampToValueAtTime(280, tEnd + 0.09);
    lg.gain.setValueAtTime(0.14, tEnd);
    lg.gain.exponentialRampToValueAtTime(0.001, tEnd + 0.1);
    lock.connect(lg);
    lg.connect(ctx.destination);
    lock.start(tEnd);
    lock.stop(tEnd + 0.11);
  }

  /** OBD-II diagnostic scanner radar beep sweep */
  public playObdScan(): void {
    const ctx = this.ensureContext();
    this.vibrate([15, 30, 15]);
    if (!ctx) return;
    const now = ctx.currentTime;
    [0, 0.11, 0.22].forEach((d, i) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(880 + i * 240, now + d);
      g.gain.setValueAtTime(0.07, now + d);
      g.gain.exponentialRampToValueAtTime(0.001, now + d + 0.08);
      osc.connect(g);
      g.connect(ctx.destination);
      osc.start(now + d);
      osc.stop(now + d + 0.09);
    });
  }

  /** CAN arbitration collision data chirp */
  public playCanPing(): void {
    const ctx = this.ensureContext();
    this.vibrate(14);
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(1120, now);
    osc.frequency.exponentialRampToValueAtTime(1760, now + 0.12);
    g.gain.setValueAtTime(0.07, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    osc.connect(g);
    g.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.15);
  }

  /** Wrong-part / penalty buzz */
  public playWrongBuzz(): void {
    const ctx = this.ensureContext();
    this.vibrate([40, 30, 40]);
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(175, now);
    osc.frequency.linearRampToValueAtTime(135, now + 0.22);
    g.gain.setValueAtTime(0.09, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
    osc.connect(g);
    g.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.25);
  }

  /** Cash register + major chord triumph fanfare on work-order victory! */
  public playVictoryCash(): void {
    const ctx = this.ensureContext();
    this.vibrate([20, 40, 20, 40, 60]);
    if (!ctx) return;
    const now = ctx.currentTime;
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((hz, i) => {
      const t = now + i * 0.085;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(hz, t);
      g.gain.setValueAtTime(0.11, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.36);
      osc.connect(g);
      g.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.38);
    });
  }

  public playUiClick(positive = true): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(positive ? 680 : 420, now);
    g.gain.setValueAtTime(0.045, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.045);
    osc.connect(g);
    g.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.05);
  }
}

export const autoSound = new AutoSoundEngineImpl();
