import { COMPONENT_CATALOG } from '../catalog/componentCatalog';
import type {
  BenchPSUState,
  CircuitDocument,
  ComponentRuntimeState,
  PlacedComponent,
  SignalGenState,
  SimulationSnapshot,
  WireRuntimeState,
} from '../types';
import { analyzeCircuitDiagnostics } from './FaultAnalyzer';
import { buildNetlist, endpointKey, type BuiltNetlist } from './NetlistBuilder';

/** LED nominal forward voltages by color */
export const LED_VF: Record<string, number> = {
  red: 1.85,
  yellow: 2.05,
  green: 2.15,
  blue: 3.05,
};

/**
 * Explicit Solver Model Scope & Simplifying Assumptions (V3.0 Academic Transparency).
 * Displayed to students in the Experiment Manual & Circuit Analysis Inspector.
 */
export const SOLVER_MODEL_ASSUMPTIONS: { title: string; detail: string }[] = [
  {
    title: '求解内核：修正节点分析 (MNA) + Newton-Raphson + 后向欧拉瞬态法',
    detail: '严格求解任意拓扑的基尔霍夫电流/电压定律、非线性半导体迭代与 RC/RL 一阶暂态过程；所有节点对参考地均并联 10⁻¹¹ S (100 GΩ) 数值防奇异电导 Gmin。',
  },
  {
    title: '双极型三极管 (NPN/PNP)：室温热电压 Ebers-Moll 行为级伴随模型',
    detail: '采用室温热电压 V_T = 26mV、正向导通 V_BE ≈ 0.65~0.76V、饱和压降 V_CE(sat) ≈ 0.14~0.18V、固定直流 β；未计入 Early 效应（r_o → ∞）、高频极间结电容（C_π/C_μ）及温度温漂。',
  },
  {
    title: '集成运算放大器 (LM358) 与电压比较器 (LM393)',
    detail: 'LM358 采用直流开环增益 A_ol = 12,000、输出阻抗 35Ω、单/双电源轨限幅 [V− + 0.05V, V+ − 1.15V] 闭环模型；未建 GBW 压摆率频响滚降。LM393 采用带迟滞的推挽行为级输出（便于直接驱动指示灯，实物开漏芯片需外接上拉电阻）。',
  },
  {
    title: '数字逻辑门 / NE555 / 交流小信号分析适用范围',
    detail: '逻辑门采用静态 ½VCC 阈值 CMOS 行为模型（未建纳秒级传输延迟）。交流小信号模式在当前静态工作点 Q 处做线性化近似，仅在信号幅值远小于非线性失真范围（未削波）时与时域大信号完全一致。',
  },
];

interface DynamicMemory {
  /** Capacitor voltage V(p1) - V(p2) from previous timestep */
  capVoltage: Map<string, number>;
  /** Inductor current I(p1 -> p2) from previous timestep */
  indCurrent: Map<string, number>;
  /** DC motor angular velocity (rad/s) and shaft angle (rad) */
  motorOmega: Map<string, number>;
  motorAngle: Map<string, number>;
  /** Relay energized latch state (for hysteresis) */
  relayEnergized: Map<string, boolean>;
  /** NE555 RS flip-flop output state (true = HIGH, false = LOW/DISCH) */
  ne555High: Map<string, boolean>;
  /** Comparator hysteresis output state */
  compHigh: Map<string, boolean>;
  /** Fuse blown latch state */
  fuseBlown: Map<string, boolean>;
  /** Last converged node voltage vector warm-start */
  prevNodeV: Float64Array;
}

/** Smoothly evaluate a diode's current & differential conductance (G, Ieq) at voltage Vd */
function evalDiodeCompanion(
  vd: number,
  vf: number,
  rSeries: number,
  vt = 0.045
): { id: number; g: number; ieq: number } {
  // Smooth softplus-like transition around knee voltage vf:
  // For vd < vf - 8*vt: tiny leakage G_leak = 1e-9 S
  // Above knee: slope smoothly approaches 1/rSeries
  const gLeak = 1e-9;
  const x = (vd - vf) / vt;
  let id: number;
  let g: number;

  if (x < -20) {
    id = vd * gLeak;
    g = gLeak;
  } else if (x > 25) {
    // Linearized ohmic region above knee (exact C1 continuity with softplus!)
    id = (vd - vf) / rSeries + vd * gLeak;
    g = 1 / rSeries + gLeak;
  } else {
    const expX = Math.exp(x);
    const softplus = Math.log(1 + expX);
    const sigmoid = expX / (1 + expX);
    id = (vt * softplus) / rSeries + vd * gLeak;
    g = sigmoid / rSeries + gLeak;
  }
  const ieq = id - g * vd;
  return { id, g, ieq };
}

/** Dense Gaussian elimination with partial pivoting (fast for N <= 80 lab circuits) */
function solveLinearSystem(A: Float64Array, b: Float64Array, n: number): Float64Array | null {
  if (n === 0) return new Float64Array(0);
  const M = new Float64Array(A);
  const rhs = new Float64Array(b);

  for (let k = 0; k < n; k++) {
    let pivotRow = k;
    let maxVal = Math.abs(M[k * n + k]);
    for (let i = k + 1; i < n; i++) {
      const v = Math.abs(M[i * n + k]);
      if (v > maxVal) {
        maxVal = v;
        pivotRow = i;
      }
    }
    if (maxVal < 1e-18 || !Number.isFinite(maxVal)) {
      return null;
    }

    if (pivotRow !== k) {
      for (let j = k; j < n; j++) {
        const tmp = M[k * n + j];
        M[k * n + j] = M[pivotRow * n + j];
        M[pivotRow * n + j] = tmp;
      }
      const tmpB = rhs[k];
      rhs[k] = rhs[pivotRow];
      rhs[pivotRow] = tmpB;
    }

    const pivot = M[k * n + k];
    for (let i = k + 1; i < n; i++) {
      const factor = M[i * n + k] / pivot;
      if (factor === 0) continue;
      for (let j = k + 1; j < n; j++) {
        M[i * n + j] -= factor * M[k * n + j];
      }
      rhs[i] -= factor * rhs[k];
    }
  }

  const x = new Float64Array(n);
  for (let i = n - 1; i >= 0; i--) {
    let sum = rhs[i];
    for (let j = i + 1; j < n; j++) {
      sum -= M[i * n + j] * x[j];
    }
    x[i] = sum / M[i * n + i];
    if (!Number.isFinite(x[i])) return null;
  }
  return x;
}

/** Evaluate Signal Generator instantaneous voltage at simulation time t */
export function evalSignalGenVoltage(gen: SignalGenState, t: number): number {
  if (!gen.enabled) return 0;
  const f = Math.max(0.1, gen.frequency);
  const phase = (t * f) % 1;
  const amp = gen.amplitude;
  const offset = gen.dcOffset;

  switch (gen.waveform) {
    case 'sine':
      return offset + amp * Math.sin(phase * Math.PI * 2);
    case 'square':
      return offset + (phase < 0.5 ? amp : -amp);
    case 'triangle': {
      const tri = phase < 0.25 ? phase * 4 : phase < 0.75 ? 2 - phase * 4 : phase * 4 - 4;
      return offset + amp * tri;
    }
    case 'pwm': {
      const duty = Math.min(0.98, Math.max(0.02, gen.dutyCycle / 100));
      return offset + (phase < duty ? amp : 0);
    }
  }
}

/** Compute NTC thermistor resistance from Steinhart-Hart B-parameter equation */
export function evalNtcResistance(r25: number, beta: number, tempC: number): number {
  const tK = tempC + 273.15;
  const t0 = 298.15;
  return r25 * Math.exp(beta * (1 / tK - 1 / t0));
}

/** Compute LDR photoresistor resistance from light intensity 0..100% */
export function evalLdrResistance(lightPct: number): number {
  const norm = Math.max(0, Math.min(100, lightPct)) / 100;
  // Dark ~ 200 kΩ, Bright ~ 400 Ω (exponential photo-conductivity curve)
  return 200000 * Math.pow(400 / 200000, norm);
}

/**
 * Real Modified Nodal Analysis (MNA) + Newton-Raphson + Backward-Euler Transient Solver.
 * Solves KCL, KVL, Ohm's law, RC/RL transients, nonlinear semiconductors (Diodes, Zeners,
 * LEDs, Bridge Rectifiers, NPN/PNP BJTs, N/P-MOSFETs), Op-Amps with closed-loop negative
 * feedback, NE555 astable/monostable timers, Relays, and electromechanical DC Motors.
 */
export class CircuitSolver {
  private simTime = 0;
  private readonly mem: DynamicMemory = {
    capVoltage: new Map(),
    indCurrent: new Map(),
    motorOmega: new Map(),
    motorAngle: new Map(),
    relayEnergized: new Map(),
    ne555High: new Map(),
    compHigh: new Map(),
    fuseBlown: new Map(),
    prevNodeV: new Float64Array(0),
  };

  public reset(): void {
    this.simTime = 0;
    this.mem.capVoltage.clear();
    this.mem.indCurrent.clear();
    this.mem.motorOmega.clear();
    this.mem.motorAngle.clear();
    this.mem.relayEnergized.clear();
    this.mem.ne555High.clear();
    this.mem.compHigh.clear();
    this.mem.fuseBlown.clear();
    this.mem.prevNodeV = new Float64Array(0);
  }

  public getTime(): number {
    return this.simTime;
  }

  /** Helper: stamp conductance g between nodes a and b */
  private stampG(A: Float64Array, n: number, a: number, b: number, g: number): void {
    if (a > 0) A[(a - 1) * n + (a - 1)] += g;
    if (b > 0) A[(b - 1) * n + (b - 1)] += g;
    if (a > 0 && b > 0) {
      A[(a - 1) * n + (b - 1)] -= g;
      A[(b - 1) * n + (a - 1)] -= g;
    }
  }

  /** Helper: stamp independent current source I flowing FROM node a TO node b */
  private stampI(bVec: Float64Array, a: number, b: number, current: number): void {
    if (a > 0) bVec[a - 1] -= current;
    if (b > 0) bVec[b - 1] += current;
  }

  /** Helper: stamp VCCS i(outP -> outN) = gm * (V(ctrlP) - V(ctrlN)) into Jacobian A */
  private stampVCCS(
    A: Float64Array,
    n: number,
    outP: number,
    outN: number,
    ctrlP: number,
    ctrlN: number,
    gm: number
  ): void {
    if (outP > 0 && ctrlP > 0) A[(outP - 1) * n + (ctrlP - 1)] += gm;
    if (outP > 0 && ctrlN > 0) A[(outP - 1) * n + (ctrlN - 1)] -= gm;
    if (outN > 0 && ctrlP > 0) A[(outN - 1) * n + (ctrlP - 1)] -= gm;
    if (outN > 0 && ctrlN > 0) A[(outN - 1) * n + (ctrlN - 1)] += gm;
  }

