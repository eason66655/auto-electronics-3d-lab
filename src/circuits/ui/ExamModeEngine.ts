import { ALL_EXPERIMENTS } from '../catalog/allExperiments';
import { CHALLENGES_CATALOG, type LabChallenge } from '../catalog/challengesCatalog';
import { gradeExperimentWork } from '../catalog/experimentGrading';
import type {
  BenchPSUState,
  CircuitDocument,
  ExperimentSpec,
  SignalGenState,
  SimulationSnapshot,
} from '../types';

export interface ExamMcqQuestion {
  id: string;
  expId: string;
  topic: string;
  question: string;
  options: [string, string, string, string];
  correctIndex: 0 | 1 | 2 | 3;
  explanation: string;
}

export interface ExamPaper {
  id: string;
  title: string;
  practicalKind: 'wiring' | 'fault' | 'tuning';
  topic: string;
  expSpec?: ExperimentSpec;
  challenge?: LabChallenge;
  initialDoc: CircuitDocument;
  objective: string;
  measurementTip: string;
  questions: ExamMcqQuestion[];
  startedAt: number;
}

export interface ExamQuestionResult {
  question: ExamMcqQuestion;
  selectedIndex: number | null;
  isCorrect: boolean;
}

export interface ExamGradeResult {
  practicalScore: number;
  practicalMax: 70;
  practicalPassed: boolean;
  practicalDetail: string;
  theoryScore: number;
  theoryMax: 30;
  totalScore: number;
  passed: boolean;
  gradeLabel: string;
  weakTopics: string[];
  questionResults: ExamQuestionResult[];
}

