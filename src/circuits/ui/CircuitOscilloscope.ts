import type { OscilloscopeConfig, ScopeSample } from '../types';

/**
 * Real Dual-Channel Virtual Bench Oscilloscope (CH1 Yellow, CH2 Cyan).
 * Renders true time-series waveforms directly sampled from CircuitSolver transient steps,
 * with interactive Timebase (ms/div), CH1/CH2 Voltage Gain (V/div), and live Vpp / Vavg / Freq stats.
 */
export class CircuitBenchOscilloscope {
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly width = 340;
  private readonly height = 160;
  private readonly samples: ScopeSample[] = [];
  private readonly maxSamples = 2800;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Failed to init CircuitBenchOscilloscope 2D context');
    this.ctx = ctx;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = this.width * dpr;
    this.canvas.height = this.height * dpr;
    this.ctx.scale(dpr, dpr);
  }

  public clear(): void {
    this.samples.length = 0;
  }

  public pushSample(sample: ScopeSample): void {
    this.samples.push(sample);
    if (this.samples.length > this.maxSamples) {
      this.samples.splice(0, this.samples.length - this.maxSamples);
    }
  }

  public getStats(windowSec: number): {
    ch1Vpp: number | null;
    ch1Avg: number | null;
    ch2Vpp: number | null;
    ch2Avg: number | null;
    ch1Freq: number | null;
  } {
    if (this.samples.length < 4) {
      return { ch1Vpp: null, ch1Avg: null, ch2Vpp: null, ch2Avg: null, ch1Freq: null };
    }
    const tEnd = this.samples[this.samples.length - 1].t;
    const tStart = tEnd - windowSec;

    let min1 = Infinity, max1 = -Infinity, sum1 = 0, cnt1 = 0;
    let min2 = Infinity, max2 = -Infinity, sum2 = 0, cnt2 = 0;
    const vals1: { t: number; v: number }[] = [];

    for (let i = this.samples.length - 1; i >= 0; i--) {
      const s = this.samples[i];
      if (s.t < tStart) break;
      if (s.ch1 !== null) {
        min1 = Math.min(min1, s.ch1);
        max1 = Math.max(max1, s.ch1);
        sum1 += s.ch1;
        cnt1++;
        vals1.push({ t: s.t, v: s.ch1 });
      }
      if (s.ch2 !== null) {
        min2 = Math.min(min2, s.ch2);
        max2 = Math.max(max2, s.ch2);
        sum2 += s.ch2;
        cnt2++;
      }
    }

    // Estimate CH1 rising-edge frequency around midpoint
    let ch1Freq: number | null = null;
    if (cnt1 > 10 && max1 - min1 > 0.3) {
      const mid = 0.5 * (min1 + max1);
      const crossings: number[] = [];
      for (let i = vals1.length - 1; i >= 1; i--) {
        if (vals1[i].v < mid && vals1[i - 1].v >= mid) {
          crossings.push(vals1[i - 1].t);
        }
      }
      if (crossings.length >= 2) {
        const span = crossings[crossings.length - 1] - crossings[0];
        if (span > 0.001) {
          ch1Freq = (crossings.length - 1) / span;
        }
      }
    }

    return {
      ch1Vpp: cnt1 > 0 ? max1 - min1 : null,
      ch1Avg: cnt1 > 0 ? sum1 / cnt1 : null,
      ch2Vpp: cnt2 > 0 ? max2 - min2 : null,
      ch2Avg: cnt2 > 0 ? sum2 / cnt2 : null,
      ch1Freq,
    };
  }

  public render(cfg: OscilloscopeConfig): void {
    const ctx = this.ctx;
    const W = this.width;
    const H = this.height;

    // Classic dark phosphor screen
    ctx.fillStyle = '#060c14';
    ctx.fillRect(0, 0, W, H);

    // 10 horizontal × 8 vertical oscilloscope graticule divisions
    const divsX = 10;
    const divsY = 8;
    const stepX = W / divsX;
    const stepY = H / divsY;

    ctx.strokeStyle = 'rgba(56, 189, 248, 0.12)';
    ctx.lineWidth = 1;
    for (let i = 1; i < divsX; i++) {
      ctx.beginPath();
      ctx.moveTo(i * stepX, 0);
      ctx.lineTo(i * stepX, H);
      ctx.stroke();
    }
    for (let j = 1; j < divsY; j++) {
      ctx.beginPath();
      ctx.moveTo(0, j * stepY);
      ctx.lineTo(W, j * stepY);
      ctx.stroke();
    }

    // Zero-volt center baseline
    const zeroY = H * 0.62;
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.34)';
    ctx.beginPath();
    ctx.moveTo(0, zeroY);
    ctx.lineTo(W, zeroY);
    ctx.stroke();

    if (this.samples.length < 2) {
      ctx.fillStyle = 'rgba(148, 163, 184, 0.55)';
      ctx.font = '11px monospace';
      ctx.fillText('请挂载 CH1 / CH2 探针并运行仿真', 62, H / 2);
      return;
    }

    const totalWindowSec = (cfg.timebaseMsPerDiv * divsX) / 1000;
    const tEnd = this.samples[this.samples.length - 1].t;
    const tStart = tEnd - totalWindowSec;

    const drawChannel = (channel: 'ch1' | 'ch2', color: string, vPerDiv: number) => {
      ctx.strokeStyle = color;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      let started = false;

      for (let i = 0; i < this.samples.length; i++) {
        const s = this.samples[i];
        if (s.t < tStart) continue;
        const val = s[channel];
        if (val === null) {
          started = false;
          continue;
        }
        const px = ((s.t - tStart) / totalWindowSec) * W;
        const py = zeroY - (val / Math.max(0.1, vPerDiv)) * stepY;
        const clampedY = Math.max(2, Math.min(H - 2, py));
        if (!started) {
          ctx.moveTo(px, clampedY);
          started = true;
        } else {
          ctx.lineTo(px, clampedY);
        }
      }
      ctx.stroke();
    };

    if (cfg.ch1Probe) drawChannel('ch1', '#facc15', cfg.ch1VPerDiv);
    if (cfg.ch2Probe) drawChannel('ch2', '#22d3ee', cfg.ch2VPerDiv);

    // Subtle scale indicator overlay
    ctx.fillStyle = 'rgba(226, 232, 240, 0.72)';
    ctx.font = '10px monospace';
    ctx.fillText(`TB: ${cfg.timebaseMsPerDiv}ms/div`, 6, 13);
    ctx.fillStyle = '#facc15';
    ctx.fillText(`CH1: ${cfg.ch1VPerDiv}V/div`, 112, 13);
    ctx.fillStyle = '#22d3ee';
    ctx.fillText(`CH2: ${cfg.ch2VPerDiv}V/div`, 212, 13);
  }
}
