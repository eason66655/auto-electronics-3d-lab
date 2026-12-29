import {
  analyzeOpAmps,
  inspectElectricalNode,
  solveACSmallSignal,
} from '../analysis/CircuitAnalysisEngine.ts';
import { ALL_EXPERIMENTS } from '../catalog/allExperiments.ts';
import { ANALOG_EXPERIMENTS_CATALOG } from '../catalog/analogExperimentsCatalog.ts';
import { EXPERIMENT_ANSWERS, gradeExperimentWork } from '../catalog/experimentGrading.ts';
import { evaluateDedicatedTheory } from '../catalog/experimentTheoryEngine.ts';
import { EXPERIMENTS_CATALOG } from '../catalog/experimentsCatalog.ts';
import { COMPONENT_KNOWLEDGE } from '../knowledge/componentKnowledge.ts';
import { CircuitSolver } from './CircuitSolver.ts';
import { computeScopeAutoStats } from '../ui/CircuitOscilloscope.ts';
import { generateRandomExamPaper, gradeExamPaper } from '../ui/ExamModeEngine.ts';
import { LearningProfileStore } from '../../game/LearningProfile.ts';
import type { BenchPSUState, CircuitDocument, ScopeSample, SignalGenState } from '../types.ts';

function cloneDoc(doc: CircuitDocument): CircuitDocument {
  return JSON.parse(JSON.stringify(doc));
}

function assert(cond: boolean, msg: string): void {
  if (!cond) {
    throw new Error(`ASSERTION FAILED: ${msg}`);
  }
}

const defaultPsu = (): BenchPSUState => ({
  enabled: true,
  targetVoltage: 12,
  currentLimit: 1.0,
  actualVoltage: 0,
  actualCurrent: 0,
  inCurrentLimit: false,
});

const defaultGen = (): SignalGenState => ({
  enabled: true,
  waveform: 'sine',
  frequency: 2,
  amplitude: 1.0,
  dcOffset: 1.5,
  dutyCycle: 50,
});

