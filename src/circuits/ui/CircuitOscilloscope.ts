import type { OscilloscopeConfig, ScopeSample } from '../types';

export interface ScopeAutoStats {
  ch1Vpp: number | null;
  ch1Avg: number | null;
  ch1Rms: number | null;
  ch1Freq: number | null;
  ch1PeriodMs: number | null;
  ch2Vpp: number | null;
  ch2Avg: number | null;
  ch2Rms: number | null;
  ch2Freq: number | null;
  ch2PeriodMs: number | null;
  /** Phase difference CH2 relative to CH1 in degrees (-180..+180], null if unavailable */
  phaseDiffDeg: number | null;
}

export interface ScopeCursorConfig {
  enabled: boolean;
  /** Normalized 0..1 horizontal positions on screen */
  t1Norm: number;
  t2Norm: number;
  /** Normalized 0..1 vertical positions from top */
  v1Norm: number;
  v2Norm: number;
}

export interface ScopeTriggerConfig {
  enabled: boolean;
  source: 'ch1' | 'ch2';
  levelV: number;
  slope: 'rising' | 'falling';
}

export interface ScopeHistorySnapshot {
  id: number;
  capturedAtLabel: string;
  samples: ScopeSample[];
  stats: ScopeAutoStats;
  timebaseMsPerDiv: number;
  ch1VPerDiv: number;
  ch2VPerDiv: number;
}

export function computeScopeAutoStats(src: ScopeSample[], windowSec: number): ScopeAutoStats {
  if (src.length < 4) {
    return {
      ch1Vpp: null, ch1Avg: null, ch1Rms: null, ch1Freq: null, ch1PeriodMs: null,
      ch2Vpp: null, ch2Avg: null, ch2Rms: null, ch2Freq: null, ch2PeriodMs: null,
      phaseDiffDeg: null,
    };
  }
  const tEnd = src[src.length - 1].t;
  const tStart = tEnd - windowSec;

  let min1 = Infinity, max1 = -Infinity, sum1 = 0, sq1 = 0, cnt1 = 0;
  let min2 = Infinity, max2 = -Infinity, sum2 = 0, sq2 = 0, cnt2 = 0;
  const vals1: { t: number; v: number }[] = [];
  const vals2: { t: number; v: number }[] = [];

  for (let i = src.length - 1; i >= 0; i--) {
    const s = src[i];
    if (s.t < tStart) break;
    if (s.ch1 !== null) {
      min1 = Math.min(min1, s.ch1);
      max1 = Math.max(max1, s.ch1);
      sum1 += s.ch1;
      sq1 += s.ch1 * s.ch1;
      cnt1++;
      vals1.push({ t: s.t, v: s.ch1 });
    }
    if (s.ch2 !== null) {
      min2 = Math.min(min2, s.ch2);
      max2 = Math.max(max2, s.ch2);
      sum2 += s.ch2;
      sq2 += s.ch2 * s.ch2;
      cnt2++;
      vals2.push({ t: s.t, v: s.ch2 });
    }
  }
  vals1.reverse();
  vals2.reverse();

  const extractCrossings = (arr: { t: number; v: number }[], lo: number, hi: number): number[] => {
    if (arr.length < 8 || hi - lo < 0.012) return [];
    const mid = 0.5 * (lo + hi);
    const out: number[] = [];
    for (let i = 1; i < arr.length; i++) {
      const a = arr[i - 1], b = arr[i];
      if (a.v < mid && b.v >= mid) {
        const frac = (mid - a.v) / Math.max(1e-9, b.v - a.v);
        out.push(a.t + frac * (b.t - a.t));
      }
    }
    return out;
  };

  const c1 = extractCrossings(vals1, min1, max1);
  const c2 = extractCrossings(vals2, min2, max2);

  const calcFreq = (cross: number[]): number | null => {
    if (cross.length < 2) return null;
    const span = cross[cross.length - 1] - cross[0];
    return span > 0.0005 ? (cross.length - 1) / span : null;
  };

  const ch1Freq = calcFreq(c1);
  const ch2Freq = calcFreq(c2);

  // Dual-channel phase difference Δφ = ((t_c1 - t_c2) / T) * 360° wrapped to (-180, 180]
  let phaseDiffDeg: number | null = null;
  const refFreq = ch1Freq ?? ch2Freq;
  if (refFreq && c1.length >= 1 && c2.length >= 1) {
    const period = 1 / refFreq;
    const t1Ref = c1[c1.length - 1];
    let bestDt = Infinity;
    for (const t2 of c2) {
      const d = t1Ref - t2; // positive means CH2 leads CH1
      if (Math.abs(d) < Math.abs(bestDt)) bestDt = d;
    }
    if (Math.abs(bestDt) <= period) {
      let deg = (bestDt / period) * 360;
      while (deg > 180) deg -= 360;
      while (deg <= -180) deg += 360;
      phaseDiffDeg = deg;
    }
  }

  return {
    ch1Vpp: cnt1 > 0 ? max1 - min1 : null,
    ch1Avg: cnt1 > 0 ? sum1 / cnt1 : null,
    ch1Rms: cnt1 > 0 ? Math.sqrt(sq1 / cnt1) : null,
    ch1Freq,
    ch1PeriodMs: ch1Freq ? 1000 / ch1Freq : null,
    ch2Vpp: cnt2 > 0 ? max2 - min2 : null,
    ch2Avg: cnt2 > 0 ? sum2 / cnt2 : null,
    ch2Rms: cnt2 > 0 ? Math.sqrt(sq2 / cnt2) : null,
    ch2Freq,
    ch2PeriodMs: ch2Freq ? 1000 / ch2Freq : null,
    phaseDiffDeg,
  };
}

