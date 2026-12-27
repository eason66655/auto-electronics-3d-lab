import type { PowerTelemetry } from './powerTypes';

/**
 * Live 4-Channel Automotive Charging & Cranking Oscilloscope:
 * - CH1 (Amber)  : Alternator Stator Phase-U AC Waveform
 * - CH2 (Emerald): Rectified B+ DC Bus & Diode Ripple Waveform (immediately exposes open rectifier diode!)
 * - CH3 (Cyan)   : IC Voltage Regulator DF Field Excitation PWM Square Wave
 * - CH4 (Rose)   : Battery Terminal Voltage (captures live 12.6V -> 10.3V cranking sag -> 14.2V recovery!)
 */
export class PowerOscilloscope {
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly maxPts = 180;

  private readonly ch1: number[] = [];
  private readonly ch2: number[] = [];
  private readonly ch3: number[] = [];
  private readonly ch4: number[] = [];

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d')!;
  }

  public clear(): void {
    this.ch1.length = 0;
    this.ch2.length = 0;
    this.ch3.length = 0;
    this.ch4.length = 0;
  }

  public pushAndDraw(t: PowerTelemetry): void {
    this.ch1.push(t.phaseUVoltage);
    this.ch2.push(t.bPlusInstV);
    this.ch3.push(t.dfPwmLevel);
    this.ch4.push(t.batteryTerminalV);
    if (this.ch1.length > this.maxPts) {
      this.ch1.shift();
      this.ch2.shift();
      this.ch3.shift();
      this.ch4.shift();
    }
    this.draw();
  }

  private draw(): void {
    const ctx = this.ctx;
    const w = this.canvas.width;
    const h = this.canvas.height;

    ctx.fillStyle = '#070b13';
    ctx.fillRect(0, 0, w, h);

    // Precision engineering graticule
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.11)';
    ctx.lineWidth = 1;
    for (let x = 0; x <= w; x += w / 10) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
    }
    for (let y = 0; y <= h; y += h / 4) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }

    const rowH = h / 4;
    // CH1: Stator U-Phase AC (-18V..+18V)
    this.drawTrace(this.ch1, '#fbbf24', 0, rowH, -18, 18);
    // CH2: Rectified B+ Ripple (zoomed 10V..17.5V so open-diode ripple jumps off the screen!)
    this.drawTrace(this.ch2, '#34d399', rowH, rowH, 10.5, 17.5);
    // CH3: Regulator DF Field PWM (0V..16V)
    this.drawTrace(this.ch3, '#38bdf8', rowH * 2, rowH, -1, 16);
    // CH4: Battery Bus Voltage (8V..17.5V — captures cranking sag!)
    this.drawTrace(this.ch4, '#fb7185', rowH * 3, rowH, 8.0, 17.5);
  }

  private drawTrace(
    arr: number[],
    color: string,
    yTop: number,
    rowH: number,
    vMin: number,
    vMax: number
  ): void {
    if (arr.length < 2) return;
    const ctx = this.ctx;
    const w = this.canvas.width;
    const pad = 4;

    ctx.strokeStyle = color;
    ctx.lineWidth = 1.75;
    ctx.beginPath();
    for (let i = 0; i < arr.length; i++) {
      const x = (i / (this.maxPts - 1)) * w;
      const norm = Math.max(0, Math.min(1, (arr[i] - vMin) / (vMax - vMin)));
      const y = yTop + rowH - pad - norm * (rowH - pad * 2);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
}
