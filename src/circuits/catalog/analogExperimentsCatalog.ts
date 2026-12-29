import type { ExperimentSpec, WireEndpoint, WireSegment } from '../types';

const pin = (componentId: string, pinId: string): WireEndpoint => ({
  kind: 'pin',
  componentId,
  pinId,
});

const w = (
  id: string,
  c1: string,
  p1: string,
  c2: string,
  p2: string,
  color: string
): WireSegment => ({
  id,
  from: pin(c1, p1),
  to: pin(c2, p2),
  color,
});

/**
 * 14 New Analog & Digital Electronics Experiments (Exps 15–28) for Chinese Vocational
 * Automotive Electronics Curriculum (模拟电子技术与数字电子技术核心实训).
 * Every circuit is solved in real time by the MNA + Newton-Raphson + Backward-Euler engine.
 */
export const ANALOG_EXPERIMENTS_CATALOG: ExperimentSpec[] = [
  // =========================================================================
  // 15. 反相比例运算放大器
  // =========================================================================
  {
    id: 'exp_15_inv_opamp',
    index: 15,
    title: '反相比例运算放大器实验',
    enTitle: 'Inverting Operational Amplifier Lab',
    category: '模拟电子技术',
    difficulty: '进阶',
    purpose: '掌握双电源供电（±12V）反相比例放大器电路结构，验证深度负反馈“虚地”概念及闭环增益 Av = −Rf / R1。',
    requiredParts: ['±12V 双直流电源 ×2', '信号发生器 ×1', 'LM358 运放 ×1', '10kΩ 电阻 R1 ×1', '20kΩ 反馈电阻 Rf ×1', '10kΩ 负载电阻 RL ×1'],
    schematicAscii: `
  [GEN ±2V] ──▶ [R1 10kΩ] ──┬──▶ IN−(2) ┌────────┐
                            │           │ LM358  │──▶ OUT(1) ──┬──▶ CH2 (Av = −2×)
                            │   ┌▶ IN+(3)└────────┘ (供电±12V)  │
                            │   └▶ [GND]                        │
                            └────────── [Rf 20kΩ] ──────────────┘`,
    steps: [
      '用两台 12V 直流电源串联构成 ±12V 双电源（中间公共点接 GND），分别接 LM358 的 VCC(+12V) 与 GND(−12V)。',
      '将运放同相输入端 IN+ 直接接地（0.00V）；信号源经输入电阻 R1(10kΩ) 接入反相端 IN−。',
      '反馈电阻 Rf(20kΩ) 跨接在输出端 OUT 与反相端 IN− 之间，输出接负载 RL(10kΩ) 到地。',
      '示波器 CH1 观测输入正弦波，CH2 观测反相放大 2 倍输出波形，万用表实测 IN− “虚地”电位！',
    ],
    principle: '因为同相端接地（V+ = 0）且存在深度负反馈，在线性区“虚短”使 V− ≈ 0V（虚地），“虚断”使流过 R1 的电流全部流向 Rf：Vin/R1 = −Vout/Rf，故闭环增益 Av = Vout/Vin = −Rf/R1 = −2.00（相位反相 180°）！',
    operationGuide: '观察示波器 CH1（±2V）与 CH2（±4V 反相 180°）波形；尝试将 Rf 改为 47kΩ（Av=−4.7）观察放大倍数增大，或将 Rf 改为 100kΩ 观察超出 ±10.8V 电源轨时的饱和削顶现象！',
    expectedResult: 'CH2 峰峰值严格为 CH1 的 2.00 倍且与 CH1 完全反相（相位差 180°）；反相输入端 IN− 对地电位始终约 0.000V（虚地）。',
    questions: [
      '为什么反相比例放大电路若用单电源 (+12V/0V) 供电，输入正弦波的正半周输出会全部消失？',
      '什么是“虚地”？它和真正用导线把 IN− 接到地有什么本质区别？',
    ],
    circuit: {
      version: 1,
      name: '15 反相比例运算放大器',
      breadboardEnabled: false,
      components: [
        { id: 'vp', type: 'dc_source', label: 'V+ (+12V)', position: [-4.4, 0, -1.6], rotationY: 0, params: { voltage: 12 } },
        { id: 'vn', type: 'dc_source', label: 'V− (−12V)', position: [-4.4, 0, 1.5], rotationY: 0, params: { voltage: 12 } },
        { id: 'gen1', type: 'sig_gen', label: 'VIN (GEN)', position: [-2.4, 0, 0.2], rotationY: 0, params: {} },
        { id: 'r1', type: 'resistor', label: 'R1 (10kΩ)', position: [-0.6, 0, 0.8], rotationY: 0, params: { resistance: 10000, powerRating: 0.25 } },
        { id: 'u1', type: 'lm358', label: 'U1 (LM358)', position: [1.2, 0, 0.0], rotationY: 0, params: { gainOpenLoop: 20000 } },
        { id: 'rf', type: 'resistor', label: 'Rf (20kΩ)', position: [1.2, 0, -1.5], rotationY: 0, params: { resistance: 20000, powerRating: 0.25 } },
        { id: 'rl', type: 'resistor', label: 'RL (10kΩ)', position: [3.6, 0, 0.2], rotationY: Math.PI / 2, params: { resistance: 10000, powerRating: 0.25 } },
        { id: 'gnd1', type: 'ground', label: 'GND (0V)', position: [-2.4, 0, 2.0], rotationY: 0, params: {} },
      ],
      wires: [
        w('w1', 'vp', 'neg', 'gnd1', 'gnd', '#1e293b'),
        w('w2', 'vn', 'pos', 'gnd1', 'gnd', '#1e293b'),
        w('w3', 'vp', 'pos', 'u1', 'vcc', '#ef4444'),
        w('w4', 'vn', 'neg', 'u1', 'gnd', '#a855f7'),
        w('w5', 'u1', 'in_p', 'gnd1', 'gnd', '#1e293b'),
        w('w6', 'gen1', 'gnd', 'gnd1', 'gnd', '#1e293b'),
        w('w7', 'gen1', 'out', 'r1', '1', '#f59e0b'),
        w('w8', 'r1', '2', 'u1', 'in_n', '#22c55e'),
        w('w9', 'u1', 'in_n', 'rf', '1', '#22c55e'),
        w('w10', 'rf', '2', 'u1', 'out', '#38bdf8'),
        w('w11', 'u1', 'out', 'rl', '1', '#38bdf8'),
        w('w12', 'rl', '2', 'gnd1', 'gnd', '#1e293b'),
      ],
    },
    recommendedInstruments: {
      sigGen: { enabled: true, waveform: 'sine', frequency: 2.0, amplitude: 2.0, dcOffset: 0, dutyCycle: 50 },
      scopeCh1: pin('gen1', 'out'),
      scopeCh2: pin('u1', 'out'),
      scopeTimebaseMs: 100,
      scopeCh1VDiv: 2,
      scopeCh2VDiv: 2,
      dmmRed: pin('u1', 'in_n'),
      dmmBlack: pin('gnd1', 'gnd'),
      dmmMode: 'dcv',
    },
  },

  // =========================================================================
  // 16. 电压跟随器
  // =========================================================================
  {
    id: 'exp_16_follower',
    index: 16,
    title: '电压跟随器与阻抗变换缓冲实验',
    enTitle: 'Op-Amp Voltage Follower & Impedance Buffer Lab',
    category: '模拟电子技术',
    difficulty: '基础',
    purpose: '理解 100% 深度电压串联负反馈如何实现增益 Av = 1.00、极高输入阻抗与极低输出阻抗，解决高内阻传感器带载跌压难题。',
    requiredParts: ['12V 供电电源 ×1', '5V 高内阻传感器源 (5V + Rs 10kΩ) ×1', 'LM358 运放 ×1', '重负载 RL (500Ω) ×1', '对照组 RL2 (500Ω) ×1'],
    schematicAscii: `
  [高内阻传感器 5V + Rs 10kΩ] ──▶ IN+(3) ┌────────┐
                                         │ LM358  │──▶ OUT(1) ──┬──▶ [RL 500Ω] ─▶ GND
                                ┌▶ IN−(2)└────────┘             │
                                └───────────────────────────────┘  (100% 负反馈: Vout = Vin = 5.00V!)`,
    steps: [
      '5V 基准串联 10kΩ 内阻 Rs 模拟高输出阻抗的汽车传感器（如氧传感器/NTC 分压源）。',
      '传感器信号接入 LM358 同相端 IN+，并将 OUT 直接短接回 IN− 组成电压跟随器。',
      '在跟随器输出端接入 500Ω 重负载 RL，用万用表测量负载端电压并对比不加跟随器时的压降！',
    ],
    principle: '若把 500Ω 负载直接接到 10kΩ 内阻的 5V 传感器上，分压后仅剩 5×500/(10500) = 0.24V（信号暴跌 95%！）。加入电压跟随器后，输入端“虚断”几乎不吸取传感器电流（Vin 稳守 5.00V），而输出级由 12V 电源提供 10mA 驱动电流，使负载稳获 5.00V（Av = 1.000）！',
    operationGuide: '用万用表分别测 Rs 右端（IN+）与 RL 两端电压，验证均为 5.00V 且带载 10mA；尝试把 RL 改为 200Ω（25mA）仍保持跟随！',
    expectedResult: '传感器输出端 Vin = 5.00V，跟随器输出端 Vout = 5.00V（误差 < 0.5%），RL 流过 10.0mA 电流而 Rs 电流近 0mA！',
    questions: [
      '电压跟随器放大倍数只有 1 倍（既不放大电压也不反相），在汽车电子 ECU 采集板上为何无处不在？',
    ],
    circuit: {
      version: 1,
      name: '16 电压跟随器实验',
      breadboardEnabled: false,
      components: [
        { id: 'vcc', type: 'dc_source', label: 'VCC (12V)', position: [-4.2, 0, -1.6], rotationY: 0, params: { voltage: 12 } },
        { id: 'vs', type: 'dc_source', label: '传感器源 (5V)', position: [-4.2, 0, 0.8], rotationY: 0, params: { voltage: 5 } },
        { id: 'rs', type: 'resistor', label: 'Rs 内阻 (10kΩ)', position: [-2.0, 0, 0.8], rotationY: 0, params: { resistance: 10000, powerRating: 0.25 } },
        { id: 'u1', type: 'lm358', label: 'U1 (跟随器)', position: [0.6, 0, 0.0], rotationY: 0, params: { gainOpenLoop: 20000 } },
        { id: 'rl', type: 'resistor', label: 'RL 重负载 (500Ω)', position: [3.2, 0, 0.2], rotationY: Math.PI / 2, params: { resistance: 500, powerRating: 0.5 } },
        { id: 'gnd1', type: 'ground', label: 'GND', position: [-2.0, 0, 2.0], rotationY: 0, params: {} },
      ],
      wires: [
        w('w1', 'vcc', 'pos', 'u1', 'vcc', '#ef4444'),
        w('w2', 'vcc', 'neg', 'gnd1', 'gnd', '#1e293b'),
        w('w3', 'u1', 'gnd', 'gnd1', 'gnd', '#1e293b'),
        w('w4', 'vs', 'neg', 'gnd1', 'gnd', '#1e293b'),
        w('w5', 'vs', 'pos', 'rs', '1', '#f59e0b'),
        w('w6', 'rs', '2', 'u1', 'in_p', '#22c55e'),
        w('w7', 'u1', 'out', 'u1', 'in_n', '#38bdf8'),
        w('w8', 'u1', 'out', 'rl', '1', '#38bdf8'),
        w('w9', 'rl', '2', 'gnd1', 'gnd', '#1e293b'),
      ],
    },
    recommendedInstruments: {
      dmmRed: pin('rl', '1'),
      dmmBlack: pin('gnd1', 'gnd'),
      dmmMode: 'dcv',
    },
  },

  // =========================================================================
  // 17. 加法运算电路
  // =========================================================================
  {
    id: 'exp_17_adder',
    index: 17,
    title: '反相加法运算电路实验',
    enTitle: 'Inverting Summing Amplifier Lab',
    category: '模拟电子技术',
    difficulty: '进阶',
    purpose: '基于反相端“虚地”与节点电流定律（KCL），实现多路模拟电压的加权线性叠加运算。',
    requiredParts: ['±12V 双电源 ×2', '输入源 V1(2V) / V2(3V) ×2', 'LM358 运放 ×1', '10kΩ 电阻 R1/R2/Rf ×3', '负载电阻 RL ×1'],
    schematicAscii: `
  [V1 = 2V] ─▶ [R1 10kΩ] ─┬─▶ IN−(2) ┌────────┐
  [V2 = 3V] ─▶ [R2 10kΩ] ─┤          │ LM358  │──▶ OUT = −(V1+V2) = −5.00V
                          │   IN+(3) └────────┘
                          │     └─▶ [GND]
                          └───────── [Rf 10kΩ] ─────────┘`,
    steps: [
      '搭建 ±12V 双电源为 LM358 供电，同相端 IN+ 接地构成反相虚地节点。',
      '输入电源 V1(2V) 经 R1(10kΩ)、V2(3V) 经 R2(10kΩ) 并联汇入反相端 IN−。',
      '反馈电阻 Rf(10kΩ) 连接 OUT 与 IN−，用万用表测量输出对地电压验证 Vout = −(V1+V2)。',
    ],
    principle: '因为 IN− 为 0V 虚地，各输入支路互不干扰！由 KCL 得 I_f = I_1 + I_2 = V1/R1 + V2/R2，故 Vout = −Rf·(V1/R1 + V2/R2)。当 R1=R2=Rf=10kΩ 时，Vout = −(2V + 3V) = −5.00V；改变 R1/R2 阻值还可实现加权求和（DAC 数模转换原理）！',
    operationGuide: '点击 V1 或 V2 自由修改电压值（如 1.5V + 4.0V），或将 R1 改为 5kΩ（权重加倍），实时用万用表核对 Vout 理论值！',
    expectedResult: '默认 V1=2.0V、V2=3.0V、R1=R2=Rf=10kΩ 时，实测 Vout = −5.00V（误差 < 0.02V），IN− 节点电位 ≈ 0.00V。',
    questions: [
      '反相加法电路中，如果只把 V1 改大，会影响通过 R2 的电流吗？为什么？',
      '如何利用加法电路把单极性负摆幅交流信号叠加直流偏置送入 0–5V 单片机 ADC？',
    ],
    circuit: {
      version: 1,
      name: '17 加法运算电路实验',
      breadboardEnabled: false,
      components: [
        { id: 'vp', type: 'dc_source', label: 'V+ (+12V)', position: [-4.6, 0, -1.8], rotationY: 0, params: { voltage: 12 } },
        { id: 'vn', type: 'dc_source', label: 'V− (−12V)', position: [-4.6, 0, 1.8], rotationY: 0, params: { voltage: 12 } },
        { id: 'v1', type: 'dc_source', label: 'V1 (2V)', position: [-2.6, 0, -1.0], rotationY: 0, params: { voltage: 2 } },
        { id: 'v2', type: 'dc_source', label: 'V2 (3V)', position: [-2.6, 0, 0.8], rotationY: 0, params: { voltage: 3 } },
        { id: 'r1', type: 'resistor', label: 'R1 (10kΩ)', position: [-0.7, 0, -1.0], rotationY: 0, params: { resistance: 10000, powerRating: 0.25 } },
        { id: 'r2', type: 'resistor', label: 'R2 (10kΩ)', position: [-0.7, 0, 0.8], rotationY: 0, params: { resistance: 10000, powerRating: 0.25 } },
        { id: 'u1', type: 'lm358', label: 'U1 (LM358)', position: [1.5, 0, 0.0], rotationY: 0, params: { gainOpenLoop: 20000 } },
        { id: 'rf', type: 'resistor', label: 'Rf (10kΩ)', position: [1.5, 0, -1.6], rotationY: 0, params: { resistance: 10000, powerRating: 0.25 } },
        { id: 'rl', type: 'resistor', label: 'RL (10kΩ)', position: [3.8, 0, 0.2], rotationY: Math.PI / 2, params: { resistance: 10000, powerRating: 0.25 } },
        { id: 'gnd1', type: 'ground', label: 'GND', position: [-2.6, 0, 2.2], rotationY: 0, params: {} },
      ],
      wires: [
        w('w1', 'vp', 'neg', 'gnd1', 'gnd', '#1e293b'),
        w('w2', 'vn', 'pos', 'gnd1', 'gnd', '#1e293b'),
        w('w3', 'vp', 'pos', 'u1', 'vcc', '#ef4444'),
        w('w4', 'vn', 'neg', 'u1', 'gnd', '#a855f7'),
        w('w5', 'v1', 'neg', 'gnd1', 'gnd', '#1e293b'),
        w('w6', 'v2', 'neg', 'gnd1', 'gnd', '#1e293b'),
        w('w7', 'v1', 'pos', 'r1', '1', '#f59e0b'),
        w('w8', 'v2', 'pos', 'r2', '1', '#f97316'),
        w('w9', 'r1', '2', 'u1', 'in_n', '#22c55e'),
        w('w10', 'r2', '2', 'u1', 'in_n', '#22c55e'),
        w('w11', 'u1', 'in_p', 'gnd1', 'gnd', '#1e293b'),
        w('w12', 'u1', 'in_n', 'rf', '1', '#22c55e'),
        w('w13', 'rf', '2', 'u1', 'out', '#38bdf8'),
        w('w14', 'u1', 'out', 'rl', '1', '#38bdf8'),
        w('w15', 'rl', '2', 'gnd1', 'gnd', '#1e293b'),
      ],
    },
    recommendedInstruments: {
      dmmRed: pin('u1', 'out'),
      dmmBlack: pin('gnd1', 'gnd'),
      dmmMode: 'dcv',
    },
  },

  // =========================================================================
  // 18. 减法运算电路（差分放大器）
  // =========================================================================
  {
    id: 'exp_18_subtractor',
    index: 18,
    title: '减法运算电路（差分采样放大）实验',
    enTitle: 'Differential Subtractor Amplifier Lab',
    category: '模拟电子技术',
    difficulty: '进阶',
    purpose: '掌握对称四电阻差分减法电路，理解抑制共模噪声、精准提取两节点压差 Vout = (Rf/R1)·(V2 − V1) 的车用采样核心技术。',
    requiredParts: ['±12V 双电源 ×2', '被测节点 V1(2V) / V2(5V) ×2', 'LM358 运放 ×1', '10kΩ 匹配电阻 ×4', '负载电阻 RL ×1'],
    schematicAscii: `
  [V1 = 2V] ─▶ [R1 10kΩ] ─┬─▶ IN−(2) ┌────────┐
                          └─[Rf 10kΩ]│ LM358  │──▶ OUT = V2 − V1 = +3.00V
  [V2 = 5V] ─▶ [R2 10kΩ] ─┬─▶ IN+(3) └────────┘
                          └─[R3 10kΩ]─▶ [GND]`,
    steps: [
      '配置 ±12V 双电源给 LM358 供电，严格保证电阻匹配 R1=R2=R3=Rf=10kΩ。',
      '反相支路：V1 经 R1 接 IN−，Rf 接在 OUT 与 IN− 之间。',
      '同相支路：V2 经 R2 接 IN+，R3 接在 IN+ 与 GND 之间。',
      '用万用表测量输出 Vout 验证 Vout = V2 − V1，再同时给 V1 和 V2 各加 +3V 验证共模抑制能力！',
    ],
    principle: '利用叠加定理与虚短虚断：当满足电阻对称条件 Rf/R1 = R3/R2 时，Vout = (Rf/R1)·(V2 − V1)。两输入端共同叠加的干扰电压（共模信号）被完美相减抵消，只放大有效压差（差模信号），这正是新能源汽车 BMS 采样电池单体电压和分流器毫伏压降的核心电路！',
    operationGuide: '默认 V1=2V、V2=5V 时输出 +3.00V；试将 V1 改为 6V、V2 改为 9V（差值仍为 3V），观察输出依然纹丝不动守在 +3.00V（共模抑制）！再试 V1=5V、V2=2V 观察输出变为 −3.00V。',
    expectedResult: 'V1=2V、V2=5V 时 Vout = +3.00V；V1=6V、V2=9V 时 Vout 仍为 +3.00V；V1=5V、V2=2V 时 Vout = −3.00V。',
    questions: [
      '在新能源汽车动力电池包（BMS）中，为何必须用差分减法电路而非普通对地放大器去测高边分流电阻两端电压？',
    ],
    circuit: {
      version: 1,
      name: '18 减法运算电路实验',
      breadboardEnabled: false,
      components: [
        { id: 'vp', type: 'dc_source', label: 'V+ (+12V)', position: [-4.6, 0, -1.8], rotationY: 0, params: { voltage: 12 } },
        { id: 'vn', type: 'dc_source', label: 'V− (−12V)', position: [-4.6, 0, 1.8], rotationY: 0, params: { voltage: 12 } },
        { id: 'v1', type: 'dc_source', label: 'V1− (2V)', position: [-2.6, 0, -1.0], rotationY: 0, params: { voltage: 2 } },
        { id: 'v2', type: 'dc_source', label: 'V2+ (5V)', position: [-2.6, 0, 0.9], rotationY: 0, params: { voltage: 5 } },
        { id: 'r1', type: 'resistor', label: 'R1 (10kΩ)', position: [-0.7, 0, -1.0], rotationY: 0, params: { resistance: 10000, powerRating: 0.25 } },
        { id: 'r2', type: 'resistor', label: 'R2 (10kΩ)', position: [-0.7, 0, 0.9], rotationY: 0, params: { resistance: 10000, powerRating: 0.25 } },
        { id: 'r3', type: 'resistor', label: 'R3 (10kΩ)', position: [1.3, 0, 1.7], rotationY: 0, params: { resistance: 10000, powerRating: 0.25 } },
        { id: 'rf', type: 'resistor', label: 'Rf (10kΩ)', position: [1.5, 0, -1.6], rotationY: 0, params: { resistance: 10000, powerRating: 0.25 } },
        { id: 'u1', type: 'lm358', label: 'U1 (LM358)', position: [1.5, 0, 0.0], rotationY: 0, params: { gainOpenLoop: 20000 } },
        { id: 'rl', type: 'resistor', label: 'RL (10kΩ)', position: [3.9, 0, 0.1], rotationY: Math.PI / 2, params: { resistance: 10000, powerRating: 0.25 } },
        { id: 'gnd1', type: 'ground', label: 'GND', position: [-2.6, 0, 2.2], rotationY: 0, params: {} },
      ],
      wires: [
        w('w1', 'vp', 'neg', 'gnd1', 'gnd', '#1e293b'),
        w('w2', 'vn', 'pos', 'gnd1', 'gnd', '#1e293b'),
        w('w3', 'vp', 'pos', 'u1', 'vcc', '#ef4444'),
        w('w4', 'vn', 'neg', 'u1', 'gnd', '#a855f7'),
        w('w5', 'v1', 'neg', 'gnd1', 'gnd', '#1e293b'),
        w('w6', 'v2', 'neg', 'gnd1', 'gnd', '#1e293b'),
        w('w7', 'v1', 'pos', 'r1', '1', '#f59e0b'),
        w('w8', 'r1', '2', 'u1', 'in_n', '#22c55e'),
        w('w9', 'u1', 'in_n', 'rf', '1', '#22c55e'),
        w('w10', 'rf', '2', 'u1', 'out', '#38bdf8'),
        w('w11', 'v2', 'pos', 'r2', '1', '#f97316'),
        w('w12', 'r2', '2', 'u1', 'in_p', '#f97316'),
        w('w13', 'u1', 'in_p', 'r3', '1', '#f97316'),
        w('w14', 'r3', '2', 'gnd1', 'gnd', '#1e293b'),
        w('w15', 'u1', 'out', 'rl', '1', '#38bdf8'),
        w('w16', 'rl', '2', 'gnd1', 'gnd', '#1e293b'),
      ],
    },
    recommendedInstruments: {
      dmmRed: pin('u1', 'out'),
      dmmBlack: pin('gnd1', 'gnd'),
      dmmMode: 'dcv',
    },
  },

  // =========================================================================
  // 19. 单限电压比较器
  // =========================================================================
  {
    id: 'exp_19_single_comp',
    index: 19,
    title: '单限电压比较器与波形整形实验',
    enTitle: 'Single-Threshold Voltage Comparator Lab',
    category: '模拟电子技术',
    difficulty: '基础',
    purpose: '掌握 LM393 开集电极（Open-Collector）单限电压比较器的外部上拉电阻配置、低电平灌电流驱动及波形整形原理，明确开环比较器禁止套用运放虚短。',
    requiredParts: ['10V 直流电源 ×1', '信号发生器 (三角波) ×1', '10kΩ 阈值电位器 RV1 ×1', 'LM393 开集电极比较器 ×1', '2.2kΩ 上拉电阻 Rpu ×1', '680Ω 限流电阻 + 绿色 LED ×1'],
    schematicAscii: `
                                 ┌──[Rpu 2.2kΩ]──┬──[R1 680Ω]─▶[LED]─┐
  [GEN 三角波 1–9V] ─▶ IN+(3) ┌──┴───┐           │                   │
                              │LM393 │──▶ OUT ───┴───────────────────┘ (灌流驱动)
  [RV1 50% → 5.0V] ──▶ IN−(2) │ (OC) │   高电平截止: V_OH = VCC = 10.00V
                              └──────┘   低电平饱和: V_OL = 0.08 + I_sink·12Ω ≈ 0.27V`,
    steps: [
      '10V 电源接 LM393 供电端，并经 10kΩ 电位器 RV1（50%）向 IN− 提供 5.0V 参考门限电压。',
      '信号发生器输出 1–9V 三角波（直流偏置 5V，幅值 4V）接入同相输入端 IN+。',
      'LM393 为开集电极（OC）输出，必须在 VCC(10V) 与 OUT 之间接 2.2kΩ 外部上拉电阻 Rpu 才能输出高电平。',
      '指示 LED 采用 LM393 标准低电平灌电流（Sinking）接法：VCC → 680Ω → LED → OUT（避免对高电平产生分压拉低）。',
    ],
    principle: 'TI LM393 内部输出级为开集电极 NPN 三极管（无内部上拉管），工作在开环非线性区，严禁套用虚短。当 Vin > Vref（5.0V）时输出管截止呈高阻态，由上拉电阻 Rpu(2.2kΩ) 将 OUT 完整拉至 V_OH = 10.00V（LED 两端同电位熄灭）；当 Vin < Vref 时输出管饱和导通（Vce0≈0.08V、饱和内阻 R_sat≈12Ω），同时吸收 Rpu 支路（4.4mA）与 LED 支路（11.1mA）共约 15.5mA 灌电流（符合 TI LM393 16mA 典型灌流规格），输出低电平 V_OL = 0.08 + 0.0155×12 ≈ 0.27V，实测峰峰值 Vpp ≈ 9.73V。',
    operationGuide: '打开示波器观察 CH1（三角波）穿越 5V 门限时 CH2（方波）的精准翻转（高电平 10.00V、低电平 ≈0.27V、峰峰值 ≈9.73V）；可尝试拆掉上拉电阻 Rpu 观察开集电极无法输出高电平的现象，或调 RV1 改变占空比。',
    expectedResult: 'RV1=50%（Vref=5.0V）时输出 50% 占空比方波：V_OH = 10.00V，V_OL ≈ 0.27V（灌电流 ≈15.5mA），Vpp ≈ 9.73V；调高 Vref 占空比减小。',
    questions: [
      '为什么真实 LM393 比较器输出端必须外接上拉电阻 Rpu？若直接把 LED 接在 OUT 与 GND 之间会出现什么分压现象？',
      '为什么比较器中绝对不能套用运放的“虚短（V+ = V−）”结论？单限比较器在临界点遇干扰噪声如何改进？',
    ],
    circuit: {
      version: 1,
      name: '19 单限电压比较器实验 (LM393 开集电极)',
      breadboardEnabled: false,
      components: [
        { id: 'vcc', type: 'dc_source', label: 'VCC (10V)', position: [-4.0, 0, -1.4], rotationY: 0, params: { voltage: 10 } },
        { id: 'gen1', type: 'sig_gen', label: 'VIN (三角波)', position: [-4.0, 0, 0.8], rotationY: 0, params: {} },
        { id: 'rv1', type: 'potentiometer', label: 'RV1 (阈值5V)', position: [-1.4, 0, -1.4], rotationY: 0, params: { resistance: 10000, positionPct: 50 } },
        { id: 'cmp1', type: 'comparator', label: 'U1 (LM393 OC)', position: [0.6, 0, 0.0], rotationY: 0, params: { hysteresisMv: 20, outputStage: 'open_collector' } },
        { id: 'rpu', type: 'resistor', label: 'Rpu (2.2kΩ上拉)', position: [2.3, 0, -1.4], rotationY: 0, params: { resistance: 2200, powerRating: 0.25 } },
        { id: 'rled', type: 'resistor', label: 'R1 (680Ω)', position: [2.6, 0, 0.6], rotationY: 0, params: { resistance: 680, powerRating: 0.5 } },
        { id: 'led1', type: 'led', label: '灌流LED', position: [4.1, 0, -0.2], rotationY: Math.PI / 2, params: { color: 'green', maxCurrentMa: 30 } },
        { id: 'gnd1', type: 'ground', label: 'GND', position: [-1.8, 0, 2.0], rotationY: 0, params: {} },
      ],
      wires: [
        w('w1', 'vcc', 'pos', 'cmp1', 'vcc', '#ef4444'),
        w('w2', 'vcc', 'neg', 'gnd1', 'gnd', '#1e293b'),
        w('w3', 'cmp1', 'gnd', 'gnd1', 'gnd', '#1e293b'),
        w('w4', 'gen1', 'gnd', 'gnd1', 'gnd', '#1e293b'),
        w('w5', 'gen1', 'out', 'cmp1', 'in_p', '#f59e0b'),
        w('w6', 'vcc', 'pos', 'rv1', 'a', '#ef4444'),
        w('w7', 'rv1', 'b', 'gnd1', 'gnd', '#1e293b'),
        w('w8', 'rv1', 'w', 'cmp1', 'in_n', '#22c55e'),
        w('w9', 'vcc', 'pos', 'rpu', '1', '#ef4444'),
        w('w10', 'rpu', '2', 'cmp1', 'out', '#38bdf8'),
        w('w11', 'vcc', 'pos', 'rled', '1', '#ef4444'),
        w('w12', 'rled', '2', 'led1', 'a', '#f59e0b'),
        w('w13', 'led1', 'k', 'cmp1', 'out', '#38bdf8'),
      ],
    },
    recommendedInstruments: {
      sigGen: { enabled: true, waveform: 'triangle', frequency: 1.5, amplitude: 4.0, dcOffset: 5.0, dutyCycle: 50 },
      scopeCh1: pin('gen1', 'out'),
      scopeCh2: pin('cmp1', 'out'),
      scopeTimebaseMs: 100,
      scopeCh1VDiv: 5,
      scopeCh2VDiv: 5,
    },
  },

  // =========================================================================
  // 20. 滞回电压比较器（施密特触发器）
  // =========================================================================
  {
    id: 'exp_20_hysteresis_comp',
    index: 20,
    title: '滞回电压比较器（施密特抗干扰整形）实验',
    enTitle: 'Hysteresis Comparator (Schmitt Trigger) Lab',
    category: '模拟电子技术',
    difficulty: '进阶',
    purpose: '引入正反馈电阻网络建立双门限（上限 V_TH+、下限 V_TH−），实测回差窗口 ΔV_H = V_TH+ − V_TH− 及强抗噪能力。',
    requiredParts: ['10V 直流电源 ×1', '5V 基准源 ×1', '信号发生器 (三角波) ×1', 'LM393 比较器 ×1', '10kΩ 电阻 R1 ×1', '20kΩ 正反馈电阻 Rf ×1'],
    schematicAscii: `
  [GEN 三角波 1–9V] ────────▶ IN−(2) ┌────────┐
                                     │ LM393  │──▶ OUT(CH2) ──┐
  [Vref 5V] ─▶ [R1 10kΩ] ─┬─▶ IN+(3) └────────┘               │
                          └───────── [Rf 20kΩ 正反馈] ────────┘
  • 上限 V_TH+ ≈ 6.62V (OUT高→低)   • 下限 V_TH− ≈ 3.36V (OUT低→高)   • 回差 ΔV_H ≈ 3.26V`,
    steps: [
      '10V 电源给比较器供电，5V 基准源经 R1(10kΩ) 接入同相端 IN+。',
      '关键一步：将反馈电阻 Rf(20kΩ) 跨接在输出 OUT 与同相端 IN+ 之间，引入正反馈！',
      '信号发生器输出 1V–9V 三角波接入反相端 IN−，示波器 CH1 测输入、CH2 测输出。',
    ],
    principle: '正反馈使门限电位随输出状态动态切换：当 OUT 为高（~9.85V）时，V_TH+ = (5×20k + 9.85×10k)/30k ≈ 6.62V，输入必须升破 6.62V 才会翻低；一旦翻低（~0.08V），门限立刻下跳至 V_TH− = (5×20k + 0.08×10k)/30k ≈ 3.36V，输入必须跌破 3.36V 才会翻高！3.26V 宽回差彻底免疫发动机舱点火脉冲毛刺！',
    operationGuide: '观察示波器 CH1 上升沿与下降沿对应的翻转点明显错开（上升到 6.6V 才翻低、下降到 3.4V 才翻高！）；修改 Rf 改为 47kΩ 观察回差窗口如何变窄。',
    expectedResult: '上升翻转门限 V_TH+ ≈ 6.62V，下降翻转门限 V_TH− ≈ 3.36V，滞回宽度 ΔV_H ≈ 3.26V，无任何临界颤振。',
    questions: [
      '滞回比较器引入的是正反馈还是负反馈？正反馈为何能提高抗干扰能力？',
      '增大正反馈电阻 Rf 的阻值时，回差宽度 ΔV_H 会变宽还是变窄？',
    ],
    circuit: {
      version: 1,
      name: '20 滞回电压比较器实验',
      breadboardEnabled: false,
      components: [
        { id: 'vcc', type: 'dc_source', label: 'VCC (10V)', position: [-4.4, 0, -1.6], rotationY: 0, params: { voltage: 10 } },
        { id: 'vref', type: 'dc_source', label: 'VREF (5V)', position: [-4.4, 0, 0.2], rotationY: 0, params: { voltage: 5 } },
        { id: 'gen1', type: 'sig_gen', label: 'VIN (三角波)', position: [-2.4, 0, 1.4], rotationY: 0, params: {} },
        { id: 'r1', type: 'resistor', label: 'R1 (10kΩ)', position: [-1.4, 0, -0.4], rotationY: 0, params: { resistance: 10000, powerRating: 0.25 } },
        { id: 'rf', type: 'resistor', label: 'Rf 正反馈(20kΩ)', position: [1.4, 0, -1.5], rotationY: 0, params: { resistance: 20000, powerRating: 0.25 } },
        { id: 'cmp1', type: 'comparator', label: 'U1 (推挽比较器)', position: [1.2, 0, 0.2], rotationY: 0, params: { hysteresisMv: 20, outputStage: 'push_pull' } },
        { id: 'rl', type: 'resistor', label: 'RL (10kΩ)', position: [3.6, 0, 0.2], rotationY: Math.PI / 2, params: { resistance: 10000, powerRating: 0.25 } },
        { id: 'gnd1', type: 'ground', label: 'GND', position: [-4.4, 0, 2.0], rotationY: 0, params: {} },
      ],
      wires: [
        w('w1', 'vcc', 'pos', 'cmp1', 'vcc', '#ef4444'),
        w('w2', 'vcc', 'neg', 'gnd1', 'gnd', '#1e293b'),
        w('w3', 'vref', 'neg', 'gnd1', 'gnd', '#1e293b'),
        w('w4', 'gen1', 'gnd', 'gnd1', 'gnd', '#1e293b'),
        w('w5', 'cmp1', 'gnd', 'gnd1', 'gnd', '#1e293b'),
        w('w6', 'vref', 'pos', 'r1', '1', '#22c55e'),
        w('w7', 'r1', '2', 'cmp1', 'in_p', '#22c55e'),
        w('w8', 'cmp1', 'out', 'rf', '1', '#38bdf8'),
        w('w9', 'rf', '2', 'cmp1', 'in_p', '#38bdf8'),
        w('w10', 'gen1', 'out', 'cmp1', 'in_n', '#f59e0b'),
        w('w11', 'cmp1', 'out', 'rl', '1', '#38bdf8'),
        w('w12', 'rl', '2', 'gnd1', 'gnd', '#1e293b'),
      ],
    },
    recommendedInstruments: {
      sigGen: { enabled: true, waveform: 'triangle', frequency: 1.5, amplitude: 4.0, dcOffset: 5.0, dutyCycle: 50 },
      scopeCh1: pin('gen1', 'out'),
      scopeCh2: pin('cmp1', 'out'),
      scopeTimebaseMs: 100,
      scopeCh1VDiv: 5,
      scopeCh2VDiv: 5,
    },
  },

  // =========================================================================
  // 21. 三极管共射极放大电路
  // =========================================================================
  {
    id: 'exp_21_bjt_ce',
    index: 21,
    title: '三极管共射极小信号放大电路实验',
    enTitle: 'BJT Common-Emitter Voltage Amplifier Lab',
    category: '模拟电子技术',
    difficulty: '进阶',
    prechargeDC: true,
    purpose: '搭建分压式静态工作点稳定共射放大电路，实测输入/输出波形反相放大倍数 Av 及耦合/旁路电容的隔直通交作用。',
    requiredParts: ['12V 直流电源 ×1', '信号发生器 (20mV 正弦) ×1', 'NPN 三极管 Q1 ×1', 'Rb1(33k)/Rb2(10k)/Rc(2k)/Re(1k)/RL(10k)', '电解电容 Cin(100μF)/Cout(100μF)/Ce(470μF)'],
    schematicAscii: `
                +12V ─────────┬──────────────┐
                          [Rb1 33kΩ]     [Rc 2kΩ]
  [GEN 20mV] ─[Cin]─┬─────────┴─▶ B(NPN) C ──┴─[Cout]─┬─▶ CH2 (反相放大输出)
                    │                E                [RL 10kΩ]
                [Rb2 10kΩ]      ┌────┴────┐           │
                    │        [Re 1kΩ] [Ce 470μF]      │
                   GND         └────┬────┘           GND
                                   GND`,
    steps: [
      '搭好分压偏置主干：Rb1(33kΩ) 与 Rb2(10kΩ) 确定稳定基极电位 Vb ≈ 2.66V，Rc(2kΩ) 与 Re(1kΩ) 确立集电极与发射极支路。',
      '通过耦合电容 Cin(100μF) 引入 20mV 微弱正弦小信号，通过 Cout(100μF) 隔除直流后送往负载 RL(10kΩ)。',
      '在发射极电阻 Re 两端并联旁路电容 Ce(470μF) 将交流发射极接地以大幅提高交流增益！',
      '示波器 CH1 测输入（选 1V/div 或观察统计读数）、CH2 测 RL 输出，观察反相放大正弦波！',
    ],
    principle: '直流静态工作点：Vb≈2.66V、Ve≈1.99V、Ic≈1.98mA、Vce≈6.05V（恰好居中于电源一半，上下摆幅充裕！）。交流小信号下，耦合电容和旁路电容对交流呈低阻，基极微弱波动经三极管放大为大幅反相集电极电流，在 Rc∥RL 上输出对称反相放大正弦波！',
    operationGuide: '观察示波器 CH2 清晰对称的放大正弦波（约 ±0.5V ~ ±1.1V，取决于频率下 Ce 的容抗）；尝试提高信号源频率至 20Hz，观察容抗减小后增益进一步逼近理论极限！',
    expectedResult: 'Q 点 Vce ≈ 6.05V、Ic ≈ 1.98mA；输入 20mVp/10Hz 时输出对称反相正弦波（|Av| > 35×），无削波失真。',
    questions: [
      '输入耦合电容 Cin 与输出耦合电容 Cout 的作用是什么？如果把 Cin 用导线短接会发生什么？',
      '如果拆掉发射极旁路电容 Ce，电压放大倍数 |Av| 会大幅增大还是大幅减小？',
    ],
    circuit: {
      version: 1,
      name: '21 三极管共射极放大电路',
      breadboardEnabled: false,
      components: [
        { id: 'vcc', type: 'dc_source', label: 'VCC (12V)', position: [-4.4, 0, -1.7], rotationY: 0, params: { voltage: 12 } },
        { id: 'gen1', type: 'sig_gen', label: 'VIN (20mV)', position: [-4.4, 0, 0.4], rotationY: 0, params: {} },
        { id: 'cin', type: 'electrolytic_cap', label: 'Cin (100μF)', position: [-2.6, 0, 0.4], rotationY: 0, params: { capacitanceUf: 100, voltageRating: 25 } },
        { id: 'rb1', type: 'resistor', label: 'Rb1 (33kΩ)', position: [-1.2, 0, -1.4], rotationY: Math.PI / 2, params: { resistance: 33000, powerRating: 0.25 } },
        { id: 'rb2', type: 'resistor', label: 'Rb2 (10kΩ)', position: [-1.2, 0, 1.5], rotationY: Math.PI / 2, params: { resistance: 10000, powerRating: 0.25 } },
        { id: 'q1', type: 'npn', label: 'Q1 (2N2222)', position: [0.4, 0, 0.2], rotationY: 0, params: { beta: 120 } },
        { id: 'rc', type: 'resistor', label: 'Rc (2kΩ)', position: [1.0, 0, -1.4], rotationY: Math.PI / 2, params: { resistance: 2000, powerRating: 0.5 } },
        { id: 're', type: 'resistor', label: 'Re (1kΩ)', position: [0.4, 0, 1.7], rotationY: Math.PI / 2, params: { resistance: 1000, powerRating: 0.5 } },
        { id: 'ce', type: 'electrolytic_cap', label: 'Ce (470μF)', position: [1.8, 0, 1.7], rotationY: Math.PI / 2, params: { capacitanceUf: 470, voltageRating: 25 } },
        { id: 'cout', type: 'electrolytic_cap', label: 'Cout (100μF)', position: [2.5, 0, -0.4], rotationY: 0, params: { capacitanceUf: 100, voltageRating: 25 } },
        { id: 'rl', type: 'resistor', label: 'RL (10kΩ)', position: [4.0, 0, 0.4], rotationY: Math.PI / 2, params: { resistance: 10000, powerRating: 0.25 } },
        { id: 'gnd1', type: 'ground', label: 'GND', position: [-3.2, 0, 2.2], rotationY: 0, params: {} },
      ],
      wires: [
        w('w1', 'vcc', 'neg', 'gnd1', 'gnd', '#1e293b'),
        w('w2', 'gen1', 'gnd', 'gnd1', 'gnd', '#1e293b'),
        w('w3', 'vcc', 'pos', 'rb1', '1', '#ef4444'),
        w('w4', 'rb1', '2', 'q1', 'b', '#22c55e'),
        w('w5', 'q1', 'b', 'rb2', '1', '#22c55e'),
        w('w6', 'rb2', '2', 'gnd1', 'gnd', '#1e293b'),
        w('w7', 'vcc', 'pos', 'rc', '1', '#ef4444'),
        w('w8', 'rc', '2', 'q1', 'c', '#38bdf8'),
        w('w9', 'q1', 'e', 're', '1', '#f97316'),
        w('w10', 're', '2', 'gnd1', 'gnd', '#1e293b'),
        w('w11', 'q1', 'e', 'ce', 'pos', '#f97316'),
        w('w12', 'ce', 'neg', 'gnd1', 'gnd', '#1e293b'),
        w('w13', 'gen1', 'out', 'cin', 'neg', '#f59e0b'),
        w('w14', 'cin', 'pos', 'q1', 'b', '#22c55e'),
        w('w15', 'q1', 'c', 'cout', 'pos', '#38bdf8'),
        w('w16', 'cout', 'neg', 'rl', '1', '#38bdf8'),
        w('w17', 'rl', '2', 'gnd1', 'gnd', '#1e293b'),
      ],
    },
    recommendedInstruments: {
      sigGen: { enabled: true, waveform: 'sine', frequency: 10.0, amplitude: 0.02, dcOffset: 0, dutyCycle: 50 },
      scopeCh1: pin('gen1', 'out'),
      scopeCh2: pin('rl', '1'),
      scopeTimebaseMs: 20,
      scopeCh1VDiv: 1,
      scopeCh2VDiv: 1,
      dmmRed: pin('q1', 'c'),
      dmmBlack: pin('q1', 'e'),
      dmmMode: 'dcv',
    },
  },

  // =========================================================================
  // 22. 三极管静态工作点调试
  // =========================================================================
  {
    id: 'exp_22_bjt_qpoint',
    index: 22,
    title: '三极管静态工作点 (Q点) 精密调试实验',
    enTitle: 'BJT DC Q-Point Bias Tuning Lab',
    category: '模拟电子技术',
    difficulty: '基础',
    prechargeDC: true,
    purpose: '通过旋转基极偏置电位器 RV_B，连续观测静态工作点参数 (Ibq, Icq, Vceq) 沿直流负载线移动的规律，学会把 Vce 精准调至 ½Vcc！',
    requiredParts: ['12V 直流电源 ×1', '50kΩ 基极偏置电位器 RV_B ×1', '10kΩ 保护电阻 Rlim ×1', 'NPN 三极管 Q1 ×1', '2kΩ 集电极电阻 Rc ×1', '1kΩ 发射极电阻 Re ×1'],
    schematicAscii: `
            +12V ─────────┬─────────────┐
                     [RV_B 50kΩ]     [Rc 2kΩ]
                          W ──[10kΩ]─▶ B(NPN) C ──▶ 万用表测 Vce
                          │              E
                         GND         [Re 1kΩ] ─▶ GND`,
    steps: [
      '用 50kΩ 电位器 RV_B 给三极管基极提供 0–12V 连续可调分压（串联 10kΩ 保护电阻防基极过流）。',
      '集电极接 Rc(2kΩ)，发射极接 Re(1kΩ)，构成无输入交流源的纯直流静态工作点测试台。',
      '将万用表红表笔接 Q1 集电极 C、黑表笔接发射极 E（测 Vce），点击电位器 RV_B 慢慢调节，将 Vce 调至约 6.0V！',
    ],
    principle: '根据集电极回路 KVL：Vce = Vcc − Ic·(Rc + Re) = 12 − Ic·3kΩ。当 Ic = 0 时 Vce = 12V（截止点）；当 Vce ≈ 0.2V 时 Ic ≈ 3.93mA（饱和点）。最佳放大 Q 点位于直流负载线中点（Vce ≈ 6.0V, Ic ≈ 2.0mA），此时正负半周对称不失真动态范围最大！',
    operationGuide: '点击电位器 RV_B，依次将滑臂位置调至 92%（接近截止）、75%（最佳中点 Vce≈6V）、40%（深度饱和 Vce≈0.18V），同步记录 Q1 的 Ib、Ic、Vce 与工作区状态！',
    expectedResult: 'RV_B = 75% 左右时 Vb ≈ 2.68V、Ve ≈ 2.01V、Ic ≈ 2.0mA、Vce ≈ 6.0V（理想中点放大区）。',
    questions: [
      '为什么工程上希望把共射放大电路的静态工作点 Vce 设置在电源电压的一半（约 ½Vcc）附近？',
      '发射极电阻 Re 对稳定静态工作点（抑制温度升高引起的 Ic 漂移）起到了什么负反馈作用？',
    ],
    circuit: {
      version: 1,
      name: '22 三极管静态工作点调试',
      breadboardEnabled: false,
      components: [
        { id: 'vcc', type: 'dc_source', label: 'VCC (12V)', position: [-4.0, 0, -0.4], rotationY: 0, params: { voltage: 12 } },
        { id: 'rvb', type: 'potentiometer', label: 'RV_B 偏置(50kΩ)', position: [-1.8, 0, 0.2], rotationY: 0, params: { resistance: 50000, positionPct: 75 } },
        { id: 'rlim', type: 'resistor', label: 'Rlim (10kΩ)', position: [-0.2, 0, 0.2], rotationY: 0, params: { resistance: 10000, powerRating: 0.25 } },
        { id: 'q1', type: 'npn', label: 'Q1 (NPN)', position: [1.6, 0, 0.2], rotationY: 0, params: { beta: 120 } },
        { id: 'rc', type: 'resistor', label: 'Rc (2kΩ)', position: [1.6, 0, -1.5], rotationY: Math.PI / 2, params: { resistance: 2000, powerRating: 0.5 } },
        { id: 're', type: 'resistor', label: 'Re (1kΩ)', position: [1.6, 0, 1.7], rotationY: Math.PI / 2, params: { resistance: 1000, powerRating: 0.5 } },
        { id: 'gnd1', type: 'ground', label: 'GND', position: [-4.0, 0, 1.9], rotationY: 0, params: {} },
      ],
      wires: [
        w('w1', 'vcc', 'neg', 'gnd1', 'gnd', '#1e293b'),
        w('w2', 'vcc', 'pos', 'rvb', 'a', '#ef4444'),
        w('w3', 'rvb', 'b', 'gnd1', 'gnd', '#1e293b'),
        w('w4', 'rvb', 'w', 'rlim', '1', '#f59e0b'),
        w('w5', 'rlim', '2', 'q1', 'b', '#22c55e'),
        w('w6', 'vcc', 'pos', 'rc', '1', '#ef4444'),
        w('w7', 'rc', '2', 'q1', 'c', '#38bdf8'),
        w('w8', 'q1', 'e', 're', '1', '#f97316'),
        w('w9', 're', '2', 'gnd1', 'gnd', '#1e293b'),
      ],
    },
    recommendedInstruments: {
      dmmRed: pin('q1', 'c'),
      dmmBlack: pin('q1', 'e'),
      dmmMode: 'dcv',
    },
  },

  // =========================================================================
  // 23. 截止失真与饱和失真
  // =========================================================================
  {
    id: 'exp_23_bjt_distortion',
    index: 23,
    title: '共射放大电路截止失真与饱和失真对比实验',
    enTitle: 'Cutoff vs Saturation Clipping Distortion Lab',
    category: '模拟电子技术',
    difficulty: '进阶',
    prechargeDC: true,
    purpose: '对比观察静态工作点 Q 偏低引起的“顶部截止削波”与 Q 偏高引起的“底部饱和削波”，掌握示波器判别失真类型与纠偏方法。',
    requiredParts: ['12V 直流电源 ×1', '信号发生器 (80mV 正弦) ×1', 'NPN 三极管 Q1 ×1', '可调上偏置电阻 Rb1 (默认 120kΩ 截止态)', 'Rb2/Rc/Re/RL 与耦合旁路电容'],
    schematicAscii: `
  [共射极放大器 + 80mV 较大输入]
  • Rb1 = 120kΩ (Q过低, Ic≈0.28mA, Vce≈11.1V) → 输出波形【顶部削平】(截止失真!)
  • Rb1 = 15kΩ  (Q过高, Ic≈3.9mA,  Vce≈0.3V ) → 输出波形【底部削平】(饱和失真!)
  • Rb1 = 33kΩ  (Q居中, Ic≈2.0mA,  Vce≈6.0V ) → 输出恢复【上下对称正弦波】!`,
    steps: [
      '初始电路中故意将上偏置电阻 Rb1 设为过大的 120kΩ，使静态基极电流过小（Q 点紧贴截止区）。',
      '打开示波器：观察 CH2（集电极/负载输出波形）出现明显的【顶部削平】截止失真！',
      '点击选中 Rb1，将其改为过小的 15kΩ（并按复位重置电容初值），立刻观察 CH2 变为明显的【底部削平】饱和失真！',
      '最后将 Rb1 调回最佳值 33kΩ（并降低输入幅值至 30mV），消除失真恢复对称正弦波！',
    ],
    principle: '共射极电路输出与输入反相！当 Q 点太低（Rb1 过大），输入负半周使三极管进入截止区（Ic=0，Vc 卡死在 12V 顶不上去），因此输出正半周被切平——称为【顶部截止失真】；当 Q 点太高（Rb1 过小），输入正半周使三极管深度饱和（Vce 卡死在 0.2V 下不去），因此输出负半周被切平——称为【底部饱和失真】！',
    operationGuide: '记住口诀：“NPN 共射——顶削截止、底削饱和”！依次把 Rb1 切换为 120kΩ → 15kΩ → 33kΩ（改完可点底部「重置」立刻重新预充 Q 点），在示波器中亲眼对比三种波形！',
    expectedResult: 'Rb1=120kΩ 时 Vce≈11.15V、输出正向峰值严重削平（约 +0.5V vs −1.25V）；Rb1=15kΩ 时 Vce≈0.31V、输出负向峰值严重削平！',
    questions: [
      '在示波器上看到 NPN 共射极放大器输出波形“顶部被削平”，应该增大还是减小上偏置电阻 Rb1 来消除失真？',
      '如果同时出现“顶部和底部双边削平”（双向失真），说明是什么原因？应如何调整？',
    ],
    circuit: {
      version: 1,
      name: '23 截止失真与饱和失真实验',
      breadboardEnabled: false,
      components: [
        { id: 'vcc', type: 'dc_source', label: 'VCC (12V)', position: [-4.4, 0, -1.7], rotationY: 0, params: { voltage: 12 } },
        { id: 'gen1', type: 'sig_gen', label: 'VIN (80mV)', position: [-4.4, 0, 0.4], rotationY: 0, params: {} },
        { id: 'cin', type: 'electrolytic_cap', label: 'Cin (100μF)', position: [-2.6, 0, 0.4], rotationY: 0, params: { capacitanceUf: 100, voltageRating: 25 } },
        { id: 'rb1', type: 'resistor', label: 'Rb1 (120kΩ 截止)', position: [-1.2, 0, -1.4], rotationY: Math.PI / 2, params: { resistance: 120000, powerRating: 0.25 } },
        { id: 'rb2', type: 'resistor', label: 'Rb2 (10kΩ)', position: [-1.2, 0, 1.5], rotationY: Math.PI / 2, params: { resistance: 10000, powerRating: 0.25 } },
        { id: 'q1', type: 'npn', label: 'Q1 (NPN)', position: [0.4, 0, 0.2], rotationY: 0, params: { beta: 120 } },
        { id: 'rc', type: 'resistor', label: 'Rc (2kΩ)', position: [1.0, 0, -1.4], rotationY: Math.PI / 2, params: { resistance: 2000, powerRating: 0.5 } },
        { id: 're', type: 'resistor', label: 'Re (1kΩ)', position: [0.4, 0, 1.7], rotationY: Math.PI / 2, params: { resistance: 1000, powerRating: 0.5 } },
        { id: 'ce', type: 'electrolytic_cap', label: 'Ce (470μF)', position: [1.8, 0, 1.7], rotationY: Math.PI / 2, params: { capacitanceUf: 470, voltageRating: 25 } },
        { id: 'cout', type: 'electrolytic_cap', label: 'Cout (100μF)', position: [2.5, 0, -0.4], rotationY: 0, params: { capacitanceUf: 100, voltageRating: 25 } },
        { id: 'rl', type: 'resistor', label: 'RL (10kΩ)', position: [4.0, 0, 0.4], rotationY: Math.PI / 2, params: { resistance: 10000, powerRating: 0.25 } },
        { id: 'gnd1', type: 'ground', label: 'GND', position: [-3.2, 0, 2.2], rotationY: 0, params: {} },
      ],
      wires: [
        w('w1', 'vcc', 'neg', 'gnd1', 'gnd', '#1e293b'),
        w('w2', 'gen1', 'gnd', 'gnd1', 'gnd', '#1e293b'),
        w('w3', 'vcc', 'pos', 'rb1', '1', '#ef4444'),
        w('w4', 'rb1', '2', 'q1', 'b', '#22c55e'),
        w('w5', 'q1', 'b', 'rb2', '1', '#22c55e'),
        w('w6', 'rb2', '2', 'gnd1', 'gnd', '#1e293b'),
        w('w7', 'vcc', 'pos', 'rc', '1', '#ef4444'),
        w('w8', 'rc', '2', 'q1', 'c', '#38bdf8'),
        w('w9', 'q1', 'e', 're', '1', '#f97316'),
        w('w10', 're', '2', 'gnd1', 'gnd', '#1e293b'),
        w('w11', 'q1', 'e', 'ce', 'pos', '#f97316'),
        w('w12', 'ce', 'neg', 'gnd1', 'gnd', '#1e293b'),
        w('w13', 'gen1', 'out', 'cin', 'neg', '#f59e0b'),
        w('w14', 'cin', 'pos', 'q1', 'b', '#22c55e'),
        w('w15', 'q1', 'c', 'cout', 'pos', '#38bdf8'),
        w('w16', 'cout', 'neg', 'rl', '1', '#38bdf8'),
        w('w17', 'rl', '2', 'gnd1', 'gnd', '#1e293b'),
      ],
    },
    recommendedInstruments: {
      sigGen: { enabled: true, waveform: 'sine', frequency: 6.0, amplitude: 0.08, dcOffset: 0, dutyCycle: 50 },
      scopeCh1: pin('q1', 'c'),
      scopeCh2: pin('rl', '1'),
      scopeTimebaseMs: 50,
      scopeCh1VDiv: 5,
      scopeCh2VDiv: 1,
    },
  },

  // =========================================================================
  // 24. 交流通路与直流通路分析
  // =========================================================================
  {
    id: 'exp_24_ac_dc_path',
    index: 24,
    title: '放大电路交流通路与直流通路分离分析实验',
    enTitle: 'AC Small-Signal Path vs DC Bias Path Analysis Lab',
    category: '模拟电子技术',
    difficulty: '进阶',
    prechargeDC: true,
    purpose: '深入掌握模拟电子分析基石：画直流通路（电容开路、交流源置零）求 Q 点；画交流通路（直流电压源短路对地、大电容短路）求增益与输入/输出电阻！',
    requiredParts: ['12V 直流电源 ×1', '信号发生器 (25mV 正弦) ×1', 'NPN 三极管 Q1 ×1', '旁路控制开关 SW_CE ×1', 'Rb1/Rb2/Rc/Re/RL 与耦合/旁路电容'],
    schematicAscii: `
  [直流通路原则]: 电容 Cin/Cout/Ce 视作开路 → 仅由 +12V, Rb1, Rb2, Rc, Re, Q1 决定 Q 点!
  [交流通路原则]: +12V 直流电压源对交流接地(短路) → Rb1∥Rb2, Rc∥RL!
  [旁路开关 SW_CE]: 断开时 Re 串联交流负反馈 (|Av|≈1.6×); 闭合时 Ce 旁路 Re (|Av|猛增>20×)!`,
    steps: [
      '先保持旁路开关 SW_CE 断开：观察直流 Q 点（Vce≈6.05V）与此时无旁路电容的交流小增益（|Av| ≈ (Rc∥RL)/Re ≈ 1.65×）。',
      '闭合旁路开关 SW_CE 接入 470μF 旁路电容 Ce：用万用表确认直流 Q 点 Vce 纹丝不动（因为电容对直流开路！），再看示波器 CH2 交流输出幅值瞬间飙升十余倍！',
      '配合工具栏【分析模式】一键切换「直流通路模式」与「交流小信号通路模式」，直观透视 3D 元件通断角色切换！',
    ],
    principle: '直流通路与交流通路遵循叠加定理严格分离：闭合 SW_CE 接入 Ce 后，对直流而言电容呈开路，Q 点分毫不差；对交流而言 Ce 容抗极小将 Re 短路旁路，消除交流发射极负反馈，使交流放大倍数由 Rc∥RL / Re（~1.65×）跃升至 β(Rc∥RL)/r_be（数十倍）！',
    operationGuide: '反复点击 3D 开关 SW_CE 对比接通/断开 Ce 时的直流万用表读数（不变）与示波器 CH2 幅值（剧变），并切换顶部【直流通路 / 交流小信号】分析视图观察理论等效计算！',
    expectedResult: 'SW_CE 无论开合，直流 Vce 恒为 6.05V；SW_CE 断开时交流 |Av| ≈ 1.65×，闭合后 |Av| 跃升至 >25×（10Hz）！',
    questions: [
      '为什么在画交流小信号通路时，+12V 理想直流电压源必须视作“交流短路（直接接地）”？',
      '为什么增加旁路电容 Ce 能够只提高交流放大倍数，而完全不改变三极管直流静态工作点 Q？',
    ],
    circuit: {
      version: 1,
      name: '24 交流通路与直流通路分析',
      breadboardEnabled: false,
      components: [
        { id: 'vcc', type: 'dc_source', label: 'VCC (12V)', position: [-4.4, 0, -1.7], rotationY: 0, params: { voltage: 12 } },
        { id: 'gen1', type: 'sig_gen', label: 'VIN (25mV)', position: [-4.4, 0, 0.4], rotationY: 0, params: {} },
        { id: 'cin', type: 'electrolytic_cap', label: 'Cin (100μF)', position: [-2.6, 0, 0.4], rotationY: 0, params: { capacitanceUf: 100, voltageRating: 25 } },
        { id: 'rb1', type: 'resistor', label: 'Rb1 (33kΩ)', position: [-1.2, 0, -1.4], rotationY: Math.PI / 2, params: { resistance: 33000, powerRating: 0.25 } },
        { id: 'rb2', type: 'resistor', label: 'Rb2 (10kΩ)', position: [-1.2, 0, 1.5], rotationY: Math.PI / 2, params: { resistance: 10000, powerRating: 0.25 } },
        { id: 'q1', type: 'npn', label: 'Q1 (NPN)', position: [0.4, 0, 0.2], rotationY: 0, params: { beta: 120 } },
        { id: 'rc', type: 'resistor', label: 'Rc (2kΩ)', position: [1.0, 0, -1.4], rotationY: Math.PI / 2, params: { resistance: 2000, powerRating: 0.5 } },
        { id: 're', type: 'resistor', label: 'Re (1kΩ)', position: [0.2, 0, 1.7], rotationY: Math.PI / 2, params: { resistance: 1000, powerRating: 0.5 } },
        { id: 'sw_ce', type: 'switch', label: 'SW_CE 旁路开关', position: [1.6, 0, 1.1], rotationY: 0, params: { closed: true } },
        { id: 'ce', type: 'electrolytic_cap', label: 'Ce (470μF)', position: [2.8, 0, 1.8], rotationY: Math.PI / 2, params: { capacitanceUf: 470, voltageRating: 25 } },
        { id: 'cout', type: 'electrolytic_cap', label: 'Cout (100μF)', position: [2.5, 0, -0.5], rotationY: 0, params: { capacitanceUf: 100, voltageRating: 25 } },
        { id: 'rl', type: 'resistor', label: 'RL (10kΩ)', position: [4.2, 0, 0.3], rotationY: Math.PI / 2, params: { resistance: 10000, powerRating: 0.25 } },
        { id: 'gnd1', type: 'ground', label: 'GND', position: [-3.2, 0, 2.2], rotationY: 0, params: {} },
      ],
      wires: [
        w('w1', 'vcc', 'neg', 'gnd1', 'gnd', '#1e293b'),
        w('w2', 'gen1', 'gnd', 'gnd1', 'gnd', '#1e293b'),
        w('w3', 'vcc', 'pos', 'rb1', '1', '#ef4444'),
        w('w4', 'rb1', '2', 'q1', 'b', '#22c55e'),
        w('w5', 'q1', 'b', 'rb2', '1', '#22c55e'),
        w('w6', 'rb2', '2', 'gnd1', 'gnd', '#1e293b'),
        w('w7', 'vcc', 'pos', 'rc', '1', '#ef4444'),
        w('w8', 'rc', '2', 'q1', 'c', '#38bdf8'),
        w('w9', 'q1', 'e', 're', '1', '#f97316'),
        w('w10', 're', '2', 'gnd1', 'gnd', '#1e293b'),
        w('w11', 'q1', 'e', 'sw_ce', '1', '#f97316'),
        w('w12', 'sw_ce', '2', 'ce', 'pos', '#f97316'),
        w('w13', 'ce', 'neg', 'gnd1', 'gnd', '#1e293b'),
        w('w14', 'gen1', 'out', 'cin', 'neg', '#f59e0b'),
        w('w15', 'cin', 'pos', 'q1', 'b', '#22c55e'),
        w('w16', 'q1', 'c', 'cout', 'pos', '#38bdf8'),
        w('w17', 'cout', 'neg', 'rl', '1', '#38bdf8'),
        w('w18', 'rl', '2', 'gnd1', 'gnd', '#1e293b'),
      ],
    },
    recommendedInstruments: {
      sigGen: { enabled: true, waveform: 'sine', frequency: 10.0, amplitude: 0.025, dcOffset: 0, dutyCycle: 50 },
      scopeCh1: pin('gen1', 'out'),
      scopeCh2: pin('rl', '1'),
      scopeTimebaseMs: 20,
      scopeCh1VDiv: 1,
      scopeCh2VDiv: 1,
      dmmRed: pin('q1', 'c'),
      dmmBlack: pin('q1', 'e'),
      dmmMode: 'dcv',
    },
  },

  // =========================================================================
  // 25. 全波桥式整流实验
  // =========================================================================
  {
    id: 'exp_25_full_bridge',
    index: 25,
    title: '全波桥式整流电路实验',
    enTitle: 'Full-Wave Bridge Rectifier Lab',
    category: '电源与整流滤波',
    difficulty: '基础',
    purpose: '对比半波与全波桥式整流波形，掌握四管桥堆正负半周交替导通、输出脉动频率翻倍（2f）及双管压降（~1.4V）特性。',
    requiredParts: ['交流电源 (10Vp / 4Hz) ×1', '桥式整流堆 BR1 ×1', '1kΩ 负载电阻 RL ×1', '参考地 GND ×1'],
    schematicAscii: `
  [VAC 10Vp 4Hz] ──▶ AC1(~) ┌──────────┐ (+) ──┬──▶ CH2 (8Hz 全波脉动直流!)
                 ──▶ AC2(~) │  桥式整流  │       [RL 1kΩ]
                            └──────────┘ (−) ──┴──▶ [GND]
  ⚠️ 注意: 交流源两脚必须浮地接入 AC1/AC2，切勿把 AC2 直接短接到直流 GND！`,
    steps: [
      '交流电源（峰值 10V、频率 4Hz）的 L/N 两端分别接桥式整流堆 BR1 的 AC1(~) 与 AC2(~) 引脚。',
      '整流桥正输出 (+) 接负载电阻 RL(1kΩ) 一端，RL 另一端回接整流桥负输出 (−) 与参考地 GND。',
      '打开示波器对比观测 CH2 负载两端波形：每周期出现两个正向馒头波（频率翻倍至 8Hz）！',
    ],
    principle: '正半周 D1、D4 导通，负半周 D2、D3 导通，流过负载 RL 的电流方向始终从上向下！输出峰值为 Um − 2·Vf ≈ 10 − 1.4 = 8.6V，直流平均值 U_avg ≈ 0.9·Urms ≈ 0.637·(Um − 1.4) ≈ 5.5V，输出脉动频率为输入交流频率的两倍（2f）！',
    operationGuide: '观察 3D 导线上交流输入侧双向往复脉动，而整流桥右侧直流负载支路始终单向流动！用示波器自动测量查看峰值 ~8.6V 与 2 倍频 8Hz。',
    expectedResult: 'CH2 呈现连续无间断的正向全波脉动直流，峰值约 8.6V、谷底 0.0V，脉动频率 8.0Hz（输入 4.0Hz 的 2 倍）。',
    questions: [
      '全波桥式整流输出峰值为什么比半波整流又少了约 0.7V（共少约 1.4V）？',
      '如果在桥式整流中误把交流源一端（AC2）和直流负极（GND）短接，会发生什么严重故障？',
    ],
    circuit: {
      version: 1,
      name: '25 全波桥式整流实验',
      breadboardEnabled: false,
      components: [
        { id: 'ac1', type: 'ac_source', label: 'VAC (10Vp/4Hz)', position: [-3.8, 0, 0.0], rotationY: 0, params: { amplitude: 10, frequency: 4 } },
        { id: 'br1', type: 'bridge_rectifier', label: 'BR1 (全桥)', position: [-0.4, 0, 0.0], rotationY: 0, params: { vf: 0.7 } },
        { id: 'rl', type: 'resistor', label: 'RL (1kΩ)', position: [2.8, 0, 0.0], rotationY: Math.PI / 2, params: { resistance: 1000, powerRating: 0.5 } },
        { id: 'gnd1', type: 'ground', label: 'GND (DC−)', position: [2.8, 0, 1.8], rotationY: 0, params: {} },
      ],
      wires: [
        w('w1', 'ac1', 'pos', 'br1', 'ac1', '#f59e0b'),
        w('w2', 'ac1', 'neg', 'br1', 'ac2', '#a855f7'),
        w('w3', 'br1', 'pos', 'rl', '1', '#ef4444'),
        w('w4', 'rl', '2', 'br1', 'neg', '#1e293b'),
        w('w5', 'br1', 'neg', 'gnd1', 'gnd', '#1e293b'),
      ],
    },
    recommendedInstruments: {
      scopeCh1: pin('ac1', 'pos'),
      scopeCh2: pin('rl', '1'),
      scopeTimebaseMs: 100,
      scopeCh1VDiv: 5,
      scopeCh2VDiv: 5,
      dmmRed: pin('rl', '1'),
      dmmBlack: pin('gnd1', 'gnd'),
      dmmMode: 'dcv',
    },
  },

  // =========================================================================
  // 26. 电容滤波与纹波分析
  // =========================================================================
  {
    id: 'exp_26_cap_filter',
    index: 26,
    title: '桥式整流电容滤波与纹波定量分析实验',
    enTitle: 'Capacitor Smoothing Filter & Ripple Voltage Lab',
    category: '电源与整流滤波',
    difficulty: '进阶',
    purpose: '定量验证滤波电容容量 C、负载电阻 RL 与直流输出纹波峰峰值 ΔU_pp ≈ I_load / (2·f·C) 的精确关系。',
    requiredParts: ['交流电源 (10Vp / 5Hz) ×1', '桥式整流堆 BR1 ×1', '220μF 电解电容 C1 ×1', '滤波开关 SW_C ×1', '1kΩ 负载电阻 RL ×1'],
    schematicAscii: `
  [VAC 10Vp 5Hz] ─▶ [桥式整流 BR1] ─┬─▶ [SW_C] ─▶ [EC1 220μF +] ─┐
                                    │                             │
                                    └───────────▶ [RL 1kΩ] ───────┴─▶ [GND]
  • 理论纹波估算: ΔU_pp ≈ U_pk / (2·f·RL·C) = 8.6 / (2×5×1000×220μ) ≈ 3.9V (按指数放电精确 ~3.2Vpp)`,
    steps: [
      '在全波桥式整流输出端通过开关 SW_C 并联一只 220μF 铝电解电容 EC1（注意正极 + 接 BR1 正极！）。',
      '先断开开关 SW_C 观察未滤波的 0↔8.6V 大脉动波形；再闭合 SW_C 观察波谷被迅速填平为平滑锯齿直流！',
      '点击 EC1 将容值由 220μF 改为 470μF 或 1000μF，对照示波器 CH2 的 Vpp 读数验证“容量越大、纹波越小”！',
    ],
    principle: '波峰时整流桥向电容与负载同时供电将电容充至 ~8.6V；交流电压跌落时二极管反偏截止，由电容经 RL 指数放电（τ = RL·C）支撑负载电压，直到下一个半周到来再次补电！放电时间常数 τ = RL·C 远大于半周期 T/2 时，纹波峰峰值近似满足 ΔU_pp ≈ I_load / (2·f·C)。',
    operationGuide: '切换 SW_C 瞬间对比有无滤波电容的波形巨变；再分别测试 C=100μF、220μF、680μF 或加重负载 RL=330Ω，观察纹波 Vpp 的真实定量变化！',
    expectedResult: 'SW_C 闭合（220μF, 1kΩ, 5Hz）时，输出稳定在 ~5.6V–8.6V（纹波 ~3.0Vpp）；改用 680μF 后纹波骤降至 ~1.1Vpp，平均直流升至 ~8.0V！',
    questions: [
      '加重负载（减小负载电阻 RL、增大负载电流）时，滤波后的直流平均电压会升高还是降低？纹波 Vpp 会变大还是变小？',
      '为什么汽车发电机二极管击穿开路故障可以用示波器测电瓶两端“交流纹波 Vpp”一秒锁定？',
    ],
    circuit: {
      version: 1,
      name: '26 电容滤波与纹波分析',
      breadboardEnabled: false,
      components: [
        { id: 'ac1', type: 'ac_source', label: 'VAC (10Vp/5Hz)', position: [-4.0, 0, 0.0], rotationY: 0, params: { amplitude: 10, frequency: 5 } },
        { id: 'br1', type: 'bridge_rectifier', label: 'BR1 (全桥)', position: [-1.0, 0, 0.0], rotationY: 0, params: { vf: 0.7 } },
        { id: 'swc', type: 'switch', label: 'SW_C 滤波开关', position: [1.0, 0, -1.2], rotationY: 0, params: { closed: true } },
        { id: 'c1', type: 'electrolytic_cap', label: 'EC1 (220μF)', position: [2.2, 0, 0.0], rotationY: Math.PI / 2, params: { capacitanceUf: 220, voltageRating: 25 } },
        { id: 'rl', type: 'resistor', label: 'RL (1kΩ)', position: [3.8, 0, 0.0], rotationY: Math.PI / 2, params: { resistance: 1000, powerRating: 0.5 } },
        { id: 'gnd1', type: 'ground', label: 'GND', position: [2.2, 0, 1.9], rotationY: 0, params: {} },
      ],
      wires: [
        w('w1', 'ac1', 'pos', 'br1', 'ac1', '#f59e0b'),
        w('w2', 'ac1', 'neg', 'br1', 'ac2', '#a855f7'),
        w('w3', 'br1', 'pos', 'rl', '1', '#ef4444'),
        w('w4', 'br1', 'pos', 'swc', '1', '#ef4444'),
        w('w5', 'swc', '2', 'c1', 'pos', '#38bdf8'),
        w('w6', 'c1', 'neg', 'gnd1', 'gnd', '#1e293b'),
        w('w7', 'rl', '2', 'gnd1', 'gnd', '#1e293b'),
        w('w8', 'br1', 'neg', 'gnd1', 'gnd', '#1e293b'),
      ],
    },
    recommendedInstruments: {
      scopeCh1: pin('ac1', 'pos'),
      scopeCh2: pin('rl', '1'),
      scopeTimebaseMs: 100,
      scopeCh1VDiv: 5,
      scopeCh2VDiv: 2,
      dmmRed: pin('rl', '1'),
      dmmBlack: pin('gnd1', 'gnd'),
      dmmMode: 'dcv',
    },
  },

  // =========================================================================
  // 27. RC 低通与高通滤波器
  // =========================================================================
  {
    id: 'exp_27_rc_filter',
    index: 27,
    title: '一阶 RC 低通与高通滤波器频响对比实验',
    enTitle: 'First-Order RC Low-Pass & High-Pass Filter Lab',
    category: '模拟电子技术',
    difficulty: '进阶',
    purpose: '同步观测相同截止频率 fc = 1/(2πRC) ≈ 7.23Hz 的一阶 RC 低通（CH1）与高通（CH2）滤波器，实测 −3dB 衰减点（0.707×）与相位移动！',
    requiredParts: ['信号发生器 (5Vp 正弦扫频) ×1', '2.2kΩ 电阻 R1/R2 ×2', '10μF 电容 C1/C2 ×2', '参考地 GND ×1'],
    schematicAscii: `
  [GEN 5Vp] ─┬─▶ [R1 2.2kΩ] ─┬─▶ CH1 (LPF 低通输出)   fc = 1/(2π×2.2k×10μ) = 7.23 Hz
             │               └─[C1 10μF]─▶ GND
             └─▶ [C2 10μF] ──┬─▶ CH2 (HPF 高通输出)   • f = fc 时: CH1 = CH2 = 0.707·Vin!
                             └─[R2 2.2kΩ]─▶ GND      • CH1 与 CH2 始终正交相差 90°!`,
    steps: [
      '信号发生器输出 5Vp 正弦波同时激励两条并行 RC 滤波支路。',
      '上支路为低通滤波器（LPF）：先串 R1(2.2kΩ)、后并 C1(10μF) 对地，CH1 测电容两端输出。',
      '下支路为高通滤波器（HPF）：先串 C2(10μF)、后并 R2(2.2kΩ) 对地，CH2 测电阻两端输出。',
      '在「信号源」面板中将频率依次设为 1.5Hz、7.2Hz（截止点）、30Hz，实测两通道幅值与相位差！',
    ],
    principle: '根据复阻抗分压：|H_LPF(f)| = 1 / √(1 + (f/fc)²)，|H_HPF(f)| = (f/fc) / √(1 + (f/fc)²)，截止频率 fc = 1/(2πRC) = 7.23Hz。低频时 LPF 通、HPF 阻；高频时 HPF 通、LPF 阻；恰好在 f = fc 时两路幅值完全相等均为 0.707·Vin（即 −3dB 点），且相位恰好超前/滞后共差 90°！',
    operationGuide: '打开「示波器」和「信号源」：默认 f = 7.2Hz 时观察 CH1 与 CH2 幅值完全相等（约 7.07Vpp）且相位相差 90°！把频率调低到 1.5Hz 看低通胜出、调高到 30Hz 看高通胜出！',
    expectedResult: 'f = 7.23Hz 时 V_LPF ≈ V_HPF ≈ 3.54Vp (7.07Vpp，衰减 −3dB)；f = 1.5Hz 时 LPF ≈ 4.9Vp、HPF ≈ 1.0Vp；f = 30Hz 时 LPF ≈ 1.2Vp、HPF ≈ 4.9Vp。',
    questions: [
      '汽车 ECU 在水温/油门传感器输入口加一阶 RC 低通滤波，fc 选得太低（例如 0.1Hz）会导致什么驾驶感受问题？',
      '为什么在 f = fc 处称为“−3dB 截止频率”或“半功率点”？(提示：0.707² = 0.5)',
    ],
    circuit: {
      version: 1,
      name: '27 RC 低通与高通滤波器',
      breadboardEnabled: false,
      components: [
        { id: 'gen1', type: 'sig_gen', label: 'GEN (5Vp 扫频)', position: [-4.0, 0, 0.0], rotationY: 0, params: {} },
        // Low-pass branch (top)
        { id: 'rlp', type: 'resistor', label: 'R_LP (2.2kΩ)', position: [-1.0, 0, -1.2], rotationY: 0, params: { resistance: 2200, powerRating: 0.25 } },
        { id: 'clp', type: 'capacitor', label: 'C_LP (10μF)', position: [2.0, 0, -1.2], rotationY: Math.PI / 2, params: { capacitanceUf: 10 } },
        // High-pass branch (bottom)
        { id: 'chp', type: 'capacitor', label: 'C_HP (10μF)', position: [-1.0, 0, 1.0], rotationY: 0, params: { capacitanceUf: 10 } },
        { id: 'rhp', type: 'resistor', label: 'R_HP (2.2kΩ)', position: [2.0, 0, 1.0], rotationY: Math.PI / 2, params: { resistance: 2200, powerRating: 0.25 } },
        { id: 'gnd1', type: 'ground', label: 'GND', position: [3.6, 0, 0.0], rotationY: 0, params: {} },
      ],
      wires: [
        w('w1', 'gen1', 'gnd', 'gnd1', 'gnd', '#1e293b'),
        w('w2', 'gen1', 'out', 'rlp', '1', '#f59e0b'),
        w('w3', 'rlp', '2', 'clp', '1', '#38bdf8'),
        w('w4', 'clp', '2', 'gnd1', 'gnd', '#1e293b'),
        w('w5', 'gen1', 'out', 'chp', '1', '#f59e0b'),
        w('w6', 'chp', '2', 'rhp', '1', '#22c55e'),
        w('w7', 'rhp', '2', 'gnd1', 'gnd', '#1e293b'),
      ],
    },
    recommendedInstruments: {
      sigGen: { enabled: true, waveform: 'sine', frequency: 7.23, amplitude: 5.0, dcOffset: 0, dutyCycle: 50 },
      scopeCh1: pin('rlp', '2'),
      scopeCh2: pin('chp', '2'),
      scopeTimebaseMs: 50,
      scopeCh1VDiv: 2,
      scopeCh2VDiv: 2,
    },
  },

  // =========================================================================
  // 28. 基础数字逻辑门组合实验（汽车一键启动安全互锁）
  // =========================================================================
  {
    id: 'exp_28_logic_combo',
    index: 28,
    title: '基础数字逻辑门组合实验（一键启动安全互锁）',
    enTitle: 'Combinational Digital Logic Gate Lab (Start Interlock)',
    category: '数字电子技术',
    difficulty: '基础',
    purpose: '用与门 (AND)、非门 (NOT) 搭建实车一键启动硬件安全互锁逻辑 Y = A · B · C′，完整验证多变量组合逻辑真值表。',
    requiredParts: ['5V 逻辑电源 ×1', '三路条件开关 SW_A(踩刹车)/SW_B(挂P档)/SW_C(高压故障) ×3', '下拉电阻 10kΩ ×3', '逻辑门 U1(AND)/U2(NOT)/U3(AND) ×3', '220Ω + 绿色允许启动 LED ×1'],
    schematicAscii: `
  [A: 踩刹车] ──▶ AND(U1) ──┐
  [B: 挂P档 ] ──▶           ├──▶ AND(U3) ──▶ [220Ω] ──▶ [允许启动绿灯 Y]
  [C: 故障信号] ─▶ NOT(U2) ──┘
  逻辑表达式: Y = A · B · C′  (仅当 刹车=1 且 P档=1 且 无故障C=0 时，允许启动灯点亮!)`,
    steps: [
      '三只输入开关分别接 +5V 并配 10kΩ 下拉电阻，确保开关断开时输入可靠为逻辑 0（0.0V），闭合为逻辑 1（5.0V）。',
      'U1（与门 AND）判断【踩刹车 A】与【挂 P 档 B】是否同时满足。',
      'U2（非门 NOT）对【故障报警信号 C】取反，只有无故障（C=0）时输出 1。',
      'U3（与门 AND）将 U1 与 U2 输出综合判决驱动绿色“允许启动”LED，逐一组合 8 种开关状态验证真值表！',
    ],
    principle: '组合逻辑电路任一时刻的输出仅取决于该时刻的输入组合：Y = A · B · C′。只有同时满足“踩下制动踏板（A=1）”、“挡位在 P/N 档（B=1）”且“系统无急停故障（C=0 → C′=1）”这 1 种安全组合（8 种中唯一 1 态），绿色起动使能灯才会点亮！',
    operationGuide: '默认 A=1、B=1、C=0（安全允许启动，绿灯亮）；试着闭合 SW_C 模拟发生故障（绿灯瞬间熄灭！），或松开 SW_A / SW_B 验证任意安全条件缺失即互锁禁止启动！也可把 U1 切换为 OR / XOR 探索其他门逻辑。',
    expectedResult: '8 组输入组合中仅 (A=1, B=1, C=0) 时 Y ≈ 4.9V、绿灯亮（~12mA）；其余 7 组组合 Y ≈ 0.05V、绿灯熄灭！',
    questions: [
      '为什么每个机械输入开关后面都必须接一只 10kΩ 下拉电阻到 GND？如果去掉下拉电阻会怎样？',
      '如何仅用一只 2 输入与非门（NAND）改接成一只非门（NOT）？',
    ],
    circuit: {
      version: 1,
      name: '28 基础数字逻辑门组合实验',
      breadboardEnabled: false,
      components: [
        { id: 'v5', type: 'dc_source', label: 'VCC (5V)', position: [-4.8, 0, -1.6], rotationY: 0, params: { voltage: 5 } },
        { id: 'sw_a', type: 'switch', label: 'SW_A (踩刹车=1)', position: [-3.2, 0, -1.5], rotationY: 0, params: { closed: true } },
        { id: 'sw_b', type: 'switch', label: 'SW_B (挂P档=1)', position: [-3.2, 0, 0.0], rotationY: 0, params: { closed: true } },
        { id: 'sw_c', type: 'switch', label: 'SW_C (故障=0)', position: [-3.2, 0, 1.5], rotationY: 0, params: { closed: false } },
        { id: 'ra', type: 'resistor', label: 'Ra下拉', position: [-1.6, 0, -1.8], rotationY: Math.PI / 2, params: { resistance: 10000, powerRating: 0.25 } },
        { id: 'rb', type: 'resistor', label: 'Rb下拉', position: [-1.6, 0, -0.3], rotationY: Math.PI / 2, params: { resistance: 10000, powerRating: 0.25 } },
        { id: 'rc', type: 'resistor', label: 'Rc下拉', position: [-1.6, 0, 1.5], rotationY: Math.PI / 2, params: { resistance: 10000, powerRating: 0.25 } },
        { id: 'u1', type: 'logic_gate', label: 'U1 (AND)', position: [0.2, 0, -0.9], rotationY: 0, params: { gateType: 'AND' } },
        { id: 'u2', type: 'logic_gate', label: 'U2 (NOT)', position: [0.2, 0, 1.3], rotationY: 0, params: { gateType: 'NOT' } },
        { id: 'u3', type: 'logic_gate', label: 'U3 (总AND)', position: [2.2, 0, 0.2], rotationY: 0, params: { gateType: 'AND' } },
        { id: 'rled', type: 'resistor', label: 'R_LED (220Ω)', position: [3.6, 0, 0.2], rotationY: 0, params: { resistance: 220, powerRating: 0.25 } },
        { id: 'led1', type: 'led', label: '允许启动LED', position: [4.6, 0, -0.8], rotationY: Math.PI / 2, params: { color: 'green', maxCurrentMa: 30 } },
        { id: 'gnd1', type: 'ground', label: 'GND', position: [-4.8, 0, 2.0], rotationY: 0, params: {} },
      ],
      wires: [
        w('w1', 'v5', 'neg', 'gnd1', 'gnd', '#1e293b'),
        // Power to switches & ICs
        w('w2', 'v5', 'pos', 'sw_a', '1', '#ef4444'),
        w('w3', 'v5', 'pos', 'sw_b', '1', '#ef4444'),
        w('w4', 'v5', 'pos', 'sw_c', '1', '#ef4444'),
        w('w5', 'v5', 'pos', 'u1', 'vcc', '#ef4444'),
        w('w6', 'v5', 'pos', 'u2', 'vcc', '#ef4444'),
        w('w7', 'v5', 'pos', 'u3', 'vcc', '#ef4444'),
        w('w8', 'u1', 'gnd', 'gnd1', 'gnd', '#1e293b'),
        w('w9', 'u2', 'gnd', 'gnd1', 'gnd', '#1e293b'),
        w('w10', 'u3', 'gnd', 'gnd1', 'gnd', '#1e293b'),
        // Switch inputs + pull-downs
        w('w11', 'sw_a', '2', 'ra', '1', '#f59e0b'),
        w('w12', 'ra', '2', 'gnd1', 'gnd', '#1e293b'),
        w('w13', 'sw_a', '2', 'u1', 'a', '#f59e0b'),
        w('w14', 'sw_b', '2', 'rb', '1', '#38bdf8'),
        w('w15', 'rb', '2', 'gnd1', 'gnd', '#1e293b'),
        w('w16', 'sw_b', '2', 'u1', 'b', '#38bdf8'),
        w('w17', 'sw_c', '2', 'rc', '1', '#a855f7'),
        w('w18', 'rc', '2', 'gnd1', 'gnd', '#1e293b'),
        w('w19', 'sw_c', '2', 'u2', 'a', '#a855f7'),
        // Combinational chain -> LED
        w('w20', 'u1', 'y', 'u3', 'a', '#22c55e'),
        w('w21', 'u2', 'y', 'u3', 'b', '#22c55e'),
        w('w22', 'u3', 'y', 'rled', '1', '#22c55e'),
        w('w23', 'rled', '2', 'led1', 'a', '#22c55e'),
        w('w24', 'led1', 'k', 'gnd1', 'gnd', '#1e293b'),
      ],
    },
    recommendedInstruments: {
      dmmRed: pin('u3', 'y'),
      dmmBlack: pin('gnd1', 'gnd'),
      dmmMode: 'dcv',
    },
  },
];
