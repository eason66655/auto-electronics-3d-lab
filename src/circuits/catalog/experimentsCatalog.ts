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
 * All 14 Automotive Electronics Specialized Preset Experiments.
 * Every circuit uses real electrical netlists solved live by CircuitSolver (MNA + Transient).
 */
export const EXPERIMENTS_CATALOG: ExperimentSpec[] = [
  // =========================================================================
  // 01. LED 点亮电路
  // =========================================================================
  {
    id: 'exp_01_led',
    index: 1,
    title: 'LED 点亮与限流电阻实验',
    enTitle: 'LED Illumination & Current-Limiting Circuit',
    category: '基础直流电路',
    difficulty: '基础',
    purpose: '掌握发光二极管（LED）的正向导通特性与串联限流电阻计算方法，理解约定电流与电子漂移方向的物理差异。',
    requiredParts: ['12V 直流电源 ×1', '拨动开关 ×1', '510Ω 限流电阻 ×1', '红色 LED ×1', '参考地 GND ×1'],
    schematicAscii: `
  [+12V] ──▶ [SW1 开关] ──▶ [R1 510Ω] ──▶ [LED1 A(+)▶K(-)] ──┐
                                                             │
  [GND ] ◀───────────────────────────────────────────────────┘`,
    steps: [
      '从电源正极（+）连接红色导线至开关 SW1 引脚 1。',
      '开关 SW1 引脚 2 连接至限流电阻 R1（510Ω）引脚 1。',
      '电阻 R1 引脚 2 连接至 LED 阳极 A（+）。',
      'LED 阴极 K（-）通过黑色导线回接电源负极与参考地 GND。',
    ],
    principle: '红色 LED 正向导通压降 Vf ≈ 1.9V，最大安全电流约 20–30mA。根据基尔霍夫电压定律与欧姆定律：I = (Vcc - Vf) / R1 = (12 - 1.9) / 510 ≈ 19.8 mA。若撤去限流电阻，过大的正向电流将烧毁 PN 结。',
    operationGuide: '点击工作台上的开关 SW1 切换通断；尝试在右侧属性栏将 R1 阻值分别改为 200Ω、1kΩ、3kΩ，观察 LED 亮度与实时电流读数；可尝试将 R1 改为 20Ω 观察系统“参数超限”报警。',
    expectedResult: '开关闭合后 LED 稳定点亮，回路电流约 19.5 mA，LED 压降约 2.0 V，电阻分压约 10.0 V（满足 U_R + U_LED = 12 V）。',
    questions: [
      '若改用蓝色 LED（Vf ≈ 3.1V）且仍希望工作电流维持在 15mA，12V 电源下应选多大限流电阻？',
      '若将 LED 正负极反接，是否会引起电源短路？为什么？',
    ],
    circuit: {
      version: 1,
      name: '01 LED 点亮电路',
      breadboardEnabled: false,
      components: [
        { id: 'v1', type: 'dc_source', label: 'V1 (12V)', position: [-3.5, 0, 0.5], rotationY: 0, params: { voltage: 12 } },
        { id: 'sw1', type: 'switch', label: 'SW1', position: [-1.5, 0, -1.0], rotationY: 0, params: { closed: true } },
        { id: 'r1', type: 'resistor', label: 'R1 (510Ω)', position: [0.8, 0, -1.0], rotationY: 0, params: { resistance: 510, powerRating: 0.5 } },
        { id: 'led1', type: 'led', label: 'LED1', position: [2.8, 0, 0.2], rotationY: Math.PI / 2, params: { color: 'red', maxCurrentMa: 30 } },
        { id: 'gnd1', type: 'ground', label: 'GND', position: [-3.5, 0, 2.0], rotationY: 0, params: {} },
      ],
      wires: [
        w('w1', 'v1', 'pos', 'sw1', '1', '#ef4444'),
        w('w2', 'sw1', '2', 'r1', '1', '#ef4444'),
        w('w3', 'r1', '2', 'led1', 'a', '#f59e0b'),
        w('w4', 'led1', 'k', 'v1', 'neg', '#1e293b'),
        w('w5', 'v1', 'neg', 'gnd1', 'gnd', '#1e293b'),
      ],
    },
    recommendedInstruments: {
      dmmRed: pin('led1', 'a'),
      dmmBlack: pin('led1', 'k'),
      dmmMode: 'dcv',
    },
  },

  // =========================================================================
  // 02. 电阻串并联实验
  // =========================================================================
  {
    id: 'exp_02_series_parallel',
    index: 2,
    title: '电阻串并联与基尔霍夫定律验证',
    enTitle: 'Series-Parallel Resistors & KCL/KVL Verification',
    category: '基础直流电路',
    difficulty: '基础',
    purpose: '通过万用表实测混联电阻网络的节点电压与各支路电流，定量验证欧姆定律、KCL（节点电流定律）与 KVL（回路电压定律）。',
    requiredParts: ['12V 直流电源 ×1', '1kΩ 电阻 R1 ×1', '2kΩ 电阻 R2 ×1', '2kΩ 电阻 R3 ×1', '参考地 GND ×1'],
    schematicAscii: `
                     ┌──▶ [R2 2kΩ] ──┐
  [+12V] ─▶ [R1 1kΩ] ┼               ┼──▶ [GND]
                     └──▶ [R3 2kΩ] ──┘`,
    steps: [
      '电源正极连接至串联电阻 R1（1kΩ）的引脚 1。',
      'R1 引脚 2 形成中间分压节点 A，分别连接至 R2（2kΩ）与 R3（2kΩ）的引脚 1。',
      'R2 与 R3 的引脚 2 共同回接至电源负极与参考地 GND。',
    ],
    principle: 'R2 与 R3 并联等效阻值 R_23 = (2k×2k)/(2k+2k) = 1kΩ；总等效电阻 R_total = R1 + R_23 = 2kΩ。总电流 I_1 = 12V / 2kΩ = 6.0mA，节点 A 电压 U_A = 6.0V，并联支路分流 I_2 = I_3 = 3.0mA，严格满足 I_1 = I_2 + I_3。',
    operationGuide: '使用数字万用表测量 R1 两端与节点 A 对地电压；点击各电阻查看实时电流与功耗；修改 R3 为 6kΩ 观察分压比与支路分流如何实时重新平衡。',
    expectedResult: 'U(R1) = 6.00V，U(R2) = U(R3) = 6.00V；I(R1) = 6.00mA，I(R2) = I(R3) = 3.00mA，KCL 误差 < 0.1%。',
    questions: [
      '若断开 R3 支路，节点 A 的电位会升高还是降低？具体变为多少伏？',
      '汽车传感器常采用上拉电阻分压采集，并联一个低阻输入负载会产生什么“负载效应”？',
    ],
    circuit: {
      version: 1,
      name: '02 电阻串并联实验',
      breadboardEnabled: false,
      components: [
        { id: 'v1', type: 'dc_source', label: 'V1 (12V)', position: [-3.8, 0, 0.4], rotationY: 0, params: { voltage: 12 } },
        { id: 'r1', type: 'resistor', label: 'R1 (1kΩ)', position: [-1.2, 0, -0.8], rotationY: 0, params: { resistance: 1000, powerRating: 0.5 } },
        { id: 'r2', type: 'resistor', label: 'R2 (2kΩ)', position: [1.8, 0, -1.4], rotationY: 0, params: { resistance: 2000, powerRating: 0.5 } },
        { id: 'r3', type: 'resistor', label: 'R3 (2kΩ)', position: [1.8, 0, 0.4], rotationY: 0, params: { resistance: 2000, powerRating: 0.5 } },
        { id: 'gnd1', type: 'ground', label: 'GND', position: [-3.8, 0, 1.8], rotationY: 0, params: {} },
      ],
      wires: [
        w('w1', 'v1', 'pos', 'r1', '1', '#ef4444'),
        w('w2', 'r1', '2', 'r2', '1', '#f59e0b'),
        w('w3', 'r1', '2', 'r3', '1', '#f59e0b'),
        w('w4', 'r2', '2', 'r3', '2', '#1e293b'),
        w('w5', 'r3', '2', 'v1', 'neg', '#1e293b'),
        w('w6', 'v1', 'neg', 'gnd1', 'gnd', '#1e293b'),
      ],
    },
    recommendedInstruments: {
      dmmRed: pin('r1', '2'),
      dmmBlack: pin('gnd1', 'gnd'),
      dmmMode: 'dcv',
    },
  },

  // =========================================================================
  // 03. RC 充放电实验
  // =========================================================================
  {
    id: 'exp_03_rc',
    index: 3,
    title: 'RC 暂态充放电与时间常数实验',
    enTitle: 'RC Transient Charging & Discharging Lab',
    category: '动态暂态电路',
    difficulty: '基础',
    purpose: '通过双通道示波器实时观测电容电压的指数充放电曲线，验证时间常数 τ = R·C 对响应速度的影响。',
    requiredParts: ['信号发生器 (方波) ×1', '1kΩ 电阻 ×1', '220μF 电解电容 ×1', '参考地 GND ×1'],
    schematicAscii: `
  [GEN 方波 0-10V 1Hz] ──▶ [R1 1kΩ] ──┬──▶ CH2 (Vc)
                                      │
                                  [EC1 220μF]
                                      │
  [GND] ──────────────────────────────┴──▶ 接地`,
    steps: [
      '信号发生器设置为方波/PWM 输出（0→10V，频率 1Hz），OUT 端连接电阻 R1（1kΩ）。',
      'R1 另一端连接电解电容 EC1（220μF）正极（+）。',
      '电容负极（-）回接信号发生器 GND 与参考地。',
      '示波器 CH1 接输入激励端（GEN OUT），CH2 接电容正极观测 Vc(t)。',
    ],
    principle: '一阶 RC 电路时间常数 τ = R·C = 1000Ω × 220μF = 0.22 s。充电阶段 Vc(t) = V·(1 - e^(-t/τ))，经过 1τ 充至 63.2%，3τ 达 95%；低电平时电容通过电阻按 e^(-t/τ) 指数放电。',
    operationGuide: '观察 3D 电解电容表面电量柱随充放电实时升降，同时在示波器中对比黄色输入方波（CH1）与青色电容指数波形（CH2）；改变 R1 或电容量验证时间常数变化。',
    expectedResult: 'CH2 呈现标准指数上升/下降充放电曲线，约 0.22s 时电压达到 6.3V 左右，3D 电容充放电环同步脉动。',
    questions: [
      '汽车 ECU 传感器输入端为何常加入小型 RC 低通滤波器？τ 取过大有何副作用？',
      '如果将电解电容反接在此电路中，为什么会产生安全隐患？',
    ],
    circuit: {
      version: 1,
      name: '03 RC 充放电实验',
      breadboardEnabled: false,
      components: [
        { id: 'gen1', type: 'sig_gen', label: 'GEN1', position: [-3.4, 0, 0.2], rotationY: 0, params: {} },
        { id: 'r1', type: 'resistor', label: 'R1 (1kΩ)', position: [-0.6, 0, -0.8], rotationY: 0, params: { resistance: 1000, powerRating: 0.5 } },
        { id: 'c1', type: 'electrolytic_cap', label: 'EC1 (220μF)', position: [2.0, 0, 0.0], rotationY: Math.PI / 2, params: { capacitanceUf: 220, voltageRating: 25 } },
        { id: 'gnd1', type: 'ground', label: 'GND', position: [-3.4, 0, 1.8], rotationY: 0, params: {} },
      ],
      wires: [
        w('w1', 'gen1', 'out', 'r1', '1', '#f59e0b'),
        w('w2', 'r1', '2', 'c1', 'pos', '#38bdf8'),
        w('w3', 'c1', 'neg', 'gen1', 'gnd', '#1e293b'),
        w('w4', 'gen1', 'gnd', 'gnd1', 'gnd', '#1e293b'),
      ],
    },
    recommendedInstruments: {
      sigGen: { enabled: true, waveform: 'pwm', frequency: 1.0, amplitude: 10, dcOffset: 0, dutyCycle: 50 },
      scopeCh1: pin('gen1', 'out'),
      scopeCh2: pin('c1', 'pos'),
      scopeTimebaseMs: 200,
      scopeCh1VDiv: 5,
      scopeCh2VDiv: 5,
    },
  },

  // =========================================================================
  // 04. 二极管单向导电与半波整流实验
  // =========================================================================
  {
    id: 'exp_04_diode',
    index: 4,
    title: '二极管单向导电与半波整流实验',
    enTitle: 'Diode Unidirectional Conduction & Half-Wave Rectifier',
    category: '半导体器件',
    difficulty: '基础',
    purpose: '验证硅二极管正向导通（压降约 0.7V）、反向截止的单向导电特性，理解汽车交流发电机整流原理。',
    requiredParts: ['交流电源 (8V/3Hz) ×1', '1N4007 二极管 ×1', '1kΩ 负载电阻 ×1', '参考地 GND ×1'],
    schematicAscii: `
  [VAC 8Vp 3Hz] ──▶ [D1 1N4007 A▶K] ──┬──▶ CH2 (整流输出)
                                      │
                                  [R1 1kΩ]
                                      │
  [GND] ──────────────────────────────┴──▶ 接地`,
    steps: [
      '交流电源 L(~) 接二极管 D1 阳极 A。',
      '二极管阴极 K（银环侧）接负载电阻 R1（1kΩ）。',
      'R1 另一端回接交流电源 N(~) 及参考地 GND。',
      '示波器 CH1 观测原始交流输入，CH2 观测负载两端整流波形。',
    ],
    principle: '当交流电压处于正半周且高于约 0.7V 时，二极管 PN 结正偏导通，负载获得正弦正半波（峰值比输入低约 0.7V）；负半周二极管反偏截止，输出电压钳位在 0V。',
    operationGuide: '观察示波器 CH1（完整正弦波）与 CH2（削去负半周的脉动直流）对比；可再拖入一颗电解电容并联在 R1 两端观察平滑滤波效果！',
    expectedResult: 'CH2 仅保留正向半波，峰值约 7.3V，负半周严格为 0V；导线电流粒子仅在正半周单向脉冲流动。',
    questions: [
      '为什么整流输出的峰值电压比输入交流峰值少了约 0.7V？',
      '汽车三相交流发电机为何采用六管全波桥式整流而非单管半波整流？',
    ],
    circuit: {
      version: 1,
      name: '04 二极管单向导电实验',
      breadboardEnabled: false,
      components: [
        { id: 'ac1', type: 'ac_source', label: 'VAC1 (8V/3Hz)', position: [-3.4, 0, 0.2], rotationY: 0, params: { amplitude: 8, frequency: 3 } },
        { id: 'd1', type: 'diode', label: 'D1 (1N4007)', position: [-0.7, 0, -0.8], rotationY: 0, params: { vf: 0.7 } },
        { id: 'r1', type: 'resistor', label: 'RL (1kΩ)', position: [2.0, 0, 0.0], rotationY: Math.PI / 2, params: { resistance: 1000, powerRating: 0.5 } },
        { id: 'gnd1', type: 'ground', label: 'GND', position: [-3.4, 0, 1.8], rotationY: 0, params: {} },
      ],
      wires: [
        w('w1', 'ac1', 'pos', 'd1', 'a', '#f59e0b'),
        w('w2', 'd1', 'k', 'r1', '1', '#38bdf8'),
        w('w3', 'r1', '2', 'ac1', 'neg', '#1e293b'),
        w('w4', 'ac1', 'neg', 'gnd1', 'gnd', '#1e293b'),
      ],
    },
    recommendedInstruments: {
      scopeCh1: pin('ac1', 'pos'),
      scopeCh2: pin('r1', '1'),
      scopeTimebaseMs: 100,
      scopeCh1VDiv: 5,
      scopeCh2VDiv: 5,
    },
  },

  // =========================================================================
  // 05. 稳压二极管稳压实验
  // =========================================================================
  {
    id: 'exp_05_zener',
    index: 5,
    title: '稳压二极管并联稳压实验',
    enTitle: 'Zener Diode Voltage Regulation Lab',
    category: '半导体器件',
    difficulty: '基础',
    purpose: '理解稳压管反向齐纳击穿稳压机制，通过调节可调直流电源输入电压验证稳压输出能力。',
    requiredParts: ['可调直流电源 PSU ×1', '220Ω 限流电阻 ×1', '5.1V 稳压管 ZD1 ×1', '1kΩ 负载电阻 ×1', '参考地 GND ×1'],
    schematicAscii: `
  [PSU 0-24V] ──▶ [R1 220Ω] ──┬──▶ Vout ≈ 5.1V
                              ├─── [ZD1 K(-) ▲ A(+)] (反接稳压)
                              └─── [RL 1kΩ]
  [GND] ──────────────────────┴───▶ 接地`,
    steps: [
      '将可调电源 V+ 接入限流电阻 R1（220Ω）。',
      '稳压管 ZD1（5.1V）反向接入：阴极 K 接稳压输出节点，阳极 A 接地。',
      '负载电阻 RL（1kΩ）并联在稳压管两端，万用表红黑表笔测量负载电压。',
    ],
    principle: '当输入电源高于 5.1V 时，稳压管进入可逆反向齐纳击穿区，将节点电压牢牢钳位在约 5.1V–5.3V；多余的输入电压降落在串联电阻 R1 上，确保汽车电子基准电压不受电瓶电压波动（9–15V）影响。',
    operationGuide: '在右侧「直流稳压电源」面板中将输出电压从 4V 逐步调至 9V、12V、16V，观察万用表读数在高于 6.5V 后如何稳定保持在 ~5.2V 附近！',
    expectedResult: '输入电压 12V 时，负载输出电压稳定在约 5.20V，稳压管分流约 26mA，负载电流约 5.2mA。',
    questions: [
      '如果去掉限流电阻 R1 直接把稳压管并联到 12V 电源两端会发生什么？',
      '当输入电源降至 4.0V（低于 Vz）时，输出电压由哪两个元件分压决定？',
    ],
    circuit: {
      version: 1,
      name: '05 稳压二极管稳压实验',
      breadboardEnabled: false,
      components: [
        { id: 'psu1', type: 'bench_psu', label: 'PSU1', position: [-3.6, 0, 0.2], rotationY: 0, params: {} },
        { id: 'r1', type: 'resistor', label: 'R1 (220Ω)', position: [-1.0, 0, -0.8], rotationY: 0, params: { resistance: 220, powerRating: 1.0 } },
        { id: 'zd1', type: 'zener', label: 'ZD1 (5.1V)', position: [1.0, 0, 0.2], rotationY: -Math.PI / 2, params: { vz: 5.1 } },
        { id: 'rl', type: 'resistor', label: 'RL (1kΩ)', position: [2.8, 0, 0.2], rotationY: Math.PI / 2, params: { resistance: 1000, powerRating: 0.5 } },
        { id: 'gnd1', type: 'ground', label: 'GND', position: [-3.6, 0, 1.8], rotationY: 0, params: {} },
      ],
      wires: [
        w('w1', 'psu1', 'pos', 'r1', '1', '#ef4444'),
        w('w2', 'r1', '2', 'zd1', 'k', '#38bdf8'),
        w('w3', 'zd1', 'k', 'rl', '1', '#38bdf8'),
        w('w4', 'zd1', 'a', 'rl', '2', '#1e293b'),
        w('w5', 'zd1', 'a', 'psu1', 'neg', '#1e293b'),
        w('w6', 'psu1', 'neg', 'gnd1', 'gnd', '#1e293b'),
      ],
    },
    recommendedInstruments: {
      psu: { enabled: true, targetVoltage: 12, currentLimit: 1.0 },
      dmmRed: pin('rl', '1'),
      dmmBlack: pin('gnd1', 'gnd'),
      dmmMode: 'dcv',
    },
  },

  // =========================================================================
  // 06. NPN 三极管低边开关实验
  // =========================================================================
  {
    id: 'exp_06_npn',
    index: 6,
    title: 'NPN 三极管低边开关控制实验',
    enTitle: 'NPN Transistor Low-Side Switch Lab',
    category: '半导体器件',
    difficulty: '基础',
    purpose: '掌握汽车 ECU 低边驱动原理：用微弱基极控制电流 Ib 控制集电极较大负载电流 Ic，理解截止区与饱和区。',
    requiredParts: ['12V 直流电源 ×1', '控制开关 SW1 ×1', '10kΩ 基极电阻 ×1', 'NPN 三极管 ×1', '470Ω 限流电阻 ×1', '绿色 LED ×1'],
    schematicAscii: `
  [+12V] ─┬─▶ [SW1] ─▶ [Rb 10kΩ] ─▶ B(NPN)
          │                         C ◀─ [LED1] ◀─ [Rc 470Ω] ─┘
          └──────────────────────── E ──▶ [GND]`,
    steps: [
      '12V 正极分两路：控制支路经 SW1 与基极电阻 Rb（10kΩ）接 NPN 基极 B。',
      '负载支路经 Rc（470Ω）与 LED 阳极/阴极接入 NPN 集电极 C。',
      'NPN 发射极 E 直接接地（GND）。',
    ],
    principle: 'SW1 闭合时，基极获得约 1.13mA 偏置电流（Vbe ≈ 0.7V）；β·Ib（≈135mA）远大于负载饱和电流（≈21mA），三极管迅速进入饱和导通区（Vce ≈ 0.15V），LED 亮起；SW1 断开时 Ib = 0，三极管截止熄灭。',
    operationGuide: '点击开关 SW1 切换基极激励，点击 NPN 三极管观察 Ib 与 Ic 的放大倍数及 Vce 饱和压降变化。',
    expectedResult: '开关闭合时 Ib ≈ 1.1mA、Ic ≈ 21mA、Vce ≈ 0.15V、LED 明亮；开关断开时 Ic ≈ 0mA、Vce ≈ 12V。',
    questions: [
      '为什么基极回路必须串联 10kΩ 电阻 Rb，不能把 12V 直接接到三极管基极？',
      '汽车喷油器与继电器驱动为何普遍采用“低边开关”控制方式？',
    ],
    circuit: {
      version: 1,
      name: '06 NPN 三极管开关实验',
      breadboardEnabled: false,
      components: [
        { id: 'v1', type: 'dc_source', label: 'V1 (12V)', position: [-3.8, 0, 0.2], rotationY: 0, params: { voltage: 12 } },
        { id: 'sw1', type: 'switch', label: 'SW1 (控制)', position: [-1.8, 0, 0.8], rotationY: 0, params: { closed: true } },
        { id: 'rb', type: 'resistor', label: 'Rb (10kΩ)', position: [-0.2, 0, 0.8], rotationY: 0, params: { resistance: 10000, powerRating: 0.25 } },
        { id: 'q1', type: 'npn', label: 'Q1 (NPN)', position: [1.6, 0, 0.4], rotationY: 0, params: { beta: 120 } },
        { id: 'rc', type: 'resistor', label: 'Rc (470Ω)', position: [0.0, 0, -1.2], rotationY: 0, params: { resistance: 470, powerRating: 0.5 } },
        { id: 'led1', type: 'led', label: 'LED1', position: [2.2, 0, -1.2], rotationY: 0, params: { color: 'green', maxCurrentMa: 30 } },
        { id: 'gnd1', type: 'ground', label: 'GND', position: [-3.8, 0, 1.8], rotationY: 0, params: {} },
      ],
      wires: [
        w('w1', 'v1', 'pos', 'sw1', '1', '#ef4444'),
        w('w2', 'sw1', '2', 'rb', '1', '#f59e0b'),
        w('w3', 'rb', '2', 'q1', 'b', '#38bdf8'),
        w('w4', 'v1', 'pos', 'rc', '1', '#ef4444'),
        w('w5', 'rc', '2', 'led1', 'a', '#ef4444'),
        w('w6', 'led1', 'k', 'q1', 'c', '#22c55e'),
        w('w7', 'q1', 'e', 'v1', 'neg', '#1e293b'),
        w('w8', 'v1', 'neg', 'gnd1', 'gnd', '#1e293b'),
      ],
    },
    recommendedInstruments: {
      dmmRed: pin('q1', 'c'),
      dmmBlack: pin('q1', 'e'),
      dmmMode: 'dcv',
    },
  },

  // =========================================================================
  // 07. PNP 三极管高边开关实验
  // =========================================================================
  {
    id: 'exp_07_pnp',
    index: 7,
    title: 'PNP 三极管高边开关控制实验',
    enTitle: 'PNP Transistor High-Side Switch Lab',
    category: '半导体器件',
    difficulty: '基础',
    purpose: '对比 NPN 与 PNP 三极管偏置极性差异，掌握拉低基极触发高边导通的汽车电源控制方式。',
    requiredParts: ['12V 直流电源 ×1', 'PNP 三极管 ×1', '10kΩ 基极下拉电阻 ×1', '控制开关 SW1 ×1', '470Ω 限流电阻 ×1', '黄色 LED ×1'],
    schematicAscii: `
  [+12V] ──▶ E(PNP)
               B ──▶ [Rb 10kΩ] ──▶ [SW1] ──▶ [GND]
               C ──▶ [Rc 470Ω] ──▶ [LED1] ──▶ [GND]`,
    steps: [
      '将 PNP 三极管发射极 E 直接连接 12V 正电源。',
      '基极 B 串联 Rb（10kΩ）经控制开关 SW1 接至地（低电平有效触发）。',
      '集电极 C 经限流电阻 Rc（470Ω）与 LED 阳极/阴极接地。',
    ],
    principle: 'PNP 导通条件为发射结正偏（Ve - Vb ≥ 0.7V）。当 SW1 闭合将基极拉向低电平时，电流从发射极流向基极，引发发射极至集电极大电流导通，实现“负载接地、电源端开关”的高边驱动。',
    operationGuide: '切换 SW1 通断状态，对比观察 PNP 发射极电流流向与基极拉低电流方向（可开启电子漂移对比）。',
    expectedResult: 'SW1 闭合时 PNP 饱和导通（Vec ≈ 0.15V），黄色 LED 点亮（约 21mA）；SW1 断开时完全截止。',
    questions: [
      '汽车大灯或雨刮等壳体直接搭铁的负载，为何必须采用 PNP / P-MOSFET 高边开关而非低边开关？',
    ],
    circuit: {
      version: 1,
      name: '07 PNP 三极管开关实验',
      breadboardEnabled: false,
      components: [
        { id: 'v1', type: 'dc_source', label: 'V1 (12V)', position: [-3.8, 0, 0.2], rotationY: 0, params: { voltage: 12 } },
        { id: 'q1', type: 'pnp', label: 'Q1 (PNP)', position: [-0.8, 0, -0.8], rotationY: 0, params: { beta: 120 } },
        { id: 'rb', type: 'resistor', label: 'Rb (10kΩ)', position: [-0.8, 0, 0.8], rotationY: 0, params: { resistance: 10000, powerRating: 0.25 } },
        { id: 'sw1', type: 'switch', label: 'SW1 (下拉)', position: [1.2, 0, 0.8], rotationY: 0, params: { closed: true } },
        { id: 'rc', type: 'resistor', label: 'Rc (470Ω)', position: [1.4, 0, -1.0], rotationY: 0, params: { resistance: 470, powerRating: 0.5 } },
        { id: 'led1', type: 'led', label: 'LED1', position: [3.2, 0, -0.2], rotationY: Math.PI / 2, params: { color: 'yellow', maxCurrentMa: 30 } },
        { id: 'gnd1', type: 'ground', label: 'GND', position: [-3.8, 0, 1.8], rotationY: 0, params: {} },
      ],
      wires: [
        w('w1', 'v1', 'pos', 'q1', 'e', '#ef4444'),
        w('w2', 'q1', 'b', 'rb', '1', '#38bdf8'),
        w('w3', 'rb', '2', 'sw1', '1', '#38bdf8'),
        w('w4', 'sw1', '2', 'v1', 'neg', '#1e293b'),
        w('w5', 'q1', 'c', 'rc', '1', '#f59e0b'),
        w('w6', 'rc', '2', 'led1', 'a', '#f59e0b'),
        w('w7', 'led1', 'k', 'v1', 'neg', '#1e293b'),
        w('w8', 'v1', 'neg', 'gnd1', 'gnd', '#1e293b'),
      ],
    },
    recommendedInstruments: {
      dmmRed: pin('q1', 'e'),
      dmmBlack: pin('q1', 'c'),
      dmmMode: 'dcv',
    },
  },

  // =========================================================================
  // 08. MOSFET 驱动直流电机实验
  // =========================================================================
  {
    id: 'exp_08_mosfet_motor',
    index: 8,
    title: 'N-MOSFET 功率驱动直流电机实验',
    enTitle: 'N-MOSFET Power Motor Drive & Flyback Protection',
    category: '功率驱动',
    difficulty: '进阶',
    purpose: '掌握电压控制型功率 MOSFET 驱动大电流直流电机的方法，理解栅极下拉电阻与并联续流二极管的作用。',
    requiredParts: ['12V 车载蓄电池 ×1', '控制开关 SW1 ×1', '10kΩ 栅极下拉电阻 ×1', 'N-MOSFET (IRFZ44N) ×1', '车用直流电机 ×1', '续流二极管 1N4007 ×1'],
    schematicAscii: `
  [BAT 12.6V] ─┬─▶ [电机 M] ──┬─▶ D(N-MOS)
               ├─▶ [D1 续流▲]─┘   S ──▶ [GND]
               └─▶ [SW1] ─┬─▶ G(N-MOS)
                          └─▶ [Rpd 10kΩ] ─▶ [GND]`,
    steps: [
      '车载蓄电池正极接直流电机 M+，电机 M- 接 N-MOSFET 漏极 D，源极 S 接地。',
      '续流二极管 D1 反向并联在电机两端（阴极 K 接正极、阳极 A 接漏极 D），吸收关断反峰。',
      '控制开关 SW1 连接正极至栅极 G，同时在栅极 G 与地之间接入 10kΩ 下拉电阻防止栅极悬空误导通。',
    ],
    principle: 'MOSFET 为电压型控制器件，栅极几乎不消耗稳态电流。当 Vgs > Vth（2.2V）时沟道电阻降至 0.15Ω，电机获得近满压驱动高速旋转；断开 SW1 后下拉电阻迅速泄放栅极电荷实现可靠关断。',
    operationGuide: '点击开关 SW1 控制电机启停，观察 3D 电机转轴加速与惯性减速过程；查看 MOSFET 压降 Vds 与导通功耗。',
    expectedResult: '开关闭合时 Vgs ≈ 12.5V、Vds < 0.2V、电机全速正转；开关断开后栅极被拉回 0V，电机平稳停转。',
    questions: [
      '为什么功率 MOSFET 栅极必须加一个 10kΩ 下拉电阻？如果不加，断开开关时会发生什么？',
      '续流二极管 D1 若不慎正接并联在电机两端会造成什么故障？',
    ],
    circuit: {
      version: 1,
      name: '08 MOSFET 驱动电机实验',
      breadboardEnabled: false,
      components: [
        { id: 'bat1', type: 'battery', label: 'BAT (12.6V)', position: [-3.8, 0, 0.3], rotationY: 0, params: { voltage: 12.6, internalResistance: 0.15 } },
        { id: 'sw1', type: 'switch', label: 'SW1 (栅极)', position: [-1.4, 0, 1.0], rotationY: 0, params: { closed: true } },
        { id: 'rpd', type: 'resistor', label: 'Rpd (10kΩ)', position: [0.3, 0, 1.6], rotationY: 0, params: { resistance: 10000, powerRating: 0.25 } },
        { id: 'm1', type: 'nmos', label: 'M1 (IRFZ44N)', position: [1.6, 0, 0.5], rotationY: 0, params: { vth: 2.2, rdsOn: 0.15 } },
        { id: 'mot1', type: 'dc_motor', label: 'MOTOR1', position: [2.2, 0, -1.2], rotationY: 0, params: { armatureResistance: 12, nominalVoltage: 12 } },
        { id: 'd1', type: 'diode', label: 'D1 (续流)', position: [-0.2, 0, -1.4], rotationY: Math.PI, params: { vf: 0.7 } },
        { id: 'gnd1', type: 'ground', label: 'GND', position: [-3.8, 0, 2.0], rotationY: 0, params: {} },
      ],
      wires: [
        w('w1', 'bat1', 'pos', 'mot1', 'pos', '#ef4444'),
        w('w2', 'mot1', 'neg', 'm1', 'd', '#f97316'),
        w('w3', 'bat1', 'pos', 'd1', 'k', '#ef4444'),
        w('w4', 'd1', 'a', 'mot1', 'neg', '#f97316'),
        w('w5', 'bat1', 'pos', 'sw1', '1', '#ef4444'),
        w('w6', 'sw1', '2', 'm1', 'g', '#38bdf8'),
        w('w7', 'm1', 'g', 'rpd', '1', '#38bdf8'),
        w('w8', 'rpd', '2', 'bat1', 'neg', '#1e293b'),
        w('w9', 'm1', 's', 'bat1', 'neg', '#1e293b'),
        w('w10', 'bat1', 'neg', 'gnd1', 'gnd', '#1e293b'),
      ],
    },
    recommendedInstruments: {
      dmmRed: pin('mot1', 'pos'),
      dmmBlack: pin('mot1', 'neg'),
      dmmMode: 'dcv',
    },
  },

  // =========================================================================
  // 09. LM358 运算放大器同相放大实验
  // =========================================================================
  {
    id: 'exp_09_lm358',
    index: 9,
    title: 'LM358 运算放大器同相比例放大实验',
    enTitle: 'LM358 Non-Inverting Amplifier Lab',
    category: '集成电路与运放',
    difficulty: '进阶',
    purpose: '基于深度负反馈“虚短/虚断”原理，实测同相比例放大器增益 Av = 1 + Rf / R1 及电源轨限幅特性。',
    requiredParts: ['12V 直流电源 (供电) ×1', '信号发生器 (1.5V 正弦/直流) ×1', 'LM358 运放 ×1', '1kΩ 电阻 R1 ×1', '2kΩ 反馈电阻 Rf ×1'],
    schematicAscii: `
  [GEN 1V+1.5V] ──▶ IN+(3) ┌────────┐
                           │ LM358  │──▶ OUT(1) ──┬──▶ CH2 (Av = 3×)
                  ┌▶ IN-(2)└────────┘             │
                  ├──────── [Rf 2kΩ] ─────────────┘
                  └──────── [R1 1kΩ] ──▶ [GND]`,
    steps: [
      '12V 直流电源正极接入 LM358 Pin 8（VCC），负极接入 Pin 4（GND）与参考地。',
      '信号发生器输出偏置正弦信号（中心 1.5V，幅值 1.0V）接入同相输入端 Pin 3（IN+）。',
      '反馈电阻 Rf（2kΩ）跨接在输出端 Pin 1（OUT）与反相输入端 Pin 2（IN-）之间，R1（1kΩ）连接 Pin 2 与地。',
    ],
    principle: '负反馈迫使 IN- 电压紧跟 IN+（虚短），输入电流近零（虚断），故输出电压 Vout = Vin × (1 + Rf / R1) = 3 × Vin。当输入 1.5V ± 1.0V（0.5–2.5V）时，输出线性放大为 4.5V ± 3.0V（1.5–7.5V）。',
    operationGuide: '在示波器中直接对比 CH1（输入波形）与 CH2（精确 3 倍放大波形）；尝试将 Rf 改为 5kΩ（6 倍增益）观察顶部接近 10.8V 时的运放饱和削顶现象！',
    expectedResult: 'CH2 幅值严格为 CH1 的 3.00 倍且完全同相；直流均值由 1.50V 放大至 4.50V。',
    questions: [
      '为什么 LM358 在 12V 单电源供电时，输出最高只能升至约 10.8V 而非 12.0V？',
      '若将 Rf 替换为导线短路、去掉 R1，此电路将变成什么功能电路？在传感器采集中有何用途？',
    ],
    circuit: {
      version: 1,
      name: '09 LM358 运算放大器放大实验',
      breadboardEnabled: false,
      components: [
        { id: 'vcc', type: 'dc_source', label: 'VCC (12V)', position: [-3.8, 0, -1.4], rotationY: 0, params: { voltage: 12 } },
        { id: 'gen1', type: 'sig_gen', label: 'VIN (GEN)', position: [-3.8, 0, 1.0], rotationY: 0, params: {} },
        { id: 'u1', type: 'lm358', label: 'U1 (LM358)', position: [0.2, 0, 0.0], rotationY: 0, params: { gainOpenLoop: 20000 } },
        { id: 'rf', type: 'resistor', label: 'Rf (2kΩ)', position: [0.4, 0, 1.6], rotationY: 0, params: { resistance: 2000, powerRating: 0.25 } },
        { id: 'r1', type: 'resistor', label: 'R1 (1kΩ)', position: [2.6, 0, 1.6], rotationY: 0, params: { resistance: 1000, powerRating: 0.25 } },
        { id: 'rl', type: 'resistor', label: 'RL (10kΩ)', position: [3.0, 0, -0.4], rotationY: Math.PI / 2, params: { resistance: 10000, powerRating: 0.25 } },
        { id: 'gnd1', type: 'ground', label: 'GND', position: [-1.8, 0, 2.0], rotationY: 0, params: {} },
      ],
      wires: [
        w('w1', 'vcc', 'pos', 'u1', 'vcc', '#ef4444'),
        w('w2', 'vcc', 'neg', 'gnd1', 'gnd', '#1e293b'),
        w('w3', 'u1', 'gnd', 'gnd1', 'gnd', '#1e293b'),
        w('w4', 'gen1', 'gnd', 'gnd1', 'gnd', '#1e293b'),
        w('w5', 'gen1', 'out', 'u1', 'in_p', '#f59e0b'),
        w('w6', 'u1', 'out', 'rf', '1', '#38bdf8'),
        w('w7', 'rf', '2', 'u1', 'in_n', '#22c55e'),
        w('w8', 'u1', 'in_n', 'r1', '1', '#22c55e'),
        w('w9', 'r1', '2', 'gnd1', 'gnd', '#1e293b'),
        w('w10', 'u1', 'out', 'rl', '1', '#38bdf8'),
        w('w11', 'rl', '2', 'gnd1', 'gnd', '#1e293b'),
      ],
    },
    recommendedInstruments: {
      sigGen: { enabled: true, waveform: 'sine', frequency: 2.0, amplitude: 1.0, dcOffset: 1.5, dutyCycle: 50 },
      scopeCh1: pin('gen1', 'out'),
      scopeCh2: pin('u1', 'out'),
      scopeTimebaseMs: 100,
      scopeCh1VDiv: 2,
      scopeCh2VDiv: 2,
    },
  },

  // =========================================================================
  // 10. NE555 自激多谐振荡电路实验
  // =========================================================================
  {
    id: 'exp_10_ne555',
    index: 10,
    title: 'NE555 无稳态多谐振荡电路实验',
    enTitle: 'NE555 Astable Multivibrator Oscillator Lab',
    category: '集成电路与运放',
    difficulty: '进阶',
    purpose: '搭建真实 NE555 定时振荡电路，观测电容在 1/3 Vcc 与 2/3 Vcc 间往复充放电并驱动 LED 周期性闪烁。',
    requiredParts: ['9V 直流电源 ×1', 'NE555 定时器 ×1', '10kΩ 电阻 R1 ×1', '22kΩ 电阻 R2 ×1', '10μF 电解电容 ×1', '330Ω + 蓝色 LED ×1'],
    schematicAscii: `
  [+9V] ─┬─▶ Pin8(VCC) & Pin4(RST)
         └─▶ [R1 10kΩ] ─┬─▶ Pin7(DISCH)
                        └─▶ [R2 22kΩ] ─┬─▶ Pin6(THRS) & Pin2(TRIG) ──▶ CH2
                                       └─▶ [C1 10μF] ──▶ [GND]
  Pin3(OUT) ──▶ CH1 & [330Ω] ──▶ [LED] ──▶ [GND]`,
    steps: [
      '9V 电源接 NE555 的 Pin 8（VCC）与 Pin 4（RESET），Pin 1 接 GND。',
      'R1（10kΩ）接在 VCC 与 Pin 7（DISCH）之间，R2（22kΩ）接在 Pin 7 与 Pin 6/2 节点之间。',
      '10μF 电解电容接在 Pin 6/2 与 GND 之间；Pin 3（OUT）经 330Ω 电阻驱动 LED。',
    ],
    principle: '上电后电容经 R1+R2 充电，升至 2/3 Vcc（6.0V）时内部上比较器翻转使 OUT 变低并导通 Pin 7 放电管，电容经 R2 放电至 1/3 Vcc（3.0V）后再次翻转充电。理论振荡频率 f = 1.44 / ((R1 + 2·R2)·C) ≈ 2.67 Hz！',
    operationGuide: '观察 3D 蓝色 LED 以约 2.7Hz 规律闪烁，同时示波器 CH1 显示 Pin 3 方波输出、CH2 显示电容 3V↔6V 真实锯齿充放电波！修改 C1 容值实时改变闪烁频率。',
    expectedResult: 'CH1 输出稳定方波（带 330Ω+LED 负载时高电平约 7.5V、空载约 7.9V，低电平约 0.1V），CH2 精准在 3.0V 与 6.0V 之间锯齿振荡，LED 同步闪烁。',
    questions: [
      '为何此电路充电时间（经 R1+R2）总是长于放电时间（仅经 R2），导致占空比大于 50%？',
      'NE555 振荡器可用于模拟汽车转向灯闪光器或传感器脉冲信号源，如何实现占空比可调？',
    ],
    circuit: {
      version: 1,
      name: '10 NE555 振荡电路实验',
      breadboardEnabled: false,
      components: [
        { id: 'v1', type: 'dc_source', label: 'V1 (9V)', position: [-4.0, 0, -0.4], rotationY: 0, params: { voltage: 9 } },
        { id: 'u555', type: 'ne555', label: 'U1 (NE555)', position: [0.0, 0, 0.0], rotationY: 0, params: {} },
        { id: 'r1', type: 'resistor', label: 'R1 (10kΩ)', position: [-1.8, 0, -1.6], rotationY: 0, params: { resistance: 10000, powerRating: 0.25 } },
        { id: 'r2', type: 'resistor', label: 'R2 (22kΩ)', position: [1.0, 0, -1.6], rotationY: 0, params: { resistance: 22000, powerRating: 0.25 } },
        { id: 'c1', type: 'electrolytic_cap', label: 'C1 (10μF)', position: [2.8, 0, -0.8], rotationY: Math.PI / 2, params: { capacitanceUf: 10, voltageRating: 25 } },
        { id: 'rled', type: 'resistor', label: 'R3 (330Ω)', position: [1.4, 0, 1.5], rotationY: 0, params: { resistance: 330, powerRating: 0.5 } },
        { id: 'led1', type: 'led', label: 'LED1', position: [3.2, 0, 1.5], rotationY: 0, params: { color: 'blue', maxCurrentMa: 30 } },
        { id: 'gnd1', type: 'ground', label: 'GND', position: [-4.0, 0, 1.8], rotationY: 0, params: {} },
      ],
      wires: [
        w('w1', 'v1', 'pos', 'u555', 'vcc', '#ef4444'),
        w('w2', 'v1', 'pos', 'u555', 'reset', '#ef4444'),
        w('w3', 'v1', 'pos', 'r1', '1', '#ef4444'),
        w('w4', 'r1', '2', 'u555', 'disch', '#f59e0b'),
        w('w5', 'u555', 'disch', 'r2', '1', '#f59e0b'),
        w('w6', 'r2', '2', 'u555', 'thres', '#38bdf8'),
        w('w7', 'u555', 'thres', 'u555', 'trig', '#38bdf8'),
        w('w8', 'u555', 'thres', 'c1', 'pos', '#38bdf8'),
        w('w9', 'c1', 'neg', 'gnd1', 'gnd', '#1e293b'),
        w('w10', 'u555', 'gnd', 'gnd1', 'gnd', '#1e293b'),
        w('w11', 'v1', 'neg', 'gnd1', 'gnd', '#1e293b'),
        w('w12', 'u555', 'out', 'rled', '1', '#a855f7'),
        w('w13', 'rled', '2', 'led1', 'a', '#a855f7'),
        w('w14', 'led1', 'k', 'gnd1', 'gnd', '#1e293b'),
      ],
    },
    recommendedInstruments: {
      scopeCh1: pin('u555', 'out'),
      scopeCh2: pin('c1', 'pos'),
      scopeTimebaseMs: 100,
      scopeCh1VDiv: 5,
      scopeCh2VDiv: 2,
    },
  },

  // =========================================================================
  // 11. PWM 电机无级调速实验
  // =========================================================================
  {
    id: 'exp_11_pwm_speed',
    index: 11,
    title: '汽车散热风扇 PWM 无级调速实验',
    enTitle: 'Automotive Cooling Fan PWM Speed Control Lab',
    category: '汽车电子专项',
    difficulty: '汽车专项',
    purpose: '模拟汽车电子风扇/鼓风机 PWM 调速控制：通过改变占空比平滑控制平均等效驱动电压与电机转速。',
    requiredParts: ['12V 蓄电池 ×1', '车规 MCU PWM 模块 ×1', 'N-MOSFET ×1', '车用直流电机 ×1', '续流二极管 ×1'],
    schematicAscii: `
  [MCU PWM 5V] ──▶ G(N-MOS)   [BAT 12.6V] ─┬─▶ [MOTOR] ─┬─▶ D(N-MOS)
                                           └─▶ [D1 ▲] ──┘   S ─▶ [GND]`,
    steps: [
      '蓄电池 12.6V 给车用直流电机供电，续流二极管反向并联在电机两端。',
      'N-MOSFET 串联在电机低边控制电流通断，源极与 MCU GND 共地。',
      '车规 MCU 的 PWM 引脚接入 MOSFET 栅极 G，示波器 CH1 监测 PWM、CH2 监测漏极开关波形。',
    ],
    principle: '高频脉冲宽度调制（PWM）利用功率管高效开关状态，使电机电枢获得的等效平均电压 U_avg ≈ D × Vbat（D 为占空比）。因电机转子具有机械惯性，转速随占空比线性平滑调节且功率管发热极低。',
    operationGuide: '点击工作台上的 MCU 模块，在右侧属性栏将“PWM 占空比”在 15%、45%、85% 间拖动，实时观察示波器脉宽变化与 3D 电机 RPM 转速变化！',
    expectedResult: '占空比 20% 时低速平稳旋转，50% 时中速，90% 时接近满速；MOSFET 漏极 CH2 显示与 PWM 反相的 12V 开关脉冲。',
    questions: [
      '与传统串联大功率调速电阻相比，汽车鼓风机采用 MOSFET + PWM 调速的核心节能优势是什么？',
    ],
    circuit: {
      version: 1,
      name: '11 PWM 调速实验',
      breadboardEnabled: false,
      components: [
        { id: 'bat1', type: 'battery', label: 'BAT (12.6V)', position: [-3.8, 0, -0.6], rotationY: 0, params: { voltage: 12.6, internalResistance: 0.15 } },
        { id: 'mcu1', type: 'mcu', label: 'MCU (PWM)', position: [-2.4, 0, 1.3], rotationY: 0, params: { pwmFreq: 25, pwmDuty: 50, pwmEnabled: true } },
        { id: 'm1', type: 'nmos', label: 'M1 (IRFZ44N)', position: [1.0, 0, 0.8], rotationY: 0, params: { vth: 2.2, rdsOn: 0.15 } },
        { id: 'mot1', type: 'dc_motor', label: 'FAN MOTOR', position: [2.2, 0, -1.0], rotationY: 0, params: { armatureResistance: 12, nominalVoltage: 12 } },
        { id: 'd1', type: 'diode', label: 'D1 (续流)', position: [-0.2, 0, -1.3], rotationY: Math.PI, params: { vf: 0.7 } },
        { id: 'gnd1', type: 'ground', label: 'GND', position: [-3.8, 0, 2.0], rotationY: 0, params: {} },
      ],
      wires: [
        w('w1', 'bat1', 'pos', 'mot1', 'pos', '#ef4444'),
        w('w2', 'mot1', 'neg', 'm1', 'd', '#f97316'),
        w('w3', 'bat1', 'pos', 'd1', 'k', '#ef4444'),
        w('w4', 'd1', 'a', 'mot1', 'neg', '#f97316'),
        w('w5', 'mcu1', 'pwm', 'm1', 'g', '#a855f7'),
        w('w6', 'm1', 's', 'gnd1', 'gnd', '#1e293b'),
        w('w7', 'mcu1', 'gnd', 'gnd1', 'gnd', '#1e293b'),
        w('w8', 'bat1', 'neg', 'gnd1', 'gnd', '#1e293b'),
      ],
    },
    recommendedInstruments: {
      scopeCh1: pin('mcu1', 'pwm'),
      scopeCh2: pin('m1', 'd'),
      scopeTimebaseMs: 20,
      scopeCh1VDiv: 5,
      scopeCh2VDiv: 5,
    },
  },

  // =========================================================================
  // 12. 汽车传感器信号调理与高温报警实验
  // =========================================================================
  {
    id: 'exp_12_sensor_cond',
    index: 12,
    title: '汽车水温 NTC 传感器信号调理与越限报警',
    enTitle: 'Automotive NTC Coolant Sensor Conditioning & Alarm',
    category: '汽车电子专项',
    difficulty: '汽车专项',
    purpose: '还原汽车 ECU 冷却液温度（ECT）采集前端：利用分压电桥、LM358 电压跟随缓冲与比较器实现超温故障灯报警。',
    requiredParts: ['5V 基准电源 ×1', 'NTC 热敏电阻 ×1', '2.5kΩ 上拉电阻 ×1', '10kΩ 阈值电位器 ×1', 'LM358 缓冲运放 ×1', 'LM393 比较器 ×1', '红色报警 LED ×1'],
    schematicAscii: `
  [+5V] ─▶ [R1 2.5kΩ] ─┬─▶ [NTC 水温 R25=2.5kΩ, B=3950K] ─▶ [GND]
                       └─▶ [LM358 电压跟随器] ─▶ CMP IN-
  [+5V] ─▶ [RV1 10kΩ 89% → Vth=0.55V] ────────▶ CMP IN+ ─▶ OUT ─▶ [R2 220Ω] ─▶ [高温报警LED]`,
    steps: [
      '5V 基准电源通过 2.5kΩ 精密上拉电阻连接 NTC 水温传感器（R25=2.5kΩ，B=3950K）至地。',
      'NTC 分压节点接入 LM358 同相端（OUT 短接 IN- 构成高输入阻抗电压跟随器），消除后级负载效应。',
      'LM358 输出接入比较器反相端 IN-，电位器 RV1（position=89%）设定 0.55V 报警阈值接入同相端 IN+，比较器输出经 220Ω 电阻驱动红色超温报警灯。',
    ],
    principle: '按 NTC B 值方程 R(T)=2500·exp[3950·(1/(T+273.15)−1/298.15)]：25℃ 时 R_NTC=2500Ω、分压 2.50V（未超温）；70℃ 时 R_NTC=440Ω、分压 0.75V（未超温）；80.9℃ 时 R_NTC=309Ω、分压恰好等于中心阈值 V_th=0.550V。比较器设定迟滞总窗口 ΔV_H = 40mV（对称半宽 ±20mV）：升温至分压跌破 0.550−0.020=0.530V（对应 T_on ≈ 82.2℃）可靠触发报警，降温至分压回升超过 0.550+0.020=0.570V（对应 T_off ≈ 79.6℃）解除报警，热迟滞带宽 ΔT_H ≈ 2.6℃ 防止临界抖动。',
    operationGuide: '点击 NTC 热敏电阻，在右侧属性栏将温度依次从 25℃ 调至 70℃、80℃、83℃、95℃ 再降回 79℃，对照万用表分压读数，实测迟滞总宽 40mV（半宽 ±20mV）对应的 82.2℃ 吸合与 79.6℃ 释放特性。',
    expectedResult: '25℃ 采样 2.50V（灯灭）；70℃ 采样 0.75V（灯灭）；80.9℃ 为 0.550V 中心点；升温 ≥82.2℃（≤0.530V）触发报警，降温 ≤79.6℃（≥0.570V）解除；95℃ 时 R_NTC=201Ω、采样 0.37V，红色报警 LED 稳定点亮（约 11.9mA）。',
    questions: [
      '为何在 NTC 分压网络与后续电路之间加入 LM358 电压跟随器？',
      '若 NTC 传感器线束意外断路（阻值无穷大），采样电压将变为多少伏？ECU 如何据此报出故障码？',
    ],
    circuit: {
      version: 1,
      name: '12 汽车传感器信号调理实验',
      breadboardEnabled: false,
      components: [
        { id: 'v5', type: 'dc_source', label: 'VREF (5V)', position: [-4.2, 0, -0.6], rotationY: 0, params: { voltage: 5 } },
        { id: 'rpu', type: 'resistor', label: 'R1 (2.5kΩ)', position: [-2.4, 0, -1.4], rotationY: 0, params: { resistance: 2500, powerRating: 0.25 } },
        { id: 'ntc1', type: 'thermistor', label: 'ECT (NTC)', position: [-2.4, 0, 0.4], rotationY: Math.PI / 2, params: { r25: 2500, beta: 3950, temperatureC: 25 } },
        { id: 'u1', type: 'lm358', label: 'U1 (缓冲)', position: [-0.4, 0, -0.4], rotationY: 0, params: { gainOpenLoop: 20000 } },
        { id: 'rv1', type: 'potentiometer', label: 'RV1 (0.55V阈值)', position: [-0.4, 0, 1.5], rotationY: 0, params: { resistance: 10000, positionPct: 89 } },
        { id: 'cmp1', type: 'comparator', label: 'U2 (比较器)', position: [1.6, 0, 0.2], rotationY: 0, params: { hysteresisMv: 40, outputStage: 'push_pull' } },
        { id: 'rled', type: 'resistor', label: 'R2 (220Ω)', position: [3.2, 0, 0.8], rotationY: 0, params: { resistance: 220, powerRating: 0.25 } },
        { id: 'led1', type: 'led', label: '高温报警LED', position: [4.2, 0, -0.4], rotationY: Math.PI / 2, params: { color: 'red', maxCurrentMa: 30 } },
        { id: 'gnd1', type: 'ground', label: 'GND', position: [-4.2, 0, 1.8], rotationY: 0, params: {} },
      ],
      wires: [
        w('w1', 'v5', 'pos', 'rpu', '1', '#ef4444'),
        w('w2', 'rpu', '2', 'ntc1', '1', '#22c55e'),
        w('w3', 'ntc1', '2', 'gnd1', 'gnd', '#1e293b'),
        w('w4', 'v5', 'neg', 'gnd1', 'gnd', '#1e293b'),
        w('w5', 'ntc1', '1', 'u1', 'in_p', '#22c55e'),
        w('w6', 'u1', 'out', 'u1', 'in_n', '#38bdf8'),
        w('w7', 'v5', 'pos', 'u1', 'vcc', '#ef4444'),
        w('w8', 'u1', 'gnd', 'gnd1', 'gnd', '#1e293b'),
        w('w9', 'u1', 'out', 'cmp1', 'in_n', '#38bdf8'),
        w('w10', 'v5', 'pos', 'rv1', 'a', '#ef4444'),
        w('w11', 'rv1', 'b', 'gnd1', 'gnd', '#1e293b'),
        w('w12', 'rv1', 'w', 'cmp1', 'in_p', '#f59e0b'),
        w('w13', 'v5', 'pos', 'cmp1', 'vcc', '#ef4444'),
        w('w14', 'cmp1', 'gnd', 'gnd1', 'gnd', '#1e293b'),
        w('w15', 'cmp1', 'out', 'rled', '1', '#f97316'),
        w('w16', 'rled', '2', 'led1', 'a', '#f97316'),
        w('w17', 'led1', 'k', 'gnd1', 'gnd', '#1e293b'),
      ],
    },
    recommendedInstruments: {
      dmmRed: pin('ntc1', '1'),
      dmmBlack: pin('gnd1', 'gnd'),
      dmmMode: 'dcv',
    },
  },

  // =========================================================================
  // 13. 汽车继电器主控回路实验
  // =========================================================================
  {
    id: 'exp_13_relay',
    index: 13,
    title: '汽车电磁继电器与保险丝保护控制实验',
    enTitle: 'Automotive DIN Relay & Fuse Protection Circuit',
    category: '汽车电子专项',
    difficulty: '汽车专项',
    purpose: '掌握标准汽车 DIN 5 脚继电器（85/86 线圈、30/87/87a 触点）小电流控大电流架构及保险丝主路保护。',
    requiredParts: ['12V 车载蓄电池 ×1', '点火控制开关 SW1 ×1', '5A 保险丝 ×1', '车用 5 脚继电器 K1 ×1', '线圈续流二极管 ×1', '车用直流电机 ×1', '状态指示 LED ×1'],
    schematicAscii: `
  [控制小电流回路] +12V ─▶ [SW1] ─▶ 85(线圈)86 ─▶ GND  (并联续流 D1)
  [功率大电流回路] +12V ─▶ [F1 5A] ─▶ 30(COM) ─┬─ 87(NO)  ─▶ [直流电机] ─▶ GND
                                               └─ 87a(NC) ─▶ [待机LED] ─▶ GND`,
    steps: [
      '蓄电池正极经控制开关 SW1 接入继电器 85 脚，86 脚接地（85/86 两端反并续流二极管 D1）。',
      '蓄电池正极经主保险丝 F1 接入继电器公共触点 30 脚。',
      '常开触点 87 脚驱动车用大功率直流电机，常闭触点 87a 脚经 510Ω 电阻接黄色待机指示灯。',
    ],
    principle: 'SW1 断开时线圈失电，30 与 87a 闭合，待机黄灯亮、电机停转；SW1 闭合后线圈流过约 100mA 小电流产生磁力吸合衔铁，30 切换至 87 脚接通主功率回路，驱动约 1A 级大电流电机运转。',
    operationGuide: '反复切换开关 SW1，近距离观察透明壳体 3D 继电器内部铜质动触片在 87a 与 87 之间的真实机械吸合/释放动作！',
    expectedResult: 'SW1 断开：87a 待机黄灯亮、电机停；SW1 闭合：继电器吸合，待机灯灭、电机全速旋转。',
    questions: [
      '为什么继电器 85/86 线圈两端建议反向并联一只续流二极管（或电阻）？',
      '如果汽车继电器 30 与 87 触点烧蚀氧化产生 5Ω 接触电阻，对大功率大灯或电机有何影响？',
    ],
    circuit: {
      version: 1,
      name: '13 汽车继电器控制实验',
      breadboardEnabled: false,
      components: [
        { id: 'bat1', type: 'battery', label: 'BAT (12.6V)', position: [-4.0, 0, 0.2], rotationY: 0, params: { voltage: 12.6, internalResistance: 0.15 } },
        { id: 'sw1', type: 'switch', label: 'IGN SW', position: [-2.2, 0, 1.4], rotationY: 0, params: { closed: true } },
        { id: 'f1', type: 'fuse', label: 'F1 (5A)', position: [-2.0, 0, -1.2], rotationY: 0, params: { ratingA: 5.0, blown: false } },
        { id: 'k1', type: 'relay', label: 'K1 (SPDT)', position: [0.2, 0, 0.0], rotationY: 0, params: { coilVoltage: 12, coilResistance: 120 } },
        { id: 'd1', type: 'diode', label: 'D1 (抑制)', position: [-0.8, 0, 1.6], rotationY: Math.PI, params: { vf: 0.7 } },
        { id: 'mot1', type: 'dc_motor', label: 'MAIN MOTOR', position: [3.0, 0, 0.9], rotationY: 0, params: { armatureResistance: 12, nominalVoltage: 12 } },
        { id: 'r1', type: 'resistor', label: 'R1 (510Ω)', position: [2.2, 0, -1.4], rotationY: 0, params: { resistance: 510, powerRating: 0.5 } },
        { id: 'led1', type: 'led', label: '待机LED', position: [3.8, 0, -1.0], rotationY: Math.PI / 2, params: { color: 'yellow', maxCurrentMa: 30 } },
        { id: 'gnd1', type: 'ground', label: 'GND', position: [-4.0, 0, 2.0], rotationY: 0, params: {} },
      ],
      wires: [
        w('w1', 'bat1', 'pos', 'sw1', '1', '#ef4444'),
        w('w2', 'sw1', '2', 'k1', '85', '#38bdf8'),
        w('w3', 'k1', '86', 'gnd1', 'gnd', '#1e293b'),
        w('w4', 'k1', '85', 'd1', 'k', '#38bdf8'),
        w('w5', 'd1', 'a', 'k1', '86', '#1e293b'),
        w('w6', 'bat1', 'pos', 'f1', '1', '#ef4444'),
        w('w7', 'f1', '2', 'k1', '30', '#ef4444'),
        w('w8', 'k1', '87', 'mot1', 'pos', '#f97316'),
        w('w9', 'mot1', 'neg', 'gnd1', 'gnd', '#1e293b'),
        w('w10', 'k1', '87a', 'r1', '1', '#f59e0b'),
        w('w11', 'r1', '2', 'led1', 'a', '#f59e0b'),
        w('w12', 'led1', 'k', 'gnd1', 'gnd', '#1e293b'),
        w('w13', 'bat1', 'neg', 'gnd1', 'gnd', '#1e293b'),
      ],
    },
    recommendedInstruments: {
      dmmRed: pin('k1', '87'),
      dmmBlack: pin('gnd1', 'gnd'),
      dmmMode: 'dcv',
    },
  },

  // =========================================================================
  // 14. 汽车直流电机正反转控制实验（电动车窗双继电器 H 桥！）
  // =========================================================================
  {
    id: 'exp_14_motor_reverse',
    index: 14,
    title: '汽车电动车窗双继电器正反转控制实验',
    enTitle: 'Automotive Power Window Dual-Relay H-Bridge Reversal',
    category: '汽车电子专项',
    difficulty: '汽车专项',
    purpose: '还原实车电动车窗/电动座椅/中控门锁的经典“双 SPDT 继电器 H 桥”电路，安全无短路地实现正转、反转与能耗制动停机。',
    requiredParts: ['12V 车载蓄电池 ×1', '上升开关 SW_UP ×1', '下降开关 SW_DN ×1', '双 5 脚继电器 K1 / K2 ×2', '车窗直流电机 ×1'],
    schematicAscii: `
  [K1 (左桥臂)] 87→+12V, 87a→GND, 30 ──▶ M+
                                         [车窗电机]
  [K2 (右桥臂)] 87→+12V, 87a→GND, 30 ──▶ M-
  • 仅 SW_UP 闭合: M+ = +12V, M- = 0V  → 正转 (车窗上升)
  • 仅 SW_DN 闭合: M+ = 0V,   M- = +12V → 反转 (车窗下降)
  • 同开或同闭:    M+ = M-              → 安全制动停机 (绝不短路!)`,
    steps: [
      '两只继电器 K1、K2 的常开脚 87 均接 +12V，常闭脚 87a 均接 GND。',
      'K1 公共端 30 接电机 M+，K2 公共端 30 接电机 M-。',
      'SW_UP 控制 K1 线圈（85），SW_DN 控制 K2 线圈（85），两线圈 86 脚共地。',
    ],
    principle: '该双 SPDT 继电器 H 桥天生具备机械防直通互锁：即使误操作同时按下“上升”与“下降”开关，电机两端同接 +12V（压差 0V）立即能耗制动停转，绝不会发生传统四开关 H 桥的电源直通短路！',
    operationGuide: '先观察默认状态（SW_UP 闭合、SW_DN 断开 → 电机正转上升）；点击断开 SW_UP 并闭合 SW_DN → 观察 3D 电机平稳减速并反向高速旋转！再试同时闭合两个开关验证防短路制动。',
    expectedResult: 'SW_UP 独闭：正转（+RPM）；SW_DN 独闭：反转（-RPM，导线电流与电子流方向完全反转）；同开或同闭：0 RPM 制动。',
    questions: [
      '为什么双 SPDT 继电器构成的 H 桥在两个控制开关同时按下时既不会烧保险丝，还能让电机快速停转？',
    ],
    circuit: {
      version: 1,
      name: '14 汽车电机正反转控制实验',
      breadboardEnabled: false,
      components: [
        { id: 'bat1', type: 'battery', label: 'BAT (12.6V)', position: [-4.2, 0, 0.2], rotationY: 0, params: { voltage: 12.6, internalResistance: 0.15 } },
        { id: 'sw_up', type: 'switch', label: 'SW_UP (上升)', position: [-2.2, 0, -1.5], rotationY: 0, params: { closed: true } },
        { id: 'sw_dn', type: 'switch', label: 'SW_DN (下降)', position: [-2.2, 0, 1.5], rotationY: 0, params: { closed: false } },
        { id: 'k1', type: 'relay', label: 'K1 (左桥臂)', position: [0.0, 0, -1.3], rotationY: 0, params: { coilVoltage: 12, coilResistance: 120 } },
        { id: 'k2', type: 'relay', label: 'K2 (右桥臂)', position: [0.0, 0, 1.3], rotationY: 0, params: { coilVoltage: 12, coilResistance: 120 } },
        { id: 'mot1', type: 'dc_motor', label: 'WINDOW MOTOR', position: [3.2, 0, 0.0], rotationY: 0, params: { armatureResistance: 12, nominalVoltage: 12 } },
        { id: 'gnd1', type: 'ground', label: 'GND', position: [-4.2, 0, 2.0], rotationY: 0, params: {} },
      ],
      wires: [
        // Coil controls
        w('w1', 'bat1', 'pos', 'sw_up', '1', '#ef4444'),
        w('w2', 'sw_up', '2', 'k1', '85', '#38bdf8'),
        w('w3', 'k1', '86', 'gnd1', 'gnd', '#1e293b'),
        w('w4', 'bat1', 'pos', 'sw_dn', '1', '#ef4444'),
        w('w5', 'sw_dn', '2', 'k2', '85', '#a855f7'),
        w('w6', 'k2', '86', 'gnd1', 'gnd', '#1e293b'),
        // Power bridge contacts (87 -> +12V, 87a -> GND)
        w('w7', 'bat1', 'pos', 'k1', '87', '#ef4444'),
        w('w8', 'bat1', 'pos', 'k2', '87', '#ef4444'),
        w('w9', 'k1', '87a', 'gnd1', 'gnd', '#1e293b'),
        w('w10', 'k2', '87a', 'gnd1', 'gnd', '#1e293b'),
        // Motor bridge outputs (30 -> M+ / M-)
        w('w11', 'k1', '30', 'mot1', 'pos', '#f97316'),
        w('w12', 'k2', '30', 'mot1', 'neg', '#22c55e'),
        w('w13', 'bat1', 'neg', 'gnd1', 'gnd', '#1e293b'),
      ],
    },
    recommendedInstruments: {
      dmmRed: pin('mot1', 'pos'),
      dmmBlack: pin('mot1', 'neg'),
      dmmMode: 'dcv',
    },
  },
];