export const EXAM_MCQ_BANK: ExamMcqQuestion[] = [
  {
    id: 'q_led_limit',
    expId: 'exp_01_led_basic',
    topic: '直流基础与限流计算',
    question: '在 12V 汽车电源驱动 Vf=2.0V、额定电流 20mA 的红色 LED 时，限流电阻最合理选值为？',
    options: ['50 Ω', '510 Ω', '10 kΩ', '不需要电阻直接并联'],
    correctIndex: 1,
    explanation: 'R = (Vs - Vf) / I = (12 - 2) / 0.02 = 500 Ω，标准系列取 510 Ω，若直连会导致过流烧毁。',
  },
  {
    id: 'q_kcl_kvl',
    expId: 'exp_02_series_parallel',
    topic: '基尔霍夫定律与分压',
    question: '节点 A 流入支路电流 I1 = 6mA，流出两条完全相同的并联支路 R2=R3=2kΩ，则每条支路电流与节点定律关系为？',
    options: ['I2=6mA, I3=6mA', 'I2=3mA, I3=3mA，满足 ΣI进 = ΣI出', 'I2=2mA, I3=4mA', '并联电阻越大电流越大'],
    correctIndex: 1,
    explanation: '由基尔霍夫电流定律 KCL，I1 = I2 + I3；等值并联均分电流，各为 3mA。',
  },
  {
    id: 'q_rc_tau',
    expId: 'exp_03_rc_charge',
    topic: 'RC 动态充放电',
    question: 'RC 串联电路从 0V 开始接 10V 直流电，当电阻 R=1kΩ、电容 C=220μF 时，经过一个时间常数 τ=0.22s 后电容电压约为？',
    options: ['5.00 V (50%)', '6.32 V (63.2%)', '8.65 V (86.5%)', '10.0 V (100%)'],
    correctIndex: 1,
    explanation: '零状态响应 Vc(t) = Vs(1 - e^(-t/τ))，当 t = τ 时 1 - e^(-1) ≈ 63.2%，即 6.32V。',
  },
  {
    id: 'q_zener',
    expId: 'exp_05_zener',
    topic: '二极管与稳压电路',
    question: '稳压二极管（如 5.1V 齐纳管）正常工作于稳压状态时，其偏置方向与必须串联的器件分别是？',
    options: ['正向偏置，串联电感', '反向击穿区，串联限流电阻', '反向截止区，无需限流电阻', '正向导通，串联电容'],
    correctIndex: 1,
    explanation: '稳压管利用反向击穿区电压基本恒定的特性工作，必须串联限流电阻防止过流烧毁。',
  },
  {
    id: 'q_ntc_alarm',
    expId: 'exp_12_sensor_conditioning',
    topic: '汽车传感器信号调理',
    question: '汽车发动机 NTC 负温度系数水温传感器，当冷却液温度从 25℃ 升至 95℃ 时，其阻值和下拉分压点电压如何变化？',
    options: ['阻值增大，分压升高', '阻值急剧减小，分压降低', '阻值不变，电流不变', '阻值先升后降'],
    correctIndex: 1,
    explanation: 'NTC（Negative Temperature Coefficient）温度越高阻值越小，下拉分压公式 V = Vcc·R_ntc/(R1+R_ntc) 随之下降。',
  },
  {
    id: 'q_inv_opamp',
    expId: 'exp_15_inv_opamp',
    topic: '运算放大器线性应用',
    question: '反相比例放大器中 R1=10kΩ、Rf=20kΩ、输入 Vin=+2.0V（双电源 ±12V 供电），理想输出 Vout 与电压增益为？',
    options: ['+4.0V，Av=+2', '-4.0V，Av=-2', '+6.0V，Av=+3', '-1.0V，Av=-0.5'],
    correctIndex: 1,
    explanation: '深度负反馈下满足虚短虚断，反相放大增益 Av = -Rf/R1 = -2，Vout = -2 × 2V = -4.0V。',
  },
  {
    id: 'q_virtual_short_guard',
    expId: 'exp_19_single_comp',
    topic: '运放虚短成立条件',
    question: '以下哪种运放电路状态下【严禁】继续套用“虚短 (V+ ≈ V-)”结论进行计算？',
    options: [
      '深度负反馈且输出未触及供电轨的电压跟随器',
      '开环比较器、正反馈滞回比较器或输出已饱和限幅状态',
      '反相比例放大器小信号线性区',
      '同相比例放大器线性区',
    ],
    correctIndex: 1,
    explanation: '虚短仅在“深度负反馈 + 输出处于线性区未饱和”时成立；比较器（开环/正反馈）和输出饱和时 V+ 与 V- 可相差数伏！',
  },
  {
    id: 'q_follower',
    expId: 'exp_16_voltage_follower',
    topic: '运算放大器线性应用',
    question: '汽车氧传感器高内阻信号进入 ECU 采样前常加“电压跟随器”，其核心作用是？',
    options: ['将电压放大 10 倍', '极高输入阻抗与极低输出阻抗实现阻抗变换和缓冲隔离', '将直流变为交流', '把正电压变成负电压'],
    correctIndex: 1,
    explanation: '电压跟随器增益 Av=1，但输入阻抗极高不拉低高内阻传感器电压，输出阻抗极低增强带载能力。',
  },
  {
    id: 'q_schmitt',
    expId: 'exp_20_hysteresis_comp',
    topic: '比较器与抗干扰整形',
    question: '相比单限比较器，滞回电压比较器（施密特触发器）引入正反馈的最大工程优势是？',
    options: ['提高放大倍数至 1000 倍', '形成上下双翻转门限（回差窗口），抑制输入信号叠加毛刺引起的输出抖动', '减小电源电压', '消除直流偏置'],
    correctIndex: 1,
    explanation: '正反馈产生上阈值 V_TH 和下阈值 V_TL，只要干扰峰峰值小于回差 ΔV，输出不会反复误翻转。',
  },
  {
    id: 'q_bjt_ce_qpoint',
    expId: 'exp_21_bjt_ce',
    topic: '三极管放大电路与静态工作点',
    question: '分压偏置共射放大电路（VCC=12V）为了获得最大不失真输出动态范围，静态工作点 VceQ 最好设置在？',
    options: ['接近 0.2V 饱和区', '接近 12V 截止区', '约 VCC/2（即 5V~6.5V 线性放大区中部）', '负电压区'],
    correctIndex: 2,
    explanation: 'VceQ 设在电源电压一半附近时，正负半周信号上下摆动空间对称，最大不失真输出幅度最高。',
  },
  {
    id: 'q_bjt_distortion',
    expId: 'exp_23_distortion',
    topic: '三极管放大电路与静态工作点',
    question: '在 NPN 共射放大器输出端观察到正弦波的【顶部被削平】，这通常属于哪种失真、应如何调整静态基极偏置电流 IbQ？',
    options: ['饱和失真，应减小 IbQ', '截止失真，Q 点偏低，应适当增大 IbQ 抬高工作点', '交越失真，应换二极管', '高频衰减，应增大电容'],
    correctIndex: 1,
    explanation: '共射极反相输出，输入负半周时管子进入截止，集电极电压被拉到接近 VCC 导致输出波形顶部削平（截止失真），需调大偏置电流。',
  },
  {
    id: 'q_ac_dc_path',
    expId: 'exp_24_ac_dc_path',
    topic: '直流通路与交流小信号分析',
    question: '在绘制共射放大电路的【交流小信号等效通路】时，直流电源 VCC 和大容量耦合/旁路电容应分别等效处理为？',
    options: ['VCC 开路，电容开路', 'VCC 对交流短路接地，大电容视为短路', 'VCC 保持 12V，电容开路', 'VCC 短路，电容开路'],
    correctIndex: 1,
    explanation: '理想直流电压源内阻为 0，对交流增量 ΔV=0 故等效短路到地；大容量耦合/旁路电容在中频段容抗极小视为交流短路。',
  },
  {
    id: 'q_bridge_ripple',
    expId: 'exp_26_cap_filter',
    topic: '整流滤波与汽车电源',
    question: '全波桥式整流后并联电解滤波电容，当负载电流增大或滤波电容容量减小时，输出纹波电压 ΔVpp 会？',
    options: ['显著增大（因为放电斜率 ΔV ≈ I/(2fC) 变陡）', '减小至零', '频率减半但幅值不变', '变为负电压'],
    correctIndex: 0,
    explanation: '全波整流每秒充电 2f 次，估算纹波 ΔVpp ≈ I_load / (2f·C)，电容越小或负载电流越大，纹波越大。',
  },
  {
    id: 'q_rc_filter',
    expId: 'exp_27_rc_filter',
    topic: 'RC 滤波与频率特性',
    question: '一阶 RC 低通滤波器在截止频率 fc = 1/(2πRC) 处，其输出电压幅值衰减到输入幅值的多少、且相位滞后多少度？',
    options: ['50%，滞后 90°', '70.7% (-3dB)，滞后 45°', '100%，滞后 0°', '36.8%，滞后 180°'],
    correctIndex: 1,
    explanation: '在 f = fc 时 |H(jω)| = 1/√2 ≈ 0.707 (-3dB)，相角 ∠H = -arctan(1) = -45°。',
  },
  {
    id: 'q_logic_combo',
    expId: 'exp_28_logic_combo',
    topic: '数字逻辑与汽车互锁',
    question: '汽车一键启动安全互锁逻辑 Y = A · B · (¬C)（A=踩刹车，B=P挡，C=防盗锁止），以下哪种组合允许启动（Y=1）？',
    options: ['A=1, B=1, C=1', 'A=1, B=1, C=0', 'A=1, B=0, C=0', 'A=0, B=1, C=0'],
    correctIndex: 1,
    explanation: '只有踩下刹车 (A=1)、挂入P挡 (B=1) 且防盗解除 (C=0 → ¬C=1) 时，与门输出才为高电平 1。',
  },
  {
    id: 'q_dmm_safety',
    expId: 'exp_02_series_parallel',
    topic: '虚拟仪器规范与安全测量',
    question: '使用数字万用表测量某车灯支路电流（DC A 挡）和测量电阻阻值（Ω 挡）的正确规范是？',
    options: [
      '测电流并联在电源两端，测电阻带电测量',
      '测电流必须串联入支路且勿超保险丝量程；测电阻必须先断电',
      '测电流和测电压都可以直接并联',
      '通断挡可以直接插在 12V 蓄电池正负极上测好坏',
    ],
    correctIndex: 1,
    explanation: '电流表内阻极低，并联跨接电源会瞬间短路熔断表内保险丝；欧姆/通断挡严禁带电测量。',
  },
  {
    id: 'q_relay_auto',
    expId: 'exp_13_auto_relay',
    topic: '汽车继电器与功率驱动',
    question: '汽车四脚/五脚继电器中，85/86 引脚与 30/87 引脚的功能划分是？',
    options: [
      '85/86 接大电流负载，30/87 接小电流控制线圈',
      '85/86 为电磁控制线圈（小电流），30/87 为大电流常开主触点',
      '全部并联接蓄电池正极',
      '85 为火线，87 为地线',
    ],
    correctIndex: 1,
    explanation: 'DIN 72552 汽车标准：85/86 为低电流线圈控制端，30 为公共电源进线，87 为常开负载输出端，实现“小电流控大电流”。',
  },
  {
    id: 'q_pwm_mosfet',
    expId: 'exp_11_pwm_speed',
    topic: 'MOSFET 与 PWM 调速',
    question: '汽车电子冷却风扇采用 N 沟道 MOSFET + PWM 调速而不采用大功率串联可变电阻，最核心原因是？',
    options: [
      'MOSFET 工作在开关状态（导通压降极小、截止电流为零），自身功耗低、发热小、效率高',
      'PWM 信号电压比电源高 10 倍',
      '可变电阻无法改变电机转速',
      'MOSFET 不需要栅极驱动电压',
    ],
    correctIndex: 0,
    explanation: 'PWM 开关调制使 MOSFET 避开高功耗线性区，显著降低能量损耗与热管理压力。',
  },
];