  /** Helper: stamp Thevenin voltage source V_s with series internal resistance R_int between pos and neg */
  private stampThevenin(
    A: Float64Array,
    bVec: Float64Array,
    n: number,
    pos: number,
    neg: number,
    voltage: number,
    rInt: number
  ): void {
    const g = 1 / Math.max(1e-4, rInt);
    this.stampG(A, n, pos, neg, g);
    // Norton current flows from neg -> pos inside source (= +g*V entering pos)
    this.stampI(bVec, neg, pos, g * voltage);
  }

  /**
   * Advances simulation by `dt` seconds (e.g. 0.0005s..0.002s) and returns the full
   * physical snapshot (all node voltages, branch currents, wire currents, component states, diagnostics).
   */
  public step(
    doc: CircuitDocument,
    dt: number,
    psu: BenchPSUState,
    sigGen: SignalGenState
  ): SimulationSnapshot {
    const safeDt = Math.max(1e-5, Math.min(0.05, dt));
    this.simTime += safeDt;

    const net = buildNetlist(doc);
    const n = Math.max(0, net.nodeCount - 1); // Unknown node voltages V_1..V_{nodeCount-1}

    // Initialize node voltage guess vector (length nodeCount; index 0 is always 0V GND)
    const V = new Float64Array(net.nodeCount);
    if (this.mem.prevNodeV.length === net.nodeCount) {
      V.set(this.mem.prevNodeV);
      V[0] = 0;
    }

    // Track dynamic PSU effective output voltage for CC current limiting
    let psuEffectiveV = psu.enabled ? psu.targetVoltage : 0;
    let psuInCC = false;

    const A = new Float64Array(n * n);
    const bVec = new Float64Array(n);

    // Run Newton-Raphson nonlinear solver iterations
    const maxIter = 28;
    let converged = false;

    for (let iter = 0; iter < maxIter; iter++) {
      A.fill(0);
      bVec.fill(0);

      // Gmin shunt to reference node 0 guarantees matrix is always non-singular
      for (let i = 0; i < n; i++) {
        A[i * n + i] += 1e-11;
      }

      // Stamp every component's linearized companion model at current V guess
      for (const comp of doc.components) {
        const pins = net.compPinNodes.get(comp.id);
        if (!pins) continue;
        this.stampComponent(comp, pins, V, A, bVec, n, safeDt, psu, psuEffectiveV, sigGen, iter);
      }

      // Stamp any hidden wiring-harness faults (open break or corroded high-resistance ground/supply wire!)
      for (const wire of doc.wires) {
        if (!wire.hiddenFault || wire.hiddenFault === 'none') continue;
        const nA = net.endpointToNode.get(endpointKey(wire.from));
        const nB = net.endpointToNode.get(endpointKey(wire.to));
        if (nA === undefined || nB === undefined || nA === nB) continue;
        if (wire.hiddenFault === 'open') {
          this.stampG(A, n, nA, nB, 1e-9);
        } else if (wire.hiddenFault === 'high_resistance') {
          const rFault = Math.max(0.5, Number(wire.faultResistanceOhm ?? 45));
          this.stampG(A, n, nA, nB, 1 / rFault);
        }
      }

      const sol = solveLinearSystem(A, bVec, n);
      if (!sol) break;

      // Damped voltage update for rock-solid semiconductor convergence
      let maxDelta = 0;
      for (let i = 0; i < n; i++) {
        const rawDelta = sol[i] - V[i + 1];
        const clampedDelta = Math.max(-2.5, Math.min(2.5, rawDelta));
        V[i + 1] += clampedDelta;
        maxDelta = Math.max(maxDelta, Math.abs(rawDelta));
      }

      // Check Bench PSU Constant-Current (CC) foldback ONLY after voltage ramp settles!
      if (psu.enabled && maxDelta < 5e-2) {
        let totalPsuI = 0;
        for (const comp of doc.components) {
          if (comp.type !== 'bench_psu') continue;
          const pins = net.compPinNodes.get(comp.id);
          if (!pins) continue;
          const vDiff = V[pins.pos] - V[pins.neg];
          const iOut = (psuEffectiveV - vDiff) / 0.08;
          totalPsuI += Math.max(0, iOut);
        }
        if (totalPsuI > psu.currentLimit * 1.02) {
          psuInCC = true;
          const ratio = psu.currentLimit / Math.max(totalPsuI, 1e-6);
          psuEffectiveV = Math.max(0.05, psuEffectiveV * (0.45 + 0.55 * ratio));
          if (iter < maxIter - 3) continue; // Keep iterating to settle CC
        }
      }

      if (maxDelta < 1e-4) {
        converged = true;
        break;
      }
    }

    // Guard against any non-finite numerical divergence from singular user topologies
    for (let i = 0; i < V.length; i++) {
      if (!Number.isFinite(V[i])) {
        V[i] = 0;
        converged = false;
      }
    }
    V[0] = 0;

    // Store warm-start voltages
    this.mem.prevNodeV = new Float64Array(V);

    // Post-solve: update dynamic states (C, L, Motor, Relay, NE555, Fuse) & build per-component telemetry
    const compStates = new Map<string, ComponentRuntimeState>();
    let psuActualVoltage = psu.enabled ? psu.targetVoltage : 0;
    let psuActualCurrent = 0;

    for (const comp of doc.components) {
      const pins = net.compPinNodes.get(comp.id);
      if (!pins) continue;
      const rt = this.updateAndMeasureComponent(comp, pins, V, safeDt, psu, psuEffectiveV, sigGen);
      compStates.set(comp.id, rt);
      if (comp.type === 'bench_psu') {
        psuActualVoltage = rt.voltageDrop;
        psuActualCurrent += Math.abs(rt.current);
      }
    }

    // Build wire currents cleanly via net-local KCL distribution
    const wireStates = this.computeWireStates(doc, net, V, compStates);

    const nodeVoltages = new Map<number, number>();
    for (let i = 0; i < net.nodeCount; i++) {
      nodeVoltages.set(i, V[i]);
    }

    const partialSnap: SimulationSnapshot = {
      time: this.simTime,
      converged,
      nodeVoltages,
      endpointToNode: net.endpointToNode,
      components: compStates,
      wires: wireStates,
      diagnostics: [],
      psuActualVoltage,
      psuActualCurrent,
      psuInCC,
    };

    // Run 3-tier Fault / Overlimit / Pedagogical Diagnostic Analyzer
    partialSnap.diagnostics = analyzeCircuitDiagnostics(doc, net, partialSnap, psu);
    return partialSnap;
  }

  /**
   * Solves the exact steady-state DC Operating Point (Q-Point):
   * - Capacitors treated as open circuit (G = 1e-11 S)
   * - Inductors treated as DC winding resistance only
   * - Independent AC sources zeroed; Signal Generator held at DC offset only
   */
  public solveDCOperatingPoint(
    doc: CircuitDocument,
    psu: BenchPSUState,
    sigGen: SignalGenState = { enabled: false, waveform: 'sine', frequency: 5, amplitude: 0, dcOffset: 0, dutyCycle: 50 }
  ): SimulationSnapshot {
    const net = buildNetlist(doc);
    const n = Math.max(0, net.nodeCount - 1);
    const V = new Float64Array(net.nodeCount);
    const A = new Float64Array(n * n);
    const bVec = new Float64Array(n);
    const psuEffectiveV = psu.enabled ? psu.targetVoltage : 0;
    const dcSigGen: SignalGenState = { ...sigGen, amplitude: 0 };

    let converged = false;
    for (let iter = 0; iter < 40; iter++) {
      A.fill(0);
      bVec.fill(0);
      for (let i = 0; i < n; i++) A[i * n + i] += 1e-11;
      for (const comp of doc.components) {
        const pins = net.compPinNodes.get(comp.id);
        if (!pins) continue;
        this.stampComponent(comp, pins, V, A, bVec, n, 1.0, psu, psuEffectiveV, dcSigGen, iter, true);
      }
      for (const wire of doc.wires) {
        if (!wire.hiddenFault || wire.hiddenFault === 'none') continue;
        const nA = net.endpointToNode.get(endpointKey(wire.from));
        const nB = net.endpointToNode.get(endpointKey(wire.to));
        if (nA === undefined || nB === undefined || nA === nB) continue;
        this.stampG(A, n, nA, nB, wire.hiddenFault === 'open' ? 1e-9 : 1 / Math.max(0.5, Number(wire.faultResistanceOhm ?? 45)));
      }
      const sol = solveLinearSystem(A, bVec, n);
      if (!sol) break;
      let maxDelta = 0;
      for (let i = 0; i < n; i++) {
        const rawDelta = sol[i] - V[i + 1];
        V[i + 1] += Math.max(-2.5, Math.min(2.5, rawDelta));
        maxDelta = Math.max(maxDelta, Math.abs(rawDelta));
      }
      if (maxDelta < 1e-5) {
        converged = true;
        break;
      }
    }
    for (let i = 0; i < V.length; i++) if (!Number.isFinite(V[i])) V[i] = 0;
    V[0] = 0;

    // Build DC snapshot without mutating live transient memory
    const savedCap = new Map(this.mem.capVoltage);
    const savedInd = new Map(this.mem.indCurrent);
    const compStates = new Map<string, ComponentRuntimeState>();
    for (const comp of doc.components) {
      const pins = net.compPinNodes.get(comp.id);
      if (!pins) continue;
      if (comp.type === 'capacitor' || comp.type === 'electrolytic_cap') {
        const k1 = comp.type === 'capacitor' ? '1' : 'pos';
        const k2 = comp.type === 'capacitor' ? '2' : 'neg';
        this.mem.capVoltage.set(comp.id, (V[pins[k1]] ?? 0) - (V[pins[k2]] ?? 0));
      }
      const rt = this.updateAndMeasureComponent(comp, pins, V, 1.0, psu, psuEffectiveV, dcSigGen);
      if (comp.type === 'capacitor' || comp.type === 'electrolytic_cap') {
        rt.current = 0;
        for (const k of Object.keys(rt.pinCurrents)) rt.pinCurrents[k] = 0;
        rt.statusText = `直流开路 · Vc=${(rt.capVoltage ?? 0).toFixed(2)}V`;
      }
      compStates.set(comp.id, rt);
    }
    this.mem.capVoltage.clear();
    savedCap.forEach((v, k) => this.mem.capVoltage.set(k, v));
    this.mem.indCurrent.clear();
    savedInd.forEach((v, k) => this.mem.indCurrent.set(k, v));

    const wireStates = this.computeWireStates(doc, net, V, compStates);
    const nodeVoltages = new Map<number, number>();
    for (let i = 0; i < net.nodeCount; i++) nodeVoltages.set(i, V[i]);

    const snap: SimulationSnapshot = {
      time: this.simTime,
      converged,
      nodeVoltages,
      endpointToNode: net.endpointToNode,
      components: compStates,
      wires: wireStates,
      diagnostics: [],
      psuActualVoltage: psuEffectiveV,
      psuActualCurrent: 0,
      psuInCC: false,
    };
    snap.diagnostics = analyzeCircuitDiagnostics(doc, net, snap, psu);
    return snap;
  }

