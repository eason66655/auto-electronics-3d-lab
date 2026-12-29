import { COMPONENT_CATALOG } from '../catalog/componentCatalog';
import { buildNetlist, endpointKey } from '../solver/NetlistBuilder';
import type {
  BenchPSUState,
  CircuitDocument,
  PlacedComponent,
  SignalGenState,
  SimulationSnapshot,
} from '../types';

export type AnalysisViewMode =
  | 'normal'
  | 'dc_path'
  | 'ac_small_signal'
  | 'current_flow'
  | 'node_voltage'
  | 'power_heat';

export interface AnalysisModeMeta {
  id: AnalysisViewMode;
  label: string;
  short: string;
  desc: string;
}

export const ANALYSIS_MODES: AnalysisModeMeta[] = [
  { id: 'normal', label: '正常电路模式', short: '正常', desc: '标准 3D 实物渲染与实时动态仿真' },
  { id: 'dc_path', label: '直流通路模式', short: '直流通路', desc: '电容视作开路、电感视作导线、交流源置零，聚焦静态工作点 Q' },
  { id: 'ac_small_signal', label: '交流小信号通路', short: '交流通路', desc: '直流电压源交流短路对地、直流电流源开路、电容按复阻抗 1/jωC、三极管按混合π微变模型求解' },
  { id: 'current_flow', label: '电流方向模式', short: '电流方向', desc: '强化支路电流矢量化流动与大小对比' },
  { id: 'node_voltage', label: '节点电压模式', short: '节点电压', desc: '全网节点电位色阶热图，点击任意节点查看 KCL 计算过程' },
  { id: 'power_heat', label: '功率与发热模式', short: '功率发热', desc: '按实时耗散功率 P=UI 对 3D 元件热力着色并排行高亮过热件' },
];

export interface Complex {
  re: number;
  im: number;
}

export interface ACNodeResult {
  nodeId: number;
  mag: number;
  phaseDeg: number;
  re: number;
  im: number;
}

export interface ACComponentRole {
  compId: string;
  label: string;
  roleTag: string;
  detail: string;
  /** 'short_gnd' | 'open' | 'active_model' | 'reactive' | 'excitation' | 'normal' */
  visualKind: 'short_gnd' | 'open' | 'active_model' | 'reactive' | 'excitation' | 'normal';
}

export interface ACSmallSignalReport {
  freqHz: number;
  converged: boolean;
  sourceLabel: string;
  sourceAmpV: number;
  nodes: Map<number, ACNodeResult>;
  roles: Map<string, ACComponentRole>;
  bjtModels: {
    compId: string;
    label: string;
    region: '放大区 (线性有效)' | '截止区 (增益=0)' | '饱和区 (模型失效!)';
    icMa: number;
    vceV: number;
    gmMs: number;
    rPiOhm: number;
  }[];
  summaryGain?: {
    inLabel: string;
    outLabel: string;
    gainMag: number;
    gainDb: number;
    phaseDiffDeg: number;
  };
  assumptionsNote: string;
}

export interface OpAmpVirtualStatus {
  compId: string;
  label: string;
  isComparator: boolean;
  powered: boolean;
  vcc: number;
  gnd: number;
  vPlus: number;
  vMinus: number;
  vOut: number;
  hasNegFeedback: boolean;
  hasPosFeedback: boolean;
  saturation: 'none' | 'pos_rail' | 'neg_rail';
  virtualOpenValid: boolean;
  virtualShortValid: boolean;
  verdictBadge: string;
  explanation: string;
  forbiddenWarning?: string;
}

export interface NodeBranchDetail {
  compId: string;
  compLabel: string;
  compType: string;
  pinId: string;
  pinLabel: string;
  /** Current LEAVING node INTO component pin (A) */
  currentIntoPinA: number;
  otherPinInfo: string;
}

export interface NodeInspectionReport {
  nodeId: number;
  isGround: boolean;
  voltageV: number;
  dcVoltageV?: number;
  acMagV?: number;
  acPhaseDeg?: number;
  branches: NodeBranchDetail[];
  sumInMa: number;
  sumOutMa: number;
  kclResidualMa: number;
  calculationSteps: string[];
}

export interface PowerHeatEntry {
  compId: string;
  label: string;
  type: string;
  powerW: number;
  ratedW: number;
  ratio: number; // 0..2+
  status: 'cool' | 'warm' | 'hot' | 'overlimit';
}

