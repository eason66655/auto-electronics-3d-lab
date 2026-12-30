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

function collectChannelWindow(
  src: ScopeSample[],
  tStart: number
): {
  min1: number; max1: number; sum1: number; sq1: number; cnt1: number; vals1: { t: number; v: number }[];
  min2: number; max2: number; sum2: number; sq2: number; cnt2: number; vals2: { t: number; v: number }[];
} {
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
  return { min1, max1, sum1, sq1, cnt1, vals1, min2, max2, sum2, sq2, cnt2, vals2 };
}

function extractRisingCrossings(arr: { t: number; v: number }[], lo: number, hi: number): number[] {
  if (arr.length < 8 || hi - lo < 0.012) return [];
  const mid = 0.5 * (lo + hi);
  const hyst = Math.min(0.05 * (hi - lo), 0.05);
  const out: number[] = [];
  let armed = arr[0].v < mid - hyst;
  for (let i = 1; i < arr.length; i++) {
    const a = arr[i - 1];
    const b = arr[i];
    if (a.v <= mid - hyst) armed = true;
    if (armed && a.v < mid && b.v >= mid) {
      const frac = (mid - a.v) / Math.max(1e-9, b.v - a.v);
      out.push(a.t + frac * (b.t - a.t));
      armed = false;
    }
  }
  return out;
}

function calcFreqFromCrossings(cross: number[]): number | null {
  if (cross.length < 2) return null;
  const span = cross[cross.length - 1] - cross[0];
  return span > 0.0005 ? (cross.length - 1) / span : null;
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
  const primary = collectChannelWindow(src, tEnd - windowSec);
  let c1 = extractRisingCrossings(primary.vals1, primary.min1, primary.max1);
  let c2 = extractRisingCrossings(primary.vals2, primary.min2, primary.max2);
  let ch1Freq = calcFreqFromCrossings(c1);
  let ch2Freq = calcFreqFromCrossings(c2);

  // V3.2 fix: if screen window holds < 2 edges (common for 1Hz–2Hz waves like Exp 19 at 50–100ms/div),
  // automatically look back across the rolling acquisition buffer (up to 3.0s) so f/T/Δφ never blank out to "--"!
  let statsWin = primary;
  if ((primary.cnt1 > 0 && ch1Freq === null) || (primary.cnt2 > 0 && ch2Freq === null)) {
    const extSpan = Math.max(windowSec * 3.0, 3.0);
    const ext = collectChannelWindow(src, tEnd - extSpan);
    const extC1 = extractRisingCrossings(ext.vals1, ext.min1, ext.max1);
    const extC2 = extractRisingCrossings(ext.vals2, ext.min2, ext.max2);
    const extF1 = calcFreqFromCrossings(extC1);
    const extF2 = calcFreqFromCrossings(extC2);
    if (ch1Freq === null && extF1 !== null) {
      ch1Freq = extF1;
      c1 = extC1;
      statsWin = ext;
    }
    if (ch2Freq === null && extF2 !== null) {
      ch2Freq = extF2;
      c2 = extC2;
      statsWin = ext;
    }
  }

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

  const w1 = ch1Freq !== null && primary.max1 - primary.min1 < (statsWin.max1 - statsWin.min1) * 0.9 ? statsWin : primary;
  const w2 = ch2Freq !== null && primary.max2 - primary.min2 < (statsWin.max2 - statsWin.min2) * 0.9 ? statsWin : primary;

  return {
    ch1Vpp: w1.cnt1 > 0 ? w1.max1 - w1.min1 : null,
    ch1Avg: w1.cnt1 > 0 ? w1.sum1 / w1.cnt1 : null,
    ch1Rms: w1.cnt1 > 0 ? Math.sqrt(w1.sq1 / w1.cnt1) : null,
    ch1Freq,
    ch1PeriodMs: ch1Freq ? 1000 / ch1Freq : null,
    ch2Vpp: w2.cnt2 > 0 ? w2.max2 - w2.min2 : null,
    ch2Avg: w2.cnt2 > 0 ? w2.sum2 / w2.cnt2 : null,
    ch2Rms: w2.cnt2 > 0 ? Math.sqrt(w2.sq2 / w2.cnt2) : null,
    ch2Freq,
    ch2PeriodMs: ch2Freq ? 1000 / ch2Freq : null,
    phaseDiffDeg,
  };
}