  /** Pre-charges coupling/bypass capacitors to their exact MNA DC operating point (for AC amplifier labs) */
  public prechargeCapacitorsToDC(
    doc: CircuitDocument,
    psu: BenchPSUState,
    sigGen?: SignalGenState
  ): SimulationSnapshot {
    const dcSnap = this.solveDCOperatingPoint(doc, psu, sigGen);
    for (const comp of doc.components) {
      if (comp.type === 'capacitor' || comp.type === 'electrolytic_cap') {
        const rt = dcSnap.components.get(comp.id);
        if (rt && Number.isFinite(rt.capVoltage)) {
          this.mem.capVoltage.set(comp.id, rt.capVoltage!);
        }
      }
    }
    const maxNode = dcSnap.nodeVoltages.size;
    const warm = new Float64Array(maxNode);
    dcSnap.nodeVoltages.forEach((v, idx) => {
      if (idx < maxNode) warm[idx] = v;
    });
    this.mem.prevNodeV = warm;
    return dcSnap;
  }

  private stampComponent(
    comp: PlacedComponent,
    pins: Record<string, number>,
    V: Float64Array,
    A: Float64Array,
    bVec: Float64Array,
    n: number,
    dt: number,
    psu: BenchPSUState,
    psuEffectiveV: number,
    sigGen: SignalGenState,
    nrIter: number,
    dcOnly = false
  ): void {
    const p = comp.params;
    const t = this.simTime;

    switch (comp.type) {
      case 'ground':
        return;

      case 'resistor': {
        if (comp.hiddenFault === 'open') {
          this.stampG(A, n, pins['1'], pins['2'], 1e-9);
          return;
        }
        const extra = comp.hiddenFault === 'high_resistance' ? Math.max(1, Number(comp.faultResistanceOhm ?? 10000)) : 0;
        const r = Math.max(0.05, Number(p.resistance ?? 330)) + extra;
        this.stampG(A, n, pins['1'], pins['2'], 1 / r);
        return;
      }

      case 'thermistor': {
        const r = evalNtcResistance(
          Number(p.r25 ?? 2500),
          Number(p.beta ?? 3950),
          Number(p.temperatureC ?? 25)
        );
        this.stampG(A, n, pins['1'], pins['2'], 1 / Math.max(1, r));
        return;
      }

      case 'ldr': {
        const r = evalLdrResistance(Number(p.lightPct ?? 50));
        this.stampG(A, n, pins['1'], pins['2'], 1 / r);
        return;
      }

      case 'potentiometer': {
        const rTot = Math.max(10, Number(p.resistance ?? 10000));
        const alpha = Math.max(0.01, Math.min(0.99, Number(p.positionPct ?? 50) / 100));
        this.stampG(A, n, pins.a, pins.w, 1 / (rTot * alpha));
        this.stampG(A, n, pins.w, pins.b, 1 / (rTot * (1 - alpha)));
        return;
      }

      case 'switch': {
        const closed = Boolean(p.closed);
        if (!closed || comp.hiddenFault === 'open') {
          this.stampG(A, n, pins['1'], pins['2'], 1e-9);
        } else if (comp.hiddenFault === 'high_resistance') {
          this.stampG(A, n, pins['1'], pins['2'], 1 / Math.max(1, Number(comp.faultResistanceOhm ?? 55)));
        } else {
          this.stampG(A, n, pins['1'], pins['2'], 1 / 0.05);
        }
        return;
      }

      case 'pushbutton': {
        const pressed = Boolean(p.pressed);
        this.stampG(A, n, pins['1'], pins['2'], pressed && comp.hiddenFault !== 'open' ? 1 / 0.05 : 1e-9);
        return;
      }

      case 'fuse': {
        const blown = Boolean(p.blown) || Boolean(this.mem.fuseBlown.get(comp.id)) || comp.hiddenFault === 'open';
        if (blown) {
          this.stampG(A, n, pins['1'], pins['2'], 1e-9);
        } else if (comp.hiddenFault === 'high_resistance') {
          this.stampG(A, n, pins['1'], pins['2'], 1 / Math.max(1, Number(comp.faultResistanceOhm ?? 35)));
        } else {
          this.stampG(A, n, pins['1'], pins['2'], 1 / 0.05);
        }
        return;
      }

      case 'capacitor':
      case 'electrolytic_cap': {
        const n1 = comp.type === 'capacitor' ? pins['1'] : pins.pos;
        const n2 = comp.type === 'capacitor' ? pins['2'] : pins.neg;
        if (dcOnly) {
          // Exact DC open circuit
          this.stampG(A, n, n1, n2, 1e-11);
          return;
        }
        const cF = Math.max(1e-9, Number(p.capacitanceUf ?? 10) * 1e-6);
        const vPrev = this.mem.capVoltage.get(comp.id) ?? 0;
        // Backward-Euler companion model: G = C/dt in parallel with I_eq = G * V_prev
        const gC = cF / dt;
        this.stampG(A, n, n1, n2, gC + 1e-9);
        this.stampI(bVec, n2, n1, gC * vPrev);
        return;
      }

      case 'inductor': {
        const lH = Math.max(1e-6, Number(p.inductanceMh ?? 100) * 1e-3);
        const rs = Math.max(0.1, Number(p.seriesResistance ?? 2));
        if (dcOnly) {
          this.stampG(A, n, pins['1'], pins['2'], 1 / rs);
          return;
        }
        const iPrev = this.mem.indCurrent.get(comp.id) ?? 0;
        const rL = lH / dt;
        const rTot = rs + rL;
        const gEq = 1 / rTot;
        const iEq = (rL / rTot) * iPrev;
        this.stampG(A, n, pins['1'], pins['2'], gEq);
        // History current flows p1 -> p2
        this.stampI(bVec, pins['1'], pins['2'], iEq);
        return;
      }

      case 'dc_source': {
        const vSrc = Number(p.voltage ?? 12);
        this.stampThevenin(A, bVec, n, pins.pos, pins.neg, vSrc, 0.06);
        return;
      }

      case 'battery': {
        const vBat = Number(p.voltage ?? 12.6);
        const rInt = Math.max(0.05, Number(p.internalResistance ?? 0.15));
        this.stampThevenin(A, bVec, n, pins.pos, pins.neg, vBat, rInt);
        return;
      }

      case 'bench_psu': {
        if (!psu.enabled) {
          this.stampG(A, n, pins.pos, pins.neg, 1e-6);
        } else {
          this.stampThevenin(A, bVec, n, pins.pos, pins.neg, psuEffectiveV, 0.08);
        }
        return;
      }

      case 'ac_source': {
        const amp = dcOnly ? 0 : Number(p.amplitude ?? 8);
        const freq = Number(p.frequency ?? 5);
        const vInst = amp * Math.sin(2 * Math.PI * freq * t);
        this.stampThevenin(A, bVec, n, pins.pos, pins.neg, vInst, 0.08);
        return;
      }

      case 'sig_gen': {
        const vInst = dcOnly ? (sigGen.enabled ? sigGen.dcOffset : 0) : evalSignalGenVoltage(sigGen, t);
        if (!sigGen.enabled) {
          this.stampG(A, n, pins.out, pins.gnd, 1 / 50);
        } else {
          this.stampThevenin(A, bVec, n, pins.out, pins.gnd, vInst, 5);
        }
        return;
      }

      case 'dc_motor': {
        const ra = Math.max(1, Number(p.armatureResistance ?? 12));
        const omega = this.mem.motorOmega.get(comp.id) ?? 0;
        const ke = 0.032; // V / (rad/s) -> 12V nominal ~ 3200 RPM
        const backEmf = ke * omega;
        this.stampThevenin(A, bVec, n, pins.pos, pins.neg, backEmf, ra);
        return;
      }

      case 'bulb': {
        if (comp.hiddenFault === 'open') {
          this.stampG(A, n, pins['1'], pins['2'], 1e-9);
          return;
        }
        const extra = comp.hiddenFault === 'high_resistance' ? Math.max(1, Number(comp.faultResistanceOhm ?? 120)) : 0;
        const r = Math.max(2, Number(p.resistance ?? 24)) + extra;
        this.stampG(A, n, pins['1'], pins['2'], 1 / r);
        return;
      }

      case 'buzzer': {
        if (comp.hiddenFault === 'open') {
          this.stampG(A, n, pins.pos, pins.neg, 1e-9);
          return;
        }
        const r = Math.max(40, Number(p.resistance ?? 240));
        this.stampG(A, n, pins.pos, pins.neg, 1 / r);
        return;
      }

      case 'relay': {
        if (comp.hiddenFault === 'coil_open' || comp.hiddenFault === 'open') {
          this.stampG(A, n, pins['85'], pins['86'], 1e-9);
        } else {
          const rCoil = Math.max(10, Number(p.coilResistance ?? 120));
          this.stampG(A, n, pins['85'], pins['86'], 1 / rCoil);
        }
        const energized = Boolean(this.mem.relayEnergized.get(comp.id)) && comp.hiddenFault !== 'coil_open' && comp.hiddenFault !== 'open';
        const rNo = comp.hiddenFault === 'contact_oxidized' ? Math.max(2, Number(comp.faultResistanceOhm ?? 65)) : 0.08;
        this.stampG(A, n, pins['30'], pins['87a'], energized ? 1e-9 : 1 / 0.08);
        this.stampG(A, n, pins['30'], pins['87'], energized ? 1 / rNo : 1e-9);
        return;
      }

      case 'diode': {
        if (comp.hiddenFault === 'open') {
          this.stampG(A, n, pins.a, pins.k, 1e-9);
          return;
        }
        const vf = Number(p.vf ?? 0.7);
        const vd = V[pins.a] - V[pins.k];
        const { g, ieq } = evalDiodeCompanion(vd, vf, 1.2);
        this.stampG(A, n, pins.a, pins.k, g);
        this.stampI(bVec, pins.a, pins.k, ieq);
        return;
      }

      case 'led': {
        const vf = LED_VF[String(p.color ?? 'red')] ?? 1.9;
        const vd = V[pins.a] - V[pins.k];
        const { g, ieq } = evalDiodeCompanion(vd, vf, 8.0, 0.06);
        this.stampG(A, n, pins.a, pins.k, g);
        this.stampI(bVec, pins.a, pins.k, ieq);
        return;
      }

      case 'zener': {
        const vz = Math.max(1.5, Number(p.vz ?? 5.1));
        const vd = V[pins.a] - V[pins.k];
        // Forward PN conduction (A -> K)
        const fwd = evalDiodeCompanion(vd, 0.7, 1.5);
        this.stampG(A, n, pins.a, pins.k, fwd.g);
        this.stampI(bVec, pins.a, pins.k, fwd.ieq);
        // Reverse Zener breakdown (K -> A) at Vz
        const rev = evalDiodeCompanion(-vd, vz, 3.5, 0.05);
        this.stampG(A, n, pins.k, pins.a, rev.g);
        this.stampI(bVec, pins.k, pins.a, rev.ieq);
        return;
      }

      case 'photodiode': {
        const vd = V[pins.a] - V[pins.k];
        const fwd = evalDiodeCompanion(vd, 0.65, 4.0);
        this.stampG(A, n, pins.a, pins.k, fwd.g);
        this.stampI(bVec, pins.a, pins.k, fwd.ieq);
        // Photocurrent flows from Cathode -> Anode (reverse direction)
        const iPhoto = (Math.max(0, Math.min(100, Number(p.lightPct ?? 50))) / 100) * 0.005;
        this.stampI(bVec, pins.k, pins.a, iPhoto);
        return;
      }

      case 'bridge_rectifier': {
        const vf = Number(p.vf ?? 0.7);
        const pairs: [number, number][] = [
          [pins.ac1, pins.pos],
          [pins.ac2, pins.pos],
          [pins.neg, pins.ac1],
          [pins.neg, pins.ac2],
        ];
        for (const [na, nk] of pairs) {
          const vd = V[na] - V[nk];
          const d = evalDiodeCompanion(vd, vf, 1.2);
          this.stampG(A, n, na, nk, d.g);
          this.stampI(bVec, na, nk, d.ieq);
        }
        return;
      }

      case 'npn': {
        const beta = Math.max(10, Number(p.beta ?? 120));
        const vbe = V[pins.b] - V[pins.e];
        const vbc = V[pins.b] - V[pins.c];
        const dBE = evalDiodeCompanion(vbe, 0.79, 15.0, 0.026);
        const dBC = evalDiodeCompanion(vbc, 0.66, 8.0, 0.026);

        // Stamp BE & BC diodes
        this.stampG(A, n, pins.b, pins.e, dBE.g);
        this.stampI(bVec, pins.b, pins.e, dBE.ieq);
        this.stampG(A, n, pins.b, pins.c, dBC.g);
        this.stampI(bVec, pins.b, pins.c, dBC.ieq);

        // Coupled transport current Ic = beta * I_be_fwd (clamped naturally by BC diode in saturation!)
        const gmF = beta * dBE.g;
        const iF0 = beta * dBE.ieq;
        // Current flows C -> E controlled by V(B) - V(E)
        this.stampVCCS(A, n, pins.c, pins.e, pins.b, pins.e, gmF);
        this.stampI(bVec, pins.c, pins.e, iF0);

        // Reverse alpha transport so saturation holds Vce_sat ~ 0.15V cleanly
        const gmR = 0.96 * beta * dBC.g;
        const iR0 = 0.96 * beta * dBC.ieq;
        this.stampVCCS(A, n, pins.e, pins.c, pins.b, pins.c, gmR);
        this.stampI(bVec, pins.e, pins.c, iR0);
        return;
      }

      case 'pnp': {
        const beta = Math.max(10, Number(p.beta ?? 120));
        const veb = V[pins.e] - V[pins.b];
        const vcb = V[pins.c] - V[pins.b];
        const dEB = evalDiodeCompanion(veb, 0.79, 15.0, 0.026);
        const dCB = evalDiodeCompanion(vcb, 0.66, 8.0, 0.026);

        this.stampG(A, n, pins.e, pins.b, dEB.g);
        this.stampI(bVec, pins.e, pins.b, dEB.ieq);
        this.stampG(A, n, pins.c, pins.b, dCB.g);
        this.stampI(bVec, pins.c, pins.b, dCB.ieq);

        // Current flows E -> C controlled by V(E) - V(B)
        this.stampVCCS(A, n, pins.e, pins.c, pins.e, pins.b, beta * dEB.g);
        this.stampI(bVec, pins.e, pins.c, beta * dEB.ieq);

        this.stampVCCS(A, n, pins.c, pins.e, pins.c, pins.b, 0.96 * beta * dCB.g);
        this.stampI(bVec, pins.c, pins.e, 0.96 * beta * dCB.ieq);
        return;
      }

      case 'nmos': {
        const vth = Number(p.vth ?? 2.2);
        const rdsOn = Math.max(0.05, Number(p.rdsOn ?? 0.15));
        const vgs = V[pins.g] - V[pins.s];
        const vds = V[pins.d] - V[pins.s];

        // High-impedance gate leakage
        this.stampG(A, n, pins.g, pins.s, 1e-8);

        // Smooth enhancement channel conductance from 1e-8 S (off) to 1/rdsOn (on)
        const sVal = 1 / (1 + Math.exp(-(vgs - vth) / 0.25));
        const gCh = 1e-8 + sVal * (1 / rdsOn);
        const dgDvgs = (sVal * (1 - sVal) / 0.25) * (1 / rdsOn);

        // Linearized Id = gCh * vds around (vgs, vds)
        this.stampG(A, n, pins.d, pins.s, gCh);
        const gm = dgDvgs * vds;
        this.stampVCCS(A, n, pins.d, pins.s, pins.g, pins.s, gm);
        this.stampI(bVec, pins.d, pins.s, -gm * vgs);

        // Intrinsic body diode S -> D
        const body = evalDiodeCompanion(-vds, 0.72, 1.5);
        this.stampG(A, n, pins.s, pins.d, body.g);
        this.stampI(bVec, pins.s, pins.d, body.ieq);
        return;
      }

      case 'pmos': {
        const vth = Number(p.vth ?? 2.2);
        const rdsOn = Math.max(0.05, Number(p.rdsOn ?? 0.2));
        const vsg = V[pins.s] - V[pins.g];
        const vsd = V[pins.s] - V[pins.d];

        this.stampG(A, n, pins.g, pins.s, 1e-8);

        const sVal = 1 / (1 + Math.exp(-(vsg - vth) / 0.25));
        const gCh = 1e-8 + sVal * (1 / rdsOn);
        const dgDvsg = (sVal * (1 - sVal) / 0.25) * (1 / rdsOn);

        this.stampG(A, n, pins.s, pins.d, gCh);
        const gm = dgDvsg * vsd;
        this.stampVCCS(A, n, pins.s, pins.d, pins.s, pins.g, gm);
        this.stampI(bVec, pins.s, pins.d, -gm * vsg);

        // Intrinsic body diode D -> S
        const body = evalDiodeCompanion(-vsd, 0.72, 1.5);
        this.stampG(A, n, pins.d, pins.s, body.g);
        this.stampI(bVec, pins.d, pins.s, body.ieq);
        return;
      }

      case 'lm358': {
        const vcc = V[pins.vcc];
        const gnd = V[pins.gnd];
        // High input impedance & quiescent supply draw
        this.stampG(A, n, pins.in_p, pins.in_n, 1e-7);
        this.stampG(A, n, pins.vcc, pins.gnd, 1 / 12000);

        const vRailSpan = vcc - gnd;
        if (vRailSpan < 1.5) {
          // Unpowered op-amp: high-Z output
          this.stampG(A, n, pins.out, pins.gnd, 1e-5);
          return;
        }

        const vMin = gnd + 0.05;
        const vMax = vcc - 1.15;
        const vMid = 0.5 * (vMin + vMax);
        const aol = 12000;
        const rOut = 35;
        const gOut = 1 / rOut;

        const vDiff = V[pins.in_p] - V[pins.in_n];
        const vLinear = vMid + aol * vDiff;
        const vOutCur = V[pins.out];

        // Keep exact linear closed-loop Jacobian during early iterations or whenever inside supply rails!
        const railHigh = nrIter >= 3 && vLinear > vMax && vOutCur >= vMax - 0.15;
        const railLow = nrIter >= 3 && vLinear < vMin && vOutCur <= vMin + 0.15;

        this.stampG(A, n, pins.out, pins.gnd, gOut);
        if (railHigh) {
          this.stampI(bVec, pins.gnd, pins.out, gOut * (vMax - gnd));
        } else if (railLow) {
          this.stampI(bVec, pins.gnd, pins.out, gOut * (vMin - gnd));
        } else {
          // Exact closed-loop linear op-amp: V_out - gnd = (vMid - gnd) + aol * (V_p - V_n)
          this.stampVCCS(A, n, pins.gnd, pins.out, pins.in_p, pins.in_n, gOut * aol);
          this.stampI(bVec, pins.gnd, pins.out, gOut * (vMid - gnd));
        }
        return;
      }

      case 'comparator': {
        const vcc = V[pins.vcc];
        const gnd = V[pins.gnd];
        this.stampG(A, n, pins.in_p, pins.in_n, 1e-7);
        this.stampG(A, n, pins.vcc, pins.gnd, 1 / 15000);

        if (vcc - gnd < 1.5) {
          this.stampG(A, n, pins.out, pins.gnd, 1e-5);
          return;
        }
        // hysteresisMv is TOTAL hysteresis window ΔV_H (mV); symmetric half-width = ±ΔV_H/2
        const halfHyst = Number(p.hysteresisMv ?? 40) * 0.5 * 1e-3;
        const prevHigh = Boolean(this.mem.compHigh.get(comp.id));
        const vDiff = V[pins.in_p] - V[pins.in_n];
        const isHigh = prevHigh ? vDiff > -halfHyst : vDiff > halfHyst;
        const stage = String(p.outputStage ?? 'push_pull');

        if (stage === 'open_collector') {
          // Authentic TI LM393 Open-Collector NPN output stage:
          // HIGH -> output NPN OFF (High-Z 10MΩ, relies on external pull-up resistor R_pu!)
          // LOW  -> output NPN saturated to GND (V_ce0=0.08V + I_sink * R_sat, R_sat=12Ω)
          if (isHigh) {
            this.stampG(A, n, pins.out, pins.gnd, 1e-7);
          } else {
            this.stampThevenin(A, bVec, n, pins.out, pins.gnd, 0.08, 12);
          }
        } else {
          const vOut = isHigh ? vcc - 0.15 : gnd + 0.08;
          this.stampThevenin(A, bVec, n, pins.out, pins.gnd, vOut - gnd, 25);
        }
        return;
      }

      case 'ne555': {
        const vcc = V[pins.vcc];
        const gnd = V[pins.gnd];
        // Internal authentic 3 x 5kΩ resistor divider: VCC -> CTRL (2/3) -> mid (1/3) -> GND
        this.stampG(A, n, pins.vcc, pins.ctrl, 1 / 5000);
        this.stampG(A, n, pins.ctrl, pins.gnd, 1 / 10000);
        this.stampG(A, n, pins.trig, pins.gnd, 1e-7);
        this.stampG(A, n, pins.thres, pins.gnd, 1e-7);

        if (vcc - gnd < 2.5) {
          this.stampG(A, n, pins.out, pins.gnd, 1e-4);
          return;
        }
        const qHigh = this.mem.ne555High.get(comp.id) ?? true;
        const vOut = qHigh ? vcc - 1.1 : gnd + 0.12;
        this.stampThevenin(A, bVec, n, pins.out, pins.gnd, vOut - gnd, 28);

        // Pin 7 DISCH open-collector discharge transistor: ON (12Ω to GND) when output is LOW!
        this.stampG(A, n, pins.disch, pins.gnd, qHigh ? 1e-8 : 1 / 12);
        return;
      }

      case 'logic_gate': {
        const vcc = V[pins.vcc];
        const gnd = V[pins.gnd];
        this.stampG(A, n, pins.vcc, pins.gnd, 1 / 20000);
        this.stampG(A, n, pins.a, pins.gnd, 1e-7);
        this.stampG(A, n, pins.b, pins.gnd, 1e-7);

        if (vcc - gnd < 1.5) {
          this.stampG(A, n, pins.y, pins.gnd, 1e-5);
          return;
        }
        const thresh = gnd + 0.5 * (vcc - gnd);
        const aHi = V[pins.a] > thresh;
        const bHi = V[pins.b] > thresh;
        const gt = String(p.gateType ?? 'AND');
        let yHi = false;
        if (gt === 'AND') yHi = aHi && bHi;
        else if (gt === 'OR') yHi = aHi || bHi;
        else if (gt === 'NAND') yHi = !(aHi && bHi);
        else if (gt === 'NOR') yHi = !(aHi || bHi);
        else if (gt === 'XOR') yHi = aHi !== bHi;
        else if (gt === 'NOT') yHi = !aHi;

        const vOut = yHi ? vcc - 0.1 : gnd + 0.05;
        this.stampThevenin(A, bVec, n, pins.y, pins.gnd, vOut - gnd, 35);
        return;
      }

      case 'regulator': {
        const vIn = V[pins.in] - V[pins.gnd];
        const vTarget = Number(p.vOut ?? 5.0);
        const dropout = Number(p.dropout ?? 1.8);
        this.stampG(A, n, pins.in, pins.gnd, 1 / 2500);
        const vReg = vIn <= 0.6 ? 0 : Math.min(vTarget, Math.max(0, vIn - dropout));
        this.stampThevenin(A, bVec, n, pins.out, pins.gnd, vReg, 0.4);
        return;
      }

      case 'mcu': {
        // 5V onboard regulated supply & real PWM output pin
        this.stampThevenin(A, bVec, n, pins.vcc, pins.gnd, 5.0, 0.5);
        this.stampG(A, n, pins.adc, pins.gnd, 1e-7);

        const pwmOn = Boolean(p.pwmEnabled ?? true);
        const freq = Math.max(0.5, Number(p.pwmFreq ?? 50));
        const duty = Math.max(0.02, Math.min(0.98, Number(p.pwmDuty ?? 50) / 100));
        const high = pwmOn && ((t * freq) % 1) < duty;
        this.stampThevenin(A, bVec, n, pins.pwm, pins.gnd, high ? 5.0 : 0.05, 18);
        return;
      }

      case 'can_transceiver': {
        const vcc = V[pins.vcc];
        const gnd = V[pins.gnd];
        this.stampG(A, n, pins.vcc, pins.gnd, 1 / 500);
        this.stampG(A, n, pins.txd, pins.gnd, 1e-7);
        if (vcc - gnd < 3.0) {
          this.stampG(A, n, pins.canh, pins.gnd, 1e-5);
          this.stampG(A, n, pins.canl, pins.gnd, 1e-5);
          return;
        }
        // Dominant when TXD pulled LOW (< 1.8V), Recessive when TXD HIGH or floating
        const dominant = V[pins.txd] - gnd < 1.8;
        const vCanH = dominant ? 3.5 : 2.5;
        const vCanL = dominant ? 1.5 : 2.5;
        this.stampThevenin(A, bVec, n, pins.canh, pins.gnd, vCanH, dominant ? 25 : 2500);
        this.stampThevenin(A, bVec, n, pins.canl, pins.gnd, vCanL, dominant ? 25 : 2500);

        const busDiff = V[pins.canh] - V[pins.canl];
        const rxdLow = busDiff > 0.9;
        this.stampThevenin(A, bVec, n, pins.rxd, pins.gnd, rxdLow ? 0.1 : vcc - gnd - 0.1, 30);
        return;
      }
    }
  }