function runAllTests(): void {
  const results: string[] = [];

  // 1. Exp 1: LED current limiting
  {
    const solver = new CircuitSolver();
    const doc = cloneDoc(EXPERIMENTS_CATALOG[0].circuit);
    const snap = solver.step(doc, 0.002, defaultPsu(), defaultGen());
    const iLedMa = (snap.components.get('led1')!.current) * 1000;
    const vLed = snap.components.get('led1')!.voltageDrop;
    assert(iLedMa > 17 && iLedMa < 22, `Exp1 LED current expected ~19.5mA, got ${iLedMa.toFixed(2)}mA`);
    assert(vLed > 1.8 && vLed < 2.3, `Exp1 LED Vf expected ~2.0V, got ${vLed.toFixed(2)}V`);
    assert(snap.diagnostics.filter((d) => d.severity !== 'tip').length === 0, 'Exp1 should have 0 faults/overlimits');
    results.push(`PASS Exp01 LED: I=${iLedMa.toFixed(2)}mA, Vf=${vLed.toFixed(2)}V`);
  }

  // 2. Exp 2: Series-Parallel KCL/KVL
  {
    const solver = new CircuitSolver();
    const doc = cloneDoc(EXPERIMENTS_CATALOG[1].circuit);
    const snap = solver.step(doc, 0.002, defaultPsu(), defaultGen());
    const i1 = snap.components.get('r1')!.current * 1000;
    const i2 = snap.components.get('r2')!.current * 1000;
    const i3 = snap.components.get('r3')!.current * 1000;
    const vMid = snap.components.get('r2')!.pinVoltages['1'];
    assert(Math.abs(i1 - 6.0) < 0.05, `Exp2 I1 expected 6.0mA, got ${i1}`);
    assert(Math.abs(i2 - 3.0) < 0.05 && Math.abs(i3 - 3.0) < 0.05, `Exp2 I2/I3 expected 3.0mA, got ${i2}/${i3}`);
    assert(Math.abs(vMid - 6.0) < 0.05, `Exp2 Vmid expected 6.0V, got ${vMid}`);
    assert(Math.abs(i1 - (i2 + i3)) < 1e-4, 'Exp2 KCL mismatch');
    results.push(`PASS Exp02 KCL/KVL: I1=${i1.toFixed(2)}mA = I2(${i2.toFixed(2)}) + I3(${i3.toFixed(2)}), Vmid=${vMid.toFixed(2)}V`);
  }

  // 3. Exp 3: RC Transient exponential Vc(t=tau) = 10*(1 - e^-1) = 6.32V
  {
    const solver = new CircuitSolver();
    const doc = cloneDoc(EXPERIMENTS_CATALOG[2].circuit);
    const gen: SignalGenState = { enabled: true, waveform: 'pwm', frequency: 0.5, amplitude: 10, dcOffset: 0, dutyCycle: 90 };
    let snap = solver.step(doc, 0.002, defaultPsu(), gen);
    // Step to t = 0.22s (1 tau = 1k * 220uF)
    for (let k = 0; k < 109; k++) snap = solver.step(doc, 0.002, defaultPsu(), gen);
    const vc = snap.components.get('c1')!.capVoltage ?? 0;
    assert(Math.abs(vc - 6.32) < 0.3, `Exp3 RC Vc(tau) expected ~6.32V, got ${vc.toFixed(2)}V`);
    results.push(`PASS Exp03 RC Transient: Vc(t=τ=0.22s)=${vc.toFixed(2)}V (theory 6.32V)`);
  }

  // 4. Exp 4: Diode half-wave rectification
  {
    const solver = new CircuitSolver();
    const doc = cloneDoc(EXPERIMENTS_CATALOG[3].circuit);
    let maxV = -99, minV = 99;
    for (let k = 0; k < 167; k++) {
      const snap = solver.step(doc, 0.002, defaultPsu(), defaultGen());
      const vLoad = snap.components.get('r1')!.pinVoltages['1'];
      maxV = Math.max(maxV, vLoad);
      minV = Math.min(minV, vLoad);
    }
    assert(maxV > 6.8 && maxV < 7.6, `Exp4 peak expected ~7.3V, got ${maxV.toFixed(2)}V`);
    assert(minV >= -0.05 && minV < 0.05, `Exp4 negative half expected 0V, got ${minV.toFixed(3)}V`);
    results.push(`PASS Exp04 Diode Rectifier: Peak=${maxV.toFixed(2)}V, Min=${minV.toFixed(3)}V`);
  }

  // 5. Exp 5: Zener 5.1V Regulator
  {
    const solver = new CircuitSolver();
    const doc = cloneDoc(EXPERIMENTS_CATALOG[4].circuit);
    const snap = solver.step(doc, 0.002, defaultPsu(), defaultGen());
    const vOut = snap.components.get('rl')!.pinVoltages['1'];
    assert(vOut > 5.0 && vOut < 5.45, `Exp5 Zener expected ~5.2V, got ${vOut.toFixed(2)}V`);
    results.push(`PASS Exp05 Zener Regulator: Vin=12V -> Vout=${vOut.toFixed(2)}V`);
  }

  // 6. Exp 6 & 7: NPN & PNP switches
  {
    const sN = new CircuitSolver();
    const dN = cloneDoc(EXPERIMENTS_CATALOG[5].circuit);
    const snapOn = sN.step(dN, 0.002, defaultPsu(), defaultGen());
    const icOn = snapOn.components.get('led1')!.current * 1000;
    dN.components.find((c) => c.id === 'sw1')!.params.closed = false;
    const snapOff = sN.step(dN, 0.002, defaultPsu(), defaultGen());
    const icOff = snapOff.components.get('led1')!.current * 1000;
    assert(icOn > 15 && icOff < 0.2, `Exp6 NPN switch failed: ON=${icOn.toFixed(1)}mA, OFF=${icOff.toFixed(2)}mA`);

    const sP = new CircuitSolver();
    const dP = cloneDoc(EXPERIMENTS_CATALOG[6].circuit);
    const pOn = sP.step(dP, 0.002, defaultPsu(), defaultGen()).components.get('led1')!.current * 1000;
    dP.components.find((c) => c.id === 'sw1')!.params.closed = false;
    const pOff = sP.step(dP, 0.002, defaultPsu(), defaultGen()).components.get('led1')!.current * 1000;
    assert(pOn > 15 && pOff < 0.2, `Exp7 PNP switch failed: ON=${pOn.toFixed(1)}mA, OFF=${pOff.toFixed(2)}mA`);
    results.push(`PASS Exp06/07 NPN & PNP: NPN(${icOn.toFixed(1)}/${icOff.toFixed(2)}mA), PNP(${pOn.toFixed(1)}/${pOff.toFixed(2)}mA)`);
  }

  // 7. Exp 8 & 11: MOSFET Motor Drive & PWM Speed Control
  {
    const sM = new CircuitSolver();
    const dM = cloneDoc(EXPERIMENTS_CATALOG[7].circuit);
    let snap = sM.step(dM, 0.005, defaultPsu(), defaultGen());
    for (let k = 0; k < 80; k++) snap = sM.step(dM, 0.005, defaultPsu(), defaultGen());
    const rpmFull = snap.components.get('mot1')!.motorRpm ?? 0;
    assert(rpmFull > 1000, `Exp8 MOSFET motor expected >1000 RPM, got ${rpmFull.toFixed(0)}`);

    // PWM 25% vs 80%
    const runPwm = (duty: number) => {
      const s = new CircuitSolver();
      const d = cloneDoc(EXPERIMENTS_CATALOG[10].circuit);
      d.components.find((c) => c.id === 'mcu1')!.params.pwmDuty = duty;
      let sp = s.step(d, 0.002, defaultPsu(), defaultGen());
      for (let k = 0; k < 250; k++) sp = s.step(d, 0.002, defaultPsu(), defaultGen());
      return sp.components.get('mot1')!.motorRpm ?? 0;
    };
    const rpm25 = runPwm(25);
    const rpm80 = runPwm(80);
    assert(rpm80 > rpm25 * 1.8, `Exp11 PWM failed: 25%=${rpm25.toFixed(0)}, 80%=${rpm80.toFixed(0)}`);
    results.push(`PASS Exp08/11 MOSFET & PWM: Full=${rpmFull.toFixed(0)}RPM, PWM25%=${rpm25.toFixed(0)}RPM, PWM80%=${rpm80.toFixed(0)}RPM`);
  }

  // 8. Exp 9: LM358 Non-Inverting Amplifier (Gain = 3.0x)
  {
    const solver = new CircuitSolver();
    const doc = cloneDoc(EXPERIMENTS_CATALOG[8].circuit);
    // Pure DC 1.5V test (amplitude 0)
    const gen: SignalGenState = { enabled: true, waveform: 'sine', frequency: 2, amplitude: 0, dcOffset: 1.5, dutyCycle: 50 };
    const snap = solver.step(doc, 0.002, defaultPsu(), gen);
    const vOut = snap.components.get('u1')!.pinVoltages.out;
    assert(Math.abs(vOut - 4.5) < 0.08, `Exp9 LM358 expected 4.50V (3x 1.5V), got ${vOut.toFixed(3)}V`);
    results.push(`PASS Exp09 LM358 Op-Amp: Vin=1.50V -> Vout=${vOut.toFixed(3)}V (Gain=${(vOut / 1.5).toFixed(2)}x)`);
  }

  // 9. Exp 10: NE555 Astable Oscillation
  {
    const solver = new CircuitSolver();
    const doc = cloneDoc(EXPERIMENTS_CATALOG[9].circuit);
    let sawHigh = false;
    let sawLow = false;
    let transitions = 0;
    let prevHi: boolean | null = null;
    for (let k = 0; k < 400; k++) {
      const snap = solver.step(doc, 0.002, defaultPsu(), defaultGen());
      const hi = Boolean(snap.components.get('u555')!.ne555OutHigh);
      if (hi) sawHigh = true;
      else sawLow = true;
      if (prevHi !== null && prevHi !== hi) transitions++;
      prevHi = hi;
    }
    assert(sawHigh && sawLow && transitions >= 3, `Exp10 NE555 failed to oscillate: transitions=${transitions}`);
    results.push(`PASS Exp10 NE555 Oscillator: Self-oscillating cleanly (${transitions} state flips in 0.8s)`);
  }

  // 10. Exp 12: NTC Coolant Sensor + Alarm Comparator (Exact Steinhart-Hart 80.9°C threshold, 82.1°C trip / 79.6°C release)
  {
    const solver = new CircuitSolver();
    const doc = cloneDoc(EXPERIMENTS_CATALOG[11].circuit);
    const setTemp = (tempC: number) => {
      doc.components.find((c) => c.id === 'ntc1')!.params.temperatureC = tempC;
      let sp = solver.step(doc, 0.002, defaultPsu(), defaultGen());
      for (let i = 0; i < 4; i++) sp = solver.step(doc, 0.002, defaultPsu(), defaultGen());
      return sp;
    };
    const sp25 = setTemp(25);
    const v25 = sp25.components.get('ntc1')!.voltageDrop;
    const i25 = sp25.components.get('led1')!.current * 1000;
    const sp70 = setTemp(70);
    const v70 = sp70.components.get('ntc1')!.voltageDrop;
    const i70 = sp70.components.get('led1')!.current * 1000;
    const sp80 = setTemp(80);
    const i80 = sp80.components.get('led1')!.current * 1000;
    const sp83 = setTemp(83);
    const i83 = sp83.components.get('led1')!.current * 1000;
    const sp95 = setTemp(95);
    const v95 = sp95.components.get('ntc1')!.voltageDrop;
    const i95 = sp95.components.get('led1')!.current * 1000;
    const iCmpOut = sp95.components.get('cmp1')!.current * 1000;
    const sp78 = setTemp(78); // hysteresis release below 79.6°C
    const i78 = sp78.components.get('led1')!.current * 1000;
    assert(Math.abs(v25 - 2.5) < 0.02 && i25 < 0.2, `Exp12 25C failed: V=${v25.toFixed(2)}V I=${i25.toFixed(2)}mA`);
    assert(Math.abs(v70 - 0.75) < 0.03 && i70 < 0.2, `Exp12 70C must be OFF: V=${v70.toFixed(2)}V I=${i70.toFixed(2)}mA`);
    assert(i80 < 0.2 && i83 > 8 && i95 > 8 && Math.abs(v95 - 0.373) < 0.02, `Exp12 80/83/95C trip failed: i80=${i80.toFixed(1)}, i83=${i83.toFixed(1)}, v95=${v95.toFixed(3)}`);
    assert(iCmpOut > 8, `Exp12 Comparator output branch current missing: ${iCmpOut.toFixed(2)}mA`);
    assert(i78 < 0.2, `Exp12 78C hysteresis release failed: i78=${i78.toFixed(1)}mA`);
    results.push(`PASS Exp12 NTC Conditioning (80.9°C exact): 25°C=${v25.toFixed(2)}V(OFF), 70°C=${v70.toFixed(2)}V(OFF), 83°C=ON(${i83.toFixed(1)}mA), 95°C=${v95.toFixed(2)}V(ON), 78°C=OFF`);
  }

  // 11. Exp 13 & 14: Automotive Relay & Dual-Relay Motor Reversal
  {
    const sR = new CircuitSolver();
    const dR = cloneDoc(EXPERIMENTS_CATALOG[12].circuit);
    let sp = sR.step(dR, 0.005, defaultPsu(), defaultGen());
    for (let k = 0; k < 40; k++) sp = sR.step(dR, 0.005, defaultPsu(), defaultGen());
    assert(Boolean(sp.components.get('k1')!.relayEnergized) && (sp.components.get('mot1')!.motorRpm ?? 0) > 800, 'Exp13 Relay failed');

    const sRev = new CircuitSolver();
    const dRev = cloneDoc(EXPERIMENTS_CATALOG[13].circuit);
    let spFwd = sRev.step(dRev, 0.005, defaultPsu(), defaultGen());
    for (let k = 0; k < 50; k++) spFwd = sRev.step(dRev, 0.005, defaultPsu(), defaultGen());
    const rpmFwd = spFwd.components.get('mot1')!.motorRpm ?? 0;

    dRev.components.find((c) => c.id === 'sw_up')!.params.closed = false;
    dRev.components.find((c) => c.id === 'sw_dn')!.params.closed = true;
    let spBack = sRev.step(dRev, 0.005, defaultPsu(), defaultGen());
    for (let k = 0; k < 100; k++) spBack = sRev.step(dRev, 0.005, defaultPsu(), defaultGen());
    const rpmBack = spBack.components.get('mot1')!.motorRpm ?? 0;

    assert(rpmFwd > 800 && rpmBack < -800, `Exp14 Reversal failed: FWD=${rpmFwd.toFixed(0)}, REV=${rpmBack.toFixed(0)}`);
    results.push(`PASS Exp13/14 Relay & H-Bridge Reversal: FWD=+${rpmFwd.toFixed(0)}RPM, REV=${rpmBack.toFixed(0)}RPM`);
  }

  // 12. Breadboard Internal Conductive Strip + Fault Differentiation Tests
  {
    const solver = new CircuitSolver();
    // Two pins plugged into bb_c5_a and bb_c5_e connect automatically through strip_col_5_top!
    const bbDoc: CircuitDocument = {
      version: 1,
      name: 'Breadboard Strip Test',
      breadboardEnabled: true,
      components: [
        { id: 'v1', type: 'dc_source', label: 'V1', position: [0, 0, 0], rotationY: 0, params: { voltage: 10 }, breadboardHoles: { pos: 'rail_top_pos_0', neg: 'rail_top_neg_0' } },
        { id: 'r1', type: 'resistor', label: 'R1', position: [0, 0, 0], rotationY: 0, params: { resistance: 1000, powerRating: 0.5 }, breadboardHoles: { '1': 'bb_c5_a', '2': 'bb_c9_a' } },
        { id: 'gnd1', type: 'ground', label: 'GND', position: [0, 0, 0], rotationY: 0, params: {}, breadboardHoles: { gnd: 'rail_top_neg_5' } },
      ],
      wires: [
        { id: 'jw1', from: { kind: 'hole', holeId: 'rail_top_pos_5' }, to: { kind: 'hole', holeId: 'bb_c5_e' }, color: '#ef4444' },
        { id: 'jw2', from: { kind: 'hole', holeId: 'bb_c9_e' }, to: { kind: 'hole', holeId: 'rail_top_neg_9' }, color: '#1e293b' },
      ],
    };
    const bbSnap = solver.step(bbDoc, 0.002, defaultPsu(), defaultGen());
    const iBb = bbSnap.components.get('r1')!.current * 1000;
    assert(Math.abs(iBb - 10.0) < 0.05, `Breadboard strip test expected 10.0mA, got ${iBb.toFixed(2)}mA`);

    // Fault distinction: LED without resistor -> 'overlimit', Reverse LED -> 'tip' (NOT fault!)
    const ledNoResDoc: CircuitDocument = {
      version: 1,
      name: 'LED Overcurrent Test',
      breadboardEnabled: false,
      components: [
        { id: 'v1', type: 'dc_source', label: 'V1', position: [0, 0, 0], rotationY: 0, params: { voltage: 12 } },
        { id: 'led1', type: 'led', label: 'LED1', position: [1, 0, 0], rotationY: 0, params: { color: 'red', maxCurrentMa: 30 } },
        { id: 'gnd1', type: 'ground', label: 'GND', position: [0, 0, 1], rotationY: 0, params: {} },
      ],
      wires: [
        { id: 'w1', from: { kind: 'pin', componentId: 'v1', pinId: 'pos' }, to: { kind: 'pin', componentId: 'led1', pinId: 'a' }, color: '#ef4444' },
        { id: 'w2', from: { kind: 'pin', componentId: 'led1', pinId: 'k' }, to: { kind: 'pin', componentId: 'v1', pinId: 'neg' }, color: '#1e293b' },
        { id: 'w3', from: { kind: 'pin', componentId: 'v1', pinId: 'neg' }, to: { kind: 'pin', componentId: 'gnd1', pinId: 'gnd' }, color: '#1e293b' },
      ],
    };
    const overSnap = new CircuitSolver().step(ledNoResDoc, 0.002, defaultPsu(), defaultGen());
    assert(overSnap.diagnostics.some((d) => d.severity === 'overlimit'), 'LED without resistor must trigger overlimit warning');

    // Reverse LED -> tip only, NO fault
    ledNoResDoc.wires[0].to.pinId = 'k';
    ledNoResDoc.wires[1].from.pinId = 'a';
    const revSnap = new CircuitSolver().step(ledNoResDoc, 0.002, defaultPsu(), defaultGen());
    assert(
      revSnap.diagnostics.some((d) => d.severity === 'tip') && !revSnap.diagnostics.some((d) => d.severity === 'fault'),
      'Reverse LED must be a pedagogical tip, NOT a short-circuit fault'
    );
    results.push(`PASS Breadboard Strips (I=${iBb.toFixed(2)}mA) & 3-Tier Fault Classification`);
  }

  // 13. Exp 15–18: Op-Amp Inverting, Voltage Follower, Adder & Differential Subtractor
  {
    const byId = (id: string) => ANALOG_EXPERIMENTS_CATALOG.find((e) => e.id === id)!;

    // Exp 15: Inverting Op-Amp Av = -2.00 on ±12V rails
    const d15 = cloneDoc(byId('exp_15_inv_opamp').circuit);
    const sp15 = new CircuitSolver().step(d15, 0.002, defaultPsu(), { ...defaultGen(), amplitude: 0, dcOffset: 2.0 });
    const v15Out = sp15.components.get('u1')!.pinVoltages.out;
    const v15InN = sp15.components.get('u1')!.pinVoltages.in_n;
    assert(Math.abs(v15Out - -4.0) < 0.05 && Math.abs(v15InN) < 0.005, `Exp15 failed: Vout=${v15Out}, Vin-=${v15InN}`);

    // Exp 16: Voltage Follower (5V + 10k source driving 500 ohm load -> 5.00V!)
    const d16 = cloneDoc(byId('exp_16_follower').circuit);
    const sp16 = new CircuitSolver().step(d16, 0.002, defaultPsu(), defaultGen());
    const v16Out = sp16.components.get('rl')!.pinVoltages['1'];
    assert(Math.abs(v16Out - 5.0) < 0.06, `Exp16 Follower failed: Vout=${v16Out.toFixed(3)}V`);

    // Exp 17: Inverting Adder -(2V + 3V) = -5.00V
    const d17 = cloneDoc(byId('exp_17_adder').circuit);
    const sp17 = new CircuitSolver().step(d17, 0.002, defaultPsu(), defaultGen());
    const v17Out = sp17.components.get('u1')!.pinVoltages.out;
    assert(Math.abs(v17Out - -5.0) < 0.06, `Exp17 Adder failed: Vout=${v17Out.toFixed(3)}V`);

    // Exp 18: Differential Subtractor (5V - 2V = +3.00V; and CMRR check 9V - 6V = +3.00V!)
    const d18 = cloneDoc(byId('exp_18_subtractor').circuit);
    const sp18a = new CircuitSolver().step(d18, 0.002, defaultPsu(), defaultGen());
    const v18a = sp18a.components.get('u1')!.pinVoltages.out;
    d18.components.find((c) => c.id === 'v1')!.params.voltage = 6;
    d18.components.find((c) => c.id === 'v2')!.params.voltage = 9;
    const sp18b = new CircuitSolver().step(d18, 0.002, defaultPsu(), defaultGen());
    const v18b = sp18b.components.get('u1')!.pinVoltages.out;
    assert(Math.abs(v18a - 3.0) < 0.06 && Math.abs(v18b - 3.0) < 0.06, `Exp18 Subtractor failed: a=${v18a}, b=${v18b}`);
    results.push(`PASS Exp15–18 Op-Amp Suite: Inv=${v15Out.toFixed(2)}V, Follow=${v16Out.toFixed(2)}V, Add=${v17Out.toFixed(2)}V, Sub=${v18a.toFixed(2)}V (CMRR=${v18b.toFixed(2)}V)`);
  }

  // 14. Exp 19 & 20: TI LM393 Open-Collector Comparator & Hysteresis (Schmitt) Comparator
  {
    const byId = (id: string) => ANALOG_EXPERIMENTS_CATALOG.find((e) => e.id === id)!;
    const d19 = cloneDoc(byId('exp_19_single_comp').circuit);
    const s19 = new CircuitSolver();
    const sp19Lo = s19.step(d19, 0.002, defaultPsu(), { ...defaultGen(), amplitude: 0, dcOffset: 3.0 });
    const sp19Hi = s19.step(d19, 0.002, defaultPsu(), { ...defaultGen(), amplitude: 0, dcOffset: 7.0 });
    const v19Lo = sp19Lo.components.get('cmp1')!.pinVoltages.out;
    const v19Hi = sp19Hi.components.get('cmp1')!.pinVoltages.out;
    const v19Pp = v19Hi - v19Lo;
    const iLedLoMa = Math.abs(sp19Lo.components.get('led1')!.current) * 1000;
    const iLedHiMa = Math.abs(sp19Hi.components.get('led1')!.current) * 1000;
    assert(v19Hi > 9.95 && v19Lo > 0.18 && v19Lo < 0.38 && v19Pp > 9.60 && v19Pp < 9.85,
      `Exp19 LM393 OC mismatch: V_OH=${v19Hi.toFixed(3)}V, V_OL=${v19Lo.toFixed(3)}V, Vpp=${v19Pp.toFixed(3)}V`);
    assert(iLedLoMa > 8 && iLedHiMa < 0.1, `Exp19 active-low sinking LED failed: Lo=${iLedLoMa.toFixed(1)}mA, Hi=${iLedHiMa.toFixed(2)}mA`);

    // Verify genuine Open-Collector physics: removing Rpu & LED pull-up prevents output from driving HIGH!
    const d19NoPu = cloneDoc(d19);
    d19NoPu.wires = d19NoPu.wires.filter((w) => !['w9', 'w10', 'w11', 'w12', 'w13'].includes(w.id));
    d19NoPu.components.push({ id: 'r_pd', type: 'resistor', label: 'Rpd', position: [3, 0, 0], rotationY: 0, params: { resistance: 10000 } });
    d19NoPu.wires.push(
      { id: 'w_pd1', from: { kind: 'pin', componentId: 'cmp1', pinId: 'out' }, to: { kind: 'pin', componentId: 'r_pd', pinId: '1' }, color: '#94a3b8' },
      { id: 'w_pd2', from: { kind: 'pin', componentId: 'r_pd', pinId: '2' }, to: { kind: 'pin', componentId: 'gnd1', pinId: 'gnd' }, color: '#111827' }
    );
    const sp19NoPu = new CircuitSolver().step(d19NoPu, 0.002, defaultPsu(), { ...defaultGen(), amplitude: 0, dcOffset: 7.0 });
    const vNoPu = sp19NoPu.components.get('cmp1')!.pinVoltages.out;
    assert(vNoPu < 0.05, `LM393 Open-Collector without pull-up MUST stay Hi-Z (~0V with 10k pull-down), got ${vNoPu.toFixed(3)}V`);

    const d20 = cloneDoc(byId('exp_20_hysteresis_comp').circuit);
    const s20 = new CircuitSolver();
    const run20 = (v: number) => {
      let sp = s20.step(d20, 0.002, defaultPsu(), { ...defaultGen(), amplitude: 0, dcOffset: v });
      sp = s20.step(d20, 0.002, defaultPsu(), { ...defaultGen(), amplitude: 0, dcOffset: v });
      return sp.components.get('cmp1')!.pinVoltages.out;
    };
    const r1 = run20(2.0); // HIGH (~9.8V)
    const r2 = run20(6.2); // Still HIGH (below 6.62V V_TH+)
    const r3 = run20(7.0); // Flips LOW (~0.08V)
    const r4 = run20(4.0); // Still LOW (above 3.36V V_TH-)
    const r5 = run20(3.0); // Flips back HIGH!
    assert(r1 > 8 && r2 > 8 && r3 < 0.5 && r4 < 0.5 && r5 > 8, `Exp20 Schmitt hysteresis failed: ${[r1, r2, r3, r4, r5].map((x) => x.toFixed(1)).join(',')}`);
    results.push(`PASS Exp19–20 Comparators: LM393 OC(V_OH=${v19Hi.toFixed(2)}V, V_OL=${v19Lo.toFixed(2)}V, Vpp=${v19Pp.toFixed(2)}V, NoPullUp=${vNoPu.toFixed(2)}V) & Schmitt(6.62V/3.36V)`);
  }

  // 15. Exp 21–24: BJT CE Amplifier, Q-Point Tuning, Cutoff/Saturation Distortion & AC/DC Path
  {
    const byId = (id: string) => ANALOG_EXPERIMENTS_CATALOG.find((e) => e.id === id)!;
    const d21 = cloneDoc(byId('exp_21_bjt_ce').circuit);
    const s21 = new CircuitSolver();
    const dc21 = s21.prechargeCapacitorsToDC(d21, defaultPsu(), { ...defaultGen(), enabled: false });
    const q21 = dc21.components.get('q1')!;
    let vMax = -99, vMin = 99;
    for (let k = 0; k < 150; k++) {
      const sp = s21.step(d21, 0.002, defaultPsu(), { ...defaultGen(), frequency: 10, amplitude: 0.02, dcOffset: 0 });
      const vo = sp.components.get('rl')!.pinVoltages['1'];
      vMax = Math.max(vMax, vo); vMin = Math.min(vMin, vo);
    }
    const av21 = (vMax - vMin) / 0.04;
    assert(q21.voltageDrop > 5.0 && q21.voltageDrop < 7.2 && av21 > 20, `Exp21 CE amp failed: Vce=${q21.voltageDrop.toFixed(2)}V Av=${av21.toFixed(1)}`);

    // Exp 23 Cutoff vs Saturation check
    const d23 = cloneDoc(byId('exp_23_bjt_distortion').circuit);
    const s23Cut = new CircuitSolver();
    const dcCut = s23Cut.prechargeCapacitorsToDC(d23, defaultPsu(), { ...defaultGen(), enabled: false });
    const vceCut = dcCut.components.get('q1')!.voltageDrop;
    d23.components.find((c) => c.id === 'rb1')!.params.resistance = 15000;
    const s23Sat = new CircuitSolver();
    const dcSat = s23Sat.prechargeCapacitorsToDC(d23, defaultPsu(), { ...defaultGen(), enabled: false });
    const vceSat = dcSat.components.get('q1')!.voltageDrop;
    assert(vceCut > 10.2 && vceSat < 0.8, `Exp23 Distortion bias failed: VceCut=${vceCut.toFixed(2)}, VceSat=${vceSat.toFixed(2)}`);

    // Exp 24 AC/DC path: toggling SW_CE leaves DC Vce unchanged while boosting AC gain > 10x!
    const d24 = cloneDoc(byId('exp_24_ac_dc_path').circuit);
    const dcCeOn = new CircuitSolver().solveDCOperatingPoint(d24, defaultPsu());
    d24.components.find((c) => c.id === 'sw_ce')!.params.closed = false;
    const dcCeOff = new CircuitSolver().solveDCOperatingPoint(d24, defaultPsu());
    assert(Math.abs(dcCeOn.components.get('q1')!.voltageDrop - dcCeOff.components.get('q1')!.voltageDrop) < 0.02, 'Exp24 Ce must NOT alter DC Q-point');
    results.push(`PASS Exp21–24 BJT Analog Suite: CE Vce=${q21.voltageDrop.toFixed(2)}V |Av|=${av21.toFixed(1)}×, Cutoff(${vceCut.toFixed(1)}V)/Sat(${vceSat.toFixed(2)}V), DC Q-invariance`);
  }

  // 16. Exp 25–28: Full-Wave Bridge, Cap Filter Ripple, RC LPF/HPF -3dB & Combinational Logic Truth Table
  {
    const byId = (id: string) => ANALOG_EXPERIMENTS_CATALOG.find((e) => e.id === id)!;
    // Exp 25 Full-Wave Bridge
    const d25 = cloneDoc(byId('exp_25_full_bridge').circuit);
    const s25 = new CircuitSolver();
    let bMax = -99, bMin = 99;
    for (let k = 0; k < 250; k++) {
      const vo = s25.step(d25, 0.002, defaultPsu(), defaultGen()).components.get('rl')!.pinVoltages['1'];
      bMax = Math.max(bMax, vo); bMin = Math.min(bMin, vo);
    }
    assert(bMax > 8.2 && bMax < 9.0 && bMin >= -0.02 && bMin < 0.2, `Exp25 Bridge failed: [${bMin}, ${bMax}]`);

    // Exp 26 Cap Filter shrinks ripple vs un-filtered!
    const d26 = cloneDoc(byId('exp_26_cap_filter').circuit);
    const s26 = new CircuitSolver();
    let fMax = -99, fMin = 99;
    for (let k = 0; k < 350; k++) {
      const vo = s26.step(d26, 0.002, defaultPsu(), defaultGen()).components.get('rl')!.pinVoltages['1'];
      if (k > 180) { fMax = Math.max(fMax, vo); fMin = Math.min(fMin, vo); }
    }
    const ripple26 = fMax - fMin;
    assert(fMin > 4.5 && ripple26 < 4.0 && ripple26 > 0.5, `Exp26 Cap filter failed: [${fMin.toFixed(2)}, ${fMax.toFixed(2)}]`);

    // Exp 27 RC Filter at fc = 7.23Hz -> LPF peak ≈ HPF peak ≈ 3.535V (-3dB = 0.707 * 5V)!
    const d27 = cloneDoc(byId('exp_27_rc_filter').circuit);
    const s27 = new CircuitSolver();
    let lpPk = 0, hpPk = 0;
    for (let k = 0; k < 500; k++) {
      const sp = s27.step(d27, 0.001, defaultPsu(), { enabled: true, waveform: 'sine', frequency: 7.234, amplitude: 5.0, dcOffset: 0, dutyCycle: 50 });
      if (k > 250) {
        lpPk = Math.max(lpPk, Math.abs(sp.components.get('rlp')!.pinVoltages['2']));
        hpPk = Math.max(hpPk, Math.abs(sp.components.get('rhp')!.pinVoltages['1']));
      }
    }
    assert(Math.abs(lpPk - 3.535) < 0.25 && Math.abs(hpPk - 3.535) < 0.25, `Exp27 RC -3dB failed: LP=${lpPk.toFixed(2)}V HP=${hpPk.toFixed(2)}V`);

    // Exp 28 Combinational Logic Y = A * B * (!C) — exhaustively verify ALL 8 truth-table rows!
    const d28 = cloneDoc(byId('exp_28_logic_combo').circuit);
    for (let bits = 0; bits < 8; bits++) {
      const a = Boolean(bits & 4), b = Boolean(bits & 2), c = Boolean(bits & 1);
      d28.components.find((x) => x.id === 'sw_a')!.params.closed = a;
      d28.components.find((x) => x.id === 'sw_b')!.params.closed = b;
      d28.components.find((x) => x.id === 'sw_c')!.params.closed = c;
      const sp = new CircuitSolver().step(d28, 0.002, defaultPsu(), defaultGen());
      const yHi = sp.components.get('u3')!.pinVoltages.y > 2.5;
      const expect = a && b && !c;
      assert(yHi === expect, `Exp28 Truth table failed at (${a},${b},${c}): got ${yHi}, expect ${expect}`);
    }
    results.push(`PASS Exp25–28 Power/Filter/Logic: Bridge(8.6V), Ripple(${ripple26.toFixed(2)}Vpp), RC -3dB(LP=${lpPk.toFixed(2)}V/HP=${hpPk.toFixed(2)}V), Logic 8/8 Truth Table`);
  }

  // 17. All 28 Experiments Q&A Answer Coverage + Automated Grading Rubric Sanity Check
  {
    assert(ALL_EXPERIMENTS.length === 28, `Expected 28 experiments, got ${ALL_EXPERIMENTS.length}`);
    for (const exp of ALL_EXPERIMENTS) {
      const ans = EXPERIMENT_ANSWERS[exp.id] ?? [];
      assert(ans.length >= exp.questions.length, `Missing Q&A answers for ${exp.id}`);
      const d = cloneDoc(exp.circuit);
      const psu = { ...defaultPsu(), ...(exp.recommendedInstruments?.psu ?? {}) };
      const gen = { ...defaultGen(), ...(exp.recommendedInstruments?.sigGen ?? {}) };
      const solver = new CircuitSolver();
      if (exp.prechargeDC) solver.prechargeCapacitorsToDC(d, psu, gen);
      let sp = solver.step(d, 0.002, psu, gen);
      for (let k = 0; k < 12; k++) sp = solver.step(d, 0.002, psu, gen);
      const grade = gradeExperimentWork(exp, d, sp, psu, gen);
      assert(grade.score >= 85, `Preset ${exp.id} graded unexpectedly low: ${grade.score} (${grade.summary})`);
    }
    results.push(`PASS All 28 Experiments Auto-Grader & Q&A Answer Bank (28/28 presets >= 85/100)`);
  }

  // 18. Stage 4 Verification: Complex AC Small-Signal, Hybrid-Pi BJT, Op-Amp Virtual-Short Guard & Node KCL
  {
    const byId = (id: string) => ALL_EXPERIMENTS.find((e) => e.id === id)!;
    // 18a. Complex AC Small-Signal on Exp 27 RC Filter at exact fc = 7.234Hz -> |H| = 0.7071, phase = -45° / +45°!
    const d27 = cloneDoc(byId('exp_27_rc_filter').circuit);
    const dc27 = new CircuitSolver().solveDCOperatingPoint(d27, defaultPsu());
    const ac27 = solveACSmallSignal(d27, dc27, 7.2343, defaultPsu(), { enabled: true, waveform: 'sine', frequency: 7.2343, amplitude: 1.0, dcOffset: 0, dutyCycle: 50 });
    assert(ac27.converged && Boolean(ac27.summaryGain), 'AC small-signal failed on Exp 27');
    assert(Math.abs(ac27.summaryGain!.gainMag - 0.7071) < 0.015, `RC LPF AC |H| at fc expected 0.707, got ${ac27.summaryGain!.gainMag.toFixed(4)}`);
    assert(Math.abs(ac27.summaryGain!.phaseDiffDeg - -45.0) < 1.5, `RC LPF AC phase at fc expected -45°, got ${ac27.summaryGain!.phaseDiffDeg.toFixed(1)}°`);

    // 18b. Complex AC Small-Signal on Exp 21 BJT CE Amp at midband 1000Hz: DC VCC shorted to AC GND + hybrid-pi gain ~124x, phase ~-180°!
    const d21 = cloneDoc(byId('exp_21_bjt_ce').circuit);
    const dc21 = new CircuitSolver().solveDCOperatingPoint(d21, defaultPsu());
    const ac21 = solveACSmallSignal(d21, dc21, 1000, defaultPsu(), { enabled: true, waveform: 'sine', frequency: 1000, amplitude: 0.02, dcOffset: 0, dutyCycle: 50 });
    assert(ac21.converged && ac21.bjtModels.length === 1 && ac21.bjtModels[0].region.includes('有效'), 'BJT hybrid-pi AC model failed');
    assert((ac21.summaryGain?.gainMag ?? 0) > 100 && Math.abs(Math.abs(ac21.summaryGain!.phaseDiffDeg) - 180) < 5, `CE AC gain/phase failed: ${JSON.stringify(ac21.summaryGain)}`);

    // 18c. Op-Amp Virtual Short Guard: VALID in linear Exp 15, FORBIDDEN when saturated or in Exp 20 Comparator!
    const d15 = cloneDoc(byId('exp_15_inv_opamp').circuit);
    const sp15Lin = new CircuitSolver().step(d15, 0.002, defaultPsu(), { ...defaultGen(), amplitude: 0, dcOffset: 2.0 });
    const oaLin = analyzeOpAmps(d15, sp15Lin)[0];
    assert(oaLin.virtualShortValid && oaLin.virtualOpenValid && !oaLin.forbiddenWarning, 'Linear OpAmp must satisfy Virtual Short');

    const sp15Sat = new CircuitSolver().step(d15, 0.002, defaultPsu(), { ...defaultGen(), amplitude: 0, dcOffset: 9.0 });
    const oaSat = analyzeOpAmps(d15, sp15Sat)[0];
    assert(!oaSat.virtualShortValid && Boolean(oaSat.forbiddenWarning), 'Saturated OpAmp MUST forbid Virtual Short!');

    const d20 = cloneDoc(byId('exp_20_hysteresis_comp').circuit);
    const sp20 = new CircuitSolver().step(d20, 0.002, defaultPsu(), { ...defaultGen(), amplitude: 0, dcOffset: 2.0 });
    const oaComp = analyzeOpAmps(d20, sp20)[0];
    assert(!oaComp.virtualShortValid && Boolean(oaComp.forbiddenWarning), 'Comparator/Schmitt MUST forbid Virtual Short!');

    // 18d. Node KCL Inspector on Exp 02 mid-node A (6.00V, 6.00mA in = 6.00mA out, residual < 0.01mA)
    const d02 = cloneDoc(byId('exp_02_series_parallel').circuit);
    const sp02 = new CircuitSolver().step(d02, 0.002, defaultPsu(), defaultGen());
    const nMid = sp02.endpointToNode.get('pin:r1:2')!;
    const nRep = inspectElectricalNode(nMid, d02, sp02);
    assert(Math.abs(nRep.voltageV - 6.0) < 0.02 && nRep.kclResidualMa < 0.02, `Node KCL failed: V=${nRep.voltageV}, res=${nRep.kclResidualMa}`);
    results.push(`PASS Stage 4 Analysis Engine: AC RC(${ac27.summaryGain!.gainMag.toFixed(3)}∠${ac27.summaryGain!.phaseDiffDeg.toFixed(1)}°), BJT Hybrid-π(${ac21.summaryGain!.gainMag.toFixed(1)}×), OpAmp Virtual-Short Guard & Node KCL(err=${nRep.kclResidualMa.toFixed(3)}mA)`);
  }

  // 19. Stage 5 Verification: DSO Auto-Measure (Freq, Period, Vpp, True RMS, Dual-CH Phase Δφ°) & 4-Waveform Signal Generator
  {
    const byId = (id: string) => ALL_EXPERIMENTS.find((e) => e.id === id)!;
    // 19a. Run Exp 27 RC Low-Pass Filter at fc = 7.234Hz, feed real solver time-series into computeScopeAutoStats!
    const d27 = cloneDoc(byId('exp_27_rc_filter').circuit);
    const s27 = new CircuitSolver();
    const samples: ScopeSample[] = [];
    for (let k = 0; k < 1200; k++) {
      const sp = s27.step(d27, 0.001, defaultPsu(), { enabled: true, waveform: 'sine', frequency: 7.234, amplitude: 5.0, dcOffset: 0, dutyCycle: 50 });
      samples.push({
        t: sp.time,
        ch1: sp.components.get('rlp')!.pinVoltages['1'],
        ch2: sp.components.get('rlp')!.pinVoltages['2'],
      });
    }
    const stats = computeScopeAutoStats(samples, 0.7);
    assert(stats.ch1Freq !== null && Math.abs(stats.ch1Freq - 7.234) < 0.25, `DSO Freq failed: ${stats.ch1Freq}`);
    assert(stats.ch1Vpp !== null && Math.abs(stats.ch1Vpp - 10.0) < 0.15, `DSO Vpp failed: ${stats.ch1Vpp}`);
    assert(stats.ch1Rms !== null && Math.abs(stats.ch1Rms - 5.0 / Math.SQRT2) < 0.15, `DSO RMS failed: ${stats.ch1Rms}`);
    assert(stats.phaseDiffDeg !== null && Math.abs(stats.phaseDiffDeg - -45.0) < 3.5, `DSO Phase Δφ failed: ${stats.phaseDiffDeg}°`);

    // 19b. Verify Signal Generator 4 waveforms (sine, square, triangle, pwm @ 25% duty)
    const testDoc: CircuitDocument = {
      version: 1,
      name: 'SigGen4Wave',
      breadboardEnabled: false,
      components: [
        { id: 'sg', type: 'sig_gen', label: 'SG', position: [0, 0, 0], rotationY: 0, params: {} },
        { id: 'r', type: 'resistor', label: 'R', position: [1, 0, 0], rotationY: 0, params: { resistance: 1000 } },
        { id: 'g', type: 'ground', label: 'GND', position: [0, 0, 1], rotationY: 0, params: {} },
      ],
      wires: [
        { id: 'w1', from: { kind: 'pin', componentId: 'sg', pinId: 'out' }, to: { kind: 'pin', componentId: 'r', pinId: '1' }, color: '#f59e0b' },
        { id: 'w2', from: { kind: 'pin', componentId: 'r', pinId: '2' }, to: { kind: 'pin', componentId: 'g', pinId: 'gnd' }, color: '#111827' },
        { id: 'w3', from: { kind: 'pin', componentId: 'sg', pinId: 'gnd' }, to: { kind: 'pin', componentId: 'g', pinId: 'gnd' }, color: '#111827' },
      ],
    };
    const pwmSolver = new CircuitSolver();
    let highCount = 0;
    const N = 200;
    for (let k = 0; k < N; k++) {
      const sp = pwmSolver.step(testDoc, 0.005, defaultPsu(), { enabled: true, waveform: 'pwm', frequency: 2, amplitude: 5, dcOffset: 0, dutyCycle: 25 });
      if (sp.components.get('sg')!.pinVoltages.out > 2.5) highCount++;
    }
    const measuredDuty = (highCount / N) * 100;
    assert(Math.abs(measuredDuty - 25) < 3.0, `SignalGen PWM 25% duty failed: got ${measuredDuty.toFixed(1)}%`);

    const triSolver = new CircuitSolver();
    let triMin = Infinity, triMax = -Infinity;
    for (let k = 0; k < 100; k++) {
      const sp = triSolver.step(testDoc, 0.005, defaultPsu(), { enabled: true, waveform: 'triangle', frequency: 2, amplitude: 4, dcOffset: 1, dutyCycle: 50 });
      const v = sp.components.get('sg')!.pinVoltages.out;
      triMin = Math.min(triMin, v);
      triMax = Math.max(triMax, v);
    }
    assert(Math.abs(triMax - 5.0) < 0.25 && Math.abs(triMin - -3.0) < 0.25, `SignalGen triangle bounds failed: [${triMin.toFixed(2)}, ${triMax.toFixed(2)}]`);
    results.push(`PASS Stage 5 Instruments: DSO(f=${stats.ch1Freq!.toFixed(2)}Hz, Vpp=${stats.ch1Vpp!.toFixed(2)}V, RMS=${stats.ch1Rms!.toFixed(2)}V, Δφ=${stats.phaseDiffDeg!.toFixed(1)}°) & SigGen(PWM=${measuredDuty.toFixed(0)}%, Tri=[${triMin.toFixed(1)},${triMax.toFixed(1)}]V)`);
  }

  // 20. Stage 6 Verification: Randomized Exam Paper Generation, Real MNA+MCQ Grading & LearningProfile Tracking
  {
    let seed = 42;
    const seededRng = () => {
      seed = (seed * 1664525 + 1013904223) % 4294967296;
      return seed / 4294967296;
    };
    // Force a wiring exam paper (roll ~ 0.60)
    const paper = generateRandomExamPaper(() => 0.6);
    assert(paper.practicalKind === 'wiring' && Boolean(paper.expSpec) && paper.initialDoc.wires.length === 0, 'Wiring exam should strip wires');
    assert(paper.questions.length === 3, `Expected 3 MCQs, got ${paper.questions.length}`);

    // Unwired submission should fail practical (score low), whereas correctly wired preset + right MCQs scores 100!
    const psu = { ...defaultPsu(), ...(paper.expSpec!.recommendedInstruments?.psu ?? {}) };
    const gen = { ...defaultGen(), ...(paper.expSpec!.recommendedInstruments?.sigGen ?? {}) };
    const unwiredSnap = new CircuitSolver().step(paper.initialDoc, 0.002, psu, gen);
    const badRes = gradeExamPaper(paper, paper.initialDoc, unwiredSnap, psu, gen, {});
    assert(!badRes.passed && badRes.theoryScore === 0, `Unwired blank exam must fail: got ${badRes.totalScore}`);

    const solvedDoc = cloneDoc(paper.expSpec!.circuit);
    const sSolved = new CircuitSolver();
    if (paper.expSpec!.prechargeDC) sSolved.prechargeCapacitorsToDC(solvedDoc, psu, gen);
    let spSolved = sSolved.step(solvedDoc, 0.002, psu, gen);
    for (let k = 0; k < 10; k++) spSolved = sSolved.step(solvedDoc, 0.002, psu, gen);
    const perfectAns: Record<string, number> = {};
    for (const q of paper.questions) perfectAns[q.id] = q.correctIndex;
    const goodRes = gradeExamPaper(paper, solvedDoc, spSolved, psu, gen, perfectAns);
    assert(goodRes.passed && goodRes.theoryScore === 30 && goodRes.totalScore >= 90, `Solved exam expected >=90, got ${goodRes.totalScore}`);

    // Test LearningProfileStore recording, wrong question & weak topic aggregation
    const store = new LearningProfileStore('__test_only__');
    store.recordExperimentGrade(paper.expSpec!.id, paper.expSpec!.title, paper.expSpec!.category, 95, 'Pass');
    store.recordExamAttempt(
      {
        paperTitle: paper.title,
        practicalKind: paper.practicalKind,
        practicalScore: badRes.practicalScore,
        theoryScore: 10,
        totalScore: badRes.practicalScore + 10,
        passed: false,
        durationSec: 45,
        weakTopics: [paper.topic],
      },
      [
        {
          sourceId: paper.questions[0].expId,
          sourceTitle: paper.title,
          topic: paper.questions[0].topic,
          question: paper.questions[0].question,
          userChoice: '错误选项',
          correctAnswer: paper.questions[0].options[paper.questions[0].correctIndex],
          explanation: paper.questions[0].explanation,
        },
      ]
    );
    const sum = store.getSummary(28);
    assert(sum.completedCount === 1 && sum.unresolvedWrongCount === 1 && sum.topWeakTopics.length >= 1, 'LearningProfile summary mismatch');
    const randPaper = generateRandomExamPaper(seededRng);
    assert(randPaper.questions.length === 3, 'Seeded random exam generation failed');
    results.push(`PASS Stage 6 Exam & Profile: Unwired(${badRes.totalScore}pt) vs Solved(${goodRes.totalScore}pt), Profile(done=${sum.completedCount}/28, wrong=${sum.unresolvedWrongCount})`);
  }

  // 21. V3.1 Regression Benchmarks: Exp15 Op-Amp (Default + Parametric Sweeps + Saturation),
  //     Exp12 NTC Exact Hysteresis (ΔV_H=40mV, ±20mV), 28/28 Dedicated Theory Coverage & 36 Knowledge Rigor
  {
    const byId = (id: string) => ALL_EXPERIMENTS.find((e) => e.id === id)!;

    // 21a. Exp 15 Inverting Op-Amp Regression Benchmark (4.00Vpp -> 8.00Vpp, 2Hz, 180°, Av=-2.00)
    const exp15 = byId('exp_15_inv_opamp');
    const d15 = cloneDoc(exp15.circuit);
    const s15 = new CircuitSolver();
    const gen15: SignalGenState = { ...defaultGen(), ...(exp15.recommendedInstruments?.sigGen ?? {}) };
    const samples15: ScopeSample[] = [];
    for (let k = 0; k < 750; k++) {
      const sp = s15.step(d15, 0.002, defaultPsu(), gen15);
      samples15.push({
        t: sp.time,
        ch1: sp.components.get('gen1')!.pinVoltages.out,
        ch2: sp.components.get('u1')!.pinVoltages.out,
      });
    }
    const st15 = computeScopeAutoStats(samples15, 1.5);
    assert(st15.ch1Vpp !== null && Math.abs(st15.ch1Vpp - 4.0) < 0.08, `Exp15 CH1 Vpp expected 4.00V, got ${st15.ch1Vpp}`);
    assert(st15.ch2Vpp !== null && Math.abs(st15.ch2Vpp - 8.0) < 0.15, `Exp15 CH2 Vpp expected 8.00V, got ${st15.ch2Vpp}`);
    assert(st15.ch1Freq !== null && Math.abs(st15.ch1Freq - 2.0) < 0.15, `Exp15 CH1 Freq expected 2Hz, got ${st15.ch1Freq}`);
    assert(st15.ch2Freq !== null && Math.abs(st15.ch2Freq - 2.0) < 0.15, `Exp15 CH2 Freq expected 2Hz, got ${st15.ch2Freq}`);
    assert(st15.phaseDiffDeg !== null && Math.abs(Math.abs(st15.phaseDiffDeg) - 180) < 4.0, `Exp15 Phase expected ±180°, got ${st15.phaseDiffDeg}`);

    // Parametric sweeps on Exp 15: Rf=30k -> Av=-3; R1=5k -> Av=-6; Vcc/Vee=±6V -> saturation clipping!
    d15.components.find((c) => c.id === 'rf')!.params.resistance = 30000;
    const sp15Rf = new CircuitSolver().step(d15, 0.002, defaultPsu(), { ...gen15, amplitude: 0, dcOffset: 2.0 });
    assert(Math.abs(sp15Rf.components.get('u1')!.pinVoltages.out - -6.0) < 0.08, `Exp15 Rf=30k sweep expected -6V, got ${sp15Rf.components.get('u1')!.pinVoltages.out}`);

    d15.components.find((c) => c.id === 'r1')!.params.resistance = 5000;
    const sp15R1 = new CircuitSolver().step(d15, 0.002, defaultPsu(), { ...gen15, amplitude: 0, dcOffset: 1.0 });
    assert(Math.abs(sp15R1.components.get('u1')!.pinVoltages.out - -6.0) < 0.08, `Exp15 R1=5k sweep expected -6V, got ${sp15R1.components.get('u1')!.pinVoltages.out}`);

    // Supply reduction ±6V with Av=-6, Vin=+2V (ideal -12V -> clips at -5.95V & forbids Virtual Short!)
    d15.components.find((c) => c.id === 'vp')!.params.voltage = 6;
    d15.components.find((c) => c.id === 'vn')!.params.voltage = 6;
    const sp15Clip = new CircuitSolver().step(d15, 0.002, defaultPsu(), { ...gen15, amplitude: 0, dcOffset: 2.0 });
    const vClip = sp15Clip.components.get('u1')!.pinVoltages.out;
    const oaClip = analyzeOpAmps(d15, sp15Clip)[0];
    assert(vClip > -6.1 && vClip < -5.7 && !oaClip.virtualShortValid, `Exp15 ±6V saturation clip failed: Vout=${vClip.toFixed(2)}V, vsValid=${oaClip.virtualShortValid}`);

    // 21b. Exp 12 NTC Water-Temp Alarm Exact Hysteresis (ΔV_H=40mV total, ±20mV half-width: 82.2℃ ON / 79.6℃ OFF)
    const d12 = cloneDoc(byId('exp_12_sensor_cond').circuit);
    const s12 = new CircuitSolver();
    const setTemp = (tc: number) => {
      d12.components.find((c) => c.id === 'ntc1')!.params.temperatureC = tc;
      let sp = s12.step(d12, 0.005, defaultPsu(), defaultGen());
      sp = s12.step(d12, 0.005, defaultPsu(), defaultGen());
      return Math.abs(sp.components.get('led1')!.current) * 1000;
    };
    const i75 = setTemp(75);   // OFF
    const i815 = setTemp(81.5); // Still OFF (V_ntc≈0.540V > 0.530V!)
    const i825 = setTemp(82.5); // Trips ON (V_ntc≈0.525V < 0.530V!)
    const i805 = setTemp(80.5); // Hysteresis holds ON (V_ntc≈0.556V < 0.570V!)
    const i792 = setTemp(79.2); // Releases OFF (V_ntc≈0.577V > 0.570V!)
    assert(i75 < 0.5 && i815 < 0.5 && i825 > 5 && i805 > 5 && i792 < 0.5,
      `Exp12 NTC ±20mV hysteresis failed: 75℃=${i75.toFixed(1)}, 81.5℃=${i815.toFixed(1)}, 82.5℃=${i825.toFixed(1)}, 80.5℃=${i805.toFixed(1)}, 79.2℃=${i792.toFixed(1)}mA`);

    // 21c. All 28/28 Dedicated Parametric Theory Engine Coverage & Dynamic Sensitivity
    assert(ALL_EXPERIMENTS.length === 28, `Expected 28 experiments, got ${ALL_EXPERIMENTS.length}`);
    let totalTheoryRows = 0;
    const theoryWarns: string[] = [];
    for (const exp of ALL_EXPERIMENTS) {
      const doc = cloneDoc(exp.circuit);
      const psu = { ...defaultPsu(), ...(exp.recommendedInstruments?.psu ?? {}) };
      const gen = { ...defaultGen(), ...(exp.recommendedInstruments?.sigGen ?? {}) };
      const solver = new CircuitSolver();
      if (exp.prechargeDC) solver.prechargeCapacitorsToDC(doc, psu, gen);
      let snap = solver.step(doc, 0.002, psu, gen);
      for (let k = 0; k < 20; k++) snap = solver.step(doc, 0.002, psu, gen);
      const rows = evaluateDedicatedTheory(exp, doc, snap, psu, gen);
      assert(rows.length >= 1, `${exp.id} returned 0 dedicated theory rows`);
      assert(!rows.some((r) => r.metric.includes('主电源工作电位')), `${exp.id} hit fallback theory row!`);
      for (const r of rows) {
        assert(Boolean(r.formula && r.substitution && r.theoretical && r.measured && r.errorCause), `${exp.id} missing fields in theory row`);
        if (r.status === 'warn') theoryWarns.push(`${exp.id}:${r.metric}(th=${r.theoretical},me=${r.measured})`);
      }
      totalTheoryRows += rows.length;
    }
    assert(theoryWarns.length === 0, `Dedicated theory mismatches on defaults: ${theoryWarns.join(' | ')}`);

    // Dynamic param update sensitivity on Exp 01 theory
    const d01 = cloneDoc(byId('exp_01_led').circuit);
    const sp01a = new CircuitSolver().step(d01, 0.002, defaultPsu(), defaultGen());
    const th01a = evaluateDedicatedTheory(byId('exp_01_led'), d01, sp01a, defaultPsu(), defaultGen())[0].theoretical;
    d01.components.find((c) => c.id === 'r1')!.params.resistance = 1000;
    const sp01b = new CircuitSolver().step(d01, 0.002, defaultPsu(), defaultGen());
    const th01b = evaluateDedicatedTheory(byId('exp_01_led'), d01, sp01b, defaultPsu(), defaultGen())[0].theoretical;
    assert(th01a !== th01b, `Theory engine did not respond to R1 change (${th01a} === ${th01b})`);

    // 21d. 36 Knowledge Cards Engineering Rigor Check
    const cardKeys = Object.keys(COMPONENT_KNOWLEDGE);
    assert(cardKeys.length === 36, `Expected 36 knowledge cards, got ${cardKeys.length}`);
    const npnText = COMPONENT_KNOWLEDGE.npn.dmmTestSteps.join(' ');
    assert(!/5\s*[–-]\s*15\s*mV/i.test(npnText), 'NPN knowledge card must NOT use 5-15mV drop heuristic for E/C');
    assert(npnText.includes('hFE') && npnText.includes('TO-92'), 'NPN knowledge card must specify TO-92 pinout & hFE method');
    const pnpText = COMPONENT_KNOWLEDGE.pnp.dmmTestSteps.join(' ');
    assert(!/5\s*[–-]\s*15\s*mV/i.test(pnpText), 'PNP knowledge card must NOT use 5-15mV drop heuristic for E/C');
    const cmpText = JSON.stringify(COMPONENT_KNOWLEDGE.comparator);
    assert(cmpText.includes('开集电极') && !cmpText.includes('开漏'), 'LM393 knowledge card must specify Open-Collector (开集电极), not Open-Drain (开漏)');

    results.push(`PASS V3.1 Regression Suite: Exp15(${st15.ch1Vpp!.toFixed(2)}->${st15.ch2Vpp!.toFixed(2)}Vpp @${st15.ch2Freq!.toFixed(1)}Hz, ${st15.phaseDiffDeg!.toFixed(0)}°, clip=${vClip.toFixed(2)}V), Exp12 NTC(82.2/79.6℃), 28/28 Theory(${totalTheoryRows} rows, 0 warn), 36 Cards`);
  }

  console.log('\n=== CIRCUIT SOLVER PHYSICS VERIFICATION ===');
  for (const r of results) console.log('  ' + r);
  console.log(`ALL ${results.length} PHYSICS & EXPERIMENT SUITES PASSED!\n`);
}

runAllTests();
