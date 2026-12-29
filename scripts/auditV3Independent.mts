import fs from 'node:fs';
import path from 'node:path';
import {
  analyzeOpAmps,
  inspectElectricalNode,
  solveACSmallSignal,
} from '../src/circuits/analysis/CircuitAnalysisEngine.ts';
import { ALL_EXPERIMENTS } from '../src/circuits/catalog/allExperiments.ts';
import { CHALLENGES_CATALOG } from '../src/circuits/catalog/challengesCatalog.ts';
import { COMPONENT_LIST } from '../src/circuits/catalog/componentCatalog.ts';
import { evaluateFormulaComparison } from '../src/circuits/catalog/experimentGrading.ts';
import {
  COMPONENT_KNOWLEDGE,
  getInternalStructureSvg,
  getStandardSchematicSvg,
} from '../src/circuits/knowledge/componentKnowledge.ts';
import { CircuitSolver } from '../src/circuits/solver/CircuitSolver.ts';
import type { BenchPSUState, CircuitDocument, SignalGenState, SimulationSnapshot } from '../src/circuits/types.ts';
import { EXAM_MCQ_BANK } from '../src/circuits/ui/ExamModeEngine.ts';

function clone<T>(v: T): T {
  return JSON.parse(JSON.stringify(v));
}

const mkPsu = (ov: Partial<BenchPSUState> = {}): BenchPSUState => ({
  enabled: true,
  targetVoltage: 12,
  currentLimit: 1.0,
  actualVoltage: 0,
  actualCurrent: 0,
  inCurrentLimit: false,
  ...ov,
});

const mkGen = (ov: Partial<SignalGenState> = {}): SignalGenState => ({
  enabled: true,
  waveform: 'sine',
  frequency: 2,
  amplitude: 5,
  dcOffset: 0,
  dutyCycle: 50,
  ...ov,
});

function hasNaN(snap: SimulationSnapshot): boolean {
  for (const v of snap.nodeVoltages.values()) {
    if (!Number.isFinite(v)) return true;
  }
  for (const rt of snap.components.values()) {
    if (!Number.isFinite(rt.current) || !Number.isFinite(rt.power)) return true;
    for (const pv of Object.values(rt.pinVoltages)) {
      if (!Number.isFinite(pv)) return true;
    }
  }
  return false;
}

interface Finding {
  area: string;
  status: 'PASS' | 'FAIL' | 'WARN';
  detail: string;
}

const findings: Finding[] = [];
const record = (area: string, ok: boolean, detail: string, warnOnly = false) => {
  findings.push({ area, status: ok ? 'PASS' : warnOnly ? 'WARN' : 'FAIL', detail });
};

