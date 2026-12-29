import { CircuitSolver, evalNtcResistance, LED_VF } from '../solver/CircuitSolver';
import type {
  BenchPSUState,
  CircuitDocument,
  ExperimentGradeItem,
  ExperimentGradeReport,
  ExperimentSpec,
  FormulaCompareRow,
  SignalGenState,
  SimulationSnapshot,
} from '../types';

/**
 * Textbook Answer Explanations for every thinking question across all 28 experiments.
 * Hidden by default behind a 1-click toggle so students think independently first!
 */
export const EXPERIMENT_ANSWERS: Record<string, string[]> = {
  exp_01_led: [
    '根据 R = (Vcc − Vf) / I = (12 − 3.1) / 0.015 ≈ 593 Ω，工程上选用最接近的标准阻值 620Ω（或 560Ω），功耗 P = 0.015²×620 ≈ 0.14W，选用 1/4W 即可。',
    '不会引起电源短路！LED 是单向导电 PN 结，反接时处于截止状态（电流 ≈ 0mA），仅承受反向电压，属于“截止不亮”而非短路故障（但实物中需注意普通 LED 反向耐压通常仅 5V）。',
  ],
  exp_02_series_parallel: [
    '会升高！断开 R3 后仅剩 R1(1kΩ) 与 R2(2kΩ) 串联分压，节点 A 电压由原来的 6.00V 升高至 12 × 2/(1+2) = 8.00V。',
    '低阻负载并联在分压输出端会等效减小下臂阻值，拉低采样电压并引起测量误差，称为“负载效应”；工程上常用 LM358 电压跟随器隔离消除。',
  ],
  exp_03_rc: [
    '用于滤除发动机点火高压、发电机电刷产生的高频电磁干扰毛刺；若 τ 选得过大（滤波太重），传感器真实变化响应会严重滞后，导致发动机急加速/减速控制失准。',
    '铝电解电容阳极铝箔上的氧化铝绝缘膜具有单向耐压性；反接时氧化膜发生电化学溶解破坏，大漏电流使电解液沸腾产气，造成电容鼓包、漏液甚至爆裂。',
  ],
  exp_04_diode: [
    '硅二极管正向导通必须克服内部 PN 结约 0.7V 的内建势垒压降（Vf），因此负载获得的峰值电压约为 Um − 0.7V。',
    '三相六管全波桥式整流把三相正负半周能量全部利用，输出为 6 脉波直流，纹波系数小（未滤波仅 ~4%）、充电效率高且不需要笨重的超大滤波电容。',
  ],
  exp_05_zener: [
    '稳压管一旦击穿，动态内阻仅几欧姆；去掉限流电阻 R1 直接并接 12V 会导致数安培反向电流瞬间涌入，远超稳压管 0.5W–1W 额定功耗而立刻烧毁击穿！',
    '当输入低于 Vz(5.1V) 时稳压管未击穿处于截止开路状态，此时输出电压由 R1(220Ω) 与 RL(1kΩ) 纯串联分压决定：Vout = 4.0 × 1000/1220 ≈ 3.28V。',
  ],
  exp_06_npn: [
    '三极管 BE 结本质是正向压降约 0.7V 的 PN 结二极管；若把 12V 不串电阻直连基极，会产生超大基极电流瞬间烧毁 BE 结。',
    '低边开关只需把 N 型开关管发射极/源极接地，ECU 输出 5V 逻辑电平即可轻松可靠驱动 12V/24V 执行器，无需复杂升压自举高边驱动电路，成本低、散热好。',
  ],
  exp_07_pnp: [
    '车灯或雨刮等单线制负载壳体已永久焊接/螺栓固定在车身搭铁上（负极无法断开），只能在电源正极侧用高边开关（PNP / PMOS / 智能高边芯片）控制通断。',
  ],
  exp_08_mosfet_motor: [
    'MOSFET 栅极绝缘阻抗极高且存在栅源寄生电容 Cgs；若缺少下拉电阻，断开开关后栅极电荷无法泄放，电机将继续保持半导通运转甚至因栅极感应静电烧管！',
    '若续流二极管正接并联在电机两端，通电瞬间电源将经正向导通的二极管直接走 MOSFET 形成近零阻短路大电流，瞬间烧毁二极管与功率管。',
  ],
  exp_09_lm358: [
    'LM358 内部输出级为达林顿推挽三极管结构，上拉管与恒流源至少需要约 1.1–1.5V 的导通压降裕量，并非轨到轨（Rail-to-Rail）运放，故 12V 供电最高仅能输出约 10.5–10.8V。',
    'Rf=0Ω 且去掉 R1 时，Av = 1 + 0/∞ = 1.00，变为“电压跟随器”（阻抗缓冲器），用于在传感器与 ECU ADC 间实现高输入阻抗隔离。',
  ],
  exp_10_ne555: [
    '充电电流须同时流过 R1+R2，而放电仅经 R2 流入 Pin 7 内部放电管，故 t_high = 0.693(R1+R2)C 必然大于 t_low = 0.693·R2·C，占空比恒大于 50%。',
    '可在 R2 两端并联一只导向二极管（充电走 R1 绕过 R2、放电仅走 R2）并改用带中心抽头的电位器，实现占空比 5%–95% 宽范围连续可调。',
  ],
  exp_11_pwm_speed: [
    '调速电阻靠消耗多余电能发热降压，低速时一半以上电能白白变成废热；PWM 功率管要么完全截止（I≈0）要么低阻饱和导通（Vds≈0.1V），自身几乎不发热，效率高达 95%+ 且支持无级调速！',
  ],
  exp_12_sensor_cond: [
    'NTC 分压网络自身输出内阻在几百至几千欧级别；加入高输入阻抗 LM358 电压跟随器可以彻底隔离后级比较器或长线束的负载拉低效应，确保温度采样精准无偏移。',
    '若 NTC 断路（阻值→∞），上拉电阻直接将采样节点拉至 +5.00V；ECU 识别采样电压超过合理上限（如 >4.85V，对应不可能的 −40℃）即点亮故障灯并存储 P0118“冷却液温度传感器电路高电位”故障码。',
  ],
  exp_13_relay: [
    '继电器线圈是大电感，断开开关瞬间电流骤变产生 −60V 至 −150V 反向自感电动势，极易拉弧烧毁控制开关或击穿 ECU 驱动三极管；反并续流二极管为电感电流提供续流泄放回路，将反峰钳位在 −0.7V 安全范围。',
    '5Ω 接触电阻串联在 10A 大灯/电机回路中会产生 ΔU = 10×5 = 50V（实际限流后压降数伏、触点自身发热高达几十瓦），导致负载严重欠压无力且继电器塑料底座烤化烧焦。',
  ],
  exp_14_motor_reverse: [
    '当两个开关同时按下时，两只继电器 30 脚同时吸合到 +12V，电机 M+ 与 M− 等电位（压差 0V）故不构成电源短路；同时电机转子靠惯性切割磁场产生的反电动势通过两条低阻电源母线形成短路能耗制动电流，让电机迅速刹停！',
  ],
  exp_15_inv_opamp: [
    '反相比例放大器输出 Vout = −(Rf/R1)·Vin。当输入为正半周时理论输出必须为负电压；若只给运放单电源（+12V/0V），输出最低只能降到 ~0.05V 无法输出负值，导致整个正半周对应的负输出被削平在 0V。',
    '“虚地”是指深度负反馈使 IN− 电位动态跟踪到约 0V，但它并没有用铜线直接短路到地，因此输入电流不会漏入地线而是全部流经反馈电阻 Rf 形成精确比例电压；若真用导线接地，反相端被死锁，放大器彻底失效！',
  ],
  exp_16_follower: [
    '汽车大量传感器（氧传感器、热敏分压、压电爆震等）带载能力很弱；电压跟随器提供近无穷大输入阻抗与极低输出阻抗，既不消耗传感器能量又能强势驱动长线束、滤波器与多路 ADC 采样保持电容，起到完美“隔离缓冲”作用。',
  ],
  exp_17_adder: [
    '不会影响！因为 IN− 节点在负反馈下始终钳位在 0V 虚地，流过 R2 的电流严格等于 I2 = (V2 − 0)/R2，与 V1 支路完全解耦互不串扰。',
    '把双极性交流信号作为 V1、负的固定直流参考电压（如 −2.5V）作为 V2 送入反相加法器，即可在输出端把信号整体平移至 +2.5V 中心，完美适配 0–5V 单片机 ADC 采样窗口！',
  ],
  exp_18_subtractor: [
    '动力电池高压母线对地可能高达 400V 或 12V 高边共模电位，而分流器上的有效电流压降仅几十毫伏；只有对称差分减法电路能抵消几十上百伏共模电压，纯净提取出毫伏级真实电流压差。',
  ],
  exp_19_single_comp: [
    '“虚短（V+ ≈ V−）”成立的前提是电路引入了深度负反馈且输出处于线性区；电压比较器工作在开环（或正反馈）深度饱和区，输出被电源轨死锁，根本无法把 IN− 拉向 IN+，因此严禁套用虚短！',
    '叠加噪声的信号缓慢穿过单一阈值时会在门限上下反复跨越，造成输出端高频剧烈抖动（振铃误触发）；解决方案是引入正反馈电阻构成“滞回比较器（施密特触发器）”。',
  ],
  exp_20_hysteresis_comp: [
    '引入的是正反馈（OUT 经 Rf 连回同相端 IN+）。正反馈迫使门限在输出翻转瞬间立刻向相反方向跳开一段“回差窗口 ΔV_H”，只要干扰噪声峰峰值小于 ΔV_H，就不可能再次把输出撞翻回来，极大提高抗干扰能力。',
    '回差宽度近似 ΔV_H ≈ (V_OH − V_OL) · R1 / (R1 + Rf)。增大正反馈电阻 Rf 会削弱正反馈系数，因此回差窗口 ΔV_H 会变窄。',
  ],
  exp_21_bjt_ce: [
    'Cin 与 Cout 负责“隔直流、通交流”，防止信号源内阻和负载 RL 破坏三极管的直流静态偏置 Q 点。若用导线短接 Cin，信号源的低直流内阻会把基极直流电位几乎拉到 0V，三极管立即完全截止无法放大！',
    '拆掉旁路电容 Ce 后，发射极电阻 Re 将直接串联在交流通道中引入极强交流电流串联负反馈，增益会由数十倍骤降至约 (Rc∥RL)/Re ≈ 1.65 倍（但线性度和输入阻抗会提高）。',
  ],
  exp_22_bjt_qpoint: [
    '集电极电压向上最大只能摆到 Vcc（12V），向下最低只能摆到 Vce_sat（~0.2V）。只有把静态 Vceq 设在中间（~6V），输出波形向上和向下的不失真空间才能同时最大化！',
    '温度升高 → Ic 增大 → Ve = Ie·Re 升高 → Vbe = Vb − Ve 减小 → Ib 减小 → 拉回 Ic！这就是经典的“发射极直流电流负反馈”稳 Q 机制。',
  ],
  exp_23_bjt_distortion: [
    'NPN 共射极“顶削是截止失真”，说明静态工作点 Q 偏低（基极电流 Ib 太小）。应【减小】上偏置电阻 Rb1 以增大基极偏置电流，把 Q 点拉回直流负载线中点！',
    '上下双边同时削平说明输入交流信号幅值过大，超出了放大器整个线性动态范围（电源电压允许的最大摆幅）；应减小输入信号幅值或降低放大倍数。',
  ],
  exp_24_ac_dc_path: [
    '理想直流电压源端电压恒定不变（ΔU_CC ≡ 0），对变化量（交流小信号）而言两点间交流压降为零，因此 +VCC 母线在交流等效电路中与参考地 GND 等电位，必须视为“交流短路接地”！',
    '因为电容器对直流呈开路（Xc → ∞），并入 Ce 完全不改变直流等效电路，故 Q 点纹丝不动；而在交流频率下 Ce 容抗很小将 Re 交流旁路，显著提升交流电压增益。',
  ],
  exp_25_full_bridge: [
    '全波桥式整流每个半周电流都必须同时串联经过两只对角导通的硅二极管（正半周 D1+D4，负半周 D2+D3），故总正向压降约为 2×0.7V = 1.4V。',
    '若把 AC2 直接短接到直流 GND（BR1 负极），交流负半周时对应桥臂二极管会被电源直接短路（AC1→D→GND→AC2），产生极大短路电流立刻烧毁整流桥与变压器！',
  ],
  exp_26_cap_filter: [
    '加重负载（减小 RL、增大电流 I_load）时，电容放电时间常数 τ = RL·C 变短、放电速度加快，导致波谷跌落更深：直流平均电压【降低】，纹波峰峰值 ΔU_pp【显著增大】！',
    '正常三相六管发电机每周期有 6 个密集重叠波峰，电瓶上交流纹波仅 ~0.1–0.2Vpp；一旦任意一只整流二极管开路，每 6 峰缺 1 峰造成严重波谷塌陷，交流纹波立刻飙升至 1.5Vpp 以上，示波器一眼即可确诊！',
  ],
  exp_27_rc_filter: [
    '若截止频率低至 0.1Hz（时间常数 ~1.6s），急踩油门或发动机升温变化要延迟好几秒才传到 ECU，会导致油门响应迟钝、空燃比控制严重滞后甚至熄火！',
    '在 f = fc 处电压幅度衰减至原来的 1/√2 ≈ 0.707 倍；因负载功率 P ∝ U²，此时输出功率恰好为最大通带功率的 (0.707)² = 0.50（一半），换算分贝为 10·log10(0.5) = −3.01 dB，故称 −3dB 半功率截止点！',
  ],
  exp_28_logic_combo: [
    'CMOS 逻辑门输入阻抗高达 10¹² Ω；若去掉下拉电阻，开关断开时输入脚处于“悬空”状态，极易感应空间电磁干扰在 0 和 1 之间乱跳导致误触发启动！10kΩ 下拉电阻保证断开时稳定锁定 0.00V。',
    '将 2 输入与非门（NAND）的 A、B 两个输入端直接短接在一起作为单一输入端（或把其中一脚接高电平 +5V），此时 Y = (A·A)′ = A′，即等效为一只标准非门（NOT）！',
  ],
};