/**
 * Upgraded V3.0 Dual-Channel Bench Digital Storage Oscilloscope (2CH DSO):
 * - True time-series sampling from CircuitSolver
 * - Auto-measurement: Frequency, Period, Vpp, True RMS, Vavg, and Dual-Channel Phase Difference (Δφ°)
 * - Edge Trigger Level locking (Rising/Falling on CH1/CH2)
 * - Interactive Time & Voltage Cursors (Δt, 1/Δt, ΔV)
 * - Waveform Pause / Freeze & Snapshot History Gallery
 */
export class CircuitBenchOscilloscope {
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly width = 340;
  private readonly height = 164;
  private readonly samples: ScopeSample[] = [];
  private readonly maxSamples = 3200;

  private readonly history: ScopeHistorySnapshot[] = [];
  private nextHistId = 1;
  private viewingHistory: ScopeHistorySnapshot | null = null;
  private lastZeroY = 92;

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
    this.viewingHistory = null;
  }

  public exportPngDataUrl(): string {
    return this.canvas.toDataURL('image/png');
  }

  public pushSample(sample: ScopeSample): void {
    this.samples.push(sample);
    if (this.samples.length > this.maxSamples) {
      this.samples.splice(0, this.samples.length - this.maxSamples);
    }
  }

  public captureHistory(cfg: OscilloscopeConfig): ScopeHistorySnapshot | null {
    if (this.samples.length < 4) return null;
    const winSec = (cfg.timebaseMsPerDiv * 10) / 1000;
    const tEnd = this.samples[this.samples.length - 1].t;
    const slice = this.samples.filter((s) => s.t >= tEnd - winSec * 1.4).map((s) => ({ ...s }));
    const stats = this.computeStatsFromSamples(slice, winSec);
    const now = new Date();
    const label = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}:${String(now.getSeconds()).padStart(2, '0')}`;
    const snap: ScopeHistorySnapshot = {
      id: this.nextHistId++,
      capturedAtLabel: label,
      samples: slice,
      stats,
      timebaseMsPerDiv: cfg.timebaseMsPerDiv,
      ch1VPerDiv: cfg.ch1VPerDiv,
      ch2VPerDiv: cfg.ch2VPerDiv,
    };
    this.history.unshift(snap);
    if (this.history.length > 6) this.history.pop();
    return snap;
  }

  public getHistory(): ScopeHistorySnapshot[] {
    return this.history;
  }

  public viewHistorySnapshot(id: number | null): void {
    if (id === null) {
      this.viewingHistory = null;
      return;
    }
    this.viewingHistory = this.history.find((h) => h.id === id) ?? null;
  }

  public getActiveHistoryId(): number | null {
    return this.viewingHistory?.id ?? null;
  }

  public getStats(windowSec: number): ScopeAutoStats {
    const src = this.viewingHistory ? this.viewingHistory.samples : this.samples;
    return this.computeStatsFromSamples(src, windowSec);
  }

  private computeStatsFromSamples(src: ScopeSample[], windowSec: number): ScopeAutoStats {
    return computeScopeAutoStats(src, windowSec);
  }

  public getCursorReadout(
    cfg: OscilloscopeConfig,
    cursor: ScopeCursorConfig
  ): { dtMs: number; invDtHz: number; dvCh1: number; dvCh2: number } {
    const totalMs = cfg.timebaseMsPerDiv * 10;
    const dtMs = Math.abs(cursor.t2Norm - cursor.t1Norm) * totalMs;
    const invDtHz = dtMs > 0.01 ? 1000 / dtMs : 0;
    const divsY = 8;
    const dDiv = Math.abs(cursor.v2Norm - cursor.v1Norm) * divsY;
    return {
      dtMs,
      invDtHz,
      dvCh1: dDiv * cfg.ch1VPerDiv,
      dvCh2: dDiv * cfg.ch2VPerDiv,
    };
  }

  public render(
    cfg: OscilloscopeConfig,
    trigger?: ScopeTriggerConfig,
    cursor?: ScopeCursorConfig
  ): void {
    const ctx = this.ctx;
    const W = this.width;
    const H = this.height;
    const src = this.viewingHistory ? this.viewingHistory.samples : this.samples;

    ctx.fillStyle = '#060c14';
    ctx.fillRect(0, 0, W, H);

    const divsX = 10;
    const divsY = 8;
    const stepX = W / divsX;
    const stepY = H / divsY;

    ctx.strokeStyle = 'rgba(56, 189, 248, 0.12)';
    ctx.lineWidth = 1;
    for (let i = 1; i < divsX; i++) {
      ctx.beginPath(); ctx.moveTo(i * stepX, 0); ctx.lineTo(i * stepX, H); ctx.stroke();
    }
    for (let j = 1; j < divsY; j++) {
      ctx.beginPath(); ctx.moveTo(0, j * stepY); ctx.lineTo(W, j * stepY); ctx.stroke();
    }

    // Auto-center baseline at 50% when bipolar negative values exist, else 62%
    let hasNeg = false;
    for (let i = Math.max(0, src.length - 180); i < src.length; i++) {
      const s = src[i];
      if ((s.ch1 !== null && s.ch1 < -0.2) || (s.ch2 !== null && s.ch2 < -0.2)) {
        hasNeg = true;
        break;
      }
    }
    const zeroY = hasNeg ? H * 0.5 : H * 0.62;
    this.lastZeroY = zeroY;

    ctx.strokeStyle = 'rgba(148, 163, 184, 0.34)';
    ctx.beginPath(); ctx.moveTo(0, zeroY); ctx.lineTo(W, zeroY); ctx.stroke();

    if (src.length < 2) {
      ctx.fillStyle = 'rgba(148, 163, 184, 0.55)';
      ctx.font = '11px monospace';
      ctx.fillText('请挂载 CH1 / CH2 探针并运行仿真', 62, H / 2);
      return;
    }

    const tb = this.viewingHistory ? this.viewingHistory.timebaseMsPerDiv : cfg.timebaseMsPerDiv;
    const v1Div = this.viewingHistory ? this.viewingHistory.ch1VPerDiv : cfg.ch1VPerDiv;
    const v2Div = this.viewingHistory ? this.viewingHistory.ch2VPerDiv : cfg.ch2VPerDiv;
    const totalWindowSec = (tb * divsX) / 1000;
    const latestT = src[src.length - 1].t;
    let tStart = latestT - totalWindowSec;

    // Edge trigger stabilization!
    let triggered = false;
    if (trigger?.enabled) {
      const chKey = trigger.source;
      const lvl = trigger.levelV;
      const rising = trigger.slope === 'rising';
      // Search backward for a crossing that still leaves >= 70% window forward
      const maxAnchorT = latestT - totalWindowSec * 0.72;
      for (let i = src.length - 1; i >= 1; i--) {
        if (src[i].t > maxAnchorT) continue;
        if (src[i].t < latestT - totalWindowSec * 2.2) break;
        const a = src[i - 1][chKey];
        const b = src[i][chKey];
        if (a === null || b === null) continue;
        const match = rising ? a < lvl && b >= lvl : a > lvl && b <= lvl;
        if (match) {
          const denom = b - a;
          const frac = Math.abs(denom) > 1e-9 ? Math.max(0, Math.min(1, (lvl - a) / denom)) : 0;
          const tCross = src[i - 1].t + frac * (src[i].t - src[i - 1].t);
          // Place trigger event at 2nd horizontal division (20% from left)
          tStart = tCross - totalWindowSec * 0.2;
          triggered = true;
          break;
        }
      }
    }

    const hShiftSec = ((cfg.hOffsetDiv ?? 0) * tb) / 1000;
    tStart -= hShiftSec;
    const tEnd = tStart + totalWindowSec;
    const drawChannel = (channel: 'ch1' | 'ch2', color: string, vPerDiv: number, vOffsetDiv: number) => {
      ctx.strokeStyle = color;
      ctx.lineWidth = 1.85;
      ctx.beginPath();
      let started = false;
      for (let i = 0; i < src.length; i++) {
        const s = src[i];
        if (s.t < tStart || s.t > tEnd) continue;
        const val = s[channel];
        if (val === null) { started = false; continue; }
        const px = ((s.t - tStart) / totalWindowSec) * W;
        const py = Math.max(2, Math.min(H - 2, zeroY - (val / Math.max(0.01, vPerDiv) + vOffsetDiv) * stepY));
        if (!started) { ctx.moveTo(px, py); started = true; }
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
    };

    if (cfg.ch1Probe || this.viewingHistory) drawChannel('ch1', '#facc15', v1Div, cfg.ch1OffsetDiv ?? 0);
    if (cfg.ch2Probe || this.viewingHistory) drawChannel('ch2', '#22d3ee', v2Div, cfg.ch2OffsetDiv ?? 0);

    // Trigger Level dashed hairline + marker
    if (trigger?.enabled) {
      const trigVDiv = trigger.source === 'ch1' ? v1Div : v2Div;
      const ty = Math.max(6, Math.min(H - 6, zeroY - (trigger.levelV / Math.max(0.01, trigVDiv)) * stepY));
      ctx.save();
      ctx.strokeStyle = triggered ? 'rgba(249, 115, 22, 0.72)' : 'rgba(148, 163, 184, 0.45)';
      ctx.setLineDash([4, 3]);
      ctx.lineWidth = 1.1;
      ctx.beginPath(); ctx.moveTo(0, ty); ctx.lineTo(W, ty); ctx.stroke();
      ctx.restore();
      ctx.fillStyle = triggered ? '#fb923c' : '#94a3b8';
      ctx.font = 'bold 9px monospace';
      ctx.fillText(`T${trigger.slope === 'rising' ? '↑' : '↓'}${trigger.levelV.toFixed(1)}V`, W - 54, ty - 3);
    }

    // Interactive Time & Voltage Cursors overlay
    if (cursor?.enabled) {
      const x1 = cursor.t1Norm * W;
      const x2 = cursor.t2Norm * W;
      const y1 = cursor.v1Norm * H;
      const y2 = cursor.v2Norm * H;
      ctx.save();
      ctx.setLineDash([3, 3]);
      ctx.lineWidth = 1.15;
      ctx.strokeStyle = 'rgba(244, 114, 182, 0.85)';
      ctx.beginPath(); ctx.moveTo(x1, 0); ctx.lineTo(x1, H); ctx.moveTo(x2, 0); ctx.lineTo(x2, H); ctx.stroke();
      ctx.strokeStyle = 'rgba(52, 211, 153, 0.78)';
      ctx.beginPath(); ctx.moveTo(0, y1); ctx.lineTo(W, y1); ctx.moveTo(0, y2); ctx.lineTo(W, y2); ctx.stroke();
      ctx.restore();
      ctx.fillStyle = '#f472b6'; ctx.font = 'bold 9px monospace';
      ctx.fillText('T1', x1 + 2, H - 5); ctx.fillText('T2', x2 + 2, H - 5);
      ctx.fillStyle = '#34d399';
      ctx.fillText('V1', 4, Math.max(22, y1 - 2)); ctx.fillText('V2', 4, Math.max(22, y2 - 2));
    }

    // Header scale strip
    ctx.fillStyle = 'rgba(226, 232, 240, 0.76)';
    ctx.font = '10px monospace';
    ctx.fillText(`TB:${tb}ms`, 5, 12);
    ctx.fillStyle = '#facc15';
    ctx.fillText(`CH1:${v1Div}V`, 76, 12);
    ctx.fillStyle = '#22d3ee';
    ctx.fillText(`CH2:${v2Div}V`, 152, 12);
    if (this.viewingHistory) {
      ctx.fillStyle = '#f472b6';
      ctx.fillText(`HIST #${this.viewingHistory.id}`, W - 56, 12);
    } else if (trigger?.enabled) {
      ctx.fillStyle = triggered ? '#34d399' : '#fbbf24';
      ctx.fillText(triggered ? 'TRIG\'D' : 'AUTO', W - 46, 12);
    }
    void this.lastZeroY;
  }
}