  private updateAndMeasureComponent(
    comp: PlacedComponent,
    pins: Record<string, number>,
    V: Float64Array,
    dt: number,
    psu: BenchPSUState,
    psuEffectiveV: number,
    sigGen: SignalGenState
  ): ComponentRuntimeState {
    const def = COMPONENT_CATALOG[comp.type];
    const p = comp.params;
    const pinVoltages: Record<string, number> = {};
    const pinCurrents: Record<string, number> = {};
    for (const pin of def.pins) {
      pinVoltages[pin.id] = V[pins[pin.id]] ?? 0;
      pinCurrents[pin.id] = 0;
    }

    let current = 0;
    let voltageDrop = 0;
    let power = 0;
    let statusText = '正常';

    const result: ComponentRuntimeState = {
      id: comp.id,
      pinVoltages,
      current: 0,
      pinCurrents,
      voltageDrop: 0,
      power: 0,
      statusText,
    };

    switch (comp.type) {
      case 'ground':
        statusText = '0.00 V (参考地)';
        break;

      case 'resistor': {
        const extra = comp.hiddenFault === 'high_resistance' ? Math.max(1, Number(comp.faultResistanceOhm ?? 10000)) : 0;
        const r = comp.hiddenFault === 'open' ? 1e9 : Math.max(0.05, Number(p.resistance ?? 330)) + extra;
        voltageDrop = pinVoltages['1'] - pinVoltages['2'];
        current = comp.hiddenFault === 'open' ? 0 : voltageDrop / r;
        pinCurrents['1'] = current;
        pinCurrents['2'] = -current;
        power = Math.abs(voltageDrop * current);
        statusText = `${(current * 1000).toFixed(2)} mA · ${power.toFixed(3)} W`;
        break;
      }

      case 'thermistor': {
        const temp = Number(p.temperatureC ?? 25);
        const r = evalNtcResistance(Number(p.r25 ?? 2500), Number(p.beta ?? 3950), temp);
        voltageDrop = pinVoltages['1'] - pinVoltages['2'];
        current = voltageDrop / r;
        pinCurrents['1'] = current;
        pinCurrents['2'] = -current;
        power = Math.abs(voltageDrop * current);
        statusText = `${temp}℃ → R=${r >= 1000 ? `${(r / 1000).toFixed(2)}kΩ` : `${r.toFixed(0)}Ω`}`;
        break;
      }

      case 'ldr': {
        const lux = Number(p.lightPct ?? 50);
        const r = evalLdrResistance(lux);
        voltageDrop = pinVoltages['1'] - pinVoltages['2'];
        current = voltageDrop / r;
        pinCurrents['1'] = current;
        pinCurrents['2'] = -current;
        power = Math.abs(voltageDrop * current);
        statusText = `光照 ${lux}% → R=${r >= 1000 ? `${(r / 1000).toFixed(1)}kΩ` : `${r.toFixed(0)}Ω`}`;
        break;
      }

      case 'potentiometer': {
        const rTot = Math.max(10, Number(p.resistance ?? 10000));
        const alpha = Math.max(0.01, Math.min(0.99, Number(p.positionPct ?? 50) / 100));
        const iA = (pinVoltages.a - pinVoltages.w) / (rTot * alpha);
        const iB = (pinVoltages.b - pinVoltages.w) / (rTot * (1 - alpha));
        pinCurrents.a = iA;
        pinCurrents.b = iB;
        pinCurrents.w = -(iA + iB);
        current = iA;
        voltageDrop = pinVoltages.w - pinVoltages.b;
        power = Math.abs((pinVoltages.a - pinVoltages.w) * iA) + Math.abs((pinVoltages.b - pinVoltages.w) * iB);
        statusText = `位置 ${Math.round(alpha * 100)}% · Vw=${pinVoltages.w.toFixed(2)}V`;
        break;
      }

      case 'switch':
      case 'pushbutton': {
        const on = comp.type === 'switch' ? Boolean(p.closed) : Boolean(p.pressed);
        voltageDrop = pinVoltages['1'] - pinVoltages['2'];
        const rSw = comp.hiddenFault === 'high_resistance' ? Math.max(1, Number(comp.faultResistanceOhm ?? 55)) : 0.05;
        current = on && comp.hiddenFault !== 'open' ? voltageDrop / rSw : 0;
        pinCurrents['1'] = current;
        pinCurrents['2'] = -current;
        power = Math.abs(voltageDrop * current);
        statusText = on ? `闭合 (${(current * 1000).toFixed(1)} mA)` : '断开';
        break;
      }

      case 'fuse': {
        const rating = Number(p.ratingA ?? 1.0);
        const hiddenOpen = comp.hiddenFault === 'open';
        const rFuse = comp.hiddenFault === 'high_resistance' ? Math.max(1, Number(comp.faultResistanceOhm ?? 35)) : 0.05;
        if (!p.blown && !this.mem.fuseBlown.get(comp.id)) {
          voltageDrop = pinVoltages['1'] - pinVoltages['2'];
          current = hiddenOpen ? 0 : voltageDrop / rFuse;
          if (!hiddenOpen && Math.abs(current) > rating * 1.15) {
            this.mem.fuseBlown.set(comp.id, true);
            p.blown = true;
          }
        } else {
          if (!p.blown) this.mem.fuseBlown.set(comp.id, false);
          voltageDrop = pinVoltages['1'] - pinVoltages['2'];
          current = 0;
        }
        const blown = Boolean(this.mem.fuseBlown.get(comp.id));
        pinCurrents['1'] = current;
        pinCurrents['2'] = -current;
        power = Math.abs(voltageDrop * current);
        result.fuseBlown = blown;
        statusText = blown ? `已熔断 (> ${rating}A)` : `${(Math.abs(current) * 1000).toFixed(1)} mA / ${rating}A`;
        break;
      }

      case 'capacitor':
      case 'electrolytic_cap': {
        const k1 = comp.type === 'capacitor' ? '1' : 'pos';
        const k2 = comp.type === 'capacitor' ? '2' : 'neg';
        const cF = Math.max(1e-9, Number(p.capacitanceUf ?? 10) * 1e-6);
        const vPrev = this.mem.capVoltage.get(comp.id) ?? 0;
        const vNow = pinVoltages[k1] - pinVoltages[k2];
        current = (cF / dt) * (vNow - vPrev);
        this.mem.capVoltage.set(comp.id, vNow);
        pinCurrents[k1] = current;
        pinCurrents[k2] = -current;
        voltageDrop = vNow;
        result.capVoltage = vNow;
        const vScale = Number(p.voltageRating ?? 12);
        result.capChargeRatio = Math.max(0, Math.min(1, Math.abs(vNow) / Math.min(12, vScale)));
        const dir = current > 1e-4 ? '充电中' : current < -1e-4 ? '放电中' : '稳态';
        statusText = `Vc=${vNow.toFixed(2)}V · ${dir}`;
        break;
      }

      case 'inductor': {
        const lH = Math.max(1e-6, Number(p.inductanceMh ?? 100) * 1e-3);
        const rs = Math.max(0.1, Number(p.seriesResistance ?? 2));
        const iPrev = this.mem.indCurrent.get(comp.id) ?? 0;
        voltageDrop = pinVoltages['1'] - pinVoltages['2'];
        const rL = lH / dt;
        current = (voltageDrop + rL * iPrev) / (rs + rL);
        this.mem.indCurrent.set(comp.id, current);
        pinCurrents['1'] = current;
        pinCurrents['2'] = -current;
        statusText = `IL=${(current * 1000).toFixed(1)} mA · VL=${voltageDrop.toFixed(2)}V`;
        break;
      }

      case 'dc_source':
      case 'battery':
      case 'bench_psu':
      case 'ac_source':
      case 'sig_gen': {
        const pKey = comp.type === 'sig_gen' ? 'out' : 'pos';
        const nKey = comp.type === 'sig_gen' ? 'gnd' : 'neg';
        voltageDrop = pinVoltages[pKey] - pinVoltages[nKey];
        let vIdeal = 0;
        let rInt = 0.08;
        if (comp.type === 'dc_source') {
          vIdeal = Number(p.voltage ?? 12);
          rInt = 0.06;
        } else if (comp.type === 'battery') {
          vIdeal = Number(p.voltage ?? 12.6);
          rInt = Math.max(0.05, Number(p.internalResistance ?? 0.15));
        } else if (comp.type === 'bench_psu') {
          vIdeal = psu.enabled ? psuEffectiveV : 0;
          rInt = psu.enabled ? 0.08 : 1e6;
        } else if (comp.type === 'ac_source') {
          vIdeal = Number(p.amplitude ?? 8) * Math.sin(2 * Math.PI * Number(p.frequency ?? 5) * this.simTime);
        } else if (comp.type === 'sig_gen') {
          vIdeal = evalSignalGenVoltage(sigGen, this.simTime);
          rInt = sigGen.enabled ? 5 : 50;
        }
        // Current leaving positive terminal (positive when delivering power!)
        const iDeliver = (vIdeal - voltageDrop) / rInt;
        current = iDeliver;
        pinCurrents[pKey] = -iDeliver; // Current leaving pin = negative entering pin
        pinCurrents[nKey] = iDeliver;
        power = Math.abs(voltageDrop * iDeliver);
        statusText = `${voltageDrop.toFixed(2)}V · ${(iDeliver * 1000).toFixed(1)} mA`;
        break;
      }

      case 'dc_motor': {
        const ra = Math.max(1, Number(p.armatureResistance ?? 12));
        const omegaPrev = this.mem.motorOmega.get(comp.id) ?? 0;
        const ke = 0.032;
        const kt = 0.065;
        const damping = 0.00009;
        const inertia = 0.000075;
        voltageDrop = pinVoltages.pos - pinVoltages.neg;
        current = (voltageDrop - ke * omegaPrev) / ra;
        const alpha = (kt * current - damping * omegaPrev) / inertia;
        const omegaNow = omegaPrev + alpha * dt;
        const angleNow = (this.mem.motorAngle.get(comp.id) ?? 0) + omegaNow * dt;
        this.mem.motorOmega.set(comp.id, omegaNow);
        this.mem.motorAngle.set(comp.id, angleNow);
        pinCurrents.pos = current;
        pinCurrents.neg = -current;
        power = Math.abs(voltageDrop * current);
        const rpm = (omegaNow * 60) / (Math.PI * 2);
        result.motorRpm = rpm;
        result.motorAngle = angleNow;
        const dir = rpm > 15 ? '正转' : rpm < -15 ? '反转' : '静止';
        statusText = `${dir} ${Math.abs(Math.round(rpm))} RPM · ${(current * 1000).toFixed(0)} mA`;
        break;
      }

      case 'bulb': {
        const rNom = Math.max(2, Number(p.resistance ?? 24));
        const extra = comp.hiddenFault === 'high_resistance' ? Math.max(1, Number(comp.faultResistanceOhm ?? 120)) : 0;
        const rEff = comp.hiddenFault === 'open' ? 1e9 : rNom + extra;
        const vNom = Math.max(1, Number(p.nominalVoltage ?? 12));
        voltageDrop = pinVoltages['1'] - pinVoltages['2'];
        current = comp.hiddenFault === 'open' ? 0 : voltageDrop / rEff;
        pinCurrents['1'] = current;
        pinCurrents['2'] = -current;
        power = Math.abs(voltageDrop * current);
        const pNom = (vNom * vNom) / rNom;
        result.bulbGlow = comp.hiddenFault === 'open' ? 0 : Math.min(1.6, power / Math.max(0.1, pNom));
        statusText = result.bulbGlow > 0.08 ? `点亮 · ${power.toFixed(2)}W (${(current * 1000).toFixed(0)}mA)` : '熄灭';
        break;
      }

      case 'buzzer': {
        const r = Math.max(40, Number(p.resistance ?? 240));
        const freq = Number(p.frequencyHz ?? 2200);
        voltageDrop = pinVoltages.pos - pinVoltages.neg;
        current = comp.hiddenFault === 'open' ? 0 : voltageDrop / r;
        pinCurrents.pos = current;
        pinCurrents.neg = -current;
        power = Math.abs(voltageDrop * current);
        const vol = comp.hiddenFault === 'open' ? 0 : voltageDrop > 2.2 ? Math.min(1, (voltageDrop - 2.0) / 8.0) : 0;
        result.buzzerVolume = vol;
        result.buzzerFreq = freq;
        statusText = vol > 0.05 ? `鸣响 ${freq}Hz (${voltageDrop.toFixed(1)}V)` : '静音';
        break;
      }

      case 'relay': {
        const vCoilRated = Number(p.coilVoltage ?? 12);
        const rCoil = Math.max(10, Number(p.coilResistance ?? 120));
        const vCoil = Math.abs(pinVoltages['85'] - pinVoltages['86']);
        const coilDead = comp.hiddenFault === 'coil_open' || comp.hiddenFault === 'open';
        const prevEn = Boolean(this.mem.relayEnergized.get(comp.id));
        const energized = coilDead ? false : prevEn ? vCoil > vCoilRated * 0.3 : vCoil >= vCoilRated * 0.62;
        this.mem.relayEnergized.set(comp.id, energized);

        const rNo = comp.hiddenFault === 'contact_oxidized' ? Math.max(2, Number(comp.faultResistanceOhm ?? 65)) : 0.08;
        const iCoil = coilDead ? 0 : (pinVoltages['85'] - pinVoltages['86']) / rCoil;
        const iNo = energized ? (pinVoltages['30'] - pinVoltages['87']) / rNo : 0;
        const iNc = !energized ? (pinVoltages['30'] - pinVoltages['87a']) / 0.08 : 0;
        pinCurrents['85'] = iCoil;
        pinCurrents['86'] = -iCoil;
        pinCurrents['30'] = iNo + iNc;
        pinCurrents['87'] = -iNo;
        pinCurrents['87a'] = -iNc;
        const iContact = energized ? iNo : iNc;
        current = Math.abs(iContact) > Math.abs(iCoil) ? iContact : iCoil;
        voltageDrop = vCoil;
        power =
          Math.abs((pinVoltages['85'] - pinVoltages['86']) * iCoil) +
          Math.abs((pinVoltages['30'] - pinVoltages['87']) * iNo) +
          Math.abs((pinVoltages['30'] - pinVoltages['87a']) * iNc);
        result.relayEnergized = energized;
        statusText = energized ? `吸合 (30→87 导通)` : `释放 (30→87a 常闭)`;
        break;
      }

      case 'diode': {
        const vd = pinVoltages.a - pinVoltages.k;
        const id = comp.hiddenFault === 'open' ? 0 : evalDiodeCompanion(vd, Number(p.vf ?? 0.7), 1.2).id;
        current = id;
        voltageDrop = vd;
        pinCurrents.a = id;
        pinCurrents.k = -id;
        power = Math.abs(vd * id);
        statusText = id > 0.0005 ? `正向导通 (${(id * 1000).toFixed(1)} mA)` : `截止 (${vd.toFixed(2)}V)`;
        break;
      }

      case 'led': {
        const vf = LED_VF[String(p.color ?? 'red')] ?? 1.9;
        const maxMa = Number(p.maxCurrentMa ?? 30);
        const vd = pinVoltages.a - pinVoltages.k;
        const { id } = evalDiodeCompanion(vd, vf, 8.0, 0.06);
        current = id;
        voltageDrop = vd;
        pinCurrents.a = id;
        pinCurrents.k = -id;
        power = Math.abs(vd * id);
        const iMa = id * 1000;
        result.ledBrightness = Math.max(0, Math.min(1.5, iMa / 15));
        result.ledOvercurrent = iMa > maxMa;
        if (iMa > maxMa) statusText = `过流警告! ${iMa.toFixed(1)} mA (> ${maxMa}mA)`;
        else if (iMa > 0.5) statusText = `点亮 · ${iMa.toFixed(1)} mA (${vd.toFixed(2)}V)`;
        else if (vd < -0.5) statusText = `反向截止 (${vd.toFixed(2)}V)`;
        else statusText = `未导通 (${vd.toFixed(2)}V)`;
        break;
      }

      case 'zener': {
        const vz = Number(p.vz ?? 5.1);
        const vd = pinVoltages.a - pinVoltages.k;
        const fwd = evalDiodeCompanion(vd, 0.7, 1.5);
        const rev = evalDiodeCompanion(-vd, vz, 3.5, 0.05);
        const iAK = fwd.id - rev.id;
        current = iAK;
        voltageDrop = pinVoltages.k - pinVoltages.a; // Show reverse Zener voltage!
        pinCurrents.a = iAK;
        pinCurrents.k = -iAK;
        power = Math.abs(vd * iAK);
        if (rev.id > 0.0005) statusText = `稳压工作 · Vz=${voltageDrop.toFixed(2)}V (${(rev.id * 1000).toFixed(1)} mA)`;
        else if (fwd.id > 0.0005) statusText = `正向导通 (${(fwd.id * 1000).toFixed(1)} mA)`;
        else statusText = `截止 (${voltageDrop.toFixed(2)}V)`;
        break;
      }

      case 'photodiode': {
        const vd = pinVoltages.a - pinVoltages.k;
        const fwd = evalDiodeCompanion(vd, 0.65, 4.0);
        const iPhoto = (Math.max(0, Math.min(100, Number(p.lightPct ?? 50))) / 100) * 0.005;
        current = fwd.id - iPhoto;
        voltageDrop = vd;
        pinCurrents.a = current;
        pinCurrents.k = -current;
        statusText = `光电流 ${(iPhoto * 1000).toFixed(2)} mA`;
        break;
      }

      case 'bridge_rectifier': {
        const vf = Number(p.vf ?? 0.7);
        const d1 = evalDiodeCompanion(pinVoltages.ac1 - pinVoltages.pos, vf, 1.2).id;
        const d2 = evalDiodeCompanion(pinVoltages.ac2 - pinVoltages.pos, vf, 1.2).id;
        const d3 = evalDiodeCompanion(pinVoltages.neg - pinVoltages.ac1, vf, 1.2).id;
        const d4 = evalDiodeCompanion(pinVoltages.neg - pinVoltages.ac2, vf, 1.2).id;
        pinCurrents.ac1 = d1 - d3;
        pinCurrents.ac2 = d2 - d4;
        pinCurrents.pos = -(d1 + d2);
        pinCurrents.neg = d3 + d4;
        current = d1 + d2;
        voltageDrop = pinVoltages.pos - pinVoltages.neg;
        power =
          Math.abs((pinVoltages.ac1 - pinVoltages.pos) * d1) +
          Math.abs((pinVoltages.ac2 - pinVoltages.pos) * d2) +
          Math.abs((pinVoltages.neg - pinVoltages.ac1) * d3) +
          Math.abs((pinVoltages.neg - pinVoltages.ac2) * d4);
        statusText = `整流输出 ${voltageDrop.toFixed(2)}V · ${(current * 1000).toFixed(1)} mA`;
        break;
      }

      case 'npn': {
        const beta = Math.max(10, Number(p.beta ?? 120));
        const vbe = pinVoltages.b - pinVoltages.e;
        const vbc = pinVoltages.b - pinVoltages.c;
        const vce = pinVoltages.c - pinVoltages.e;
        const ibe = evalDiodeCompanion(vbe, 0.79, 15.0, 0.026).id;
        const ibc = evalDiodeCompanion(vbc, 0.66, 8.0, 0.026).id;
        const ib = ibe + ibc;
        const ic = beta * ibe - (1 + 0.96 * beta) * ibc;
        pinCurrents.b = ib;
        pinCurrents.c = ic;
        pinCurrents.e = -(ib + ic);
        current = ic;
        voltageDrop = vce;
        power = Math.abs(vce * ic) + Math.abs(vbe * ib);
        const mode = ibe < 1e-5 ? '截止' : vbc > 0.35 ? '饱和导通' : '放大区';
        statusText = `${mode} · Ic=${(ic * 1000).toFixed(1)}mA · Vce=${vce.toFixed(2)}V`;
        break;
      }

      case 'pnp': {
        const beta = Math.max(10, Number(p.beta ?? 120));
        const veb = pinVoltages.e - pinVoltages.b;
        const vcb = pinVoltages.c - pinVoltages.b;
        const vec = pinVoltages.e - pinVoltages.c;
        const ieb = evalDiodeCompanion(veb, 0.79, 15.0, 0.026).id;
        const icb = evalDiodeCompanion(vcb, 0.66, 8.0, 0.026).id;
        const ib = -(ieb + icb);
        const ic = -(beta * ieb - (1 + 0.96 * beta) * icb);
        pinCurrents.b = ib;
        pinCurrents.c = ic;
        pinCurrents.e = -(ib + ic);
        current = -ic;
        voltageDrop = vec;
        power = Math.abs(vec * current);
        const mode = ieb < 1e-5 ? '截止' : vcb > 0.35 ? '饱和导通' : '放大区';
        statusText = `${mode} · Ic=${(current * 1000).toFixed(1)}mA · Vec=${vec.toFixed(2)}V`;
        break;
      }

      case 'nmos': {
        const vth = Number(p.vth ?? 2.2);
        const rdsOn = Math.max(0.05, Number(p.rdsOn ?? 0.15));
        const vgs = pinVoltages.g - pinVoltages.s;
        const vds = pinVoltages.d - pinVoltages.s;
        const sVal = 1 / (1 + Math.exp(-(vgs - vth) / 0.25));
        const gCh = 1e-8 + sVal * (1 / rdsOn);
        const bodyId = evalDiodeCompanion(-vds, 0.72, 1.5).id;
        const id = gCh * vds - bodyId;
        pinCurrents.g = 0;
        pinCurrents.d = id;
        pinCurrents.s = -id;
        current = id;
        voltageDrop = vds;
        power = Math.abs(vds * id);
        statusText = vgs > vth ? `导通 (Vgs=${vgs.toFixed(1)}V · Id=${(id * 1000).toFixed(0)}mA)` : `关断 (Vgs=${vgs.toFixed(1)}V)`;
        break;
      }

      case 'pmos': {
        const vth = Number(p.vth ?? 2.2);
        const rdsOn = Math.max(0.05, Number(p.rdsOn ?? 0.2));
        const vsg = pinVoltages.s - pinVoltages.g;
        const vsd = pinVoltages.s - pinVoltages.d;
        const sVal = 1 / (1 + Math.exp(-(vsg - vth) / 0.25));
        const gCh = 1e-8 + sVal * (1 / rdsOn);
        const bodyId = evalDiodeCompanion(-vsd, 0.72, 1.5).id;
        const isd = gCh * vsd - bodyId;
        pinCurrents.g = 0;
        pinCurrents.s = isd;
        pinCurrents.d = -isd;
        current = isd;
        voltageDrop = vsd;
        power = Math.abs(vsd * isd);
        statusText = vsg > vth ? `导通 (Vsg=${vsg.toFixed(1)}V · Id=${(isd * 1000).toFixed(0)}mA)` : `关断 (Vsg=${vsg.toFixed(1)}V)`;
        break;
      }

      case 'lm358': {
        const vcc = pinVoltages.vcc;
        const gnd = pinVoltages.gnd;
        const vRailSpan = vcc - gnd;
        voltageDrop = pinVoltages.out - gnd;
        if (vRailSpan >= 1.5) {
          const vMin = gnd + 0.05;
          const vMax = vcc - 1.15;
          const vMid = 0.5 * (vMin + vMax);
          const vDiff = pinVoltages.in_p - pinVoltages.in_n;
          const vLinear = vMid + 12000 * vDiff;
          const vTarget = Math.max(vMin, Math.min(vMax, vLinear));
          const iOut = (vTarget - pinVoltages.out) / 35;
          const iQ = vRailSpan / 12000;
          const iIn = (pinVoltages.in_p - pinVoltages.in_n) * 1e-7;
          pinCurrents.in_p = iIn;
          pinCurrents.in_n = -iIn;
          pinCurrents.out = -iOut;
          pinCurrents.vcc = iQ;
          pinCurrents.gnd = -(iQ - iOut);
          current = iOut;
          const vDropStage = iOut >= 0 ? Math.max(0, vcc - pinVoltages.out) : Math.max(0, pinVoltages.out - gnd);
          power = Math.abs(vRailSpan * iQ) + Math.abs(vDropStage * iOut);
          const satTag =
            pinVoltages.out >= vMax - 0.12 && vLinear > vMax
              ? '正饱和'
              : pinVoltages.out <= vMin + 0.12 && vLinear < vMin
                ? '负饱和'
                : '线性';
          statusText = `OUT=${pinVoltages.out.toFixed(2)}V (${satTag} · Iout=${(iOut * 1000).toFixed(1)}mA)`;
        } else {
          statusText = `未供电 (VCC-GND=${vRailSpan.toFixed(1)}V)`;
        }
        break;
      }

      case 'comparator': {
        const vcc = pinVoltages.vcc;
        const gnd = pinVoltages.gnd;
        const vSpan = vcc - gnd;
        const halfHyst = Number(p.hysteresisMv ?? 40) * 0.5 * 1e-3;
        const prev = Boolean(this.mem.compHigh.get(comp.id));
        const diff = pinVoltages.in_p - pinVoltages.in_n;
        const hi = prev ? diff > -halfHyst : diff > halfHyst;
        this.mem.compHigh.set(comp.id, hi);
        const stage = String(p.outputStage ?? 'push_pull');
        voltageDrop = pinVoltages.out - gnd;
        if (vSpan >= 1.5) {
          const iQ = vSpan / 15000;
          let iOut = 0;
          if (stage === 'open_collector') {
            iOut = hi ? -(pinVoltages.out - gnd) * 1e-7 : ((gnd + 0.08) - pinVoltages.out) / 12;
          } else {
            const vIdeal = hi ? vcc - 0.15 : gnd + 0.08;
            iOut = (vIdeal - pinVoltages.out) / 25;
          }
          pinCurrents.out = -iOut;
          pinCurrents.vcc = iQ;
          pinCurrents.gnd = -(iQ - iOut);
          current = iOut;
          const vDropOut = iOut >= 0 ? Math.max(0, vcc - pinVoltages.out) : Math.max(0, pinVoltages.out - gnd);
          power = Math.abs(vSpan * iQ) + Math.abs(vDropOut * iOut);
          if (stage === 'open_collector') {
            statusText = hi
              ? `开集高阻/上拉高 (${pinVoltages.out.toFixed(2)}V)`
              : `开集导通灌流 (${pinVoltages.out.toFixed(2)}V · 灌流${(Math.abs(iOut) * 1000).toFixed(1)}mA)`;
          } else {
            statusText = hi
              ? `输出高 (${pinVoltages.out.toFixed(2)}V · ${(iOut * 1000).toFixed(1)}mA)`
              : `输出低 (${pinVoltages.out.toFixed(2)}V)`;
          }
        } else {
          statusText = '未供电';
        }
        break;
      }

      case 'ne555': {
        const vcc = pinVoltages.vcc;
        const gnd = pinVoltages.gnd;
        const vSpan = vcc - gnd;
        if (vSpan >= 2.5) {
          const vCtrl = pinVoltages.ctrl;
          const vLowTh = gnd + (vCtrl - gnd) * 0.5;
          let qHigh = this.mem.ne555High.get(comp.id) ?? true;
          const resetConnected = pins.reset !== undefined && pinVoltages.reset < gnd + 0.7 && Math.abs(pinVoltages.reset - gnd) < 0.7 && pins.reset === pins.gnd;
          if (resetConnected) {
            qHigh = false;
          } else if (pinVoltages.trig < vLowTh) {
            qHigh = true;
          } else if (pinVoltages.thres > vCtrl) {
            qHigh = false;
          }
          this.mem.ne555High.set(comp.id, qHigh);
          result.ne555OutHigh = qHigh;
          const vIdealOut = qHigh ? vcc - 1.1 : gnd + 0.12;
          const iOut = (vIdealOut - pinVoltages.out) / 28;
          const iDiv = (vcc - pinVoltages.ctrl) / 5000;
          const iDisch = qHigh ? 0 : (pinVoltages.disch - gnd) / 12;
          pinCurrents.out = -iOut;
          pinCurrents.disch = iDisch;
          pinCurrents.vcc = iDiv + Math.max(0, iOut);
          pinCurrents.gnd = -(iDiv + iDisch + Math.max(0, -iOut));
          current = iOut;
          voltageDrop = pinVoltages.out - gnd;
          power = Math.abs(vSpan * iDiv) + Math.abs((vIdealOut - pinVoltages.out) * iOut) + Math.abs((pinVoltages.disch - gnd) * iDisch);
          statusText = qHigh ? `OUT=高 (${voltageDrop.toFixed(1)}V · 充电)` : `OUT=低 (${voltageDrop.toFixed(1)}V · 放电)`;
        } else {
          statusText = '未供电 (需接 Pin 8 VCC / Pin 1 GND)';
        }
        break;
      }

      case 'logic_gate': {
        const vcc = pinVoltages.vcc;
        const gnd = pinVoltages.gnd;
        const vSpan = vcc - gnd;
        const gt = String(p.gateType ?? 'AND');
        voltageDrop = pinVoltages.y - gnd;
        if (vSpan >= 1.5) {
          const thresh = gnd + 0.5 * vSpan;
          const aHi = pinVoltages.a > thresh;
          const bHi = pinVoltages.b > thresh;
          let yHi = false;
          if (gt === 'AND') yHi = aHi && bHi;
          else if (gt === 'OR') yHi = aHi || bHi;
          else if (gt === 'NAND') yHi = !(aHi && bHi);
          else if (gt === 'NOR') yHi = !(aHi || bHi);
          else if (gt === 'XOR') yHi = aHi !== bHi;
          else if (gt === 'NOT') yHi = !aHi;
          const vIdeal = yHi ? vcc - 0.1 : gnd + 0.05;
          const iOut = (vIdeal - pinVoltages.y) / 35;
          const iQ = vSpan / 20000;
          pinCurrents.y = -iOut;
          pinCurrents.vcc = iQ + Math.max(0, iOut);
          pinCurrents.gnd = -(iQ + Math.max(0, -iOut));
          current = iOut;
          power = Math.abs(vSpan * iQ) + Math.abs((vIdeal - pinVoltages.y) * iOut);
          statusText = `${gt} → Y=${yHi ? '1 (高)' : '0 (低)'} ${pinVoltages.y.toFixed(2)}V`;
        } else {
          statusText = `${gt} · 未供电`;
        }
        break;
      }

      case 'regulator': {
        voltageDrop = pinVoltages.out - pinVoltages.gnd;
        const vIn = pinVoltages.in - pinVoltages.gnd;
        const vReg = vIn <= 0.6 ? 0 : Math.min(Number(p.vOut ?? 5.0), Math.max(0, vIn - Number(p.dropout ?? 1.8)));
        const iOut = (vReg - voltageDrop) / 0.4;
        const iQ = Math.max(0, vIn) / 2500;
        pinCurrents.out = -iOut;
        pinCurrents.in = iOut + iQ;
        pinCurrents.gnd = -iQ;
        current = iOut;
        power = Math.abs((vIn - voltageDrop) * Math.max(0, iOut)) + Math.abs(vIn * iQ);
        statusText = `Vin=${vIn.toFixed(1)}V → Vout=${voltageDrop.toFixed(2)}V (${(iOut * 1000).toFixed(1)}mA)`;
        break;
      }

      case 'mcu': {
        const duty = Number(p.pwmDuty ?? 50);
        const freq = Number(p.pwmFreq ?? 50);
        voltageDrop = pinVoltages.pwm - pinVoltages.gnd;
        const high = Boolean(p.pwmEnabled ?? true) && ((this.simTime * freq) % 1) < duty / 100;
        const iPwm = ((high ? 5.0 : 0.05) - voltageDrop) / 18;
        const iVcc = (5.0 - (pinVoltages.vcc - pinVoltages.gnd)) / 0.5;
        pinCurrents.pwm = -iPwm;
        pinCurrents.vcc = -iVcc;
        pinCurrents.gnd = iPwm + iVcc;
        current = iPwm;
        power = Math.abs(voltageDrop * iPwm) + 0.08;
        statusText = `PWM ${duty}%@${freq}Hz · ADC=${pinVoltages.adc.toFixed(2)}V`;
        break;
      }

      case 'can_transceiver': {
        const vcc = pinVoltages.vcc;
        const gnd = pinVoltages.gnd;
        const vSpan = vcc - gnd;
        const diff = pinVoltages.canh - pinVoltages.canl;
        voltageDrop = diff;
        if (vSpan >= 3.0) {
          const dominant = pinVoltages.txd - gnd < 1.8;
          const rBus = dominant ? 25 : 2500;
          const iH = ((dominant ? 3.5 : 2.5) + gnd - pinVoltages.canh) / rBus;
          const iL = ((dominant ? 1.5 : 2.5) + gnd - pinVoltages.canl) / rBus;
          const iQ = vSpan / 500;
          pinCurrents.canh = -iH;
          pinCurrents.canl = -iL;
          pinCurrents.vcc = iQ + Math.max(0, iH);
          pinCurrents.gnd = -(iQ + Math.max(0, -iL));
          current = iH;
          power = Math.abs(vSpan * iQ) + Math.abs(diff * iH);
          statusText = diff > 0.9 ? `显性态 (ΔV=${diff.toFixed(2)}V)` : `隐性态 (ΔV=${diff.toFixed(2)}V)`;
        } else {
          statusText = '未供电 (需 5V)';
        }
        break;
      }
    }

    result.current = current;
    result.voltageDrop = voltageDrop;
    result.power = power;
    result.statusText = statusText;
    return result;
  }