function getComp(doc: CircuitDocument, id: string) {
  return doc.components.find((c) => c.id === id);
}

/**
 * Computes live side-by-side Theory Formula vs Real MNA Measured comparison rows
 * using the user's ACTUAL current component parameters on the workbench!
 */
export function evaluateFormulaComparison(
  exp: ExperimentSpec,
  doc: CircuitDocument,
  snap: SimulationSnapshot | null,
  psu: BenchPSUState,
  sigGen: SignalGenState
): FormulaCompareRow[] {
  if (!snap) return [];
  const rows: FormulaCompareRow[] = [];
  const rtOf = (id: string) => snap.components.get(id);

  switch (exp.id) {
    case 'exp_01_led': {
      const vcc = Number(getComp(doc, 'v1')?.params.voltage ?? 12);
      const r1 = Number(getComp(doc, 'r1')?.params.resistance ?? 510);
      const col = String(getComp(doc, 'led1')?.params.color ?? 'red');
      const vf = LED_VF[col] ?? 1.9;
      const closed = Boolean(getComp(doc, 'sw1')?.params.closed);
      const iTh = closed ? Math.max(0, (vcc - vf) / Math.max(1, r1)) * 1000 : 0;
      const iMe = (rtOf('led1')?.current ?? 0) * 1000;
      rows.push({
        metric: 'LED 支路电流 I',
        formula: closed ? '(Vcc − Vf) / R1' : '开关断开 → 0',
        theoretical: `${iTh.toFixed(1)} mA`,
        measured: `${iMe.toFixed(1)} mA`,
        status: Math.abs(iMe - iTh) <= Math.max(1.5, iTh * 0.12) ? 'match' : 'warn',
      });
      break;
    }

    case 'exp_02_series_parallel': {
      const v = Number(getComp(doc, 'v1')?.params.voltage ?? 12);
      const r1 = Number(getComp(doc, 'r1')?.params.resistance ?? 1000);
      const r2 = Number(getComp(doc, 'r2')?.params.resistance ?? 2000);
      const r3 = Number(getComp(doc, 'r3')?.params.resistance ?? 2000);
      const r23 = (r2 * r3) / Math.max(1, r2 + r3);
      const vaTh = v * (r23 / (r1 + r23));
      const i1Th = (v / (r1 + r23)) * 1000;
      const vaMe = rtOf('r2')?.voltageDrop ?? 0;
      const i1Me = (rtOf('r1')?.current ?? 0) * 1000;
      const i2Me = (rtOf('r2')?.current ?? 0) * 1000;
      const i3Me = (rtOf('r3')?.current ?? 0) * 1000;
      rows.push(
        {
          metric: '中间节点电位 U_A',
          formula: 'V · (R2∥R3) / (R1 + R2∥R3)',
          theoretical: `${vaTh.toFixed(2)} V`,
          measured: `${vaMe.toFixed(2)} V`,
          status: Math.abs(vaMe - vaTh) < 0.1 ? 'match' : 'warn',
        },
        {
          metric: 'KCL 校验 I1 = I2 + I3',
          formula: 'I1 − (I2 + I3) = 0',
          theoretical: `${i1Th.toFixed(2)} mA`,
          measured: `${i1Me.toFixed(2)} = ${i2Me.toFixed(2)} + ${i3Me.toFixed(2)} mA`,
          status: Math.abs(i1Me - (i2Me + i3Me)) < 0.05 ? 'match' : 'warn',
        }
      );
      break;
    }

    case 'exp_03_rc': {
      const r1 = Number(getComp(doc, 'r1')?.params.resistance ?? 1000);
      const cUf = Number(getComp(doc, 'c1')?.params.capacitanceUf ?? 220);
      const tau = r1 * cUf * 1e-6;
      rows.push({
        metric: 'RC 时间常数 τ',
        formula: 'τ = R1 · C1',
        theoretical: `${(tau * 1000).toFixed(1)} ms (1τ达63.2%)`,
        measured: `当前 Vc = ${(rtOf('c1')?.capVoltage ?? 0).toFixed(2)} V`,
        status: 'info',
      });
      break;
    }

    case 'exp_05_zener': {
      const vz = Number(getComp(doc, 'zd1')?.params.vz ?? 5.1);
      const vin = psu.enabled ? psu.targetVoltage : 0;
      const r1 = Number(getComp(doc, 'r1')?.params.resistance ?? 220);
      const rl = Number(getComp(doc, 'rl')?.params.resistance ?? 1000);
      const vTh = Math.min(vz, vin * (rl / (r1 + rl)));
      const vMe = rtOf('rl')?.voltageDrop ?? 0;
      rows.push({
        metric: '负载稳压输出 Vout',
        formula: vin * (rl / (r1 + rl)) > vz ? '稳压钳位 ≈ Vz' : '未击穿 Vin·RL/(R1+RL)',
        theoretical: `${vTh.toFixed(2)} V`,
        measured: `${vMe.toFixed(2)} V`,
        status: Math.abs(vMe - vTh) < 0.25 ? 'match' : 'warn',
      });
      break;
    }

    case 'exp_09_lm358': {
      const rf = Number(getComp(doc, 'rf')?.params.resistance ?? 2000);
      const r1 = Number(getComp(doc, 'r1')?.params.resistance ?? 1000);
      const avTh = 1 + rf / Math.max(1, r1);
      const vin = rtOf('u1')?.pinVoltages.in_p ?? 0;
      const vout = rtOf('u1')?.pinVoltages.out ?? 0;
      const vTh = Math.min(10.85, Math.max(0.05, vin * avTh));
      rows.push({
        metric: '同相放大瞬时输出 Vout',
        formula: `Vin × (1 + Rf/R1) = ${avTh.toFixed(2)}× Vin`,
        theoretical: `${vTh.toFixed(2)} V`,
        measured: `${vout.toFixed(2)} V`,
        status: Math.abs(vout - vTh) < 0.15 ? 'match' : 'warn',
      });
      break;
    }

    case 'exp_10_ne555': {
      const r1 = Number(getComp(doc, 'r1')?.params.resistance ?? 10000);
      const r2 = Number(getComp(doc, 'r2')?.params.resistance ?? 22000);
      const cUf = Number(getComp(doc, 'c1')?.params.capacitanceUf ?? 10);
      const fTh = 1.44 / ((r1 + 2 * r2) * cUf * 1e-6);
      const dTh = ((r1 + r2) / (r1 + 2 * r2)) * 100;
      rows.push({
        metric: 'NE555 理论振荡频率 / 占空比',
        formula: 'f = 1.44 / [(R1+2R2)·C]',
        theoretical: `${fTh.toFixed(2)} Hz · D=${dTh.toFixed(1)}%`,
        measured: `Vc=${(rtOf('c1')?.capVoltage ?? 0).toFixed(2)}V (${rtOf('u555')?.ne555OutHigh ? '充电高' : '放电低'})`,
        status: 'info',
      });
      break;
    }

    case 'exp_12_sensor_cond': {
      const tc = Number(getComp(doc, 'ntc1')?.params.temperatureC ?? 25);
      const r25 = Number(getComp(doc, 'ntc1')?.params.r25 ?? 2500);
      const beta = Number(getComp(doc, 'ntc1')?.params.beta ?? 3950);
      const r1 = Number(getComp(doc, 'rpu')?.params.resistance ?? 2500);
      const pct = Number(getComp(doc, 'rv1')?.params.positionPct ?? 89);
      const rNtc = evalNtcResistance(r25, beta, tc);
      const vNtcTh = 5 * (rNtc / (r1 + rNtc));
      const vTh = 5 * (1 - pct / 100);
      const vNtcMe = rtOf('ntc1')?.voltageDrop ?? 0;
      const iLed = (rtOf('led1')?.current ?? 0) * 1000;
      rows.push(
        {
          metric: `NTC(${tc}℃) 分压采样`,
          formula: `5V · R(${tc}℃) / (R1 + R)`,
          theoretical: `${vNtcTh.toFixed(2)} V (R=${rNtc.toFixed(0)}Ω)`,
          measured: `${vNtcMe.toFixed(2)} V`,
          status: Math.abs(vNtcMe - vNtcTh) < 0.05 ? 'match' : 'warn',
        },
        {
          metric: '超温报警比较判决',
          formula: `V_NTC < Vth (${vTh.toFixed(2)}V, ~80.9℃)`,
          theoretical: vNtcTh < vTh - 0.02 ? '报警灯点亮 ON' : '报警灯熄灭 OFF',
          measured: iLed > 3 ? `亮灯 (${iLed.toFixed(1)} mA)` : `熄灭 (${iLed.toFixed(1)} mA)`,
          status: (vNtcTh < vTh - 0.02 && iLed > 3) || (vNtcTh > vTh + 0.02 && iLed < 1) ? 'match' : 'info',
        }
      );
      break;
    }

    case 'exp_15_inv_opamp': {
      const r1 = Number(getComp(doc, 'r1')?.params.resistance ?? 10000);
      const rf = Number(getComp(doc, 'rf')?.params.resistance ?? 20000);
      const av = -rf / Math.max(1, r1);
      const vin = rtOf('gen1')?.pinVoltages.out ?? 0;
      const vout = rtOf('u1')?.pinVoltages.out ?? 0;
      const vInN = rtOf('u1')?.pinVoltages.in_n ?? 0;
      const vTh = Math.max(-11.95, Math.min(10.85, av * vin));
      rows.push(
        {
          metric: '反相输出电压 Vout',
          formula: `−(Rf/R1)·Vin = ${av.toFixed(2)}·Vin`,
          theoretical: `${vTh.toFixed(2)} V`,
          measured: `${vout.toFixed(2)} V`,
          status: Math.abs(vout - vTh) < 0.15 ? 'match' : 'warn',
        },
        {
          metric: '反相端“虚地”电位 V−',
          formula: '线性负反馈下 V− ≈ V+ = 0V',
          theoretical: '0.000 V',
          measured: `${vInN.toFixed(4)} V`,
          status: Math.abs(vInN) < 0.02 ? 'match' : 'warn',
        }
      );
      break;
    }

    case 'exp_16_follower': {
      const vs = Number(getComp(doc, 'vs')?.params.voltage ?? 5);
      const vIn = rtOf('u1')?.pinVoltages.in_p ?? 0;
      const vOut = rtOf('rl')?.pinVoltages['1'] ?? 0;
      rows.push({
        metric: '重负载缓冲跟随 Vout',
        formula: 'Vout = 1.000 × Vin (无跟随仅 0.24V!)',
        theoretical: `${vs.toFixed(2)} V`,
        measured: `IN+=${vIn.toFixed(2)}V → OUT=${vOut.toFixed(2)}V`,
        status: Math.abs(vOut - vs) < 0.12 ? 'match' : 'warn',
      });
      break;
    }

    case 'exp_17_adder': {
      const v1 = Number(getComp(doc, 'v1')?.params.voltage ?? 2);
      const v2 = Number(getComp(doc, 'v2')?.params.voltage ?? 3);
      const r1 = Number(getComp(doc, 'r1')?.params.resistance ?? 10000);
      const r2 = Number(getComp(doc, 'r2')?.params.resistance ?? 10000);
      const rf = Number(getComp(doc, 'rf')?.params.resistance ?? 10000);
      const vTh = Math.max(-11.95, Math.min(10.85, -rf * (v1 / r1 + v2 / r2)));
      const vMe = rtOf('u1')?.pinVoltages.out ?? 0;
      rows.push({
        metric: '反相求和输出 Vout',
        formula: '−Rf·(V1/R1 + V2/R2)',
        theoretical: `${vTh.toFixed(2)} V`,
        measured: `${vMe.toFixed(2)} V`,
        status: Math.abs(vMe - vTh) < 0.12 ? 'match' : 'warn',
      });
      break;
    }

    case 'exp_18_subtractor': {
      const v1 = Number(getComp(doc, 'v1')?.params.voltage ?? 2);
      const v2 = Number(getComp(doc, 'v2')?.params.voltage ?? 5);
      const r1 = Number(getComp(doc, 'r1')?.params.resistance ?? 10000);
      const r2 = Number(getComp(doc, 'r2')?.params.resistance ?? 10000);
      const r3 = Number(getComp(doc, 'r3')?.params.resistance ?? 10000);
      const rf = Number(getComp(doc, 'rf')?.params.resistance ?? 10000);
      const vPlus = v2 * (r3 / (r2 + r3));
      const vTh = Math.max(-11.95, Math.min(10.85, vPlus * (1 + rf / r1) - v1 * (rf / r1)));
      const vMe = rtOf('u1')?.pinVoltages.out ?? 0;
      rows.push({
        metric: '差分减法输出 Vout',
        formula: '(Rf/R1)·(V2 − V1)  [对称匹配]',
        theoretical: `${vTh >= 0 ? '+' : ''}${vTh.toFixed(2)} V`,
        measured: `${vMe >= 0 ? '+' : ''}${vMe.toFixed(2)} V`,
        status: Math.abs(vMe - vTh) < 0.12 ? 'match' : 'warn',
      });
      break;
    }

    case 'exp_20_hysteresis_comp': {
      const vcc = Number(getComp(doc, 'vcc')?.params.voltage ?? 10);
      const vref = Number(getComp(doc, 'vref')?.params.voltage ?? 5);
      const r1 = Number(getComp(doc, 'r1')?.params.resistance ?? 10000);
      const rf = Number(getComp(doc, 'rf')?.params.resistance ?? 20000);
      const vOH = vcc - 0.15;
      const vOL = 0.08;
      const vThHi = (vref * rf + vOH * r1) / (r1 + rf);
      const vThLo = (vref * rf + vOL * r1) / (r1 + rf);
      const vCurTh = rtOf('cmp1')?.pinVoltages.in_p ?? 0;
      rows.push({
        metric: '施密特双门限 & 回差 ΔV_H',
        formula: '(Vref·Rf + Vout·R1)/(R1+Rf)',
        theoretical: `V+=${vThHi.toFixed(2)}V / V−=${vThLo.toFixed(2)}V (Δ=${(vThHi - vThLo).toFixed(2)}V)`,
        measured: `当前 IN+ 门限 = ${vCurTh.toFixed(2)} V`,
        status: Math.abs(vCurTh - vThHi) < 0.12 || Math.abs(vCurTh - vThLo) < 0.12 ? 'match' : 'warn',
      });
      break;
    }

    case 'exp_21_bjt_ce':
    case 'exp_22_bjt_qpoint':
    case 'exp_23_bjt_distortion':
    case 'exp_24_ac_dc_path': {
      const q = rtOf('q1');
      const vcc = Number(getComp(doc, 'vcc')?.params.voltage ?? 12);
      const vce = q?.voltageDrop ?? 0;
      const icMa = (q?.current ?? 0) * 1000;
      const vbe = q ? q.pinVoltages.b - q.pinVoltages.e : 0;
      const region = icMa < 0.05 ? '截止区' : vce < 0.6 ? '饱和区' : '线性放大区';
      rows.push(
        {
          metric: '静态/瞬态工作点 (Ic, Vce)',
          formula: `Vce = Vcc − Ic·(Rc+Re) · 最佳 ≈ ${(vcc / 2).toFixed(1)}V`,
          theoretical: `Vbe ≈ 0.67V · 最佳 Vce ≈ ${(vcc / 2).toFixed(1)}V`,
          measured: `Ic=${icMa.toFixed(2)}mA · Vce=${vce.toFixed(2)}V (${region})`,
          status: region === '线性放大区' && vce > 2.5 && vce < vcc - 2.0 ? 'match' : 'info',
        },
        {
          metric: '微变等效跨导 gm & 输入阻 rπ',
          formula: 'gm = Ic / 26mV · rπ = β / gm',
          theoretical: `gm≈${(icMa / 0.026).toFixed(1)}mS · rπ≈${icMa > 0.05 ? (120 * 0.026 / (icMa * 1e-3)).toFixed(0) : '∞'}Ω`,
          measured: `Vbe = ${vbe.toFixed(3)} V`,
          status: 'info',
        }
      );
      break;
    }

    case 'exp_25_full_bridge':
    case 'exp_26_cap_filter': {
      const amp = Number(getComp(doc, 'ac1')?.params.amplitude ?? 10);
      const f = Number(getComp(doc, 'ac1')?.params.frequency ?? 5);
      const rl = Number(getComp(doc, 'rl')?.params.resistance ?? 1000);
      const vPkTh = Math.max(0, amp - 1.4);
      const vMe = rtOf('rl')?.pinVoltages['1'] ?? 0;
      rows.push({
        metric: '全波整流峰值与倍频',
        formula: 'U_pk ≈ Um − 2·Vf · f_ripple = 2f',
        theoretical: `峰值 ≈ ${vPkTh.toFixed(1)}V · ${(2 * f).toFixed(0)}Hz`,
        measured: `当前负载瞬时 = ${vMe.toFixed(2)} V`,
        status: 'info',
      });
      if (exp.id === 'exp_26_cap_filter') {
        const cUf = Number(getComp(doc, 'c1')?.params.capacitanceUf ?? 220);
        const swOn = Boolean(getComp(doc, 'swc')?.params.closed);
        const rippleEst = swOn ? Math.min(vPkTh, vPkTh / (2 * f * rl * cUf * 1e-6)) : vPkTh;
        rows.push({
          metric: '理论纹波估算 ΔUpp',
          formula: swOn ? 'ΔU ≈ U_pk / (2·f·RL·C)' : '未接滤波电容',
          theoretical: `≈ ${rippleEst.toFixed(2)} Vpp (τ=${(rl * cUf * 1e-3).toFixed(0)}ms)`,
          measured: swOn ? '查看示波器 CH2 Vpp' : '未滤波全波脉动',
          status: 'info',
        });
      }
      break;
    }

    case 'exp_27_rc_filter': {
      const r = Number(getComp(doc, 'rlp')?.params.resistance ?? 2200);
      const c = Number(getComp(doc, 'clp')?.params.capacitanceUf ?? 10) * 1e-6;
      const fc = 1 / (2 * Math.PI * r * c);
      const f = sigGen.frequency;
      const hLp = 1 / Math.sqrt(1 + (f / fc) ** 2);
      const hHp = (f / fc) / Math.sqrt(1 + (f / fc) ** 2);
      rows.push(
        {
          metric: '−3dB 截止频率 fc',
          formula: 'fc = 1 / (2π·R·C)',
          theoretical: `${fc.toFixed(2)} Hz`,
          measured: `当前激励 f = ${f.toFixed(2)} Hz`,
          status: Math.abs(f - fc) < 0.4 ? 'match' : 'info',
        },
        {
          metric: '理论幅频增益 |H_LP| / |H_HP|',
          formula: '1/√(1+(f/fc)²) vs (f/fc)/√(1+(f/fc)²)',
          theoretical: `LP ${(hLp * 100).toFixed(1)}% · HP ${(hHp * 100).toFixed(1)}%`,
          measured: `CH1=${(rtOf('rlp')?.pinVoltages['2'] ?? 0).toFixed(2)}V · CH2=${(rtOf('rhp')?.pinVoltages['1'] ?? 0).toFixed(2)}V`,
          status: 'info',
        }
      );
      break;
    }

    case 'exp_28_logic_combo': {
      const a = Boolean(getComp(doc, 'sw_a')?.params.closed);
      const b = Boolean(getComp(doc, 'sw_b')?.params.closed);
      const c = Boolean(getComp(doc, 'sw_c')?.params.closed);
      const yTh = a && b && !c;
      const vY = rtOf('u3')?.pinVoltages.y ?? 0;
      const yMe = vY > 2.5;
      rows.push({
        metric: '组合逻辑输出 Y = A·B·C′',
        formula: `(${a ? 1 : 0}) · (${b ? 1 : 0}) · (${c ? 1 : 0})′`,
        theoretical: yTh ? '逻辑 1 (允许启动 · 绿灯亮)' : '逻辑 0 (互锁禁启 · 灯灭)',
        measured: `${yMe ? '逻辑 1' : '逻辑 0'} (${vY.toFixed(2)}V)`,
        status: yMe === yTh ? 'match' : 'warn',
      });
      break;
    }

    default: {
      // Generic live summary for any other experiment
      const totalP = Array.from(snap.components.values()).reduce((s, r) => s + r.power, 0);
      rows.push({
        metric: '全电路实时功率平衡',
        formula: 'ΣP_耗散 (由实时 MNA 节点求解)',
        theoretical: '收敛解满足 KCL/KVL',
        measured: `${snap.converged ? '已收敛' : '迭代中'} · 总功率 ${totalP.toFixed(3)} W`,
        status: snap.converged ? 'match' : 'warn',
      });
      break;
    }
  }

  return rows;
}