// Curated practical experiments that make clear, fair, automatically-gradable exam tasks!
const PRACTICAL_EXAM_EXP_IDS = [
  'exp_01_led_basic',
  'exp_02_series_parallel',
  'exp_05_zener',
  'exp_12_sensor_conditioning',
  'exp_15_inv_opamp',
  'exp_16_voltage_follower',
  'exp_17_adder',
  'exp_18_subtractor',
  'exp_19_single_comp',
  'exp_21_bjt_ce',
  'exp_25_bridge_rectifier',
  'exp_27_rc_filter',
  'exp_28_logic_combo',
];

function pickRandom<T>(arr: T[], rng: () => number): T {
  return arr[Math.floor(rng() * arr.length) % arr.length];
}

function shuffleWithRng<T>(arr: T[], rng: () => number): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/**
 * Generates a randomized practical + theory exam paper (no spoilers/answers before submission!).
 */
export function generateRandomExamPaper(rng: () => number = Math.random): ExamPaper {
  const roll = rng();
  let practicalKind: 'wiring' | 'fault' | 'tuning';
  let expSpec: ExperimentSpec | undefined;
  let challenge: LabChallenge | undefined;
  let initialDoc: CircuitDocument;
  let title: string;
  let topic: string;
  let objective: string;
  let measurementTip: string;
  let primaryExpId = 'exp_15_inv_opamp';

  if (roll < 0.45 && CHALLENGES_CATALOG.length > 0) {
    // 45% chance: Random real automotive fault-diagnosis work order (hints LOCKED!)
    practicalKind = 'fault';
    challenge = pickRandom(CHALLENGES_CATALOG, rng);
    initialDoc = JSON.parse(JSON.stringify(challenge.circuit)) as CircuitDocument;
    initialDoc.name = `【实操考题】${challenge.title}`;
    title = `汽车电控排故实操考核：${challenge.title}`;
    topic = `汽车故障诊断（${challenge.category}）`;
    objective = `故障现象：${challenge.symptom} 考核目标：${challenge.brief}`;
    measurementTip = '可使用万用表/示波器实测各测试点，定位故障后更换新件、补线或调整参数，无需提示直接交卷。';
    primaryExpId = challenge.id.includes('09') ? 'exp_12_sensor_conditioning' : 'exp_13_auto_relay';
  } else if (roll < 0.78) {
    // 33% chance: Random wiring practical from analog/digital/basic experiments (stripped of wires!)
    practicalKind = 'wiring';
    const pickedId = pickRandom(PRACTICAL_EXAM_EXP_IDS, rng);
    expSpec = ALL_EXPERIMENTS.find((e) => e.id === pickedId) ?? ALL_EXPERIMENTS[0];
    initialDoc = JSON.parse(JSON.stringify(expSpec.circuit)) as CircuitDocument;
    initialDoc.name = `【实操考题】${expSpec.title}（自主接线）`;
    // Keep components placed cleanly, strip 60%~100% of wires so student must actually connect!
    initialDoc.wires = [];
    title = `电路搭接实操考核：${expSpec.title}`;
    topic = expSpec.category;
    objective = `工作台已备齐【${expSpec.title}】全部器件，但导线已拆除。请按 W 连线完成规范搭接，使实测电性能满足理论指标。`;
    measurementTip = `所需器件：${expSpec.requiredParts.join('、')}。完成后可先用万用表/示波器自检，再点击交卷评分。`;
    primaryExpId = expSpec.id;
  } else {
    // 22% chance: Random parameter-tuning practical (e.g. detune key resistor/potentiometer so student must recalibrate!)
    practicalKind = 'tuning';
    const tunableIds = ['exp_01_led_basic', 'exp_12_sensor_conditioning', 'exp_15_inv_opamp', 'exp_21_bjt_ce'];
    const pickedId = pickRandom(tunableIds, rng);
    expSpec = ALL_EXPERIMENTS.find((e) => e.id === pickedId) ?? ALL_EXPERIMENTS[0];
    initialDoc = JSON.parse(JSON.stringify(expSpec.circuit)) as CircuitDocument;
    initialDoc.name = `【调参考题】${expSpec.title}`;
    // Deliberately detune a key resistor/potentiometer out of nominal target
    const rComp = initialDoc.components.find((c) => c.type === 'resistor' && c.id !== 'rload');
    if (rComp && typeof rComp.params.resistance === 'number') {
      rComp.params.resistance = Math.round(rComp.params.resistance * 4.5);
    }
    const potComp = initialDoc.components.find((c) => c.type === 'potentiometer');
    if (potComp) potComp.params.positionPct = 20;
    title = `电路参数调试考核：${expSpec.title}`;
    topic = expSpec.category;
    objective = `电路中关键偏置/分压/反馈元件参数被调偏，请使用万用表或示波器测量当前异常状态，并重新校准元件参数至满足【${expSpec.title}】指标！`;
    measurementTip = '点击 3D 元件可在底部快捷条修改阻值或旋钮比例，调试后点击交卷由仿真引擎自动验收。';
    primaryExpId = expSpec.id;
  }

  // Pick 3 theory MCQs: prioritize 1 directly matched to primaryExpId + 2 diverse complementary questions
  const matched = EXAM_MCQ_BANK.filter((q) => q.expId === primaryExpId);
  const others = shuffleWithRng(EXAM_MCQ_BANK.filter((q) => q.expId !== primaryExpId), rng);
  const chosen: ExamMcqQuestion[] = [];
  if (matched.length > 0) chosen.push(pickRandom(matched, rng));
  for (const q of others) {
    if (chosen.length >= 3) break;
    if (!chosen.some((x) => x.id === q.id)) chosen.push(q);
  }

  return {
    id: `paper_${Date.now()}_${Math.floor(rng() * 1e4)}`,
    title,
    practicalKind,
    topic,
    expSpec,
    challenge,
    initialDoc,
    objective,
    measurementTip,
    questions: chosen,
    startedAt: Date.now(),
  };
}