// ============================================================================
// Complex Gaussian Elimination Solver (for true AC Small-Signal MNA at freq f)
// ============================================================================
function solveComplexLinear(
  Are: Float64Array,
  Aim: Float64Array,
  bre: Float64Array,
  bim: Float64Array,
  n: number
): { re: Float64Array; im: Float64Array } | null {
  if (n === 0) return { re: new Float64Array(0), im: new Float64Array(0) };
  const Mr = new Float64Array(Are);
  const Mi = new Float64Array(Aim);
  const rr = new Float64Array(bre);
  const ri = new Float64Array(bim);

  for (let k = 0; k < n; k++) {
    let pivotRow = k;
    let maxMag2 = Mr[k * n + k] ** 2 + Mi[k * n + k] ** 2;
    for (let i = k + 1; i < n; i++) {
      const m2 = Mr[i * n + k] ** 2 + Mi[i * n + k] ** 2;
      if (m2 > maxMag2) {
        maxMag2 = m2;
        pivotRow = i;
      }
    }
    if (maxMag2 < 1e-28 || !Number.isFinite(maxMag2)) return null;

    if (pivotRow !== k) {
      for (let j = k; j < n; j++) {
        let tmp = Mr[k * n + j]; Mr[k * n + j] = Mr[pivotRow * n + j]; Mr[pivotRow * n + j] = tmp;
        tmp = Mi[k * n + j]; Mi[k * n + j] = Mi[pivotRow * n + j]; Mi[pivotRow * n + j] = tmp;
      }
      let tb = rr[k]; rr[k] = rr[pivotRow]; rr[pivotRow] = tb;
      tb = ri[k]; ri[k] = ri[pivotRow]; ri[pivotRow] = tb;
    }

    const pr = Mr[k * n + k];
    const pi = Mi[k * n + k];
    const pDen = pr * pr + pi * pi;

    for (let i = k + 1; i < n; i++) {
      const ar = Mr[i * n + k];
      const ai = Mi[i * n + k];
      if (ar === 0 && ai === 0) continue;
      const fr = (ar * pr + ai * pi) / pDen;
      const fi = (ai * pr - ar * pi) / pDen;
      for (let j = k + 1; j < n; j++) {
        const kr = Mr[k * n + j];
        const ki = Mi[k * n + j];
        Mr[i * n + j] -= fr * kr - fi * ki;
        Mi[i * n + j] -= fr * ki + fi * kr;
      }
      rr[i] -= fr * rr[k] - fi * ri[k];
      ri[i] -= fr * ri[k] + fi * rr[k];
    }
  }

  const xr = new Float64Array(n);
  const xi = new Float64Array(n);
  for (let i = n - 1; i >= 0; i--) {
    let sr = rr[i];
    let si = ri[i];
    for (let j = i + 1; j < n; j++) {
      const a = Mr[i * n + j];
      const b = Mi[i * n + j];
      sr -= a * xr[j] - b * xi[j];
      si -= a * xi[j] + b * xr[j];
    }
    const dr = Mr[i * n + i];
    const di = Mi[i * n + i];
    const den = dr * dr + di * di;
    xr[i] = (sr * dr + si * di) / den;
    xi[i] = (si * dr - sr * di) / den;
    if (!Number.isFinite(xr[i]) || !Number.isFinite(xi[i])) return null;
  }
  return { re: xr, im: xi };
}

/**
 * True Complex AC Small-Signal Nodal Analysis linearized around the exact DC Q-Point!
 * Rules strictly enforced:
 *  - Independent DC voltage sources (dc_source, battery, bench_psu): shorted to AC GND (v_ac = 0, R_int only)
 *  - Independent DC current sources: opened (Y = 0)
 *  - Coupling / bypass / filter capacitors: exact complex admittance Y = j * 2 * pi * f * C
 *  - Inductors: exact complex admittance Y = 1 / (Rs + j * 2 * pi * f * L)
 *  - BJT (NPN/PNP): hybrid-pi small-signal equivalent around DC Q-point (gm = Ic/26mV, r_pi = beta/gm)
 */
