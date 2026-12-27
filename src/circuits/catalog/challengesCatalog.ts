import { CircuitSolver } from '../solver/CircuitSolver';
import type {
  BenchPSUState,
  CircuitDocument,
  SignalGenState,
  SimulationSnapshot,
  WireEndpoint,
  WireSegment,
} from '../types';
import { EXPERIMENTS_CATALOG } from './experimentsCatalog';

export interface VerificationCase {
  label: string;
  ok: boolean;
  detail: string;
}

export interface VerificationResult {
  passed: boolean;
  summary: string;
  cases: VerificationCase[];
}

export interface LabChallenge {
  id: string;
  index: number;
  workOrderNo: string;
  title: string;
  difficulty: '入门' | '实训' | '排故' | '大师';
  category: '排故工单' | '动手搭线' | '综合挑战';
  /** Realistic Electude-style customer work-order symptom */
  symptom: string;
  /** Clear engineering acceptance objective (no spoilers!) */
  brief: string;
  /** 3-level progressive hidden hints: [1: diagnostic direction, 2: test point / formula, 3: exact fix] */
  hints: [string, string, string];
  /** Optimal repair/edit count for 3-star Gold Technician rating */
  parRepairs: number;
  /** When true, requires clicking "提交多工况验收" to prove circuit passes ALL test states */
  requiresVerifyClick?: boolean;
  circuit: CircuitDocument;
  /** Live telemetry check running continuously on current MNA snapshot */
  checkSolved: (doc: CircuitDocument, snap: SimulationSnapshot) => { solved: boolean; progressText: string };
  /** Automated multi-condition test bench (prevents hardwiring/cheating!) */
  runVerification?: (
    doc: CircuitDocument,
    psu: BenchPSUState,
    sigGen: SignalGenState
  ) => VerificationResult;
}

const pin = (componentId: string, pinId: string): WireEndpoint => ({ kind: 'pin', componentId, pinId });
const w = (
  id: string,
  c1: string,
  p1: string,
  c2: string,
  p2: string,
  color: string,
  extra?: Partial<WireSegment>
): WireSegment => ({
  id,
  from: pin(c1, p1),
  to: pin(c2, p2),
  color,
  ...extra,
});

function cloneDoc(doc: CircuitDocument): CircuitDocument {
  return JSON.parse(JSON.stringify(doc)) as CircuitDocument;
}

function settleCircuit(
  doc: CircuitDocument,
  psu: BenchPSUState,
  sigGen: SignalGenState,
  steps = 35,
  dt = 0.015
): SimulationSnapshot {
  const s = new CircuitSolver();
  let snap!: SimulationSnapshot;
  for (let i = 0; i < steps; i++) {
    snap = s.step(doc, dt, psu, sigGen);
  }
  return snap;
}

function cloneExp12(): CircuitDocument {
  return cloneDoc(EXPERIMENTS_CATALOG[11].circuit);
}

function cloneExp13(): CircuitDocument {
  return cloneDoc(EXPERIMENTS_CATALOG[12].circuit);
}

function cloneExp14(): CircuitDocument {
  return cloneDoc(EXPERIMENTS_CATALOG[13].circuit);
}

function cloneExp10(): CircuitDocument {
  return cloneDoc(EXPERIMENTS_CATALOG[9].circuit);
}

// Build WO-04 (Hidden Open Fuse on Power Window/Motor Supply)
function buildWo04Circuit(): CircuitDocument {
  const doc = cloneExp13();
  doc.name = '工单04：车窗主供电暗断排查';
  const fuse = doc.components.find((c) => c.id === 'f1');
  if (fuse) {
    fuse.params.ratingA = 10;
    fuse.label = 'F1 (10A 主险)';
    fuse.hiddenFault = 'open';
  }
  return doc;
}

// Build WO-07 (Relay clicks normally, but 30-87 contact is severely oxidized!)
function buildWo07Circuit(): CircuitDocument {
  const doc = cloneExp13();
  doc.name = '工单07：继电器触点烧蚀压降排查';
  const relay = doc.components.find((c) => c.id === 'k1');
  if (relay) {
    relay.label = 'K1 (风扇继电器)';
    relay.hiddenFault = 'contact_oxidized';
    relay.faultResistanceOhm = 72;
  }
  const mot = doc.components.find((c) => c.id === 'mot1');
  if (mot) mot.label = '散热风扇电机';
  return doc;
}

// Build WO-09 (NTC Coolant Overheat Alarm Dead: P0118 NTC open GND wire + open Rled)
function buildWo09Circuit(): CircuitDocument {
  const doc = cloneExp12();
  doc.name = '工单09：水温开锅报警失灵排查';
  const ntc = doc.components.find((c) => c.id === 'ntc1');
  if (ntc) ntc.params.temperatureC = 100; // Engine is actively boiling at 100°C!
  const wGnd = doc.wires.find((x) => x.id === 'w3');
  if (wGnd) wGnd.hiddenFault = 'open'; // Classic P0118 ECT ground open -> V_ntc pinned at 5.0V!
  const rled = doc.components.find((c) => c.id === 'rled');
  if (rled) rled.hiddenFault = 'open'; // Second hidden fault: burnt open indicator resistor!
  return doc;
}

// Build WO-10 (NE555 Hazard Flasher stuck solid / dead: open R2 + broken TRIG-THRES jumper)
function buildWo10Circuit(): CircuitDocument {
  const doc = cloneExp10();
  doc.name = '工单10：双闪闪光器不闪烁排故';
  const led = doc.components.find((c) => c.id === 'led1');
  if (led) {
    led.label = '双闪警示灯';
    led.params.color = 'yellow';
  }
  const r2 = doc.components.find((c) => c.id === 'r2');
  if (r2) r2.hiddenFault = 'open';
  const wTrig = doc.wires.find((x) => x.id === 'w7');
  if (wTrig) wTrig.hiddenFault = 'open';
  return doc;
}

// Build WO-11 (Dual-Relay H-Bridge: K2 coil open + Main GND high-resistance corrosion!)
function buildWo11Circuit(): CircuitDocument {
  const doc = cloneExp14();
  doc.name = '工单11：电动车窗双继电器H桥大修';
  const k2 = doc.components.find((c) => c.id === 'k2');
  if (k2) k2.hiddenFault = 'coil_open';
  const wBatGnd = doc.wires.find((x) => x.id === 'w13');
  if (wBatGnd) {
    wBatGnd.hiddenFault = 'high_resistance';
    wBatGnd.faultResistanceOhm = 22;
  }
  return doc;
}