async function runAudit(): Promise<void> {
  const byId = (id: string) => ALL_EXPERIMENTS.find((e) => e.id === id)!;

  // 1. INDEPENDENT AUDIT OF 13 DIVERSE EXPERIMENTS (PHYSICS + PARAMETER SENSITIVITY + FORMULA TABLE)
  const sampledIds = [
    'exp_01_led',
    'exp_02_series_parallel',
    'exp_03_rc',
    'exp_05_zener',
    'exp_09_lm358',
    'exp_12_sensor_cond',
    'exp_15_inv_opamp',
    'exp_17_adder',
    'exp_18_subtractor',
    'exp_19_single_comp',
    'exp_20_hysteresis_comp',
    'exp_21_bjt_ce',
    'exp_27_rc_filter',
    'exp_28_logic_combo',
  ];

  for (const id of sampledIds) {
    const exp = byId(id);
    const doc = clone(exp.circuit);
    const psu = mkPsu(exp.recommendedInstruments?.psu ?? {});
    const gen = mkGen(exp.recommendedInstruments?.sigGen ?? {});
    const solver = new CircuitSolver();
    if (exp.prechargeDC) solver.prechargeCapacitorsToDC(doc, psu, gen);
    let snap = solver.step(doc, 0.002, psu, gen);
    for (let k = 0; k < 20; k++) snap = solver.step(doc, 0.002, psu, gen);

    const nan = hasNaN(snap);
    const fRows = evaluateFormulaComparison(exp, doc, snap, psu, gen);
    const warnRows = fRows.filter((r) => r.status === 'warn');

    let responsive = true;
    const doc2 = clone(exp.circuit);
    const r0 = doc2.components.find((c) => c.type === 'resistor' && typeof c.params.resistance === 'number');
    if (r0) {
      r0.params.resistance = Number(r0.params.resistance) * 3;
      const s2 = new CircuitSolver();
      if (exp.prechargeDC) s2.prechargeCapacitorsToDC(doc2, psu, gen);
      let snap2 = s2.step(doc2, 0.002, psu, gen);
      for (let k = 0; k < 20; k++) snap2 = s2.step(doc2, 0.002, psu, gen);
      let delta = 0;
      for (const [cid, rt1] of snap.components) {
        const rt2 = snap2.components.get(cid);
        if (rt2) delta += Math.abs(rt1.current - rt2.current);
      }
      for (const [nid, v1] of snap.nodeVoltages) {
        delta += Math.abs(v1 - (snap2.nodeVoltages.get(nid) ?? v1));
      }
      responsive = delta > 1e-4;
    }

    const ok = !nan && fRows.length > 0 && warnRows.length === 0 && responsive;
    record(
      `ExpAudit:${id}`,
      ok,
      `NaN=${nan}, formulaRows=${fRows.length} (warn=${warnRows.length}: ${warnRows.map((b) => `${b.metric} th=${b.theoretical} vs me=${b.measured}`).join('; ')}), paramResponsive=${responsive}`
    );
  }

  // Exact closed-form checks
  {
    const d17 = clone(byId('exp_17_adder').circuit);
    const sp17 = new CircuitSolver().step(d17, 0.002, mkPsu(), mkGen());
    const vout17 = sp17.components.get('u1')!.pinVoltages.out;
    record('ClosedForm:Exp17_Adder', Math.abs(vout17 - -5.0) < 0.05, `Vout=${vout17.toFixed(3)}V (theory -5.000V)`);

    const d18 = clone(byId('exp_18_subtractor').circuit);
    const sp18 = new CircuitSolver().step(d18, 0.002, mkPsu(), mkGen());
    const vout18 = sp18.components.get('u1')!.pinVoltages.out;
    record('ClosedForm:Exp18_Subtractor', Math.abs(vout18 - 3.0) < 0.05, `Vout=${vout18.toFixed(3)}V (theory +3.000V)`);

    const d27 = clone(byId('exp_27_rc_filter').circuit);
    const dc27 = new CircuitSolver().solveDCOperatingPoint(d27, mkPsu());
    const ac27 = solveACSmallSignal(d27, dc27, 7.2343, mkPsu(), mkGen({ frequency: 7.2343, amplitude: 1 }));
    record(
      'ClosedForm:Exp27_AC_fc',
      Boolean(ac27.summaryGain) && Math.abs(ac27.summaryGain!.gainMag - Math.SQRT1_2) < 0.01,
      `|H(fc)|=${ac27.summaryGain?.gainMag.toFixed(4)} ∠${ac27.summaryGain?.phaseDiffDeg.toFixed(1)}°`
    );

    const d15 = clone(byId('exp_15_inv_opamp').circuit);
    const sp15Sat = new CircuitSolver().step(d15, 0.002, mkPsu(), mkGen({ amplitude: 0, dcOffset: 9.0 }));
    const oa15 = analyzeOpAmps(d15, sp15Sat)[0];
    record(
      'ClosedForm:OpAmp_Sat_VirtualShortGuard',
      !oa15.virtualShortValid && Boolean(oa15.forbiddenWarning),
      `Saturated InvOpAmp: virtualShortValid=${oa15.virtualShortValid}, warn=${Boolean(oa15.forbiddenWarning)}`
    );

    const d02 = clone(byId('exp_02_series_parallel').circuit);
    const sp02 = new CircuitSolver().step(d02, 0.002, mkPsu(), mkGen());
    const nMid = sp02.endpointToNode.get('pin:r1:2')!;
    const kcl = inspectElectricalNode(nMid, d02, sp02);
    record('ClosedForm:Exp02_NodeKCL', kcl.kclResidualMa < 0.01 && Math.abs(kcl.voltageV - 6.0) < 0.02, `V=${kcl.voltageV.toFixed(2)}V, KCL err=${kcl.kclResidualMa.toFixed(4)}mA`);
  }

  // 2. ADVERSARIAL FAULT TESTS: OPEN, SHORT, PSU CC, REVERSE POLARITY, MISWIRING
  {
    const dOpen = clone(byId('exp_01_led').circuit);
    const ledId = dOpen.components.find((c) => c.type === 'led')!.id;
    dOpen.wires = dOpen.wires.filter((w) => w.id !== 'w3');
    const spOpen = new CircuitSolver().step(dOpen, 0.005, mkPsu(), mkGen());
    const iOpen = Math.abs(spOpen.components.get(ledId)!.current);
    record('Fault:OpenCircuit', !hasNaN(spOpen) && iOpen < 1e-4, `Cut series wire LED current=${(iOpen * 1000).toFixed(4)}mA`);

    const dShortPsu: CircuitDocument = {
      version: 1,
      name: 'ShortPSU',
      breadboardEnabled: false,
      components: [
        { id: 'p1', type: 'bench_psu', label: 'PSU', position: [0, 0, 0], rotationY: 0, params: {} },
        { id: 'g1', type: 'ground', label: 'GND', position: [0, 0, 1], rotationY: 0, params: {} },
      ],
      wires: [
        { id: 'w1', from: { kind: 'pin', componentId: 'p1', pinId: 'pos' }, to: { kind: 'pin', componentId: 'p1', pinId: 'neg' }, color: '#ef4444' },
        { id: 'w2', from: { kind: 'pin', componentId: 'p1', pinId: 'neg' }, to: { kind: 'pin', componentId: 'g1', pinId: 'gnd' }, color: '#111827' },
      ],
    };
    const psuS = mkPsu({ targetVoltage: 12, currentLimit: 1.0 });
    const spShortPsu = new CircuitSolver().step(dShortPsu, 0.005, psuS, mkGen());
    const hasShortDiag = spShortPsu.diagnostics.some((d) => d.severity === 'fault');
    record('Fault:ShortCircuit_PSU', !hasNaN(spShortPsu) && hasShortDiag, `faultDiag=${hasShortDiag} (${spShortPsu.diagnostics.map((d) => d.title).join('; ')})`);

    const dPsuCc: CircuitDocument = {
      version: 1,
      name: 'PsuCC',
      breadboardEnabled: false,
      components: [
        { id: 'p1', type: 'bench_psu', label: 'PSU', position: [0, 0, 0], rotationY: 0, params: {} },
        { id: 'r1', type: 'resistor', label: 'R_short', position: [1, 0, 0], rotationY: 0, params: { resistance: 1, powerRating: 10 } },
        { id: 'g1', type: 'ground', label: 'GND', position: [0, 0, 1], rotationY: 0, params: {} },
      ],
      wires: [
        { id: 'w1', from: { kind: 'pin', componentId: 'p1', pinId: 'pos' }, to: { kind: 'pin', componentId: 'r1', pinId: '1' }, color: '#ef4444' },
        { id: 'w2', from: { kind: 'pin', componentId: 'r1', pinId: '2' }, to: { kind: 'pin', componentId: 'p1', pinId: 'neg' }, color: '#111827' },
        { id: 'w3', from: { kind: 'pin', componentId: 'p1', pinId: 'neg' }, to: { kind: 'pin', componentId: 'g1', pinId: 'gnd' }, color: '#111827' },
      ],
    };
    const psuCc = mkPsu({ targetVoltage: 12, currentLimit: 1.0 });
    const spPsuCc = new CircuitSolver().step(dPsuCc, 0.005, psuCc, mkGen());
    record(
      'Fault:PSU_CC_CurrentLimit',
      !hasNaN(spPsuCc) && spPsuCc.psuInCC && spPsuCc.psuActualVoltage < 2.0 && spPsuCc.diagnostics.some((d) => d.severity === 'overlimit'),
      `CC=${spPsuCc.psuInCC}, Vout=${spPsuCc.psuActualVoltage.toFixed(2)}V, Iout=${spPsuCc.psuActualCurrent.toFixed(2)}A`
    );

    const dShortBat: CircuitDocument = {
      version: 1,
      name: 'ShortBat',
      breadboardEnabled: false,
      components: [{ id: 'b1', type: 'battery', label: 'BAT', position: [0, 0, 0], rotationY: 0, params: { voltage: 12 } }],
      wires: [{ id: 'w1', from: { kind: 'pin', componentId: 'b1', pinId: 'pos' }, to: { kind: 'pin', componentId: 'b1', pinId: 'neg' }, color: '#ef4444' }],
    };
    const spShortBat = new CircuitSolver().step(dShortBat, 0.005, mkPsu(), mkGen());
    record('Fault:ShortCircuit_Battery', !hasNaN(spShortBat) && spShortBat.diagnostics.some((d) => d.severity === 'fault'), `diags=${spShortBat.diagnostics.map((d) => `[${d.severity}]${d.title}`).join('; ')}`);

    const dNoRes: CircuitDocument = {
      version: 1,
      name: 'LedNoRes',
      breadboardEnabled: false,
      components: [
        { id: 'b1', type: 'battery', label: 'BAT', position: [0, 0, 0], rotationY: 0, params: { voltage: 12 } },
        { id: 'd1', type: 'led', label: 'LED1', position: [1, 0, 0], rotationY: 0, params: { color: 'red' } },
      ],
      wires: [
        { id: 'w1', from: { kind: 'pin', componentId: 'b1', pinId: 'pos' }, to: { kind: 'pin', componentId: 'd1', pinId: 'a' }, color: '#ef4444' },
        { id: 'w2', from: { kind: 'pin', componentId: 'd1', pinId: 'k' }, to: { kind: 'pin', componentId: 'b1', pinId: 'neg' }, color: '#111827' },
      ],
    };
    const spNoRes = new CircuitSolver().step(dNoRes, 0.005, mkPsu(), mkGen());
    const iNoRes = spNoRes.components.get('d1')!.current * 1000;
    const hasOverlimit = spNoRes.diagnostics.some((d) => d.severity === 'overlimit' || d.severity === 'fault');
    record('Fault:LED_NoLimitingResistor', !hasNaN(spNoRes) && iNoRes > 40 && hasOverlimit, `I_led=${iNoRes.toFixed(1)}mA, diags=${spNoRes.diagnostics.map((d) => `[${d.severity}]${d.title}`).join('; ')}`);

    const dRevLed = clone(byId('exp_01_led').circuit);
    const revLedId = dRevLed.components.find((c) => c.type === 'led')!.id;
    for (const w of dRevLed.wires) {
      if (w.from.componentId === revLedId) w.from.pinId = w.from.pinId === 'a' ? 'k' : 'a';
      if (w.to.componentId === revLedId) w.to.pinId = w.to.pinId === 'a' ? 'k' : 'a';
    }
    const spRevLed = new CircuitSolver().step(dRevLed, 0.005, mkPsu(), mkGen());
    const iRevLed = Math.abs(spRevLed.components.get(revLedId)!.current) * 1000;
    const hasRevTip = spRevLed.diagnostics.some((d) => d.title.includes('反') || d.reason.includes('反'));
    const noFalseShort = !spRevLed.diagnostics.some((d) => d.severity === 'fault');
    record('Fault:ReverseBiased_LED', !hasNaN(spRevLed) && iRevLed < 0.05 && hasRevTip && noFalseShort, `I_led=${iRevLed.toFixed(4)}mA, revTip=${hasRevTip}, noFalseShort=${noFalseShort}`);

    const dRevCap: CircuitDocument = {
      version: 1,
      name: 'RevECap',
      breadboardEnabled: false,
      components: [
        { id: 'b1', type: 'battery', label: 'BAT', position: [0, 0, 0], rotationY: 0, params: { voltage: 12 } },
        { id: 'r1', type: 'resistor', label: 'R1', position: [1, 0, 0], rotationY: 0, params: { resistance: 1000 } },
        { id: 'c1', type: 'electrolytic_cap', label: 'C1', position: [2, 0, 0], rotationY: 0, params: { capacitanceUf: 100 } },
      ],
      wires: [
        { id: 'w1', from: { kind: 'pin', componentId: 'b1', pinId: 'pos' }, to: { kind: 'pin', componentId: 'r1', pinId: '1' }, color: '#ef4444' },
        { id: 'w2', from: { kind: 'pin', componentId: 'r1', pinId: '2' }, to: { kind: 'pin', componentId: 'c1', pinId: 'neg' }, color: '#ef4444' },
        { id: 'w3', from: { kind: 'pin', componentId: 'c1', pinId: 'pos' }, to: { kind: 'pin', componentId: 'b1', pinId: 'neg' }, color: '#111827' },
      ],
    };
    const sCap = new CircuitSolver();
    let spRevCap = sCap.step(dRevCap, 0.05, mkPsu(), mkGen());
    for (let k = 0; k < 25; k++) spRevCap = sCap.step(dRevCap, 0.05, mkPsu(), mkGen());
    const hasCapRev = spRevCap.diagnostics.some((d) => d.title.includes('电解') || d.title.includes('反接'));
    record('Fault:ReverseBiased_ElectrolyticCap', !hasNaN(spRevCap) && hasCapRev, `Vpos=${spRevCap.components.get('c1')!.pinVoltages.pos.toFixed(2)}V, Vneg=${spRevCap.components.get('c1')!.pinVoltages.neg.toFixed(2)}V`);

    const dOppSrc: CircuitDocument = {
      version: 1,
      name: 'OppSrc',
      breadboardEnabled: false,
      components: [
        { id: 'v1', type: 'dc_source', label: 'V1', position: [0, 0, 0], rotationY: 0, params: { voltage: 12 } },
        { id: 'v2', type: 'dc_source', label: 'V2', position: [1, 0, 0], rotationY: 0, params: { voltage: 5 } },
      ],
      wires: [
        { id: 'w1', from: { kind: 'pin', componentId: 'v1', pinId: 'pos' }, to: { kind: 'pin', componentId: 'v2', pinId: 'pos' }, color: '#ef4444' },
        { id: 'w2', from: { kind: 'pin', componentId: 'v1', pinId: 'neg' }, to: { kind: 'pin', componentId: 'v2', pinId: 'neg' }, color: '#111827' },
      ],
    };
    const spOpp = new CircuitSolver().step(dOppSrc, 0.005, mkPsu(), mkGen());
    record('Fault:OpposingParallelSources', !hasNaN(spOpp) && spOpp.diagnostics.some((d) => d.severity === 'fault'), `diags=${spOpp.diagnostics.map((d) => `[${d.severity}]${d.title}`).join('; ')}`);

    const dFloatIc = clone(byId('exp_09_lm358').circuit);
    dFloatIc.wires = dFloatIc.wires.filter((w) => !(w.from.componentId === 'u1' && w.from.pinId === 'in_p') && !(w.to.componentId === 'u1' && w.to.pinId === 'in_p'));
    const spFloatIc = new CircuitSolver().step(dFloatIc, 0.005, mkPsu(), mkGen());
    record('Fault:FloatingICInput', !hasNaN(spFloatIc) && spFloatIc.diagnostics.some((d) => d.title.includes('悬空')), `diags=${spFloatIc.diagnostics.map((d) => `[${d.severity}]${d.title}`).join('; ')}`);

    const dBjtBad: CircuitDocument = {
      version: 1,
      name: 'BjtNoRb',
      breadboardEnabled: false,
      components: [
        { id: 'b1', type: 'battery', label: 'BAT', position: [0, 0, 0], rotationY: 0, params: { voltage: 12 } },
        { id: 'q1', type: 'npn', label: 'Q1', position: [1, 0, 0], rotationY: 0, params: { beta: 100 } },
        { id: 'r1', type: 'resistor', label: 'Rc', position: [2, 0, 0], rotationY: 0, params: { resistance: 1000 } },
      ],
      wires: [
        { id: 'w1', from: { kind: 'pin', componentId: 'b1', pinId: 'pos' }, to: { kind: 'pin', componentId: 'q1', pinId: 'b' }, color: '#ef4444' },
        { id: 'w2', from: { kind: 'pin', componentId: 'b1', pinId: 'pos' }, to: { kind: 'pin', componentId: 'r1', pinId: '1' }, color: '#ef4444' },
        { id: 'w3', from: { kind: 'pin', componentId: 'r1', pinId: '2' }, to: { kind: 'pin', componentId: 'q1', pinId: 'c' }, color: '#f59e0b' },
        { id: 'w4', from: { kind: 'pin', componentId: 'q1', pinId: 'e' }, to: { kind: 'pin', componentId: 'b1', pinId: 'neg' }, color: '#111827' },
      ],
    };
    const spBjtBad = new CircuitSolver().step(dBjtBad, 0.005, mkPsu(), mkGen());
    const ibBadMa = Math.abs(spBjtBad.components.get('q1')!.pinCurrents?.b ?? 0) * 1000;
    const hasBjtWarn = spBjtBad.diagnostics.some((d) => d.severity === 'overlimit');
    record('Fault:BJT_BaseDirect12V', !hasNaN(spBjtBad) && ibBadMa > 50 && hasBjtWarn, `Ib=${ibBadMa.toFixed(1)}mA, diags=${spBjtBad.diagnostics.map((d) => `[${d.severity}]${d.title}`).join('; ')}`);
  }

  // 3. ALL 36 COMPONENT KNOWLEDGE CARDS + LIVE EXTERNAL PHOTO URL CHECK
  {
    const missingTypes: string[] = [];
    const schemaIssues: string[] = [];
    const photoUrls: { type: string; url: string }[] = [];
    let pendingCount = 0;

    for (const def of COMPONENT_LIST) {
      const k = COMPONENT_KNOWLEDGE[def.type];
      if (!k) { missingTypes.push(def.type); continue; }
      const sym = getStandardSchematicSvg(def.type);
      const cut = getInternalStructureSvg(def.type);
      if (!k.cnName || !k.enName) schemaIssues.push(`${def.type}:name`);
      if (!sym.includes('<svg')) schemaIssues.push(`${def.type}:symbolSvg`);
      if (!cut.includes('<svg')) schemaIssues.push(`${def.type}:cutawaySvg`);
      if (!k.pinGuide.length) schemaIssues.push(`${def.type}:pinGuide`);
      if (k.plainPrinciple.length < 15) schemaIssues.push(`${def.type}:plainPrinciple`);
      if (!k.commonModels.length) schemaIssues.push(`${def.type}:commonModels`);
      if (!k.autoApplications.length) schemaIssues.push(`${def.type}:autoApplications`);
      if (!k.dmmTestSteps.length) schemaIssues.push(`${def.type}:dmmTestSteps`);
      if (!k.failureModes.length) schemaIssues.push(`${def.type}:failureModes`);
      if (k.realPhoto) {
        if (!k.realPhoto.license || !k.realPhoto.pageUrl || !k.realPhoto.imageUrl.startsWith('https://')) schemaIssues.push(`${def.type}:photoMeta`);
        photoUrls.push({ type: def.type, url: k.realPhoto.imageUrl });
      } else {
        pendingCount++;
        if (!k.photoPendingReason) schemaIssues.push(`${def.type}:photoPendingReason`);
      }
    }

    record(
      'Knowledge:36CardsSchema',
      COMPONENT_LIST.length === 36 && missingTypes.length === 0 && schemaIssues.length === 0,
      `total=${COMPONENT_LIST.length}/36, verifiedPhotos=${photoUrls.length}, honestPending=${pendingCount}, schemaIssues=${schemaIssues.length}`
    );

    const brokenPhotos: string[] = [];
    const rateLimited: string[] = [];
    for (let i = 0; i < photoUrls.length; i += 4) {
      const batch = photoUrls.slice(i, i + 4);
      const resArr = await Promise.all(
        batch.map(async (item) => {
          try {
            const res = await fetch(item.url, {
              method: 'HEAD',
              headers: { 'User-Agent': 'AutoLab3D-EducationalAudit/3.0 (https://eason66655.github.io/auto-electronics-3d-lab/)' },
            });
            return { ...item, status: res.status };
          } catch (e) {
            return { ...item, status: -1, err: String(e) };
          }
        })
      );
      for (const r of resArr) {
        if (r.status === 200) continue;
        if (r.status === 429) rateLimited.push(`${r.type}(429)`);
        else brokenPhotos.push(`${r.type}(HTTP ${r.status})`);
      }
    }
    record('Knowledge:PhotoURLsLiveHTTP', brokenPhotos.length === 0, `checked=${photoUrls.length}, ok=${photoUrls.length - brokenPhotos.length - rateLimited.length}, rateLimited=${rateLimited.length}, broken=${brokenPhotos.length}`);
  }

  // 4. ORIGINAL FEATURES NON-REGRESSION + EXAM BANK VALIDITY
  {
    const badWo: string[] = [];
    for (const ch of CHALLENGES_CATALOG) {
      const d = clone(ch.circuit);
      const sp = new CircuitSolver().step(d, 0.01, mkPsu(), mkGen());
      if (hasNaN(sp)) badWo.push(`${ch.workOrderNo}:NaN`);
      const live = ch.checkSolved(d, sp);
      if (live.solved && !ch.requiresVerifyClick) badWo.push(`${ch.workOrderNo}:falseAutoPass`);
      if (ch.runVerification && ch.runVerification(d, mkPsu(), mkGen()).passed) badWo.push(`${ch.workOrderNo}:initialPassedVerify`);
    }
    record('Regression:12WorkOrders', CHALLENGES_CATALOG.length === 12 && badWo.length === 0, `total=${CHALLENGES_CATALOG.length}, issues=${badWo.length}`);

    const validIds = new Set(ALL_EXPERIMENTS.map((e) => e.id));
    const badExamRefs = EXAM_MCQ_BANK.filter((q) => !validIds.has(q.expId)).map((q) => `${q.id}:${q.expId}`);
    record('ExamBank:AllExpIdRefsValid', badExamRefs.length === 0, `totalMCQs=${EXAM_MCQ_BANK.length}, invalidRefs=${badExamRefs.length}`);
  }

  // 5. GITHUB PAGES STATIC BUILD PATH AUDIT
  {
    const distHtmlPath = path.resolve('dist/index.html');
    const html = fs.readFileSync(distHtmlPath, 'utf8');
    const absAssetRefs = html.match(/(?:src|href)=["']\/assets\//g) ?? [];
    const relAssetRefs = [...html.matchAll(/(?:src|href)=["'](\.\/assets\/[^"']+)["']/g)].map((m) => m[1]);
    const missingFiles = relAssetRefs.filter((rel) => !fs.existsSync(path.resolve('dist', rel.replace(/^\.\//, ''))));
    record('Deploy:GitHubPagesRelativeAssets', absAssetRefs.length === 0 && relAssetRefs.length >= 2 && missingFiles.length === 0 && html.includes('V3.1'), `absRefs=${absAssetRefs.length}, relRefs=${relAssetRefs.length}, missing=${missingFiles.length}`);
  }

  console.log('\n================ ROUND-2 INDEPENDENT AUDIT REPORT ================');
  let pass = 0, warn = 0, fail = 0;
  for (const f of findings) {
    if (f.status === 'PASS') pass++;
    else if (f.status === 'WARN') warn++;
    else fail++;
    console.log(`[${f.status}] ${f.area} -> ${f.detail}`);
  }
  console.log(`SUMMARY: ${pass} PASS, ${warn} WARN, ${fail} FAIL (Total ${findings.length})`);
  if (fail > 0) process.exitCode = 1;
}

runAudit();