export function solveACSmallSignal(
  doc: CircuitDocument,
  dcSnap: SimulationSnapshot,
  freqHz: number,
  psu: BenchPSUState,
  sigGen: SignalGenState
): ACSmallSignalReport {
  const safeFreq = Math.max(0.1, freqHz);
  const omega = 2 * Math.PI * safeFreq;
  const net = buildNetlist(doc);
  const n = Math.max(0, net.nodeCount - 1);

  const Are = new Float64Array(n * n);
  const Aim = new Float64Array(n * n);
  const bre = new Float64Array(n);
  const bim = new Float64Array(n);

  for (let i = 0; i < n; i++) Are[i * n + i] += 1e-11;

  const stampY = (a: number, b: number, gRe: number, gIm: number) => {
    if (a > 0) {
      Are[(a - 1) * n + (a - 1)] += gRe;
      Aim[(a - 1) * n + (a - 1)] += gIm;
    }
    if (b > 0) {
      Are[(b - 1) * n + (b - 1)] += gRe;
      Aim[(b - 1) * n + (b - 1)] += gIm;
    }
    if (a > 0 && b > 0) {
      Are[(a - 1) * n + (b - 1)] -= gRe;
      Aim[(a - 1) * n + (b - 1)] -= gIm;
      Are[(b - 1) * n + (a - 1)] -= gRe;
      Aim[(b - 1) * n + (a - 1)] -= gIm;
    }
  };

  const stampVccsRe = (outP: number, outN: number, ctrlP: number, ctrlN: number, gm: number) => {
    if (outP > 0 && ctrlP > 0) Are[(outP - 1) * n + (ctrlP - 1)] += gm;
    if (outP > 0 && ctrlN > 0) Are[(outP - 1) * n + (ctrlN - 1)] -= gm;
    if (outN > 0 && ctrlP > 0) Are[(outN - 1) * n + (ctrlP - 1)] -= gm;
    if (outN > 0 && ctrlN > 0) Are[(outN - 1) * n + (ctrlN - 1)] += gm;
  };

  const stampIRe = (from: number, to: number, iRe: number) => {
    if (from > 0) bre[from - 1] -= iRe;
    if (to > 0) bre[to - 1] += iRe;
  };

  const roles = new Map<string, ACComponentRole>();
  const bjtModels: ACSmallSignalReport['bjtModels'] = [];
  let sourceLabel = '无独立交流激励 (按单位 1V 测试)';
  let sourceAmpV = 1.0;
  let sourceNode = -1;

  for (const comp of doc.components) {
    const pins = net.compPinNodes.get(comp.id);
    if (!pins) continue;
    const p = comp.params;
    const dcRt = dcSnap.components.get(comp.id);

    switch (comp.type) {
      case 'ground':
        roles.set(comp.id, { compId: comp.id, label: comp.label, roleTag: 'AC 参考地 0V', detail: '交流小信号公共参考零电位', visualKind: 'short_gnd' });
        break;

      case 'dc_source':
      case 'battery':
      case 'bench_psu': {
        // Independent DC voltage sources -> AC SHORT CIRCUIT (V_ac = 0, only small internal resistance)!
        const rInt = comp.type === 'battery' ? Math.max(0.05, Number(p.internalResistance ?? 0.15)) : comp.type === 'bench_psu' && !psu.enabled ? 1e6 : 0.06;
        stampY(pins.pos, pins.neg, 1 / rInt, 0);
        roles.set(comp.id, {
          compId: comp.id,
          label: comp.label,
          roleTag: '交流短路接地 (V_ac=0)',
          detail: `独立直流电压源对变化量为零，交流通路中正负极等效短接（仅留内阻 ${rInt}Ω），+VCC 母线即交流地！`,
          visualKind: 'short_gnd',
        });
        break;
      }

      case 'ac_source':
      case 'sig_gen': {
        const pKey = comp.type === 'sig_gen' ? 'out' : 'pos';
        const nKey = comp.type === 'sig_gen' ? 'gnd' : 'neg';
        const rInt = comp.type === 'sig_gen' ? (sigGen.enabled ? 5 : 50) : 0.08;
        const amp = comp.type === 'sig_gen' ? (sigGen.enabled && sigGen.amplitude > 0 ? sigGen.amplitude : 1.0) : Number(p.amplitude ?? 5);
        sourceLabel = comp.label;
        sourceAmpV = amp;
        sourceNode = pins[pKey];
        const g = 1 / rInt;
        stampY(pins[pKey], pins[nKey], g, 0);
        stampIRe(pins[nKey], pins[pKey], g * amp);
        roles.set(comp.id, {
          compId: comp.id,
          label: comp.label,
          roleTag: `交流激励 ${amp < 0.5 ? Math.round(amp * 1000) + 'mV' : amp.toFixed(2) + 'V'}∠0°`,
          detail: `在选定分析频率 f = ${safeFreq.toFixed(2)} Hz 下作为小信号相量激励源。`,
          visualKind: 'excitation',
        });
        break;
      }

      case 'capacitor':
      case 'electrolytic_cap': {
        const n1 = comp.type === 'capacitor' ? pins['1'] : pins.pos;
        const n2 = comp.type === 'capacitor' ? pins['2'] : pins.neg;
        const cF = Math.max(1e-9, Number(p.capacitanceUf ?? 10) * 1e-6);
        const bSus = omega * cF;
        const xc = 1 / bSus;
        stampY(n1, n2, 1e-11, bSus);
        const xcFmt = xc >= 1000 ? `${(xc / 1000).toFixed(2)}kΩ` : `${xc.toFixed(1)}Ω`;
        const isBypassShort = xc < 80;
        roles.set(comp.id, {
          compId: comp.id,
          label: comp.label,
          roleTag: isBypassShort ? `耦合/旁路低阻 (Xc=${xcFmt})` : `容抗 Zc = −j${xcFmt}`,
          detail: isBypassShort
            ? `在 ${safeFreq.toFixed(1)}Hz 下容抗仅 ${xcFmt}，可近似视作交流短路通道（耦合/旁路导通）。`
            : `在 ${safeFreq.toFixed(1)}Hz 下呈显著容抗 Xc = 1/(2πfC) = ${xcFmt}，参与分压与相移。`,
          visualKind: 'reactive',
        });
        break;
      }

      case 'inductor': {
        const lH = Math.max(1e-6, Number(p.inductanceMh ?? 100) * 1e-3);
        const rs = Math.max(0.1, Number(p.seriesResistance ?? 2));
        const xl = omega * lH;
        const den = rs * rs + xl * xl;
        stampY(pins['1'], pins['2'], rs / den, -xl / den);
        roles.set(comp.id, {
          compId: comp.id,
          label: comp.label,
          roleTag: `感抗 XL=${xl.toFixed(1)}Ω`,
          detail: `在 ${safeFreq.toFixed(1)}Hz 下复阻抗 ZL = ${rs.toFixed(1)} + j${xl.toFixed(1)} Ω。`,
          visualKind: 'reactive',
        });
        break;
      }

      case 'resistor':
      case 'bulb':
      case 'buzzer': {
        const k1 = comp.type === 'buzzer' ? 'pos' : '1';
        const k2 = comp.type === 'buzzer' ? 'neg' : '2';
        const r = comp.hiddenFault === 'open' ? 1e9 : Math.max(0.1, Number(p.resistance ?? (comp.type === 'bulb' ? 24 : 330)));
        stampY(pins[k1], pins[k2], 1 / r, 0);
        roles.set(comp.id, { compId: comp.id, label: comp.label, roleTag: `纯阻 ${r >= 1000 ? (r / 1000).toFixed(1) + 'kΩ' : r + 'Ω'}`, detail: '直流与交流呈现相同纯阻值', visualKind: 'normal' });
        break;
      }

      case 'potentiometer': {
        const rTot = Math.max(10, Number(p.resistance ?? 10000));
        const alpha = Math.max(0.01, Math.min(0.99, Number(p.positionPct ?? 50) / 100));
        stampY(pins.a, pins.w, 1 / (rTot * alpha), 0);
        stampY(pins.w, pins.b, 1 / (rTot * (1 - alpha)), 0);
        break;
      }

      case 'switch':
      case 'pushbutton':
      case 'fuse': {
        const on =
          comp.type === 'switch'
            ? Boolean(p.closed)
            : comp.type === 'pushbutton'
              ? Boolean(p.pressed)
              : !Boolean(p.blown);
        stampY(pins['1'], pins['2'], on && comp.hiddenFault !== 'open' ? 1 / 0.05 : 1e-9, 0);
        break;
      }

      case 'npn':
      case 'pnp': {
        // Hybrid-pi Small-Signal Equivalent linearized around exact DC Q-point!
        const beta = Math.max(10, Number(p.beta ?? 120));
        const icQ = Math.abs(dcRt?.current ?? 0);
        const vceQ = Math.abs(dcRt?.voltageDrop ?? 0);
        const isCutoff = icQ < 1e-5;
        const isSat = !isCutoff && vceQ < 0.45;
        const vt = 0.026;
        if (isCutoff) {
          stampY(pins.b, pins.e, 1e-9, 0);
          stampY(pins.c, pins.e, 1e-9, 0);
          bjtModels.push({ compId: comp.id, label: comp.label, region: '截止区 (增益=0)', icMa: icQ * 1000, vceV: vceQ, gmMs: 0, rPiOhm: Infinity });
          roles.set(comp.id, { compId: comp.id, label: comp.label, roleTag: 'Q点截止 · 无小信号放大', detail: `直流 IcQ=${(icQ * 1000).toFixed(3)}mA，管子截止，交流跨导 gm=0。`, visualKind: 'open' });
        } else if (isSat) {
          stampY(pins.b, pins.e, 1 / 40, 0);
          stampY(pins.c, pins.e, 1 / 12, 0);
          bjtModels.push({ compId: comp.id, label: comp.label, region: '饱和区 (模型失效!)', icMa: icQ * 1000, vceV: vceQ, gmMs: 0, rPiOhm: 40 });
          roles.set(comp.id, { compId: comp.id, label: comp.label, roleTag: 'Q点饱和 · 线性放大失效', detail: `直流 VceQ=${vceQ.toFixed(2)}V 过低，三极管处于饱和低阻态，失去线性小信号放大能力！`, visualKind: 'active_model' });
        } else {
          // Active linear hybrid-pi: r_pi = beta*Vt/Ic + r_bb'(15Ω), gm = Ic/Vt
          const gm = icQ / vt;
          const rPi = beta / gm + 15;
          stampY(pins.b, pins.e, 1 / rPi, 0);
          stampVccsRe(pins.c, pins.e, pins.b, pins.e, gm);
          stampY(pins.c, pins.e, 1 / 80000, 0); // Large Early resistance r_o
          bjtModels.push({ compId: comp.id, label: comp.label, region: '放大区 (线性有效)', icMa: icQ * 1000, vceV: vceQ, gmMs: gm * 1000, rPiOhm: rPi });
          roles.set(comp.id, {
            compId: comp.id,
            label: comp.label,
            roleTag: `混合π: gm=${(gm * 1000).toFixed(1)}mS, rπ=${rPi.toFixed(0)}Ω`,
            detail: `由直流静态工作点 IcQ=${(icQ * 1000).toFixed(2)}mA 线性化得 rπ=βVt/Ic≈${rPi.toFixed(0)}Ω、跨导 gm=${(gm * 1000).toFixed(1)}mS。`,
            visualKind: 'active_model',
          });
        }
        break;
      }

      case 'lm358': {
        const vcc = dcRt?.pinVoltages.vcc ?? 0;
        const gnd = dcRt?.pinVoltages.gnd ?? 0;
        const vOut = dcRt?.pinVoltages.out ?? 0;
        const vSpan = vcc - gnd;
        const sat = vSpan < 1.5 || vOut >= vcc - 1.28 || vOut <= gnd + 0.16;
        stampY(pins.in_p, pins.in_n, 1e-7, 0);
        stampY(pins.out, pins.gnd, 1 / 35, 0);
        if (!sat) {
          stampVccsRe(pins.gnd, pins.out, pins.in_p, pins.in_n, 12000 / 35);
          roles.set(comp.id, { compId: comp.id, label: comp.label, roleTag: '线性小信号运放模型 (Aol=12k)', detail: '直流工作在线性区，交流闭环由负反馈电阻精确决定增益。', visualKind: 'active_model' });
        } else {
          roles.set(comp.id, { compId: comp.id, label: comp.label, roleTag: '直流饱和 · AC增益=0', detail: '直流输出已顶到电源轨饱和，无法传递交流小信号！', visualKind: 'open' });
        }
        break;
      }

      default:
        break;
    }
  }

  const sol = solveComplexLinear(Are, Aim, bre, bim, n);
  const nodes = new Map<number, ACNodeResult>();
  nodes.set(0, { nodeId: 0, mag: 0, phaseDeg: 0, re: 0, im: 0 });
  if (sol) {
    for (let i = 0; i < n; i++) {
      const re = sol.re[i];
      const im = sol.im[i];
      const mag = Math.hypot(re, im);
      const phaseDeg = (Math.atan2(im, re) * 180) / Math.PI;
      nodes.set(i + 1, { nodeId: i + 1, mag, phaseDeg, re, im });
    }
  }

  // Auto-summarize transfer gain if we have an excitation node and a recognizable output load (`rl`, `u1.out`, `rlp.2`, `rhp.1`)
  let summaryGain: ACSmallSignalReport['summaryGain'];
  if (sol && sourceNode > 0) {
    const inRes = nodes.get(sourceNode);
    const outCand =
      doc.components.find((c) => c.id === 'rl') ??
      doc.components.find((c) => c.id === 'u1') ??
      doc.components.find((c) => c.id === 'rlp');
    if (inRes && inRes.mag > 1e-6 && outCand) {
      const oPins = net.compPinNodes.get(outCand.id);
      const oNode = outCand.type === 'lm358' ? oPins?.out : outCand.id === 'rlp' ? oPins?.['2'] : oPins?.['1'];
      if (oNode !== undefined && oNode > 0) {
        const outRes = nodes.get(oNode);
        if (outRes) {
          const gainMag = outRes.mag / inRes.mag;
          const gainDb = 20 * Math.log10(Math.max(1e-6, gainMag));
          let ph = outRes.phaseDeg - inRes.phaseDeg;
          while (ph > 180) ph -= 360;
          while (ph < -180) ph += 360;
          summaryGain = {
            inLabel: sourceLabel,
            outLabel: outCand.label,
            gainMag,
            gainDb,
            phaseDiffDeg: ph,
          };
        }
      }
    }
  }

  return {
    freqHz: safeFreq,
    converged: Boolean(sol),
    sourceLabel,
    sourceAmpV,
    nodes,
    roles,
    bjtModels,
    summaryGain,
    assumptionsNote:
      '小信号等效法则：① 独立直流电压源对交流短路接地；② 独立直流电流源对交流开路；③ 电容按复导纳 jωC、电感按 1/(Rs+jωL) 精确求解；④ 晶体管在当前直流静态工作点 Q 处用混合 π 模型线性化（仅适用于未削波线性区）。',
  };
}