  /**
   * Computes realistic per-wire current flow magnitude & direction from KCL on each electrical net!
   * Uses the graph Laplacian inside each wire-connected component so parallel branches carry
   * their exact individual branch currents and main trunk wires carry their exact sum!
   */
  private computeWireStates(
    doc: CircuitDocument,
    net: BuiltNetlist,
    V: Float64Array,
    compStates: Map<string, ComponentRuntimeState>
  ): Map<string, WireRuntimeState> {
    const wireStates = new Map<string, WireRuntimeState>();
    if (doc.wires.length === 0) return wireStates;

    // Collect net current injection at each endpointKey:
    // If a component draws +I into its pin, then the net injects -I at that pin endpoint.
    const endpointInjection = new Map<string, number>();
    for (const [compId, st] of compStates) {
      for (const [pinId, iIntoPin] of Object.entries(st.pinCurrents)) {
        const k = endpointKey({ kind: 'pin', componentId: compId, pinId });
        endpointInjection.set(k, (endpointInjection.get(k) ?? 0) - iIntoPin);
      }
    }

    // Group healthy wires into connected subgraphs of endpoints and solve unit-conductance KCL for flow;
    // Faulty wires (open / high_resistance) compute exact branch current directly and inject into adjacent nets!
    const adj = new Map<string, { to: string; wireIdx: number; dir: 1 | -1 }[]>();
    const vertices = new Set<string>();
    doc.wires.forEach((w, idx) => {
      const a = endpointKey(w.from);
      const b = endpointKey(w.to);
      if (w.hiddenFault === 'open' || w.hiddenFault === 'high_resistance') {
        const nA = net.endpointToNode.get(a) ?? 0;
        const nB = net.endpointToNode.get(b) ?? 0;
        const vA = V[nA] ?? 0;
        const vB = V[nB] ?? 0;
        const iFault =
          w.hiddenFault === 'open'
            ? 0
            : (vA - vB) / Math.max(0.5, Number(w.faultResistanceOhm ?? 45));
        wireStates.set(w.id, {
          wireId: w.id,
          nodeVoltage: w.hiddenFault === 'open' ? vA : 0.5 * (vA + vB),
          current: iFault,
        });
        endpointInjection.set(a, (endpointInjection.get(a) ?? 0) - iFault);
        endpointInjection.set(b, (endpointInjection.get(b) ?? 0) + iFault);
        return;
      }
      vertices.add(a);
      vertices.add(b);
      if (!adj.has(a)) adj.set(a, []);
      if (!adj.has(b)) adj.set(b, []);
      adj.get(a)!.push({ to: b, wireIdx: idx, dir: 1 });
      adj.get(b)!.push({ to: a, wireIdx: idx, dir: -1 });
    });

    const visited = new Set<string>();
    for (const startV of vertices) {
      if (visited.has(startV)) continue;
      // BFS component
      const compVerts: string[] = [];
      const queue = [startV];
      visited.add(startV);
      while (queue.length > 0) {
        const u = queue.shift()!;
        compVerts.push(u);
        for (const edge of adj.get(u) ?? []) {
          if (!visited.has(edge.to)) {
            visited.add(edge.to);
            queue.push(edge.to);
          }
        }
      }

      const m = compVerts.length;
      const vIdx = new Map<string, number>();
      compVerts.forEach((k, i) => vIdx.set(k, i));

      // Solve Laplacian L * phi = injection (fix vertex 0 phi=0) for exact KCL wire currents
      const kDim = Math.max(0, m - 1);
      const L = new Float64Array(kDim * kDim);
      const rhs = new Float64Array(kDim);

      const seenWire = new Set<number>();
      for (const u of compVerts) {
        const iu = vIdx.get(u)!;
        if (iu > 0) rhs[iu - 1] = endpointInjection.get(u) ?? 0;
        for (const edge of adj.get(u) ?? []) {
          if (seenWire.has(edge.wireIdx)) continue;
          seenWire.add(edge.wireIdx);
          const iv = vIdx.get(edge.to)!;
          if (iu > 0) L[(iu - 1) * kDim + (iu - 1)] += 1;
          if (iv > 0) L[(iv - 1) * kDim + (iv - 1)] += 1;
          if (iu > 0 && iv > 0) {
            L[(iu - 1) * kDim + (iv - 1)] -= 1;
            L[(iv - 1) * kDim + (iu - 1)] -= 1;
          }
        }
      }

      const phi = new Float64Array(m);
      if (kDim > 0) {
        const sol = solveLinearSystem(L, rhs, kDim);
        if (sol) {
          for (let i = 0; i < kDim; i++) phi[i + 1] = sol[i];
        }
      }

      for (const wIdx of seenWire) {
        const w = doc.wires[wIdx];
        const ka = endpointKey(w.from);
        const kb = endpointKey(w.to);
        const ia = vIdx.get(ka)!;
        const ib = vIdx.get(kb)!;
        const wireCurrent = phi[ia] - phi[ib]; // + means current flows from -> to
        const nodeId = net.endpointToNode.get(ka) ?? 0;
        wireStates.set(w.id, {
          wireId: w.id,
          nodeVoltage: V[nodeId] ?? 0,
          current: wireCurrent,
        });
      }
    }

    return wireStates;
  }
}