/**
 * Upgraded V3.2 Bench Digital Storage Oscilloscope (2CH DSO):
 * - High-contrast recessed phosphor graticule with center crosshair sub-ticks
 * - Left-margin CH1/CH2 zero-level flags (1▸, 2▸), top trigger time arrow (▾), right trigger level flag (T◂)
 * - Stable multi-period rolling auto-measurement (f, T, Vpp, True RMS, Vavg, Δφ)
 * - Independent CH1 / CH2 channel enable switches
 * - Edge Trigger Level locking, interactive Cursors (Δt, 1/Δt, ΔV) & History Snapshots
 */
export class CircuitBenchOscilloscope {
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly width = 368;
  private readonly height = 186;
  private readonly samples: ScopeSample[] = [];
  private readonly maxSamples = 4000;

  private readonly history: ScopeHistorySnapshot[] = [];
  private nextHistId = 1;
  private viewingHistory: ScopeHistorySnapshot | null = null;
  private lastZeroY = 93;
  private ch1Enabled = true;
  private ch2Enabled = true;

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

  public setChannelEnabled(ch: 1 | 2, enabled: boolean): void {
    if (ch === 1) this.ch1Enabled = enabled;
    else this.ch2Enabled = enabled;
  }

  public isChannelEnabled(ch: 1 | 2): boolean {
    return ch === 1 ? this.ch1Enabled : this.ch2Enabled;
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
    const slice = this.samples.filter((s) => s.t >= tEnd - Math.max(winSec * 2.5, 2.8)).map((s) => ({ ...s }));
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

    // Deep calibrated DSO TFT dark background
    ctx.fillStyle = '#070C12';
    ctx.fillRect(0, 0, W, H);

    const divsX = 10;
    const divsY = 8;
    const stepX = W / divsX;
    const stepY = H / divsY;

    // Primary graticule lines
    ctx.strokeStyle = 'rgba(130, 155, 180, 0.14)';
    ctx.lineWidth = 1;
    for (let i = 1; i < divsX; i++) {
      ctx.beginPath(); ctx.moveTo(Math.round(i * stepX) + 0.5, 0); ctx.lineTo(Math.round(i * stepX) + 0.5, H); ctx.stroke();
    }
    for (let j = 1; j < divsY; j++) {
      ctx.beginPath(); ctx.moveTo(0, Math.round(j * stepY) + 0.5); ctx.lineTo(W, Math.round(j * stepY) + 0.5); ctx.stroke();
    }

    // Center crosshair precision sub-division ticks (5 ticks per division like Keysight/Rigol!)
    const midX = W * 0.5;
    const midY = H * 0.5;
    ctx.strokeStyle = 'rgba(148, 175, 200, 0.28)';
    for (let i = 0; i <= divsX * 5; i++) {
      const tx = (i / (divsX * 5)) * W;
      const len = i % 5 === 0 ? 4.5 : 2.2;
      ctx.beginPath(); ctx.moveTo(tx, midY - len); ctx.lineTo(tx, midY + len); ctx.stroke();
    }
    for (let j = 0; j <= divsY * 5; j++) {
      const ty = (j / (divsY * 5)) * H;
      const len = j % 5 === 0 ? 4.5 : 2.2;
      ctx.beginPath(); ctx.moveTo(midX - len, ty); ctx.lineTo(midX + len, ty); ctx.stroke();
    }

    // Auto-center baseline at 50% when bipolar negative values exist, else 62.5% (5th grid line!)
    let hasNeg = false;
    for (let i = Math.max(0, src.length - 180); i < src.length; i++) {
      const s = src[i];
      if ((s.ch1 !== null && s.ch1 < -0.2) || (s.ch2 !== null && s.ch2 < -0.2)) {
        hasNeg = true;
        break;
      }
    }
    const zeroY = hasNeg ? H * 0.5 : H * 0.625;
    this.lastZeroY = zeroY;

    ctx.strokeStyle = 'rgba(148, 163, 184, 0.32)';
    ctx.beginPath(); ctx.moveTo(0, zeroY); ctx.lineTo(W, zeroY); ctx.stroke();

    // Left-edge Zero-Ground Reference Flags (1▸ yellow, 2▸ cyan)
    const drawZeroFlag = (label: string, color: string, offsetDiv: number) => {
      const fy = Math.max(18, Math.min(H - 10, zeroY - offsetDiv * stepY));
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(1, fy - 6);
      ctx.lineTo(13, fy - 6);
      ctx.lineTo(18, fy);
      ctx.lineTo(13, fy + 6);
      ctx.lineTo(1, fy + 6);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#070C12';
      ctx.font = '700 9px monospace';
      ctx.textAlign = 'left';
      ctx.fillText(label, 4, fy + 3);
    };

    if (this.ch1Enabled && (cfg.ch1Probe || this.viewingHistory)) {
      drawZeroFlag('1', '#facc15', cfg.ch1OffsetDiv ?? 0);
    }
    if (this.ch2Enabled && (cfg.ch2Probe || this.viewingHistory)) {
      drawZeroFlag('2', '#22d3ee', cfg.ch2OffsetDiv ?? 0);
    }

    if (src.length < 2) {
      ctx.fillStyle = 'rgba(148, 163, 184, 0.65)';
      ctx.font = '11.5px monospace';
      ctx.textAlign = 'center';
      ctx.fillText('请接入 CH1 / CH2 探针并启动仿真', W * 0.5, H * 0.5);
      ctx.textAlign = 'left';
      return;
    }

    const tb = this.viewingHistory ? this.viewingHistory.timebaseMsPerDiv : cfg.timebaseMsPerDiv;
    const v1Div = this.viewingHistory ? this.viewingHistory.ch1VPerDiv : cfg.ch1VPerDiv;
    const v2Div = this.viewingHistory ? this.viewingHistory.ch2VPerDiv : cfg.ch2VPerDiv;
    const totalWindowSec = (tb * divsX) / 1000;
    const latestT = src[src.length - 1].t;
    let tStart = latestT - totalWindowSec;

    // Edge trigger stabilization
    let triggered = false;
    const trigPosNorm = 0.2;
    if (trigger?.enabled) {
      const chKey = trigger.source;
      const lvl = trigger.levelV;
      const rising = trigger.slope === 'rising';
      const maxAnchorT = latestT - totalWindowSec * (1 - trigPosNorm - 0.08);
      for (let i = src.length - 1; i >= 1; i--) {
        if (src[i].t > maxAnchorT) continue;
        if (src[i].t < latestT - totalWindowSec * 2.5) break;
        const a = src[i - 1][chKey];
        const b = src[i][chKey];
        if (a === null || b === null) continue;
        const match = rising ? a < lvl && b >= lvl : a > lvl && b <= lvl;
        if (match) {
          const denom = b - a;
          const frac = Math.abs(denom) > 1e-9 ? Math.max(0, Math.min(1, (lvl - a) / denom)) : 0;
          const tCross = src[i - 1].t + frac * (src[i].t - src[i - 1].t);
          tStart = tCross - totalWindowSec * trigPosNorm;
          triggered = true;
          break;
        }
      }
    }

    const hShiftSec = ((cfg.hOffsetDiv ?? 0) * tb) / 1000;
    tStart -= hShiftSec;
    const tEnd = tStart + totalWindowSec;

    // Top trigger horizontal position arrow ▾
    if (trigger?.enabled) {
      const trigX = Math.max(8, Math.min(W - 8, (trigPosNorm + (cfg.hOffsetDiv ?? 0) / divsX) * W));
      ctx.fillStyle = triggered ? '#fb923c' : '#94a3b8';
      ctx.beginPath();
      ctx.moveTo(trigX - 4.5, 14);
      ctx.lineTo(trigX + 4.5, 14);
      ctx.lineTo(trigX, 20);
      ctx.closePath();
      ctx.fill();
    }

    const drawChannel = (channel: 'ch1' | 'ch2', color: string, vPerDiv: number, vOffsetDiv: number) => {
      ctx.strokeStyle = color;
      ctx.lineWidth = 1.9;
      ctx.lineJoin = 'round';
      ctx.beginPath();
      let started = false;
      for (let i = 0; i < src.length; i++) {
        const s = src[i];
        if (s.t < tStart || s.t > tEnd) continue;
        const val = s[channel];
        if (val === null) { started = false; continue; }
        const px = ((s.t - tStart) / totalWindowSec) * W;
        const py = Math.max(15, Math.min(H - 3, zeroY - (val / Math.max(0.01, vPerDiv) + vOffsetDiv) * stepY));
        if (!started) { ctx.moveTo(px, py); started = true; }
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
    };

    if (this.ch1Enabled && (cfg.ch1Probe || this.viewingHistory)) {
      drawChannel('ch1', '#facc15', v1Div, cfg.ch1OffsetDiv ?? 0);
    }
    if (this.ch2Enabled && (cfg.ch2Probe || this.viewingHistory)) {
      drawChannel('ch2', '#22d3ee', v2Div, cfg.ch2OffsetDiv ?? 0);
    }

    // Trigger Level dashed hairline + right-edge pointer flag
    if (trigger?.enabled) {
      const trigVDiv = trigger.source === 'ch1' ? v1Div : v2Div;
      const trigOff = trigger.source === 'ch1' ? (cfg.ch1OffsetDiv ?? 0) : (cfg.ch2OffsetDiv ?? 0);
      const ty = Math.max(20, Math.min(H - 8, zeroY - (trigger.levelV / Math.max(0.01, trigVDiv) + trigOff) * stepY));
      ctx.save();
      ctx.strokeStyle = triggered ? 'rgba(251, 146, 60, 0.58)' : 'rgba(148, 163, 184, 0.42)';
      ctx.setLineDash([4, 3]);
      ctx.lineWidth = 1.05;
      ctx.beginPath(); ctx.moveTo(0, ty); ctx.lineTo(W - 18, ty); ctx.stroke();
      ctx.restore();
      ctx.fillStyle = triggered ? '#fb923c' : '#94a3b8';
      ctx.beginPath();
      ctx.moveTo(W - 1, ty - 6);
      ctx.lineTo(W - 13, ty - 6);
      ctx.lineTo(W - 18, ty);
      ctx.lineTo(W - 13, ty + 6);
      ctx.lineTo(W - 1, ty + 6);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#070C12';
      ctx.font = '700 8.5px monospace';
      ctx.fillText('T', W - 10, ty + 3);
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
      ctx.beginPath(); ctx.moveTo(x1, 14); ctx.lineTo(x1, H); ctx.moveTo(x2, 14); ctx.lineTo(x2, H); ctx.stroke();
      ctx.strokeStyle = 'rgba(52, 211, 153, 0.78)';
      ctx.beginPath(); ctx.moveTo(0, y1); ctx.lineTo(W, y1); ctx.moveTo(0, y2); ctx.lineTo(W, y2); ctx.stroke();
      ctx.restore();
      ctx.fillStyle = '#f472b6'; ctx.font = '700 9px monospace';
      ctx.fillText('T1', x1 + 3, H - 5); ctx.fillText('T2', x2 + 3, H - 5);
      ctx.fillStyle = '#34d399';
      ctx.fillText('V1', 22, Math.max(24, y1 - 3)); ctx.fillText('V2', 22, Math.max(24, y2 - 3));
    }

    // Top calibrated OSD status bar (recessed hardware header strip)
    ctx.fillStyle = 'rgba(11, 17, 24, 0.88)';
    ctx.fillRect(0, 0, W, 15);
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.16)';
    ctx.beginPath(); ctx.moveTo(0, 15.5); ctx.lineTo(W, 15.5); ctx.stroke();

    ctx.font = '600 9.5px monospace';
    ctx.fillStyle = '#93C5FD';
    ctx.fillText(`H:${tb}ms/div`, 6, 11);
    ctx.fillStyle = this.ch1Enabled ? '#facc15' : '#64748b';
    ctx.fillText(`CH1:${v1Div}V`, 88, 11);
    ctx.fillStyle = this.ch2Enabled ? '#22d3ee' : '#64748b';
    ctx.fillText(`CH2:${v2Div}V`, 164, 11);

    if (this.viewingHistory) {
      ctx.fillStyle = '#f472b6';
      ctx.fillText(`HIST #${this.viewingHistory.id}`, W - 56, 11);
    } else if (trigger?.enabled) {
      ctx.fillStyle = triggered ? '#58BE92' : '#E5A54B';
      const trigStr = `${triggered ? 'TRIG' : 'AUTO'} ${trigger.source.toUpperCase()}${trigger.slope === 'rising' ? '↑' : '↓'}${trigger.levelV.toFixed(1)}V`;
      ctx.textAlign = 'right';
      ctx.fillText(trigStr, W - 6, 11);
      ctx.textAlign = 'left';
    }
    void this.lastZeroY;
  }
}
