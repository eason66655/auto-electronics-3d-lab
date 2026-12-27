import type { ChassisTelemetry } from './chassisTypes';

/**
 * Live 4-Channel Automotive Chassis Oscilloscope (ABS / ESC / EPS):
 * - CH1 (Amber)  : Front-Left WSS Hall Square-Wave Signal (0..5V — flatlines immediately on sensor open!)
 * - CH2 (Emerald): Front-Left Brake Caliper Hydraulic Pressure (0..14 MPa — textbook ABS Build/Hold/Dump sawtooth!)
 * - CH3 (Cyan)   : ESC Actual Yaw Rate vs Target Yaw Rate (-40..+40 deg/s)
 * - CH4 (Rose)   : EPS Dual Complementary Torque Sensor T1 (solid) & T2 (soft violet) showing T1 + T2 = 5.0V!
 */
export class ChassisOscilloscope {
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly maxPts = 180;

  private readonly ch1Wss: number[] = [];
  private readonly ch2Mpa: number[] = [];
  private readonly ch2FrMpa: number[] = [];
  private readonly ch3Yaw: number[] = [];
  private readonly ch3Ref: number[] = [];
  private readonly ch4T1: number[] = [];
  private readonly ch4T2: number[] = [];

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d')!;
  }

  public clear(): void {
    this.ch1Wss.length = 0;
    this.ch2Mpa.length = 0;
    this.ch2FrMpa.length = 0;
    this.ch3Yaw.length = 0;
    this.ch3Ref.length = 0;
    this.ch4T1.length = 0;
    this.ch4T2.length = 0;
  }

  public pushAndDraw(t: ChassisTelemetry): void {
    this.ch1Wss.push(t.wheels[0].wssSignalV);
    this.ch2Mpa.push(t.wheels[0].pressureMpa);
    this.ch2FrMpa.push(t.wheels[1].pressureMpa);
    this.ch3Yaw.push(t.yawRateDegS);
    this.ch3Ref.push(t.targetYawDegS);
    this.ch4T1.push(t.epsT1Voltage);
    this.ch4T2.push(t.epsT2Voltage);
    if (this.ch1Wss.length > this.maxPts) {
      this.ch1Wss.shift();
      this.ch2Mpa.shift();
      this.ch2FrMpa.shift();
      this.ch3Yaw.shift();
      this.ch3Ref.shift();
      this.ch4T1.shift();
      this.ch4T2.shift();
    }
    this.draw();
  }

  private draw(): void {
    const ctx = this.ctx;
    const w = this.canvas.width;
    const h = this.canvas.height;

    ctx.fillStyle = '#070b13';
    ctx.fillRect(0, 0, w, h);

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
    this.drawTrace(this.ch1Wss, '#fbbf24', 0, rowH, -0.5, 5.5, false);
    this.drawTrace(this.ch2FrMpa, 'rgba(56,189,248,0.82)', rowH, rowH, -0.5, 13.5, true);
    this.drawTrace(this.ch2Mpa, '#34d399', rowH, rowH, -0.5, 13.5, false);
    this.drawTrace(this.ch3Ref, 'rgba(148,163,184,0.55)', rowH * 2, rowH, -42, 42, true);
    this.drawTrace(this.ch3Yaw, '#38bdf8', rowH * 2, rowH, -42, 42, false);
    this.drawTrace(this.ch4T2, 'rgba(167,139,250,0.72)', rowH * 3, rowH, 0, 5.2, true);
    this.drawTrace(this.ch4T1, '#fb7185', rowH * 3, rowH, 0, 5.2, false);
  }

  private drawTrace(
    arr: number[],
    color: string,
    yTop: number,
    rowH: number,
    vMin: number,
    vMax: number,
    dashed: boolean
  ): void {
    if (arr.length < 2) return;
    const ctx = this.ctx;
    const w = this.canvas.width;
    const pad = 4;

    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = dashed ? 1.2 : 1.75;
    if (dashed) ctx.setLineDash([4, 3]);
    ctx.beginPath();
    for (let i = 0; i < arr.length; i++) {
      const x = (i / (this.maxPts - 1)) * w;
      const norm = Math.max(0, Math.min(1, (arr[i] - vMin) / (vMax - vMin)));
      const y = yTop + rowH - pad - norm * (rowH - pad * 2);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
    ctx.restore();
  }
}
