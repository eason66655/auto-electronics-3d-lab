import { EXPERIMENTS_CATALOG } from '../catalog/experimentsCatalog.ts';
import { CircuitSolver } from './CircuitSolver.ts';
import type { BenchPSUState, CircuitDocument, SignalGenState } from '../types.ts';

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

  console.log('\n=== CIRCUIT SOLVER PHYSICS VERIFICATION ===');
  for (const r of results) console.log('  ' + r);
  console.log(`ALL ${results.length} PHYSICS & EXPERIMENT SUITES PASSED!\n`);
}

runAllTests();
