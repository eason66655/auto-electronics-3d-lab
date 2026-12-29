import type { EngineTelemetry } from '../types/lab';

/**
 * 4-Channel Real-Time Automotive ECU Diagnostic Oscilloscope
 * Plots live waveforms directly synchronized to the 3D engine's crank angle:
 *   CH1 (Cyan):   CKP 60-2 Tooth Reluctor Waveform (with real 2-tooth missing gap!)
 *   CH2 (Green):  CMP Hall-Effect Uneven Phase Square Wave (0.5x crank speed)
 *   CH3 (Amber):  Cylinder 1 Fuel Injector Low-Side PWM + 60V Inductive Flyback Spike
 *   CH4 (Violet): Cylinder 1 Ignition Coil Primary IGT Trigger + HV Discharge Ring
 */
export class ECUOscilloscope {
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly width: number;
  private readonly height: number;
  private visible = true;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Failed to get 2D context for ECU oscilloscope');
    }
    this.ctx = ctx;

    // Crisp HiDPI scaling
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.width = 320;
    this.height = 128;
    this.canvas.width = this.width * dpr;
    this.canvas.height = this.height * dpr;
    this.ctx.scale(dpr, dpr);
  }

  public setVisible(visible: boolean): void {
    this.visible = visible;
  }

  public draw(telemetry: EngineTelemetry): void {
    if (!this.visible) return;
    const ctx = this.ctx;
    const W = this.width;
    const H = this.height;

    // Oscilloscope dark phosphor screen background
    ctx.fillStyle = '#070c14';
    ctx.fillRect(0, 0, W, H);

    // Subtle graticule grid
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.1)';
    ctx.lineWidth = 1;
    for (let x = 0; x <= W; x += 32) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, H);
      ctx.stroke();
    }
    for (let y = 0; y <= H; y += 32) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(W, y);
      ctx.stroke();
    }

    // Window spans 720 degrees (one complete 4-stroke cycle), scrolled so current crankAngle is near right edge
    const angleSpan = 720;
    const headAngle = telemetry.crankAngleDeg;

    const plotTrace = (
      color: string,
      yCenter: number,
      amp: number,
      sampleFn: (deg720: number) => number
    ) => {
      ctx.strokeStyle = color;
      ctx.lineWidth = 1.45;
      ctx.beginPath();
      const steps = W;
      for (let px = 0; px <= steps; px++) {
        // Rightmost pixel (px = W - 28) is current instant
        const degOffset = ((px - (W - 28)) / W) * angleSpan;
        const deg = ((headAngle + degOffset) % 720 + 720) % 720;
        const v = sampleFn(deg);
        const y = yCenter - v * amp;
        if (px === 0) ctx.moveTo(px, y);
        else ctx.lineTo(px, y);
      }
      ctx.stroke();
    };

    const ckpAlive = telemetry.ckpSignalAlive !== false;
    // CH1: CKP 60-2 Reluctor Wave (58 sine pulses + 2 missing teeth flatline; flatlines completely when CKP open!)
    plotTrace('#38bdf8', 20, 10, (deg720) => {
      if (!ckpAlive) return 0;
      const deg360 = deg720 % 360;
      const toothIdx = deg360 / 6; // 0..60
      if (toothIdx >= 58) return 0; // Missing 2-tooth TDC reference gap!
      return Math.sin((toothIdx % 1) * Math.PI * 2);
    });

    // CH2: CMP Hall-Effect Phase Square Wave (repeats once per 720° crank = 360° cam)
    plotTrace('#34d399', 50, 9, (deg720) => {
      if (!ckpAlive) return -0.7;
      const high = (deg720 >= 20 && deg720 <= 175) || (deg720 >= 410 && deg720 <= 475);
      return high ? 1 : -0.7;
    });

    // CH3: Fuel Injector Low-Side PWM (flatlines on CKP stall or Injector #3 open circuit!)
    plotTrace('#f59e0b', 84, 10, (deg720) => {
      if (!ckpAlive || telemetry.injCyl3Dead) return 0.25;
      const pulseWidthDeg = 28 + (telemetry.injectorPulseMs / 12) * 55;
      const start = 28;
      const end = start + pulseWidthDeg;
      if (deg720 >= start && deg720 < end) return -0.85; // Grounded (injecting)
      if (deg720 >= end && deg720 < end + 7) return 1.35; // Inductive flyback voltage spike!
      return 0.25; // 12V battery standby
    });

    // CH4: Cylinder 1 Ignition Coil Primary IGT Trigger (flatlines immediately on CKP stall or Coil #1 open!)
    plotTrace('#a855f7', 112, 9, (deg720) => {
      if (!ckpAlive || telemetry.ignCyl1Dead) return -0.65;
      const ignFire = 360 - telemetry.sparkAdvanceDeg;
      const dwellStart = ignFire - 26;
      if (deg720 >= dwellStart && deg720 < ignFire) return 0.95; // Primary charging dwell
      if (deg720 >= ignFire && deg720 < ignFire + 14) {
        const decay = 1 - (deg720 - ignFire) / 14;
        return Math.sin((deg720 - ignFire) * 2.2) * decay * 1.15; // Spark burn oscillation
      }
      return -0.65;
    });

    // Vertical live cursor line marking "NOW"
    const cursorX = W - 28;
    ctx.strokeStyle = 'rgba(226, 232, 240, 0.45)';
    ctx.setLineDash([3, 3]);
    ctx.beginPath();
    ctx.moveTo(cursorX, 0);
    ctx.lineTo(cursorX, H);
    ctx.stroke();
    ctx.setLineDash([]);
  }
}
