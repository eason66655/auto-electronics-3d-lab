import type { CanTelemetry } from './canTypes';

/**
 * High-Speed Differential CAN Bus Oscilloscope:
 * - Upper calibrated band: Superimposed mirror-image CAN-H (Yellow 2.5↔3.5V) & CAN-L (Green 2.5↔1.5V)
 *   with dashed 2.5V Recessive baseline and automatic 0–13V scaling on +12V short faults!
 * - Lower band: Differential Voltage V_diff = CAN-H − CAN-L (Cyan 0↔2.0V) showing clean logic bits
 *   or damped ringing distortion when a 120Ω terminator is missing!
 */
export class CanOscilloscope {
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly maxPts = 180;

  private readonly chH: number[] = [];
  private readonly chL: number[] = [];
  private readonly chDiff: number[] = [];

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d')!;
  }

  public clear(): void {
    this.chH.length = 0;
    this.chL.length = 0;
    this.chDiff.length = 0;
  }

  public pushAndDraw(t: CanTelemetry): void {
    this.chH.push(t.canHInstV);
    this.chL.push(t.canLInstV);
    this.chDiff.push(t.vDiffInstV);
    if (this.chH.length > this.maxPts) {
      this.chH.shift();
      this.chL.shift();
      this.chDiff.shift();
    }
    this.draw();
  }

  private draw(): void {
    const ctx = this.ctx;
    const w = this.canvas.width;
    const h = this.canvas.height;

    ctx.fillStyle = '#070b13';
    ctx.fillRect(0, 0, w, h);

    // Graticule
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.11)';
    ctx.lineWidth = 1;
    for (let x = 0; x <= w; x += w / 10) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
    }
    const splitY = Math.round(h * 0.64);
    for (const y of [0, splitY * 0.5, splitY, h]) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }

    // Auto-scale top band if CAN-L shorted to +12V battery!
    const peakV = Math.max(...this.chH, ...this.chL, 4.5);
    const vMax = peakV > 5.5 ? 13.0 : 5.0;
    const vMin = 0.0;

    // 2.5V Recessive baseline dashed marker
    const y25 = splitY - 6 - ((2.5 - vMin) / (vMax - vMin)) * (splitY - 12);
    ctx.save();
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.45)';
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(0, y25);
    ctx.lineTo(w, y25);
    ctx.stroke();
    ctx.fillStyle = 'rgba(148, 163, 184, 0.75)';
    ctx.font = '10px monospace';
    ctx.fillText('2.5V', 4, Math.max(11, y25 - 3));
    ctx.restore();

    // CAN-H (Yellow) & CAN-L (Emerald) mirror-image traces
    this.drawTrace(this.chH, '#facc15', 0, splitY, vMin, vMax);
    this.drawTrace(this.chL, '#34d399', 0, splitY, vMin, vMax);

    // Bottom Band: Differential V_diff = CAN-H - CAN-L (-1V..+3V or -10..+3V on 12V short)
    const dMin = Math.min(-0.6, ...this.chDiff);
    const dMax = Math.max(2.8, ...this.chDiff);
    this.drawTrace(this.chDiff, '#38bdf8', splitY, h - splitY, dMin, dMax);
  }

  private drawTrace(
    arr: number[],
    color: string,
    yTop: number,
    bandH: number,
    vMin: number,
    vMax: number
  ): void {
    if (arr.length < 2) return;
    const ctx = this.ctx;
    const w = this.canvas.width;
    const pad = 6;
    const span = Math.max(0.1, vMax - vMin);

    ctx.strokeStyle = color;
    ctx.lineWidth = 1.85;
    ctx.beginPath();
    for (let i = 0; i < arr.length; i++) {
      const x = (i / (this.maxPts - 1)) * w;
      const norm = Math.max(0, Math.min(1, (arr[i] - vMin) / span));
      const y = yTop + bandH - pad - norm * (bandH - pad * 2);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
}