/**
 * Dynamic Op-Amp Virtual Short / Virtual Open Analyzer.
 * Explicitly detects feedback polarity and rail saturation, and FORBIDS applying
 * Virtual Short (V+ = V-) whenever the op-amp is saturated, open-loop, or under positive feedback!
 */
export function analyzeOpAmps(doc: CircuitDocument, snap: SimulationSnapshot): OpAmpVirtualStatus[] {
  const net = buildNetlist(doc);
  const out: OpAmpVirtualStatus[] = [];

  // Build passive-branch adjacency graph across electrical nodes to detect feedback paths out -> in_n / in_p
  const passiveAdj = new Map<number, Set<number>>();
  const addEdge = (a: number, b: number) => {
    if (a === b || a === undefined || b === undefined) return;
    if (!passiveAdj.has(a)) passiveAdj.set(a, new Set());
    if (!passiveAdj.has(b)) passiveAdj.set(b, new Set());
    passiveAdj.get(a)!.add(b);
    passiveAdj.get(b)!.add(a);
  };
  for (const c of doc.components) {
    const pins = net.compPinNodes.get(c.id);
    if (!pins) continue;
    if (c.type === 'resistor' || c.type === 'capacitor' || c.type === 'inductor' || c.type === 'switch') {
      if (c.type === 'switch' && !c.params.closed) continue;
      addEdge(pins['1'], pins['2']);
    } else if (c.type === 'electrolytic_cap') {
      addEdge(pins.pos, pins.neg);
    } else if (c.type === 'potentiometer') {
      addEdge(pins.a, pins.w);
      addEdge(pins.w, pins.b);
    }
  }

  const canReachWithoutGnd = (startNode: number, targetNode: number, forbiddenNode: number): boolean => {
    if (targetNode === 0) return false;
    if (startNode === targetNode) return true;
    const seen = new Set<number>([startNode, 0, forbiddenNode]);
    const queue = [startNode];
    while (queue.length > 0) {
      const u = queue.shift()!;
      for (const nxt of passiveAdj.get(u) ?? []) {
        if (nxt === targetNode) return true;
        if (!seen.has(nxt)) {
          seen.add(nxt);
          queue.push(nxt);
        }
      }
    }
    return false;
  };

  for (const comp of doc.components) {
    if (comp.type !== 'lm358' && comp.type !== 'comparator') continue;
    const rt = snap.components.get(comp.id);
    const pins = net.compPinNodes.get(comp.id);
    if (!rt || !pins) continue;

    const isComp = comp.type === 'comparator';
    const vcc = rt.pinVoltages.vcc ?? 0;
    const gnd = rt.pinVoltages.gnd ?? 0;
    const vPlus = rt.pinVoltages.in_p ?? 0;
    const vMinus = rt.pinVoltages.in_n ?? 0;
    const vOut = rt.pinVoltages.out ?? 0;
    const vSpan = vcc - gnd;
    const powered = vSpan >= 1.5;

    const vMax = isComp ? vcc - 0.15 : vcc - 1.15;
    const vMin = isComp ? gnd + 0.08 : gnd + 0.05;
    const satPos = powered && vOut >= vMax - 0.14;
    const satNeg = powered && vOut <= vMin + 0.14;
    const saturation: 'none' | 'pos_rail' | 'neg_rail' = satPos ? 'pos_rail' : satNeg ? 'neg_rail' : 'none';

    const hasNegFeedback = !isComp && canReachWithoutGnd(pins.out, pins.in_n, pins.vcc);
    const hasPosFeedback = canReachWithoutGnd(pins.out, pins.in_p, pins.vcc);

    const diffMv = Math.abs(vPlus - vMinus) * 1000;
    const virtualOpenValid = powered;
    const virtualShortValid =
      powered && !isComp && hasNegFeedback && !hasPosFeedback && saturation === 'none' && diffMv < 35;

    let verdictBadge = '';
    let explanation = '';
    let forbiddenWarning: string | undefined;

    if (!powered) {
      verdictBadge = '未供电 · 均不成立';
      explanation = `当前 VCC−GND = ${vSpan.toFixed(2)}V (<1.5V)，芯片未启动。`;
      forbiddenWarning = '禁止套用虚短/虚断：芯片尚未建立正常工作电源轨！';
    } else if (isComp) {
      verdictBadge = hasPosFeedback ? '滞回比较器 (正反馈) · 禁止虚短!' : '开环电压比较器 · 禁止虚短!';
      explanation = `虚断仍近似成立（输入阻抗极高，I+≈I−≈0）；但 ${comp.label} 工作在非线性饱和判决区，V+ = ${vPlus.toFixed(2)}V 与 V− = ${vMinus.toFixed(2)}V 相差 ${diffMv.toFixed(0)}mV。`;
      forbiddenWarning = '🚫 严禁套用虚短 (V+ = V−)：电压比较器无深度负反馈，输出直接饱和翻转至高/低电源轨！';
    } else if (hasPosFeedback && !hasNegFeedback) {
      verdictBadge = '正反馈非线性态 · 禁止虚短!';
      explanation = `检测到 OUT → IN+ 正反馈回路，电路处于滞回/锁存非线性态（V+=${vPlus.toFixed(2)}V, V−=${vMinus.toFixed(2)}V）。`;
      forbiddenWarning = '🚫 严禁套用虚短 (V+ = V−)：仅在深度负反馈且输出未饱和时才满足虚短！';
    } else if (!hasNegFeedback) {
      verdictBadge = '开环无负反馈 · 禁止虚短!';
      explanation = `未检测到 OUT → IN− 负反馈通路，微伏级输入差压即导致输出直接冲顶/触底。`;
      forbiddenWarning = '🚫 严禁套用虚短 (V+ = V−)：缺少从 OUT 回到 IN− 的负反馈支路！';
    } else if (saturation !== 'none') {
      verdictBadge = saturation === 'pos_rail' ? '正电源轨饱和 · 虚短失效!' : '负电源轨饱和 · 虚短失效!';
      explanation = `虽接有负反馈，但输出已顶死在 ${vOut.toFixed(2)}V 电源轨限幅区（范围 [${vMin.toFixed(1)}V, ${vMax.toFixed(1)}V]），运放已无余量拉平两输入端（|V+−V−|=${diffMv.toFixed(1)}mV）！`;
      forbiddenWarning = '🚫 禁止继续套用虚短公式（如 Vout=Av·Vin）：运放已进入饱和削顶区，请减小输入幅值或降低 Rf/R1 增益！';
    } else {
      verdictBadge = '✅ 虚短 & 虚断均成立（线性负反馈区）';
      explanation = `满足两大前提：① 存在 OUT→IN− 深度负反馈；② 输出 ${vOut.toFixed(2)}V 位于线性区 [${vMin.toFixed(1)}V, ${vMax.toFixed(1)}V] 内未饱和。实测 V+ = ${vPlus.toFixed(3)}V ≈ V− = ${vMinus.toFixed(3)}V（仅差 ${diffMv.toFixed(2)}mV），且输入电流 I+≈I−≈0，可直接应用虚短/虚断列节点方程！`;
    }

    out.push({
      compId: comp.id,
      label: comp.label,
      isComparator: isComp,
      powered,
      vcc,
      gnd,
      vPlus,
      vMinus,
      vOut,
      hasNegFeedback,
      hasPosFeedback,
      saturation,
      virtualOpenValid,
      virtualShortValid,
      verdictBadge,
      explanation,
      forbiddenWarning,
    });
  }

  return out;
}