/**
 * Evaluates a submitted exam paper using REAL MNA simulation results (70 pts) + Theory MCQs (30 pts).
 */
export function gradeExamPaper(
  paper: ExamPaper,
  doc: CircuitDocument,
  snap: SimulationSnapshot | null,
  psu: BenchPSUState,
  sigGen: SignalGenState,
  selectedAnswers: Record<string, number>
): ExamGradeResult {
  let practicalScore = 0;
  let practicalPassed = false;
  let practicalDetail = '';
  const weakSet = new Set<string>();

  if (paper.practicalKind === 'fault' && paper.challenge) {
    const ch = paper.challenge;
    if (ch.runVerification) {
      const ver = ch.runVerification(doc, psu, sigGen);
      const passedCases = ver.cases.filter((c) => c.ok).length;
      const ratio = ver.cases.length > 0 ? passedCases / ver.cases.length : ver.passed ? 1 : 0;
      practicalScore = Math.round(ratio * 70);
      practicalPassed = ver.passed;
      practicalDetail = `${ver.summary}（通过工况 ${passedCases}/${ver.cases.length}）`;
    } else if (snap) {
      const live = ch.checkSolved(doc, snap);
      practicalScore = live.solved ? 70 : 15;
      practicalPassed = live.solved;
      practicalDetail = live.progressText;
    } else {
      practicalScore = 0;
      practicalDetail = '仿真尚未运行，无法采集排故结果。';
    }
  } else if (paper.expSpec) {
    const rep = gradeExperimentWork(paper.expSpec, doc, snap, psu, sigGen);
    practicalScore = Math.round((rep.score / Math.max(1, rep.maxScore)) * 70);
    practicalPassed = rep.score >= 60;
    practicalDetail = `${rep.summary}（折算实操分 ${practicalScore}/70）`;
  }

  if (!practicalPassed) {
    weakSet.add(paper.topic);
  }

  let theoryScore = 0;
  const questionResults: ExamQuestionResult[] = paper.questions.map((q) => {
    const sel = selectedAnswers[q.id];
    const selectedIndex = typeof sel === 'number' ? sel : null;
    const isCorrect = selectedIndex === q.correctIndex;
    if (isCorrect) theoryScore += 10;
    else weakSet.add(q.topic);
    return { question: q, selectedIndex, isCorrect };
  });

  const totalScore = Math.min(100, practicalScore + theoryScore);
  const passed = totalScore >= 60;
  const gradeLabel =
    totalScore >= 90 ? '优秀' : totalScore >= 75 ? '良好' : totalScore >= 60 ? '合格' : '未通过';

  return {
    practicalScore,
    practicalMax: 70,
    practicalPassed,
    practicalDetail,
    theoryScore,
    theoryMax: 30,
    totalScore,
    passed,
    gradeLabel,
    weakTopics: Array.from(weakSet),
    questionResults,
  };
}