export const CHALLENGES_CATALOG: LabChallenge[] = [
  // =========================================================================
  // WO-01 · 入门排故工单
  // =========================================================================
  {
    id: 'ch_01_smoke_led',
    index: 1,
    workOrderNo: 'WO-01',
    title: '拯救冒烟的车门警示灯',
    difficulty: '入门',
    category: '排故工单',
    symptom: '车主加装 12V 车门开门警示 LED 后通电即冒烟，怀疑限流参数选型错误。',
    brief: '调节面包板上的限流电阻 R1，消除 LED 与电阻过载冒烟，并将警示灯工作电流稳定控制在 12–26 mA。',
    hints: [
      '排查方向：先看 LED 实时电流与发光状态，利用欧姆定律估算 12V 回路所需的安全限流阻值。',
      '计算公式：红光 LED 压降约 1.9V，目标电流 20mA → R ≈ (12V - 1.9V) / 0.02A ≈ 505Ω。',
      '精确操作：直接点击面包板上的 R1 限流电阻，在底部快捷浮条中点击「510Ω」即可安全点亮过关。',
    ],
    parRepairs: 1,
    circuit: {
      version: 1,
      name: '工单01：拯救冒烟LED',
      breadboardEnabled: true,
      components: [
        { id: 'v1', type: 'battery', label: 'BAT 12V', position: [-4.95, 0, -0.35], rotationY: 0, params: { voltage: 12, internalResistance: 0.15 } },
        { id: 'r1', type: 'resistor', label: 'R1 限流电阻', position: [-0.625, 0.24, -0.875], rotationY: 0, params: { resistance: 20, powerRating: 0.5 }, breadboardHoles: { '1': 'bb_c10_c', '2': 'bb_c14_c' } },
        { id: 'led1', type: 'led', label: '门警示灯', position: [0.125, 0.24, -0.625], rotationY: 0, params: { color: 'red', maxCurrentMa: 30 }, breadboardHoles: { a: 'bb_c14_d', k: 'bb_c16_d' } },
        { id: 'gnd1', type: 'ground', label: 'GND', position: [-4.95, 0, 1.35], rotationY: 0, params: {} },
      ],
      wires: [
        { id: 'w1', from: pin('v1', 'pos'), to: { kind: 'hole', holeId: 'rail_top_pos_0' }, color: '#ef4444' },
        { id: 'w2', from: pin('v1', 'neg'), to: { kind: 'hole', holeId: 'rail_top_neg_0' }, color: '#1e293b' },
        w('w3', 'v1', 'neg', 'gnd1', 'gnd', '#1e293b'),
        { id: 'w4', from: { kind: 'hole', holeId: 'rail_top_pos_8' }, to: { kind: 'hole', holeId: 'bb_c10_a' }, color: '#ef4444' },
        { id: 'w5', from: { kind: 'hole', holeId: 'bb_c16_a' }, to: { kind: 'hole', holeId: 'rail_top_neg_14' }, color: '#1e293b' },
      ],
    },
    checkSolved: (_doc, snap) => {
      const led = snap.components.get('led1');
      const iMa = (led?.current ?? 0) * 1000;
      const hasHazard = snap.diagnostics.some((d) => d.severity === 'fault' || d.severity === 'overlimit');
      const solved = !hasHazard && iMa >= 12 && iMa <= 26;
      return {
        solved,
        progressText: solved
          ? `安全点亮！当前电流 ${iMa.toFixed(1)} mA`
          : `当前 LED 电流 ${iMa.toFixed(1)} mA（目标：12–26 mA 且无过载）`,
      };
    },
  },

  // =========================================================================
  // WO-02 · 入门动手搭线 + 双工况自动验收
  // =========================================================================
  {
    id: 'ch_02_reverse_alarm',
    index: 2,
    workOrderNo: 'WO-02',
    title: '倒车灯与蜂鸣报警联动接线',
    difficulty: '入门',
    category: '动手搭线',
    symptom: '加装倒车蜂鸣器后挂倒挡灯能亮但蜂鸣器不响，需改接并验证摘挡自动断电。',
    brief: '补全蜂鸣器控制接线，使倒挡开关 SW_REV 闭合时倒车灯与蜂鸣器同时工作、断开时同时关闭，完成后点「提交验收」。',
    hints: [
      '排查方向：观察倒车灯与蜂鸣器应当如何共享倒挡开关 SW_REV 的受控输出端（并联而非跳过开关直连电瓶）。',
      '测点线索：将蜂鸣器正极 BZ+ 接到 SW_REV 输出脚（引脚 2）或倒车灯高电位侧，BZ- 已接搭铁。',
      '精确操作：按住 SW_REV 右引脚 2 拖到蜂鸣器 BZ+ 松手连线，然后点击「提交多工况验收」。',
    ],
    parRepairs: 1,
    requiresVerifyClick: true,
    circuit: {
      version: 1,
      name: '工单02：倒车灯与蜂鸣器',
      breadboardEnabled: false,
      components: [
        { id: 'bat1', type: 'battery', label: 'BAT 12V', position: [-3.5, 0, 0.2], rotationY: 0, params: { voltage: 12.6, internalResistance: 0.15 } },
        { id: 'sw1', type: 'switch', label: 'SW_REV 倒挡开关', position: [-1.2, 0, -0.8], rotationY: 0, params: { closed: false } },
        { id: 'lamp1', type: 'bulb', label: '倒车灯', position: [1.5, 0, -1.2], rotationY: 0, params: { resistance: 24, nominalVoltage: 12 } },
        { id: 'buz1', type: 'buzzer', label: '倒车蜂鸣器', position: [1.5, 0, 1.0], rotationY: 0, params: { frequencyHz: 2000, resistance: 240 } },
        { id: 'gnd1', type: 'ground', label: 'GND', position: [-3.5, 0, 1.8], rotationY: 0, params: {} },
      ],
      wires: [
        w('w1', 'bat1', 'pos', 'sw1', '1', '#ef4444'),
        w('w2', 'sw1', '2', 'lamp1', '1', '#f59e0b'),
        w('w3', 'lamp1', '2', 'bat1', 'neg', '#1e293b'),
        w('w4', 'buz1', 'neg', 'bat1', 'neg', '#1e293b'),
        w('w5', 'bat1', 'neg', 'gnd1', 'gnd', '#1e293b'),
      ],
    },
    checkSolved: (_doc, snap) => {
      const lampOn = (snap.components.get('lamp1')?.bulbGlow ?? 0) > 0.5;
      const buzOn = (snap.components.get('buz1')?.buzzerVolume ?? 0) > 0.4;
      return {
        solved: false,
        progressText: `实时状态 · 倒车灯:${lampOn ? '亮' : '灭'} · 蜂鸣器:${buzOn ? '响' : '静'}（连好后点「提交验收」）`,
      };
    },
    runVerification: (doc, psu, sigGen) => {
      const dOff = cloneDoc(doc);
      const swOff = dOff.components.find((c) => c.id === 'sw1');
      if (swOff) swOff.params.closed = false;
      const sOff = settleCircuit(dOff, psu, sigGen, 8);
      const okOff = (sOff.components.get('lamp1')?.bulbGlow ?? 0) < 0.05 && (sOff.components.get('buz1')?.buzzerVolume ?? 0) < 0.05;

      const dOn = cloneDoc(doc);
      const swOn = dOn.components.find((c) => c.id === 'sw1');
      if (swOn) swOn.params.closed = true;
      const sOn = settleCircuit(dOn, psu, sigGen, 8);
      const okOn = (sOn.components.get('lamp1')?.bulbGlow ?? 0) > 0.7 && (sOn.components.get('buz1')?.buzzerVolume ?? 0) > 0.6;

      const cases: VerificationCase[] = [
        { label: '工况1：空挡 (SW_REV 断开)', ok: okOff, detail: okOff ? '倒车灯熄灭 + 蜂鸣器静音' : '未受倒挡开关控制（出现常亮或常响）' },
        { label: '工况2：倒挡 (SW_REV 闭合)', ok: okOn, detail: okOn ? '倒车灯全亮 + 蜂鸣器正常鸣响' : '灯或蜂鸣器未正常得电' },
      ];
      const passed = cases.every((c) => c.ok);
      return { passed, summary: passed ? '双工况验收全部通过！' : '部分工况未达标，请检查蜂鸣器是否接在开关受控端', cases };
    },
  },

  // =========================================================================
  // WO-03 · Electude 经典压降排故工单：大灯搭铁虚接氧化！
  // =========================================================================
  {
    id: 'ch_03_voltage_drop',
    index: 3,
    workOrderNo: 'WO-03',
    title: '夜间大灯暗淡无力（搭铁压降暗病）',
    difficulty: '实训',
    category: '排故工单',
    symptom: '车主报修：夜间开启前照灯明显发暗发黄，实测电瓶满电 12.6V、灯泡灯丝完好，外观未见断线。',
    brief: '使用万用表或悬停电位检查全回路压降，定位异常高阻故障点并更换修复，让大灯恢复 12V 全功率明亮。',
    hints: [
      '排查方向：大灯发暗但电瓶电压正常，说明回路某处存在异常串联电阻分走了大量电压——用万用表逐段测「压降」排查供电侧还是搭铁侧。',
      '测点线索：将黑表笔一键搭铁 (GND)，用红表笔分别测灯泡正极与负极电位——你会发现本应 0V 的灯泡负极竟然高达 8V 以上！',
      '精确操作：灯泡回流到负极的黑色搭铁线内部氧化虚接（48Ω）。双击或右键剪断灯泡引脚 2 到电瓶负极的黑线，重新拉一根新黑线即可满功率全亮。',
    ],
    parRepairs: 2,
    circuit: {
      version: 1,
      name: '工单03：大灯搭铁虚接压降',
      breadboardEnabled: false,
      components: [
        { id: 'bat1', type: 'battery', label: 'BAT 12.6V', position: [-3.8, 0, 0.2], rotationY: 0, params: { voltage: 12.6, internalResistance: 0.12 } },
        { id: 'f1', type: 'fuse', label: 'F1 (15A)', position: [-1.8, 0, -1.3], rotationY: 0, params: { ratingA: 15, blown: false } },
        { id: 'sw1', type: 'switch', label: '大灯开关', position: [0.4, 0, -1.3], rotationY: 0, params: { closed: true } },
        { id: 'lamp1', type: 'bulb', label: '前照卤素大灯', position: [2.6, 0, 0.1], rotationY: Math.PI / 2, params: { resistance: 24, nominalVoltage: 12 } },
        { id: 'gnd1', type: 'ground', label: '车身搭铁 GND', position: [-3.8, 0, 1.9], rotationY: 0, params: {} },
      ],
      wires: [
        w('w_supply1', 'bat1', 'pos', 'f1', '1', '#ef4444'),
        w('w_supply2', 'f1', '2', 'sw1', '1', '#ef4444'),
        w('w_supply3', 'sw1', '2', 'lamp1', '1', '#f59e0b'),
        // HIDDEN ELECTUDE FAULT: Corroded ground return strap causing ~8.3V ground-side voltage drop!
        w('w_gnd_bad', 'lamp1', '2', 'bat1', 'neg', '#1e293b', { hiddenFault: 'high_resistance', faultResistanceOhm: 48 }),
        w('w_ref', 'bat1', 'neg', 'gnd1', 'gnd', '#1e293b'),
      ],
    },
    checkSolved: (_doc, snap) => {
      const bulb = snap.components.get('lamp1');
      const glow = bulb?.bulbGlow ?? 0;
      const vDrop = Math.abs(bulb?.voltageDrop ?? 0);
      const hasHazard = snap.diagnostics.some((d) => d.severity === 'fault');
      const solved = !hasHazard && glow > 0.88 && vDrop > 11.4;
      return {
        solved,
        progressText: solved
          ? `压降故障已根除！大灯端电压 ${vDrop.toFixed(2)}V · 满功率照明`
          : `当前大灯端电压仅 ${vDrop.toFixed(2)}V（目标 > 11.4V · 请测各段压降找暗病）`,
      };
    },
  },

  // =========================================================================
  // WO-04 · Electude 暗病排故工单：主供电保险丝内部微裂暗断！
  // =========================================================================
  {
    id: 'ch_04_hidden_fuse',
    index: 4,
    workOrderNo: 'WO-04',
    title: '主供电瘫痪（暗断保险丝排查）',
    difficulty: '实训',
    category: '排故工单',
    symptom: '车主报修：点火开关打开后，继电器能吸合，但主执行电机彻底不转，外观目测保险丝与线束都完好。',
    brief: '通过电压分段法查出供电主路中的隐蔽断点并修复（支持选中故障件点击「更换新件」），恢复主电机高速运转。',
    hints: [
      '排查方向：先看继电器 K1 是否已经吸合（控制回路正常），再沿「电瓶正极 → F1 → 继电器 30 → 87 → 电机」逐点测对地电压。',
      '测点线索：测保险丝 F1 左端（引脚 1）为 12.6V，右端（引脚 2）与继电器 30 脚却为 0.00V，说明保险丝内部存在微裂暗断。',
      '精确操作：点击选中「F1 (10A 主险)」，在下方快捷浮条点击「🔧 更换新件」，电机将立即全速恢复运转！',
    ],
    parRepairs: 1,
    circuit: buildWo04Circuit(),
    checkSolved: (_doc, snap) => {
      const rpm = snap.components.get('mot1')?.motorRpm ?? 0;
      const hasHazard = snap.diagnostics.some((d) => d.severity === 'fault');
      const solved = !hasHazard && rpm > 1400;
      return {
        solved,
        progressText: solved
          ? `主供电恢复正常！当前电机转速 ${Math.round(rpm)} RPM`
          : `当前电机转速 ${Math.round(rpm)} RPM（继电器已吸合但主路无电，请分段测压排查）`,
      };
    },
  },

  // =========================================================================
  // WO-05 · 双暗病联合排查：暗断导线 + 内部开路二极管！
  // =========================================================================
  {
    id: 'ch_05_double_fault',
    index: 5,
    workOrderNo: 'WO-05',
    title: '尾灯彻底熄灭：双暗病联合排查',
    difficulty: '排故',
    category: '排故工单',
    symptom: '车主报修：开启小灯开关后右后尾灯完全不亮。前任维修工称只拆装过线束，但系统内可能不止一处隐患。',
    brief: '运用万用表逐段排查整个尾灯供电回路，找出并修复隐藏在回路中的全部故障，使卤素尾灯恢复正常明亮。',
    hints: [
      '排查方向：打开开关后从电瓶正极一路往下测对地电压：开关进/出 → 二极管阳极/阴极 → 尾灯两端，遇到电压突然跌到 0V 的那一段就是断点！',
      '测点线索：本回路隐藏了 2 处暗断——开关引脚 2 到二极管阳极的导线内部断芯，且修好线后防反接二极管 D1 内部同样开路（两端压差 12.6V 却无电流）。',
      '精确操作：① 双击/右键剪断 SW1 引脚 2 到 D1 阳极的橙线并重新连线；② 点击选中 D1 并点「🔧 更换新件」即可彻底点亮尾灯。',
    ],
    parRepairs: 3,
    circuit: {
      version: 1,
      name: '工单05：尾灯双暗病排查',
      breadboardEnabled: false,
      components: [
        { id: 'bat1', type: 'battery', label: 'BAT 12.6V', position: [-3.9, 0, 0.2], rotationY: 0, params: { voltage: 12.6, internalResistance: 0.15 } },
        { id: 'sw1', type: 'switch', label: '尾灯开关', position: [-1.8, 0, -1.2], rotationY: 0, params: { closed: true } },
        { id: 'd1', type: 'diode', label: 'D1 防反接', position: [0.4, 0, -1.2], rotationY: 0, params: { vf: 0.7 }, hiddenFault: 'open' },
        { id: 'lamp1', type: 'bulb', label: '右后尾灯', position: [2.8, 0, 0.0], rotationY: Math.PI / 2, params: { resistance: 24, nominalVoltage: 12 } },
        { id: 'gnd1', type: 'ground', label: 'GND', position: [-3.9, 0, 1.9], rotationY: 0, params: {} },
      ],
      wires: [
        w('w1', 'bat1', 'pos', 'sw1', '1', '#ef4444'),
        w('w2', 'sw1', '2', 'd1', 'a', '#f59e0b', { hiddenFault: 'open' }),
        w('w3', 'd1', 'k', 'lamp1', '1', '#f59e0b'),
        w('w4', 'lamp1', '2', 'bat1', 'neg', '#1e293b'),
        w('w5', 'bat1', 'neg', 'gnd1', 'gnd', '#1e293b'),
      ],
    },
    checkSolved: (_doc, snap) => {
      const bulb = snap.components.get('lamp1');
      const glow = bulb?.bulbGlow ?? 0;
      const vDrop = Math.abs(bulb?.voltageDrop ?? 0);
      const hasHazard = snap.diagnostics.some((d) => d.severity === 'fault');
      const solved = !hasHazard && glow > 0.72 && vDrop > 10.6;
      return {
        solved,
        progressText: solved
          ? `双暗病全部清除！尾灯电压 ${vDrop.toFixed(2)}V · 正常点亮`
          : `尾灯当前电压 ${vDrop.toFixed(2)}V（需 > 10.6V · 注意排除全部断点）`,
      };
    },
  },

  // =========================================================================
  // WO-06 · 自主电路设计：精准搭建 4.0V ECU 传感器基准分压源
  // =========================================================================
  {
    id: 'ch_06_ecu_divider',
    index: 6,
    workOrderNo: 'WO-06',
    title: '自主搭出 4.0V ECU 基准分压源',
    difficulty: '实训',
    category: '动手搭线',
    symptom: 'ECU 台架标定急需一路 4.00V 基准参考电压接入 ADC 采样口，手头只有 12V 蓄电池与电阻。',
    brief: '自行接线并配置上/下分压电阻 R1、R2，使「ECU_ADC」1 脚对地电压稳定落在 3.82–4.18 V，且整机静态功耗严格 < 0.15 W。',
    hints: [
      '设计思路：利用串联分压公式 Vout = 12V × R2 / (R1 + R2) = 4.0V，可得上电阻与下电阻比值需满足 R1 : R2 = 2 : 1。',
      '功耗约束：静态功耗 P = 12² / (R1 + R2) < 0.15W，意味着总阻值 R1 + R2 必须大于 960Ω（建议 kΩ 级，如 R1=2000Ω、R2=1000Ω 或 R1=4700Ω、R2=2350Ω）。',
      '精确操作：连线 +12V → R1 → 中点 → R2 → GND，再把中点连到 ECU_ADC 引脚 1；选中 R1 设为 2000Ω、R2 设为 1000Ω 即可精准得到 4.00V！',
    ],
    parRepairs: 5,
    circuit: {
      version: 1,
      name: '工单06：4.0V ECU分压设计',
      breadboardEnabled: false,
      components: [
        { id: 'v1', type: 'dc_source', label: 'V1 (12V)', position: [-3.8, 0, 0.0], rotationY: 0, params: { voltage: 12 } },
        { id: 'r1', type: 'resistor', label: 'R1 (上分压)', position: [-0.8, 0, -1.1], rotationY: 0, params: { resistance: 1000, powerRating: 0.25 } },
        { id: 'r2', type: 'resistor', label: 'R2 (下分压)', position: [-0.8, 0, 1.0], rotationY: 0, params: { resistance: 1000, powerRating: 0.25 } },
        { id: 'ecu_adc', type: 'resistor', label: 'ECU_ADC采样', position: [2.6, 0, 0.2], rotationY: Math.PI / 2, params: { resistance: 100000, powerRating: 0.25 } },
        { id: 'gnd1', type: 'ground', label: 'GND', position: [-3.8, 0, 1.8], rotationY: 0, params: {} },
      ],
      wires: [
        w('w_g1', 'v1', 'neg', 'gnd1', 'gnd', '#1e293b'),
        w('w_g2', 'ecu_adc', '2', 'gnd1', 'gnd', '#1e293b'),
      ],
    },
    checkSolved: (_doc, snap) => {
      const adc = snap.components.get('ecu_adc');
      const vOut = adc?.pinVoltages['1'] ?? 0;
      const src = snap.components.get('v1');
      const pTot = src?.power ?? 0;
      const hasHazard = snap.diagnostics.some((d) => d.severity === 'fault' || d.severity === 'overlimit');
      const vOk = vOut >= 3.82 && vOut <= 4.18;
      const pOk = pTot > 0.0001 && pTot < 0.15;
      const solved = !hasHazard && vOk && pOk;
      return {
        solved,
        progressText: solved
          ? `分压标定合格！Vout=${vOut.toFixed(2)}V · 功耗 ${(pTot * 1000).toFixed(1)} mW`
          : `ECU_ADC=${vOut.toFixed(2)}V（目标 3.82–4.18V）· 功耗 ${(pTot * 1000).toFixed(1)} mW（需 < 150 mW）`,
      };
    },
  },

  // =========================================================================
  // WO-07 · 经典汽车排故：继电器咔哒响，风扇却转不动（触点烧蚀氧化！）
  // =========================================================================
  {
    id: 'ch_07_oxidized_relay',
    index: 7,
    workOrderNo: 'WO-07',
    title: '继电器吸合却风扇无力（触点烧蚀）',
    difficulty: '排故',
    category: '排故工单',
    symptom: '打开风扇开关后能清晰看到并听到继电器 K1 正常吸合，但散热风扇转速极慢无风力！',
    brief: '禁止盲目乱换件！请先用万用表测量继电器 30 与 87 触点之间的压降确认故障元凶，再精准更换坏件恢复风扇全速。',
    hints: [
      '排查方向：继电器能吸合说明 85–86 控制线圈完全正常；问题出在大电流功率侧（电瓶 → F1 → 30 → 87 → 风扇 → GND）。',
      '测点线索：用万用表直接跨测继电器 30 脚与 87 脚（或分别悬停看对地电压）——30 脚 12.6V，吸合状态下 87 脚竟仅剩约 2V，主触点压降高达 ~10V！',
      '精确操作：触点严重氧化烧蚀（58Ω 接触电阻）。点击选中「K1 (风扇继电器)」后在下方快捷栏点「🔧 更换新件」即可恢复 1800+ RPM！',
    ],
    parRepairs: 1,
    circuit: buildWo07Circuit(),
    checkSolved: (_doc, snap) => {
      const rpm = snap.components.get('mot1')?.motorRpm ?? 0;
      const k1 = snap.components.get('k1');
      const vDrop3087 = Math.abs((k1?.pinVoltages['30'] ?? 0) - (k1?.pinVoltages['87'] ?? 0));
      const solved = rpm > 1400 && vDrop3087 < 0.5;
      return {
        solved,
        progressText: solved
          ? `触点烧蚀已排除！风扇全速 ${Math.round(rpm)} RPM · 触点压降 ${vDrop3087.toFixed(2)}V`
          : `风扇仅 ${Math.round(rpm)} RPM（继电器已吸合 · 建议测 30 与 87 触点压降）`,
      };
    },
  },

  // =========================================================================
  // WO-08 · 动手从零搭线 + 双工况自动验收：NPN 低边开关驱动
  // =========================================================================
  {
    id: 'ch_08_npn_build',
    index: 8,
    workOrderNo: 'WO-08',
    title: '自主搭建 NPN 低边开关驱动电路',
    difficulty: '排故',
    category: '动手搭线',
    symptom: '实训任务：按照汽车 ECU 低边驱动架构，利用小电流基极信号控制 NPN 三极管驱动高边 12V LED 负载。',
    brief: '将工作台已有器件正确接线：SW1 经 Rb 控 Q1 基极，负载 Rc + LED1 接 Q1 集电极，Q1 发射极接地，完成后点「提交验收」。',
    hints: [
      '设计思路：NPN 低边开关分两路——控制路：+12V → SW1 → Rb(10kΩ) → Q1 基极 B；功率路：+12V → Rc(470Ω) → LED 阳极 A → 阴极 K → Q1 集电极 C，发射极 E 接 GND。',
      '关键检查：务必把 Rb 串在基极 B 回路里（不要直接短接 12V 到 B），且 LED 必须串在集电极 C 侧由三极管控制通断。',
      '精确操作：依次连线 V1+→SW1.1、SW1.2→Rb.1、Rb.2→Q1.B；V1+→Rc.1、Rc.2→LED.A、LED.K→Q1.C；Q1.E→GND，然后点击「提交多工况验收」。',
    ],
    parRepairs: 7,
    requiresVerifyClick: true,
    circuit: {
      version: 1,
      name: '工单08：NPN低边开关自主搭建',
      breadboardEnabled: false,
      components: [
        { id: 'v1', type: 'dc_source', label: 'V1 (12V)', position: [-3.8, 0, 0.2], rotationY: 0, params: { voltage: 12 } },
        { id: 'sw1', type: 'switch', label: 'SW1 (ECU指令)', position: [-1.8, 0, 1.0], rotationY: 0, params: { closed: true } },
        { id: 'rb', type: 'resistor', label: 'Rb (10kΩ)', position: [-0.2, 0, 1.0], rotationY: 0, params: { resistance: 10000, powerRating: 0.25 } },
        { id: 'q1', type: 'npn', label: 'Q1 (NPN)', position: [1.8, 0, 0.4], rotationY: 0, params: { beta: 120 } },
        { id: 'rc', type: 'resistor', label: 'Rc (470Ω)', position: [-0.2, 0, -1.2], rotationY: 0, params: { resistance: 470, powerRating: 0.5 } },
        { id: 'led1', type: 'led', label: '负载警示灯', position: [2.0, 0, -1.2], rotationY: 0, params: { color: 'green', maxCurrentMa: 30 } },
        { id: 'gnd1', type: 'ground', label: 'GND', position: [-3.8, 0, 1.8], rotationY: 0, params: {} },
      ],
      wires: [w('w_ref', 'v1', 'neg', 'gnd1', 'gnd', '#1e293b')],
    },
    checkSolved: (_doc, snap) => {
      const iLed = (snap.components.get('led1')?.current ?? 0) * 1000;
      const q1 = snap.components.get('q1');
      const vce = (q1?.pinVoltages.c ?? 0) - (q1?.pinVoltages.e ?? 0);
      return {
        solved: false,
        progressText: `实时状态 · LED=${iLed.toFixed(1)}mA · Vce=${vce.toFixed(2)}V（搭好后点「提交验收」）`,
      };
    },
    runVerification: (doc, psu, sigGen) => {
      const dOn = cloneDoc(doc);
      const swOn = dOn.components.find((c) => c.id === 'sw1');
      if (swOn) swOn.params.closed = true;
      const sOn = settleCircuit(dOn, psu, sigGen, 10);
      const iOn = (sOn.components.get('led1')?.current ?? 0) * 1000;
      const qOn = sOn.components.get('q1');
      const vceOn = (qOn?.pinVoltages.c ?? 99) - (qOn?.pinVoltages.e ?? 0);
      const noFaultOn = !sOn.diagnostics.some((d) => d.severity === 'fault' || d.severity === 'overlimit');
      const okOn = noFaultOn && iOn >= 12 && iOn <= 28 && vceOn < 0.8;

      const dOff = cloneDoc(doc);
      const swOff = dOff.components.find((c) => c.id === 'sw1');
      if (swOff) swOff.params.closed = false;
      const sOff = settleCircuit(dOff, psu, sigGen, 10);
      const iOff = (sOff.components.get('led1')?.current ?? 0) * 1000;
      const okOff = iOff < 0.5;

      const cases: VerificationCase[] = [
        { label: '工况1：SW1 闭合 (低边导通)', ok: okOn, detail: okOn ? `LED=${iOn.toFixed(1)}mA · Q1饱和 Vce=${vceOn.toFixed(2)}V` : `LED=${iOn.toFixed(1)}mA · Vce=${vceOn.toFixed(2)}V（需12–28mA且Q1饱和）` },
        { label: '工况2：SW1 断开 (彻底截止)', ok: okOff, detail: okOff ? `LED=${iOff.toFixed(2)}mA 彻底关断` : `SW1断开时LED仍有 ${iOff.toFixed(1)}mA（请勿绕过三极管直连）` },
      ];
      const passed = cases.every((c) => c.ok);
      return { passed, summary: passed ? 'NPN 低边开关双工况验收通过！' : '电路尚未满足低边开关全部工况，请检查接线', cases };
    },
  },

  // =========================================================================
  // WO-09 · P0118 水温开锅报警失灵（双暗病 + 25℃/95℃ 自动温控验收！）
  // =========================================================================
  {
    id: 'ch_09_ect_p0118',
    index: 9,
    workOrderNo: 'WO-09',
    title: '开锅报警失灵：P0118 水温电路排故',
    difficulty: '排故',
    category: '排故工单',
    symptom: '实车故障码 P0118：冷却液已沸腾至 100℃，ECU 采样电压却始终卡死 5.00V，且高温报警灯死活不亮！',
    brief: '分段排查 NTC 分压采样前端与比较器报警输出级，修复所有隐藏故障并点「提交验收」（将自动测试 25℃ 与 95℃ 双温工况）。',
    hints: [
      '排查方向：先查前端——水温 100℃ 时 NTC 阻值极小，正常采样电压应 < 0.5V；现在卡在 5.00V 说明 NTC 接地回路断了！修好前端后再查比较器输出与报警 LED 支路。',
      '测点线索：① NTC 传感器 2 脚到 GND 的黑线 w3 内部暗断导致 P0118 高电位；② 比较器翻高后输出约 4.6V，但限流电阻 R2 (220Ω) 内部开路导致 LED 无电流。',
      '精确操作：① 剪断 NTC 2脚到 GND 的黑线 w3 并重连；② 选中「R2 (220Ω)」点击「🔧 更换新件」，再点击「提交多工况验收」。',
    ],
    parRepairs: 3,
    requiresVerifyClick: true,
    circuit: buildWo09Circuit(),
    checkSolved: (_doc, snap) => {
      const vNtc = snap.components.get('ntc1')?.pinVoltages['1'] ?? 0;
      const iLed = (snap.components.get('led1')?.current ?? 0) * 1000;
      return {
        solved: false,
        progressText: `当前 NTC 采样=${vNtc.toFixed(2)}V · 报警灯=${iLed.toFixed(1)}mA（修完后点「提交验收」）`,
      };
    },
    runVerification: (doc, psu, sigGen) => {
      const dCold = cloneDoc(doc);
      const ntcC = dCold.components.find((c) => c.id === 'ntc1');
      if (ntcC) ntcC.params.temperatureC = 25;
      const sCold = settleCircuit(dCold, psu, sigGen, 12);
      const vCold = sCold.components.get('ntc1')?.pinVoltages['1'] ?? 0;
      const iCold = (sCold.components.get('led1')?.current ?? 0) * 1000;
      const okCold = vCold >= 2.0 && vCold <= 3.0 && iCold < 1.0;

      const dHot = cloneDoc(doc);
      const ntcH = dHot.components.find((c) => c.id === 'ntc1');
      if (ntcH) ntcH.params.temperatureC = 95;
      const sHot = settleCircuit(dHot, psu, sigGen, 12);
      const vHot = sHot.components.get('ntc1')?.pinVoltages['1'] ?? 0;
      const iHot = (sHot.components.get('led1')?.current ?? 0) * 1000;
      const okHot = vHot < 1.0 && iHot >= 8.0 && iHot <= 30.0;

      const cases: VerificationCase[] = [
        { label: '工况1：25℃ 常温运行', ok: okCold, detail: okCold ? `采样 ${vCold.toFixed(2)}V · 报警灯正常熄灭` : `采样=${vCold.toFixed(2)}V / 灯=${iCold.toFixed(1)}mA（常温应≈2.5V且灭灯）` },
        { label: '工况2：95℃ 发动机开锅', ok: okHot, detail: okHot ? `采样 ${vHot.toFixed(2)}V · 报警灯可靠点亮 (${iHot.toFixed(1)}mA)` : `采样=${vHot.toFixed(2)}V / 灯=${iHot.toFixed(1)}mA（高温应<1.0V且亮灯）` },
      ];
      const passed = cases.every((c) => c.ok);
      return { passed, summary: passed ? 'P0118 故障彻底修复，双温验收通过！' : '温控报警双工况未通过，请继续核查前端与输出级', cases };
    },
  },

  // =========================================================================
  // WO-10 · NE555 汽车双闪闪烁器修复（1.2秒动态暂态波形验收！）
  // =========================================================================
  {
    id: 'ch_10_hazard_555',
    index: 10,
    workOrderNo: 'WO-10',
    title: '危险报警双闪器不闪烁排故',
    difficulty: '排故',
    category: '排故工单',
    symptom: '按下汽车危险报警双闪按键后，黄色警示灯常亮卡死（完全不闪烁），示波器观测不到周期充放电锯齿波。',
    brief: '使用万用表/示波器诊断 NE555 定时充放电回路中的两处隐蔽断开点并修复，完成后点「提交验收」进行 1.2s 动态波形测试。',
    hints: [
      '排查方向：NE555 要自激振荡，电容 C1 必须经 R1+R2 充电、经 R2 放电，且 Pin 6(THRS) 与 Pin 2(TRIG) 必须连在一起检测 1/3–2/3 Vcc 翻转门限。',
      '测点线索：用示波器看 C1 电压静止不动——发现定时电阻 R2 (22kΩ) 内部开路导致电容无法充放电，且 Pin 6(THRS) 到 Pin 2(TRIG) 的跨接线 w7 暗断。',
      '精确操作：① 选中「R2 (22kΩ)」点击「🔧 更换新件」；② 剪断 NE555 的 THRS–TRIG 蓝色短接线 w7 并重新短接两脚，再点「提交多工况验收」。',
    ],
    parRepairs: 3,
    requiresVerifyClick: true,
    circuit: buildWo10Circuit(),
    checkSolved: (_doc, snap) => {
      const vc = snap.components.get('c1')?.capVoltage ?? 0;
      const outHi = snap.components.get('u555')?.ne555OutHigh;
      return {
        solved: false,
        progressText: `定时电容 Vc=${vc.toFixed(2)}V · OUT=${outHi ? 'HIGH' : 'LOW'}（恢复规律闪烁后点「提交验收」）`,
      };
    },
    runVerification: (doc, psu, sigGen) => {
      const d = cloneDoc(doc);
      const s = new CircuitSolver();
      let flips = 0;
      let prevHi: boolean | null = null;
      let maxLedMa = 0;
      let minLedMa = 999;
      for (let i = 0; i < 120; i++) {
        const snap = s.step(d, 0.01, psu, sigGen);
        const hi = Boolean(snap.components.get('u555')?.ne555OutHigh);
        if (prevHi !== null && hi !== prevHi) flips++;
        prevHi = hi;
        const ma = (snap.components.get('led1')?.current ?? 0) * 1000;
        if (ma > maxLedMa) maxLedMa = ma;
        if (ma < minLedMa) minLedMa = ma;
      }
      const okOsc = flips >= 3;
      const okBlink = maxLedMa > 10 && minLedMa < 1.0;
      const cases: VerificationCase[] = [
        { label: '动态测试1：NE555 自激振荡翻转', ok: okOsc, detail: okOsc ? `1.2s 内稳定翻转 ${flips} 次` : `仅翻转 ${flips} 次（电容未能往复充放电振荡）` },
        { label: '动态测试2：双闪警示灯亮灭驱动', ok: okBlink, detail: okBlink ? `峰值 ${maxLedMa.toFixed(1)}mA ↔ 谷值 ${minLedMa.toFixed(1)}mA` : `当前范围 ${minLedMa.toFixed(1)}–${maxLedMa.toFixed(1)}mA（未形成明暗闪烁）` },
      ];
      const passed = cases.every((c) => c.ok);
      return { passed, summary: passed ? '双闪闪烁器动态波形验收通过！' : '尚未形成稳定周期闪烁，请检查 R2 与 THRS/TRIG 回路', cases };
    },
  },

  // =========================================================================
  // WO-11 · 汽修大师工单：电动车窗双继电器 H 桥双重暗病 + 三工况互锁验收！
  // =========================================================================
  {
    id: 'ch_11_window_hbridge',
    index: 11,
    workOrderNo: 'WO-11',
    title: '电动车窗 H 桥大修（双暗病+三工况）',
    difficulty: '大师',
    category: '排故工单',
    symptom: '车主报修：主驾车窗只能非常缓慢无力地上升，按下下降开关毫无动静！要求全面修复并通过互锁安全测试。',
    brief: '结合压降法与线圈检测法排查双继电器 H 桥两处隐藏故障，修复后点「提交验收」执行上升/下降/防短路制动三工况全检。',
    hints: [
      '排查方向：拆解成两个现象分别查——① 按下降键 SW_DN 时测 K2 的 85–86 脚电压是否正常（有 12V 却不吸合 = 线圈暗断）；② 上升无力则测总搭铁线压降！',
      '测点线索：① 右桥臂继电器 K2 线圈内部暗断（coil_open）；② 电瓶负极到 GND 的总搭铁线 w13 存在 22Ω 严重氧化虚接，导致带载时总母线电压暴跌！',
      '精确操作：① 选中「K2 (右桥臂)」点「🔧 更换新件」；② 剪断 BAT 负极到 GND 的黑线 w13 并重新接一根新搭铁线；③ 点击「提交多工况验收」。',
    ],
    parRepairs: 3,
    requiresVerifyClick: true,
    circuit: buildWo11Circuit(),
    checkSolved: (_doc, snap) => {
      const rpm = snap.components.get('mot1')?.motorRpm ?? 0;
      const vBat = snap.components.get('bat1')?.pinVoltages.neg ?? 0;
      return {
        solved: false,
        progressText: `电机 ${Math.round(rpm)} RPM · 负极对地电位 ${vBat.toFixed(2)}V（修复后点「提交验收」）`,
      };
    },
    runVerification: (doc, psu, sigGen) => {
      const runCase = (up: boolean, dn: boolean) => {
        const d = cloneDoc(doc);
        const su = d.components.find((c) => c.id === 'sw_up');
        const sd = d.components.find((c) => c.id === 'sw_dn');
        if (su) su.params.closed = up;
        if (sd) sd.params.closed = dn;
        return settleCircuit(d, psu, sigGen, 40, 0.015);
      };
      const sUp = runCase(true, false);
      const rUp = sUp.components.get('mot1')?.motorRpm ?? 0;
      const okUp = rUp > 1300;

      const sDn = runCase(false, true);
      const rDn = sDn.components.get('mot1')?.motorRpm ?? 0;
      const okDn = rDn < -1300;

      const sBoth = runCase(true, true);
      const rBoth = Math.abs(sBoth.components.get('mot1')?.motorRpm ?? 0);
      const noShort = !sBoth.diagnostics.some((d) => d.severity === 'fault');
      const okBoth = noShort && rBoth < 60;

      const cases: VerificationCase[] = [
        { label: '工况1：仅按上升 (SW_UP)', ok: okUp, detail: okUp ? `高速正转 +${Math.round(rUp)} RPM` : `仅 ${Math.round(rUp)} RPM（需 > +1300 RPM，查搭铁压降）` },
        { label: '工况2：仅按下降 (SW_DN)', ok: okDn, detail: okDn ? `高速反转 ${Math.round(rDn)} RPM` : `仅 ${Math.round(rDn)} RPM（需 < -1300 RPM，查右桥臂 K2）` },
        { label: '工况3：双键同按防误触互锁', ok: okBoth, detail: okBoth ? '安全能耗制动 0 RPM · 无短路' : `制动异常或触发短路（${Math.round(rBoth)} RPM）` },
      ];
      const passed = cases.every((c) => c.ok);
      return { passed, summary: passed ? 'H 桥三工况互锁验收全部通过！' : '部分工况未通过，请继续排查双重暗病', cases };
    },
  },

  // =========================================================================
  // WO-12 · 汽修大师综合大考：三暗病全车配电系统！
  // =========================================================================
  {
    id: 'ch_12_master_exam',
    index: 12,
    workOrderNo: 'WO-12',
    title: '大师综合大考：三暗病车载配电总成',
    difficulty: '大师',
    category: '综合挑战',
    symptom: '终极综合工单：车载「主保险丝 → 继电器 → 前大灯 + 冷却风扇 + 仪表指示灯」配电总成全车失灵，内藏 3 处不同类型真实故障！',
    brief: '零剧透综合排故：运用压降法、电压分段法与欧姆定律逐一排查全部 3 处隐患，点击「提交验收」通过断电/全载双工况终极考核。',
    hints: [
      '排查方向：先查控制回路（为什么继电器 K1 不吸合？）→ 继电器吸合后再查主电源干线电压为何骤降（保险丝压降！）→ 最后观察仪表指示灯是否过流冒烟！',
      '测点线索：3 处故障分别是：① 主开关到 K1.85 的蓝色控制线 w_ctrl 暗断；② 主保险丝 F1 (20A) 内部氧化高阻（32Ω）；③ 仪表指示灯限流电阻 R_ind 仅 18Ω 导致过流！',
      '精确操作：① 剪断重连 SW_MAIN.2 → K1.85 控制线；② 选中 F1 点击「🔧 更换新件」；③ 选中 R_ind 改阻值为 510Ω；④ 点击「提交多工况验收」。',
    ],
    parRepairs: 4,
    requiresVerifyClick: true,
    circuit: {
      version: 1,
      name: '工单12：大师三暗病综合大考',
      breadboardEnabled: false,
      components: [
        { id: 'bat1', type: 'battery', label: 'BAT 12.6V', position: [-4.3, 0, 0.2], rotationY: 0, params: { voltage: 12.6, internalResistance: 0.12 } },
        { id: 'f1', type: 'fuse', label: 'F1 (20A 主险)', position: [-2.4, 0, -1.5], rotationY: 0, params: { ratingA: 20, blown: false }, hiddenFault: 'high_resistance', faultResistanceOhm: 32 },
        { id: 'sw_main', type: 'switch', label: '主控点火开关', position: [-2.4, 0, 1.4], rotationY: 0, params: { closed: true } },
        { id: 'k1', type: 'relay', label: 'K1 主配电继电器', position: [-0.2, 0, 0.0], rotationY: 0, params: { coilVoltage: 12, coilResistance: 120 } },
        { id: 'lamp1', type: 'bulb', label: '前主大灯', position: [2.6, 0, -1.5], rotationY: 0, params: { resistance: 24, nominalVoltage: 12 } },
        { id: 'mot1', type: 'dc_motor', label: '主散热风扇', position: [2.8, 0, 0.2], rotationY: 0, params: { armatureResistance: 12, nominalVoltage: 12 } },
        { id: 'r_ind', type: 'resistor', label: 'R_ind 指示限流', position: [1.6, 0, 1.7], rotationY: 0, params: { resistance: 18, powerRating: 0.5 } },
        { id: 'led1', type: 'led', label: '运行指示灯', position: [3.5, 0, 1.7], rotationY: 0, params: { color: 'green', maxCurrentMa: 30 } },
        { id: 'gnd1', type: 'ground', label: 'GND', position: [-4.3, 0, 2.0], rotationY: 0, params: {} },
      ],
      wires: [
        w('w1', 'bat1', 'pos', 'f1', '1', '#ef4444'),
        w('w2', 'f1', '2', 'k1', '30', '#ef4444'),
        w('w3', 'bat1', 'pos', 'sw_main', '1', '#ef4444'),
        w('w_ctrl', 'sw_main', '2', 'k1', '85', '#38bdf8', { hiddenFault: 'open' }),
        w('w5', 'k1', '86', 'gnd1', 'gnd', '#1e293b'),
        w('w6', 'k1', '87', 'lamp1', '1', '#f59e0b'),
        w('w7', 'k1', '87', 'mot1', 'pos', '#f97316'),
        w('w8', 'k1', '87', 'r_ind', '1', '#22c55e'),
        w('w9', 'r_ind', '2', 'led1', 'a', '#22c55e'),
        w('w10', 'lamp1', '2', 'gnd1', 'gnd', '#1e293b'),
        w('w11', 'mot1', 'neg', 'gnd1', 'gnd', '#1e293b'),
        w('w12', 'led1', 'k', 'gnd1', 'gnd', '#1e293b'),
        w('w13', 'bat1', 'neg', 'gnd1', 'gnd', '#1e293b'),
      ],
    },
    checkSolved: (_doc, snap) => {
      const k1On = Boolean(snap.components.get('k1')?.relayEnergized);
      const rpm = snap.components.get('mot1')?.motorRpm ?? 0;
      const glow = snap.components.get('lamp1')?.bulbGlow ?? 0;
      const iLed = (snap.components.get('led1')?.current ?? 0) * 1000;
      return {
        solved: false,
        progressText: `继电器:${k1On ? '吸合' : '未吸合'} · 风扇:${Math.round(rpm)}RPM · 大灯:${Math.round(glow * 100)}% · 指示灯:${iLed.toFixed(1)}mA`,
      };
    },
    runVerification: (doc, psu, sigGen) => {
      const dOff = cloneDoc(doc);
      const swOff = dOff.components.find((c) => c.id === 'sw_main');
      if (swOff) swOff.params.closed = false;
      const sOff = settleCircuit(dOff, psu, sigGen, 15, 0.015);
      const okOff =
        (sOff.components.get('lamp1')?.bulbGlow ?? 0) < 0.05 &&
        Math.abs(sOff.components.get('mot1')?.motorRpm ?? 0) < 40 &&
        (sOff.components.get('led1')?.current ?? 0) * 1000 < 0.5;

      const dOn = cloneDoc(doc);
      const swOn = dOn.components.find((c) => c.id === 'sw_main');
      if (swOn) swOn.params.closed = true;
      const sOn = settleCircuit(dOn, psu, sigGen, 40, 0.015);
      const glow = sOn.components.get('lamp1')?.bulbGlow ?? 0;
      const rpm = sOn.components.get('mot1')?.motorRpm ?? 0;
      const iLed = (sOn.components.get('led1')?.current ?? 0) * 1000;
      const noHazard = !sOn.diagnostics.some((d) => d.severity === 'fault' || d.severity === 'overlimit');
      const okPower = glow > 0.78 && rpm > 1300;
      const okInd = noHazard && iLed >= 10 && iLed <= 26;

      const cases: VerificationCase[] = [
        { label: '工况1：主控断开 (全车休眠)', ok: okOff, detail: okOff ? '大灯灭 + 风扇停 + 指示灯灭' : '存在绕过主继电器常通电负载' },
        { label: '工况2：主控闭合 (主功率带载)', ok: okPower, detail: okPower ? `大灯 ${Math.round(glow * 100)}% · 风扇 ${Math.round(rpm)} RPM` : `大灯 ${Math.round(glow * 100)}% · 风扇 ${Math.round(rpm)} RPM（检查主险压降或控制线）` },
        { label: '工况3：指示灯安全合规 (无过流)', ok: okInd, detail: okInd ? `指示灯 ${iLed.toFixed(1)} mA · 0 故障` : `指示灯 ${iLed.toFixed(1)} mA 或存在过载冒烟（目标 10–26mA）` },
      ];
      const passed = cases.every((c) => c.ok);
      return { passed, summary: passed ? '🏆 大师综合大考圆满通过！' : '仍有隐藏故障未彻底排除，请继续检测各支路', cases };
    },
  },
];