/**
 * Inspects ANY electrical node: returns exact node voltage, every attached branch current,
 * live KCL equation check (ΣI_in = ΣI_out), and human-readable calculation steps!
 */
export function inspectElectricalNode(
  nodeId: number,
  doc: CircuitDocument,
  snap: SimulationSnapshot,
  dcSnap?: SimulationSnapshot | null,
  acReport?: ACSmallSignalReport | null
): NodeInspectionReport {
  const net = buildNetlist(doc);
  const vNode = snap.nodeVoltages.get(nodeId) ?? 0;
  const branches: NodeBranchDetail[] = [];

  for (const comp of doc.components) {
    const pins = net.compPinNodes.get(comp.id);
    const rt = snap.components.get(comp.id);
    const def = COMPONENT_CATALOG[comp.type];
    if (!pins || !rt || !def) continue;

    for (const pDef of def.pins) {
      if (pins[pDef.id] !== nodeId) continue;
      const iInto = rt.pinCurrents[pDef.id] ?? 0;
      let otherPinInfo = '';
      if (comp.type === 'resistor') {
        const other = pDef.id === '1' ? '2' : '1';
        const vOther = rt.pinVoltages[other] ?? 0;
        const r = Number(comp.params.resistance ?? 330);
        otherPinInfo = `另一端=${vOther.toFixed(2)}V, R=${r >= 1000 ? (r / 1000).toFixed(1) + 'kΩ' : r + 'Ω'} → I=(${vNode.toFixed(2)}−${vOther.toFixed(2)})/${r}=${(iInto * 1000).toFixed(2)}mA`;
      } else if (comp.type === 'dc_source' || comp.type === 'battery' || comp.type === 'bench_psu') {
        otherPinInfo = `电源电动势端 (输出 ${(Math.abs(rt.current) * 1000).toFixed(1)}mA)`;
      } else {
        otherPinInfo = rt.statusText;
      }

      branches.push({
        compId: comp.id,
        compLabel: comp.label,
        compType: def.name,
        pinId: pDef.id,
        pinLabel: pDef.label,
        currentIntoPinA: iInto,
        otherPinInfo,
      });
    }
  }

  // Convention: iInto > 0 means current LEAVES node into component; iInto < 0 means current ENTERS node from component
  let sumInA = 0;
  let sumOutA = 0;
  for (const b of branches) {
    if (b.currentIntoPinA < 0) sumInA += -b.currentIntoPinA;
    else sumOutA += b.currentIntoPinA;
  }
  const kclResidualMa = Math.abs(sumInA - sumOutA) * 1000;

  const steps: string[] = [];
  if (nodeId === 0) {
    steps.push('参考地节点 (Node 0)：按基尔霍夫电位参考基准定义为 V₀ ≡ 0.000 V。');
  } else {
    steps.push(`① 节点电位：经 MNA 修正节点方程求解，Node #${nodeId} 对参考地电位 V_${nodeId} = ${vNode.toFixed(3)} V。`);
    if (dcSnap) {
      const vDc = dcSnap.nodeVoltages.get(nodeId) ?? 0;
      steps.push(`② 直流静态电位（直流通路）：V_DC = ${vDc.toFixed(3)} V。`);
    }
    if (acReport && acReport.converged) {
      const ac = acReport.nodes.get(nodeId);
      if (ac) {
        steps.push(`③ 交流小信号相量（f=${acReport.freqHz.toFixed(1)}Hz）：|V_ac| = ${ac.mag.toFixed(3)} V ∠ ${ac.phaseDeg.toFixed(1)}°。`);
      }
    }
    const resBranches = branches.filter((b) => b.otherPinInfo.includes('I='));
    if (resBranches.length > 0) {
      steps.push(`④ 欧姆定律支路核算：${resBranches.slice(0, 3).map((b) => `${b.compLabel}: ${b.otherPinInfo}`).join('；')}`);
    }
    const kclVerdict =
      kclResidualMa < 0.05
        ? `净残差 = ${kclResidualMa.toFixed(3)} mA ≈ 0（精确满足 KCL）`
        : `净残差 = ${kclResidualMa.toFixed(3)} mA（该节点含理想受控源/宏模型供电支路）`;
    steps.push(
      `⑤ 基尔霍夫电流定律 (KCL) 校验：ΣI_流入 = ${(sumInA * 1000).toFixed(2)} mA，ΣI_流出 = ${(sumOutA * 1000).toFixed(2)} mA，${kclVerdict}。`
    );
  }

  return {
    nodeId,
    isGround: nodeId === 0,
    voltageV: vNode,
    dcVoltageV: dcSnap ? dcSnap.nodeVoltages.get(nodeId) : undefined,
    acMagV: acReport?.nodes.get(nodeId)?.mag,
    acPhaseDeg: acReport?.nodes.get(nodeId)?.phaseDeg,
    branches,
    sumInMa: sumInA * 1000,
    sumOutMa: sumOutA * 1000,
    kclResidualMa,
    calculationSteps: steps,
  };
}