/**
 * Automated 0–100 Experiment Grader (Rubric: Components 25 + Topology/Safety 25 + Real Physics 50).
 * Runs genuine CircuitSolver verification on the student's current workbench circuit!
 */
export function gradeExperimentWork(
  exp: ExperimentSpec,
  doc: CircuitDocument,
  snap: SimulationSnapshot | null,
  psu: BenchPSUState,
  sigGen: SignalGenState
): ExperimentGradeReport {
  const items: ExperimentGradeItem[] = [];
  const weakTopics: string[] = [];

  // 1. Required component types check (25 pts)
  const reqCounts = new Map<string, number>();
  for (const c of exp.circuit.components) {
    if (c.type === 'ground') continue;
    reqCounts.set(c.type, (reqCounts.get(c.type) ?? 0) + 1);
  }
  const actualCounts = new Map<string, number>();
  for (const c of doc.components) {
    actualCounts.set(c.type, (actualCounts.get(c.type) ?? 0) + 1);
  }
  let missingTypes = 0;
  let totalReq = 0;
  for (const [t, need] of reqCounts) {
    totalReq += need;
    const have = actualCounts.get(t) ?? 0;
    if (have < need) missingTypes += need - have;
  }
  const compRatio = totalReq > 0 ? Math.max(0, (totalReq - missingTypes) / totalReq) : 1;
  const compPts = Math.round(compRatio * 25);
  items.push({
    label: '元器件选型与完整性',
    earned: compPts,
    max: 25,
    passed: missingTypes === 0,
    detail: missingTypes === 0 ? `所需 ${totalReq} 项核心元件均已齐备` : `尚缺少 ${missingTypes} 个必要元件`,
  });
  if (missingTypes > 0) weakTopics.push(`${exp.category}·元件选型`);

  // 2. Wiring connectivity & electrical safety (25 pts)
  const minWires = Math.max(2, Math.floor(exp.circuit.wires.length * 0.6));
  const hasWires = doc.wires.length >= minWires;
  const liveSnap = snap ?? new CircuitSolver().step(doc, 0.002, psu, sigGen);
  const fatalFaults = liveSnap.diagnostics.filter((d) => d.severity === 'fault');
  const overLimits = liveSnap.diagnostics.filter((d) => d.severity === 'overlimit');
  let safetyPts = 0;
  if (hasWires) safetyPts += 10;
  if (fatalFaults.length === 0) safetyPts += 10;
  if (overLimits.length === 0) safetyPts += 5;
  items.push({
    label: '电路连接与电气安全（无短路/反接/过载）',
    earned: safetyPts,
    max: 25,
    passed: safetyPts === 25,
    detail:
      fatalFaults.length > 0
        ? `检测到致命故障：${fatalFaults[0].title}`
        : !hasWires
          ? `导线数量不足（当前 ${doc.wires.length} 根，参考需约 ${exp.circuit.wires.length} 根）`
          : overLimits.length > 0
            ? `存在超限提示：${overLimits[0].title}`
            : '连接完整且无短路、极性反接或过载隐患',
  });
  if (safetyPts < 25) weakTopics.push('接线规范与故障排查');

  // 3. Live electrical performance check (50 pts)
  const formulaRows = evaluateFormulaComparison(exp, doc, liveSnap, psu, sigGen);
  const activeCurrents = Array.from(liveSnap.components.values()).some((r) => Math.abs(r.current) > 1e-4);
  const activeVoltages = Array.from(liveSnap.nodeVoltages.values()).some((v) => Math.abs(v) > 0.1);
  const hasWarn = formulaRows.some((r) => r.status === 'warn');
  const hasMatch = formulaRows.some((r) => r.status === 'match');

  let perfPts = 0;
  let perfDetail = '';
  if (!hasWires || fatalFaults.length > 0 || !activeVoltages) {
    perfPts = 0;
    perfDetail = '电路未建立有效工作电位或存在严重短路，无法测得目标电参数';
  } else if (hasMatch && !hasWarn) {
    perfPts = 50;
    perfDetail = `核心指标与理论公式完全吻合：${formulaRows[0]?.metric ?? ''} = ${formulaRows[0]?.measured ?? '达标'}`;
  } else if (!hasWarn && activeCurrents) {
    perfPts = 45;
    perfDetail = `电路工作正常，实时 MNA 求解收敛且各项指标符合设计预期`;
  } else if (activeCurrents) {
    perfPts = 28;
    perfDetail = `电路已通电但存在指标偏差（${formulaRows.find((r) => r.status === 'warn')?.metric ?? '参数偏离理论值'}），请对照公式检查接线或元件参数`;
  } else {
    perfPts = 15;
    perfDetail = '电路存在开路或开关未闭合，无有效工作电流';
  }
  items.push({
    label: '实时电参数与理论公式吻合度',
    earned: perfPts,
    max: 50,
    passed: perfPts >= 40,
    detail: perfDetail,
  });
  if (perfPts < 40) weakTopics.push(exp.title.replace(/实验$/, ''));

  const score = compPts + safetyPts + perfPts;
  const gradeLabel = score >= 90 ? '优秀' : score >= 75 ? '良好' : score >= 60 ? '及格' : '待改进';
  const summary =
    score >= 90
      ? `🎉 实验达标（${score}分 · ${gradeLabel}）！接线规范且实测参数与理论公式高度一致。`
      : score >= 60
        ? `✅ 基本完成（${score}分 · ${gradeLabel}），可参考下方分项扣分提示进一步优化参数与接线。`
        : `⚠️ 尚未通过（${score}分），请先对照“接线错误诊断”与分步指南完善电路后再重新评分。`;

  return {
    experimentId: exp.id,
    score,
    maxScore: 100,
    gradeLabel,
    summary,
    items,
    weakTopics,
  };
}
