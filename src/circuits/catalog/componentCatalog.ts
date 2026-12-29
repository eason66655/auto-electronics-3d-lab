import type { ComponentDefinition, ComponentType } from '../types';

/**
 * Complete catalog of all 34 interactive 3D electronic components.
 * Coordinate convention on the 3D workbench:
 *   1 Three.js unit = 10 mm (so breadboard pitch 2.54mm ≈ 0.254 units,
 *   we use clean 0.25-unit pitch so DIP-8 / axial leads snap cleanly to breadboard holes!).
 */
const P = 0.25; // Breadboard hole pitch in 3D scene units

export const COMPONENT_CATALOG: Record<ComponentType, ComponentDefinition> = {
  // =========================================================================
  // 【基础元件】 (12)
  // =========================================================================
  resistor: {
    type: 'resistor',
    name: '色环电阻',
    enName: 'Carbon Film Resistor',
    category: 'basic',
    categoryLabel: '基础元件',
    shortCode: 'R',
    description: '限流、分压与偏置核心无源元件，满足欧姆定律 U = I·R，表面 4 色环随设定阻值实时更新。',
    pins: [
      { id: '1', label: 'P1', localPos: [-2 * P, 0.04, 0] },
      { id: '2', label: 'P2', localPos: [2 * P, 0.04, 0] },
    ],
    defaultParams: { resistance: 330, powerRating: 0.5 },
    paramSchemas: [
      { key: 'resistance', label: '标称阻值', unit: 'Ω', type: 'number', min: 1, max: 1000000, step: 10 },
      { key: 'powerRating', label: '额定功率', unit: 'W', type: 'number', min: 0.125, max: 10, step: 0.125 },
    ],
  },

  capacitor: {
    type: 'capacitor',
    name: '瓷片电容',
    enName: 'Ceramic Capacitor',
    category: 'basic',
    categoryLabel: '基础元件',
    shortCode: 'C',
    description: '无极性储能与高频滤波元件，遵循 I = C·dU/dt，隔直通交并抑制电源纹波。',
    pins: [
      { id: '1', label: 'P1', localPos: [-P, 0.04, 0] },
      { id: '2', label: 'P2', localPos: [P, 0.04, 0] },
    ],
    defaultParams: { capacitanceUf: 10 },
    paramSchemas: [
      { key: 'capacitanceUf', label: '电容量', unit: 'μF', type: 'number', min: 0.01, max: 1000, step: 1 },
    ],
  },

  electrolytic_cap: {
    type: 'electrolytic_cap',
    name: '电解电容',
    enName: 'Electrolytic Capacitor',
    category: 'basic',
    categoryLabel: '基础元件',
    shortCode: 'EC',
    description: '大容量有极性铝电解电容（白色条纹侧为负极），用于 RC 定时与电源低频滤波，反接将触发极性故障。',
    pins: [
      { id: 'pos', label: '+', localPos: [-P, 0.04, 0], role: 'pos' },
      { id: 'neg', label: '-', localPos: [P, 0.04, 0], role: 'neg' },
    ],
    defaultParams: { capacitanceUf: 470, voltageRating: 25 },
    paramSchemas: [
      { key: 'capacitanceUf', label: '电容量', unit: 'μF', type: 'number', min: 1, max: 10000, step: 10 },
      { key: 'voltageRating', label: '耐压值', unit: 'V', type: 'number', min: 6.3, max: 100, step: 5 },
    ],
  },

  inductor: {
    type: 'inductor',
    name: '电感线圈',
    enName: 'Copper Coil Inductor',
    category: 'basic',
    categoryLabel: '基础元件',
    shortCode: 'L',
    description: '电磁储能元件，遵循 U = L·dI/dt，通直阻交并在电流突变时产生自感反电动势。',
    pins: [
      { id: '1', label: 'L1', localPos: [-2 * P, 0.04, 0] },
      { id: '2', label: 'L2', localPos: [2 * P, 0.04, 0] },
    ],
    defaultParams: { inductanceMh: 100, seriesResistance: 2 },
    paramSchemas: [
      { key: 'inductanceMh', label: '电感量', unit: 'mH', type: 'number', min: 0.1, max: 5000, step: 10 },
      { key: 'seriesResistance', label: '线圈直流内阻', unit: 'Ω', type: 'number', min: 0.1, max: 200, step: 0.5 },
    ],
  },

  potentiometer: {
    type: 'potentiometer',
    name: '旋转电位器',
    enName: 'Rotary Potentiometer',
    category: 'basic',
    categoryLabel: '基础元件',
    shortCode: 'RV',
    description: '三端可调分压电阻器，旋转旋钮连续改变抽头 W 相对 A/B 端的分压比例（模拟节气门位置传感原理）。',
    pins: [
      { id: 'a', label: 'A', localPos: [-P, 0.04, P] },
      { id: 'w', label: 'W', localPos: [0, 0.04, P], role: 'out' },
      { id: 'b', label: 'B', localPos: [P, 0.04, P] },
    ],
    defaultParams: { resistance: 10000, positionPct: 50 },
    paramSchemas: [
      { key: 'resistance', label: '总阻值', unit: 'Ω', type: 'number', min: 100, max: 1000000, step: 100 },
      { key: 'positionPct', label: '旋钮位置', unit: '%', type: 'number', min: 1, max: 99, step: 1 },
    ],
  },

  thermistor: {
    type: 'thermistor',
    name: 'NTC 热敏电阻',
    enName: 'NTC Thermistor Sensor',
    category: 'basic',
    categoryLabel: '基础元件',
    shortCode: 'NTC',
    description: '汽车冷却液/进气温度传感器核心元件（负温度系数）：温度升高时阻值按指数规律显著下降。',
    pins: [
      { id: '1', label: 'T1', localPos: [-P, 0.04, 0] },
      { id: '2', label: 'T2', localPos: [P, 0.04, 0] },
    ],
    defaultParams: { r25: 2500, beta: 3950, temperatureC: 25 },
    paramSchemas: [
      { key: 'temperatureC', label: '环境/水温', unit: '℃', type: 'number', min: -20, max: 130, step: 5 },
      { key: 'r25', label: '25℃ 标称阻值', unit: 'Ω', type: 'number', min: 100, max: 100000, step: 100 },
    ],
  },

  ldr: {
    type: 'ldr',
    name: '光敏电阻',
    enName: 'Photoresistor (LDR)',
    category: 'basic',
    categoryLabel: '基础元件',
    shortCode: 'LDR',
    description: '汽车自动大灯光照检测元件：光照强度越强，硫化镉半导体载流子越多，电阻显著降低。',
    pins: [
      { id: '1', label: 'P1', localPos: [-P, 0.04, 0] },
      { id: '2', label: 'P2', localPos: [P, 0.04, 0] },
    ],
    defaultParams: { lightPct: 50 },
    paramSchemas: [
      { key: 'lightPct', label: '环境光照强度', unit: '%', type: 'number', min: 0, max: 100, step: 5 },
    ],
  },

  switch: {
    type: 'switch',
    name: '拨动开关',
    enName: 'Toggle Switch (SPST)',
    category: 'basic',
    categoryLabel: '基础元件',
    shortCode: 'SW',
    description: '单刀单掷机械拨动开关，支持点击切换导通/断开，模拟汽车点火钥匙或控制开关。',
    pins: [
      { id: '1', label: 'S1', localPos: [-P, 0.04, 0] },
      { id: '2', label: 'S2', localPos: [P, 0.04, 0] },
    ],
    defaultParams: { closed: true },
    paramSchemas: [
      { key: 'closed', label: '开关状态 (闭合)', unit: '', type: 'boolean' },
    ],
  },

  pushbutton: {
    type: 'pushbutton',
    name: '轻触按钮',
    enName: 'Tactile Pushbutton',
    category: 'basic',
    categoryLabel: '基础元件',
    shortCode: 'BTN',
    description: '常开点动按钮开关，按下时导通回路，用于触发信号或点动测试。',
    pins: [
      { id: '1', label: 'B1', localPos: [-P, 0.04, 0] },
      { id: '2', label: 'B2', localPos: [P, 0.04, 0] },
    ],
    defaultParams: { pressed: false },
    paramSchemas: [
      { key: 'pressed', label: '按钮按下闭合', unit: '', type: 'boolean' },
    ],
  },

  fuse: {
    type: 'fuse',
    name: '玻璃管保险丝',
    enName: 'Cartridge Fuse',
    category: 'basic',
    categoryLabel: '基础元件',
    shortCode: 'F',
    description: '汽车配电过流保护器件：流经电流超过额定熔断值时灯丝自动熔断切断回路，可手动复位更换。',
    pins: [
      { id: '1', label: 'F1', localPos: [-2 * P, 0.04, 0] },
      { id: '2', label: 'F2', localPos: [2 * P, 0.04, 0] },
    ],
    defaultParams: { ratingA: 1.0, blown: false },
    paramSchemas: [
      { key: 'ratingA', label: '额定熔断电流', unit: 'A', type: 'number', min: 0.05, max: 30, step: 0.1 },
      { key: 'blown', label: '熔断状态（取消即更换）', unit: '', type: 'boolean' },
    ],
  },

  relay: {
    type: 'relay',
    name: '车用电磁继电器',
    enName: 'Automotive 5-Pin SPDT Relay',
    category: 'basic',
    categoryLabel: '基础元件',
    shortCode: 'K',
    description: '标准汽车 DIN 5 脚单刀双掷继电器（85/86 线圈，30 公共端，87a 常闭，87 常开），以小电流安全控制大功率执行器。',
    pins: [
      { id: '85', label: '85(线圈+)', localPos: [-2 * P, 0.04, -P], role: 'coil' },
      { id: '86', label: '86(线圈-)', localPos: [-2 * P, 0.04, P], role: 'coil' },
      { id: '30', label: '30(COM)', localPos: [0, 0.04, 0], role: 'contact' },
      { id: '87a', label: '87a(NC)', localPos: [2 * P, 0.04, -P], role: 'contact' },
      { id: '87', label: '87(NO)', localPos: [2 * P, 0.04, P], role: 'contact' },
    ],
    defaultParams: { coilVoltage: 12, coilResistance: 120 },
    paramSchemas: [
      { key: 'coilVoltage', label: '线圈额定电压', unit: 'V', type: 'number', min: 5, max: 24, step: 1 },
      { key: 'coilResistance', label: '线圈内阻', unit: 'Ω', type: 'number', min: 20, max: 1000, step: 10 },
    ],
  },

  dc_motor: {
    type: 'dc_motor',
    name: '车用直流电机',
    enName: 'Automotive Brushed DC Motor',
    category: 'basic',
    categoryLabel: '基础元件',
    shortCode: 'M',
    description: '车窗升降/雨刮/冷却风扇执行电机，转速正比于驱动电压/PWM 占空比，调换电源极性实现真实正反转。',
    pins: [
      { id: 'pos', label: 'M+', localPos: [-2 * P, 0.04, -P], role: 'pos' },
      { id: 'neg', label: 'M-', localPos: [-2 * P, 0.04, P], role: 'neg' },
    ],
    defaultParams: { armatureResistance: 12, nominalVoltage: 12 },
    paramSchemas: [
      { key: 'armatureResistance', label: '电枢绕组内阻', unit: 'Ω', type: 'number', min: 2, max: 200, step: 1 },
      { key: 'nominalVoltage', label: '额定电压', unit: 'V', type: 'number', min: 3, max: 24, step: 1 },
    ],
  },

  bulb: {
    type: 'bulb',
    name: '汽车卤素车灯',
    enName: 'Automotive 12V Halogen Bulb',
    category: 'basic',
    categoryLabel: '基础元件',
    shortCode: 'LAMP',
    description: '12V 车载钨丝灯泡，通电后钨丝随实际功率发热发出真实暖金色灯光并照亮周边工作台，直观展示电阻发热与大灯继电器控制。',
    pins: [
      { id: '1', label: 'L1', localPos: [-P, 0.04, 0] },
      { id: '2', label: 'L2', localPos: [P, 0.04, 0] },
    ],
    defaultParams: { resistance: 24, nominalVoltage: 12 },
    paramSchemas: [
      { key: 'resistance', label: '灯丝热态电阻', unit: 'Ω', type: 'number', min: 4, max: 200, step: 2 },
      { key: 'nominalVoltage', label: '额定电压', unit: 'V', type: 'number', min: 3, max: 24, step: 1 },
    ],
  },

  buzzer: {
    type: 'buzzer',
    name: '车用有源蜂鸣器',
    enName: 'Automotive Piezo Alarm Buzzer',
    category: 'basic',
    categoryLabel: '基础元件',
    shortCode: 'BUZ',
    description: '倒车雷达/未系安全带/高温报警蜂鸣器：施加正向电压（>2.5V）即通过 Web Audio 发出真实报警提示音并伴随声波脉动环！',
    pins: [
      { id: 'pos', label: 'BZ+', localPos: [-P, 0.04, 0], role: 'pos' },
      { id: 'neg', label: 'BZ-', localPos: [P, 0.04, 0], role: 'neg' },
    ],
    defaultParams: { frequencyHz: 2200, resistance: 240 },
    paramSchemas: [
      { key: 'frequencyHz', label: '报警音调频率', unit: 'Hz', type: 'number', min: 500, max: 3800, step: 100 },
    ],
  },

  // =========================================================================
  // 【半导体】 (9)
  // =========================================================================
  diode: {
    type: 'diode',
    name: '普通二极管',
    enName: 'Rectifier Diode (1N4007)',
    category: 'semiconductor',
    categoryLabel: '半导体',
    shortCode: 'D',
    description: 'PN 结单向导电半导体器件（银色色环侧为阴极 K），正向压降约 0.7V，广泛用于整流与感性负载续流保护。',
    pins: [
      { id: 'a', label: 'A(正)', localPos: [-2 * P, 0.04, 0], role: 'pos' },
      { id: 'k', label: 'K(负)', localPos: [2 * P, 0.04, 0], role: 'neg' },
    ],
    defaultParams: { vf: 0.7 },
    paramSchemas: [
      { key: 'vf', label: '正向导通压降 Vf', unit: 'V', type: 'number', min: 0.2, max: 1.5, step: 0.05 },
    ],
  },

  zener: {
    type: 'zener',
    name: '稳压二极管',
    enName: 'Zener Diode (5.1V)',
    category: 'semiconductor',
    categoryLabel: '半导体',
    shortCode: 'ZD',
    description: '利用反向齐纳击穿特性在阴极—阳极间维持恒定基准电压（如 5.1V），必须配合串联限流电阻使用。',
    pins: [
      { id: 'a', label: 'A(阳)', localPos: [-2 * P, 0.04, 0], role: 'pos' },
      { id: 'k', label: 'K(阴)', localPos: [2 * P, 0.04, 0], role: 'neg' },
    ],
    defaultParams: { vz: 5.1 },
    paramSchemas: [
      { key: 'vz', label: '稳压值 Vz', unit: 'V', type: 'number', min: 2.4, max: 24, step: 0.1 },
    ],
  },

  led: {
    type: 'led',
    name: '发光二极管 LED',
    enName: 'Light Emitting Diode',
    category: 'semiconductor',
    categoryLabel: '半导体',
    shortCode: 'LED',
    description: '电致发光二极管（长脚为正极 A，平边侧为负极 K），典型工作电流 5–20mA，发光亮度由真实求解电流驱动。',
    pins: [
      { id: 'a', label: 'A(+)', localPos: [-P, 0.04, 0], role: 'pos' },
      { id: 'k', label: 'K(-)', localPos: [P, 0.04, 0], role: 'neg' },
    ],
    defaultParams: { color: 'red', maxCurrentMa: 30 },
    paramSchemas: [
      {
        key: 'color',
        label: '发光颜色',
        unit: '',
        type: 'select',
        options: [
          { value: 'red', label: '红色 (Vf ≈ 1.9V)' },
          { value: 'yellow', label: '黄色 (Vf ≈ 2.1V)' },
          { value: 'green', label: '绿色 (Vf ≈ 2.2V)' },
          { value: 'blue', label: '蓝色 (Vf ≈ 3.1V)' },
        ],
      },
      { key: 'maxCurrentMa', label: '最大允许电流', unit: 'mA', type: 'number', min: 10, max: 100, step: 5 },
    ],
  },

  photodiode: {
    type: 'photodiode',
    name: '光电二极管',
    enName: 'Silicon Photodiode',
    category: 'semiconductor',
    categoryLabel: '半导体',
    shortCode: 'PD',
    description: '将入射光信号转换为反向光电流的光敏半导体器件，用于汽车雨量/阳光传感器与光电编码器。',
    pins: [
      { id: 'a', label: 'A(+)', localPos: [-P, 0.04, 0], role: 'pos' },
      { id: 'k', label: 'K(-)', localPos: [P, 0.04, 0], role: 'neg' },
    ],
    defaultParams: { lightPct: 50 },
    paramSchemas: [
      { key: 'lightPct', label: '光照强度', unit: '%', type: 'number', min: 0, max: 100, step: 5 },
    ],
  },

  npn: {
    type: 'npn',
    name: 'NPN 三极管',
    enName: 'NPN BJT (S8050 / 2N2222)',
    category: 'semiconductor',
    categoryLabel: '半导体',
    shortCode: 'Q-N',
    description: '电流控制型半导体器件（E-B-C）：基极正向偏置（Vbe > 0.65V）产生小电流 Ib，控制集电极大电流 Ic = β·Ib 导通低边负载。',
    pins: [
      { id: 'e', label: 'E', localPos: [-P, 0.04, 0], role: 'emitter' },
      { id: 'b', label: 'B', localPos: [0, 0.04, 0], role: 'base' },
      { id: 'c', label: 'C', localPos: [P, 0.04, 0], role: 'collector' },
    ],
    defaultParams: { beta: 120 },
    paramSchemas: [
      { key: 'beta', label: '直流放大倍数 β', unit: '', type: 'number', min: 20, max: 400, step: 10 },
    ],
  },

  pnp: {
    type: 'pnp',
    name: 'PNP 三极管',
    enName: 'PNP BJT (S8550 / 2N2907)',
    category: 'semiconductor',
    categoryLabel: '半导体',
    shortCode: 'Q-P',
    description: '高边开关常用双极型三极管（E-B-C）：发射极接正电源，基极拉低（Veb > 0.65V）时发射极向集电极导通电流。',
    pins: [
      { id: 'e', label: 'E', localPos: [-P, 0.04, 0], role: 'emitter' },
      { id: 'b', label: 'B', localPos: [0, 0.04, 0], role: 'base' },
      { id: 'c', label: 'C', localPos: [P, 0.04, 0], role: 'collector' },
    ],
    defaultParams: { beta: 120 },
    paramSchemas: [
      { key: 'beta', label: '直流放大倍数 β', unit: '', type: 'number', min: 20, max: 400, step: 10 },
    ],
  },

  nmos: {
    type: 'nmos',
    name: 'N 沟道 MOSFET',
    enName: 'N-Ch Power MOSFET (IRFZ44N)',
    category: 'semiconductor',
    categoryLabel: '半导体',
    shortCode: 'M-N',
    description: '电压控制型低边功率开关管（G-D-S）：栅源电压 Vgs 超过阈值 Vth 即低阻导通漏源沟道，用于汽车喷油器与直流电机 PWM 驱动。',
    pins: [
      { id: 'g', label: 'G', localPos: [-P, 0.04, 0], role: 'gate' },
      { id: 'd', label: 'D', localPos: [0, 0.04, 0], role: 'drain' },
      { id: 's', label: 'S', localPos: [P, 0.04, 0], role: 'source' },
    ],
    defaultParams: { vth: 2.2, rdsOn: 0.15 },
    paramSchemas: [
      { key: 'vth', label: '开启阈值电压 Vth', unit: 'V', type: 'number', min: 1.0, max: 5.0, step: 0.2 },
      { key: 'rdsOn', label: '导通内阻 Rds(on)', unit: 'Ω', type: 'number', min: 0.02, max: 5, step: 0.05 },
    ],
  },

  pmos: {
    type: 'pmos',
    name: 'P 沟道 MOSFET',
    enName: 'P-Ch Power MOSFET (IRF9540N)',
    category: 'semiconductor',
    categoryLabel: '半导体',
    shortCode: 'M-P',
    description: '电压控制型高边功率场效应管（G-D-S）：源极接电源正极，当 Vsg 超过阈值（栅极拉低）时低阻导通。',
    pins: [
      { id: 'g', label: 'G', localPos: [-P, 0.04, 0], role: 'gate' },
      { id: 'd', label: 'D', localPos: [0, 0.04, 0], role: 'drain' },
      { id: 's', label: 'S', localPos: [P, 0.04, 0], role: 'source' },
    ],
    defaultParams: { vth: 2.2, rdsOn: 0.2 },
    paramSchemas: [
      { key: 'vth', label: '开启阈值 |Vth|', unit: 'V', type: 'number', min: 1.0, max: 5.0, step: 0.2 },
      { key: 'rdsOn', label: '导通内阻 Rds(on)', unit: 'Ω', type: 'number', min: 0.05, max: 5, step: 0.05 },
    ],
  },

  bridge_rectifier: {
    type: 'bridge_rectifier',
    name: '全波整流桥',
    enName: 'Full-Wave Bridge Rectifier',
    category: 'semiconductor',
    categoryLabel: '半导体',
    shortCode: 'BR',
    description: '内部集成 4 只硅二极管的全波桥式整流器件，将交流输入（AC1/AC2）转换为脉动直流输出（+/−）。',
    pins: [
      { id: 'ac1', label: 'AC1(~)', localPos: [-P, 0.04, -P] },
      { id: 'ac2', label: 'AC2(~)', localPos: [-P, 0.04, P] },
      { id: 'pos', label: 'DC+', localPos: [P, 0.04, -P], role: 'pos' },
      { id: 'neg', label: 'DC-', localPos: [P, 0.04, P], role: 'neg' },
    ],
    defaultParams: { vf: 0.7 },
    paramSchemas: [
      { key: 'vf', label: '单管压降 Vf', unit: 'V', type: 'number', min: 0.3, max: 1.2, step: 0.05 },
    ],
  },

  // =========================================================================
  // 【集成电路】 (7)
  // =========================================================================
  lm358: {
    type: 'lm358',
    name: 'LM358 运算放大器',
    enName: 'LM358 Operational Amplifier',
    category: 'ic',
    categoryLabel: '集成电路',
    shortCode: 'U-OA',
    description: '车规常用双运放芯片（本模型引出通道 1 完整 5 脚 + 8-Pin DIP 跨槽封装），配合反馈电阻可组建同相/反相放大器、电压跟随器与传感器调理电路。',
    pins: [
      { id: 'out', label: '1:OUT', localPos: [-1.5 * P, 0.04, 1.5 * P], role: 'out' },
      { id: 'in_n', label: '2:IN-', localPos: [-0.5 * P, 0.04, 1.5 * P], role: 'in' },
      { id: 'in_p', label: '3:IN+', localPos: [0.5 * P, 0.04, 1.5 * P], role: 'in' },
      { id: 'gnd', label: '4:GND', localPos: [1.5 * P, 0.04, 1.5 * P], role: 'gnd' },
      { id: 'vcc', label: '8:VCC', localPos: [-1.5 * P, 0.04, -1.5 * P], role: 'vcc' },
    ],
    defaultParams: { gainOpenLoop: 20000 },
    paramSchemas: [],
    simulationNote: '仿真模型为单通道宏模型（高开环增益、高输入阻抗、含电源轨限幅）；未建高频压摆率与输入失调电压温漂。',
  },

  ne555: {
    type: 'ne555',
    name: 'NE555 定时器',
    enName: 'NE555 Precision Timer (DIP-8)',
    category: 'ic',
    categoryLabel: '集成电路',
    shortCode: '555',
    description: '经典 8 脚时基集成电路，内置 1/3 Vcc 与 2/3 Vcc 分压比较器、RS 触发器与放电管，接外围 R1/R2/C 即可构成真实自激多谐振荡器与 PWM 发生器。',
    pins: [
      { id: 'gnd', label: '1:GND', localPos: [-1.5 * P, 0.04, 1.5 * P], role: 'gnd' },
      { id: 'trig', label: '2:TRIG', localPos: [-0.5 * P, 0.04, 1.5 * P], role: 'in' },
      { id: 'out', label: '3:OUT', localPos: [0.5 * P, 0.04, 1.5 * P], role: 'out' },
      { id: 'reset', label: '4:RST', localPos: [1.5 * P, 0.04, 1.5 * P], role: 'ctrl' },
      { id: 'ctrl', label: '5:CTRL', localPos: [1.5 * P, 0.04, -1.5 * P], role: 'ctrl' },
      { id: 'thres', label: '6:THRS', localPos: [0.5 * P, 0.04, -1.5 * P], role: 'in' },
      { id: 'disch', label: '7:DISC', localPos: [-0.5 * P, 0.04, -1.5 * P], role: 'out' },
      { id: 'vcc', label: '8:VCC', localPos: [-1.5 * P, 0.04, -1.5 * P], role: 'vcc' },
    ],
    defaultParams: {},
    paramSchemas: [],
    simulationNote: '完整还原内部 5kΩ 三电阻分压、双比较器阈值翻转、RS 锁存与 Pin 7 集电极开路放电管，支持真实外围 RC 定时计算。',
  },

  comparator: {
    type: 'comparator',
    name: '电压比较器',
    enName: 'Voltage Comparator (LM393)',
    category: 'ic',
    categoryLabel: '集成电路',
    shortCode: 'CMP',
    description: '比较同相端（IN+）与反相端（IN-）电平：当 IN+ > IN- 时输出高电平，否则输出低电平，用于汽车水温/欠压越限报警。',
    pins: [
      { id: 'out', label: '1:OUT', localPos: [-1.5 * P, 0.04, 1.5 * P], role: 'out' },
      { id: 'in_n', label: '2:IN-', localPos: [-0.5 * P, 0.04, 1.5 * P], role: 'in' },
      { id: 'in_p', label: '3:IN+', localPos: [0.5 * P, 0.04, 1.5 * P], role: 'in' },
      { id: 'gnd', label: '4:GND', localPos: [1.5 * P, 0.04, 1.5 * P], role: 'gnd' },
      { id: 'vcc', label: '8:VCC', localPos: [-1.5 * P, 0.04, -1.5 * P], role: 'vcc' },
    ],
    defaultParams: { hysteresisMv: 40, outputStage: 'open_collector' },
    paramSchemas: [
      { key: 'hysteresisMv', label: '迟滞总窗口 ΔV_H (半宽±ΔV/2)', unit: 'mV', type: 'number', min: 0, max: 500, step: 5 },
      {
        key: 'outputStage',
        label: '输出级结构',
        unit: '',
        type: 'select',
        options: [
          { value: 'open_collector', label: '开集电极 OC (LM393，需上拉)' },
          { value: 'push_pull', label: '推挽输出 (Push-Pull)' },
        ],
      },
    ],
    simulationNote: '支持 TI LM393 真实开集电极（OC，低电平 R_sat=12Ω 灌流，高电平高阻需外接上拉电阻）与推挽输出双模式；迟滞参数为总窗口 ΔV_H（半宽 ±ΔV_H/2）。',
  },

  logic_gate: {
    type: 'logic_gate',
    name: '数字逻辑门',
    enName: 'CMOS Logic Gate IC',
    category: 'ic',
    categoryLabel: '集成电路',
    shortCode: 'GATE',
    description: '支持切换 AND / OR / NAND / NOR / XOR / NOT 逻辑运算，按 0.5·VCC 阈值判别输入高低电平并驱动输出。',
    pins: [
      { id: 'a', label: 'A', localPos: [-1.5 * P, 0.04, 1.5 * P], role: 'in' },
      { id: 'b', label: 'B', localPos: [-0.5 * P, 0.04, 1.5 * P], role: 'in' },
      { id: 'y', label: 'Y', localPos: [0.5 * P, 0.04, 1.5 * P], role: 'out' },
      { id: 'gnd', label: 'GND', localPos: [1.5 * P, 0.04, 1.5 * P], role: 'gnd' },
      { id: 'vcc', label: 'VCC', localPos: [-1.5 * P, 0.04, -1.5 * P], role: 'vcc' },
    ],
    defaultParams: { gateType: 'AND' },
    paramSchemas: [
      {
        key: 'gateType',
        label: '逻辑类型',
        unit: '',
        type: 'select',
        options: [
          { value: 'AND', label: '与门 (AND)' },
          { value: 'OR', label: '或门 (OR)' },
          { value: 'NAND', label: '与非门 (NAND)' },
          { value: 'NOR', label: '或非门 (NOR)' },
          { value: 'XOR', label: '异或门 (XOR)' },
          { value: 'NOT', label: '非门 (NOT / A端)' },
        ],
      },
    ],
    simulationNote: '静态 CMOS 电平阈值行为模型（未建纳秒级传输延迟）。',
  },

  regulator: {
    type: 'regulator',
    name: '线性稳压芯片 7805',
    enName: 'Linear Regulator (LM7805)',
    category: 'ic',
    categoryLabel: '集成电路',
    shortCode: 'REG',
    description: '车用 ECU 典型 12V→5V 三端线性稳压器（IN-GND-OUT），输入高于 7V 时稳定输出 5.0V 传感器基准电源。',
    pins: [
      { id: 'in', label: 'IN', localPos: [-P, 0.04, 0], role: 'in' },
      { id: 'gnd', label: 'GND', localPos: [0, 0.04, 0], role: 'gnd' },
      { id: 'out', label: 'OUT', localPos: [P, 0.04, 0], role: 'out' },
    ],
    defaultParams: { vOut: 5.0, dropout: 1.8 },
    paramSchemas: [
      {
        key: 'vOut',
        label: '目标输出电压',
        unit: 'V',
        type: 'select',
        options: [
          { value: 3.3, label: '3.3V (LM1117-3.3)' },
          { value: 5.0, label: '5.0V (LM7805)' },
          { value: 9.0, label: '9.0V (LM7809)' },
        ],
      },
    ],
  },

  mcu: {
    type: 'mcu',
    name: '车规 MCU 控制器模块',
    enName: 'Automotive MCU PWM/ADC Module',
    category: 'ic',
    categoryLabel: '集成电路',
    shortCode: 'MCU',
    description: '简化教学微控制器模块：可输出精确频率与占空比的 5V PWM 驱动波形，并实时采集 ADC 引脚模拟电压。',
    pins: [
      { id: 'vcc', label: '5V', localPos: [-1.5 * P, 0.04, 1.5 * P], role: 'vcc' },
      { id: 'gnd', label: 'GND', localPos: [-0.5 * P, 0.04, 1.5 * P], role: 'gnd' },
      { id: 'pwm', label: 'PWM', localPos: [0.5 * P, 0.04, 1.5 * P], role: 'out' },
      { id: 'adc', label: 'ADC', localPos: [1.5 * P, 0.04, 1.5 * P], role: 'in' },
    ],
    defaultParams: { pwmFreq: 50, pwmDuty: 50, pwmEnabled: true },
    paramSchemas: [
      { key: 'pwmEnabled', label: 'PWM 输出使能', unit: '', type: 'boolean' },
      { key: 'pwmDuty', label: 'PWM 占空比', unit: '%', type: 'number', min: 5, max: 95, step: 5 },
      { key: 'pwmFreq', label: 'PWM 频率', unit: 'Hz', type: 'number', min: 1, max: 500, step: 5 },
    ],
    simulationNote: '数字外设行为级模型：提供真实 5V PWM 电气驱动输出与高阻 ADC 电压采样，不支持自定义固件烧录。',
  },

  can_transceiver: {
    type: 'can_transceiver',
    name: 'CAN 总线收发器',
    enName: 'CAN Bus Transceiver (TJA1050)',
    category: 'ic',
    categoryLabel: '集成电路',
    shortCode: 'CAN',
    description: 'ISO 11898 高速 CAN 物理层收发器：将 TXD 逻辑电平转换为 CANH/CANL 差分电压（隐性 2.5V/2.5V，显性 3.5V/1.5V）。',
    pins: [
      { id: 'txd', label: 'TXD', localPos: [-1.5 * P, 0.04, 1.5 * P], role: 'in' },
      { id: 'gnd', label: 'GND', localPos: [-0.5 * P, 0.04, 1.5 * P], role: 'gnd' },
      { id: 'vcc', label: 'VCC', localPos: [0.5 * P, 0.04, 1.5 * P], role: 'vcc' },
      { id: 'rxd', label: 'RXD', localPos: [1.5 * P, 0.04, 1.5 * P], role: 'out' },
      { id: 'canl', label: 'CANL', localPos: [0.5 * P, 0.04, -1.5 * P], role: 'bus' },
      { id: 'canh', label: 'CANH', localPos: [-0.5 * P, 0.04, -1.5 * P], role: 'bus' },
    ],
    defaultParams: {},
    paramSchemas: [],
    simulationNote: 'ISO 11898 物理层差分电平行为模型（支持显性/隐性差分电平与 120Ω 终端电阻负载观察，不含协议帧仲裁与 CRC）。',
  },

  // =========================================================================
  // 【电源与接地】 (6)
  // =========================================================================
  dc_source: {
    type: 'dc_source',
    name: '直流电源',
    enName: 'DC Voltage Source',
    category: 'power',
    categoryLabel: '电源',
    shortCode: 'VDC',
    description: '独立直流恒压源（默认 12V 车载电压），支持自定义输出电压值。',
    pins: [
      { id: 'pos', label: '+', localPos: [-P, 0.04, P], role: 'pos' },
      { id: 'neg', label: '-', localPos: [P, 0.04, P], role: 'neg' },
    ],
    defaultParams: { voltage: 12 },
    paramSchemas: [
      { key: 'voltage', label: '输出电压', unit: 'V', type: 'number', min: 0.5, max: 48, step: 0.5 },
    ],
  },

  ac_source: {
    type: 'ac_source',
    name: '交流电源',
    enName: 'AC Sine Voltage Source',
    category: 'power',
    categoryLabel: '电源',
    shortCode: 'VAC',
    description: '正弦交流电压源，适用于二极管半波/桥式全波整流、电容滤波与示波器波形实验。',
    pins: [
      { id: 'pos', label: 'L(~)', localPos: [-P, 0.04, P], role: 'pos' },
      { id: 'neg', label: 'N(~)', localPos: [P, 0.04, P], role: 'neg' },
    ],
    defaultParams: { amplitude: 8, frequency: 5 },
    paramSchemas: [
      { key: 'amplitude', label: '峰值幅值 Vp', unit: 'V', type: 'number', min: 1, max: 24, step: 0.5 },
      { key: 'frequency', label: '交流频率', unit: 'Hz', type: 'number', min: 0.5, max: 200, step: 0.5 },
    ],
  },

  battery: {
    type: 'battery',
    name: '车载蓄电池组',
    enName: '12V Automotive Battery Pack',
    category: 'power',
    categoryLabel: '电源',
    shortCode: 'BAT',
    description: '标准 12V 汽车蓄电池（含真实内阻），为起动、继电器、电机及电控板供电。',
    pins: [
      { id: 'pos', label: '+', localPos: [-1.5 * P, 0.04, P], role: 'pos' },
      { id: 'neg', label: '-', localPos: [1.5 * P, 0.04, P], role: 'neg' },
    ],
    defaultParams: { voltage: 12.6, internalResistance: 0.15 },
    paramSchemas: [
      { key: 'voltage', label: '开路电压', unit: 'V', type: 'number', min: 1.5, max: 24, step: 0.3 },
      { key: 'internalResistance', label: '电池内阻', unit: 'Ω', type: 'number', min: 0.05, max: 5, step: 0.05 },
    ],
  },

  bench_psu: {
    type: 'bench_psu',
    name: '可调直流稳压电源',
    enName: 'Bench Regulated DC PSU',
    category: 'power',
    categoryLabel: '电源',
    shortCode: 'PSU',
    description: '与右侧「直流稳压电源」仪器联动：支持实时调节电压（0–24V）、限流保护（CC/CV 自动切换）与电源开关。',
    pins: [
      { id: 'pos', label: 'V+', localPos: [-P, 0.04, P], role: 'pos' },
      { id: 'neg', label: 'GND', localPos: [P, 0.04, P], role: 'neg' },
    ],
    defaultParams: {},
    paramSchemas: [],
  },

  sig_gen: {
    type: 'sig_gen',
    name: '信号发生器输出端',
    enName: 'Function Generator Output',
    category: 'power',
    categoryLabel: '电源',
    shortCode: 'GEN',
    description: '与「信号发生器」仪器实时联动，输出可调频率/幅值的正弦波、方波、三角波与 PWM 激励信号。',
    pins: [
      { id: 'out', label: 'OUT', localPos: [-P, 0.04, P], role: 'out' },
      { id: 'gnd', label: 'GND', localPos: [P, 0.04, P], role: 'gnd' },
    ],
    defaultParams: {},
    paramSchemas: [],
  },

  ground: {
    type: 'ground',
    name: '参考地 (GND)',
    enName: 'Circuit Ground Reference (0V)',
    category: 'power',
    categoryLabel: '电源',
    shortCode: 'GND',
    description: '电路零电位参考节点（汽车车身搭铁点），所有 GND 元件自动电气共地。',
    pins: [
      { id: 'gnd', label: 'GND', localPos: [0, 0.04, 0], role: 'gnd' },
    ],
    defaultParams: {},
    paramSchemas: [],
  },
};

export const COMPONENT_LIST: ComponentDefinition[] = Object.values(COMPONENT_CATALOG);

export const WIRE_COLORS = [
  { hex: '#ef4444', name: '红 (正极/VCC)' },
  { hex: '#1e293b', name: '黑 (负极/GND)' },
  { hex: '#f59e0b', name: '黄 (信号/时钟)' },
  { hex: '#38bdf8', name: '蓝 (控制/输入)' },
  { hex: '#22c55e', name: '绿 (传感/反馈)' },
  { hex: '#f97316', name: '橙 (PWM/输出)' },
  { hex: '#a855f7', name: '紫 (CAN/驱动)' },
  { hex: '#e2e8f0', name: '白 (跳线)' },
] as const;