/** Computes ranked component thermal / power dissipation list for Power & Heat visualization mode */
export function computePowerHeatRanking(doc: CircuitDocument, snap: SimulationSnapshot): PowerHeatEntry[] {
  const list: PowerHeatEntry[] = [];
  for (const c of doc.components) {
    if (c.type === 'ground') continue;
    const rt = snap.components.get(c.id);
    if (!rt) continue;
    const ratedW =
      c.type === 'resistor'
        ? Number(c.params.powerRating ?? 0.5)
        : c.type === 'dc_motor'
          ? 15
          : c.type === 'bulb'
            ? 12
            : c.type === 'dc_source' || c.type === 'battery' || c.type === 'bench_psu'
              ? 30
              : 0.5;
    const ratio = rt.power / Math.max(0.05, ratedW);
    const status: PowerHeatEntry['status'] =
      ratio > 1.05 ? 'overlimit' : ratio > 0.45 ? 'hot' : ratio > 0.12 ? 'warm' : 'cool';
    list.push({
      compId: c.id,
      label: c.label,
      type: COMPONENT_CATALOG[c.type]?.name ?? c.type,
      powerW: rt.power,
      ratedW,
      ratio,
      status,
    });
  }
  list.sort((a, b) => b.powerW - a.powerW);
  return list;
}

export function findComponentPrimaryNode(
  comp: PlacedComponent,
  doc: CircuitDocument
): number {
  const net = buildNetlist(doc);
  const pins = net.compPinNodes.get(comp.id);
  if (!pins) return 0;
  const preferred = ['out', 'y', 'c', 'd', 'w', '1', 'pos', 'a', '30', '87', 'in_n', 'in_p', 'gnd'];
  for (const pid of preferred) {
    if (pins[pid] !== undefined) return pins[pid];
  }
  const first = Object.values(pins)[0];
  return first ?? 0;
}

export function findEndpointNode(doc: CircuitDocument, ep: { kind: 'pin' | 'hole'; componentId?: string; pinId?: string; holeId?: string }): number | null {
  const net = buildNetlist(doc);
  const id = net.endpointToNode.get(endpointKey(ep));
  return id === undefined ? null : id;
}
