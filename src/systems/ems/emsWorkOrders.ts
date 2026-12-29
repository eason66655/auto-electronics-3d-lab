export type EmsFaultId =
  | 'ign_cyl1_open'
  | 'inj_cyl3_open'
  | 'ckp_open'
  | 'maf_dirty'
  | 'o2_dead';

export interface EmsVerifyCase {
  label: string;
  ok: boolean;
  detail: string;
}

export interface EmsVerifyResult {
  passed: boolean;
  summary: string;
  cases: EmsVerifyCase[];
}

export interface EmsSnapshotForVerify {
  rpm: number;
  lambdaValue: number;
  mafGramsPerSec: number;
  injectorPulseMs: number;
  misfiring: boolean;
  ckpSignalAlive: boolean;
  o2ClosedLoop: boolean;
  activeFaults: Set<EmsFaultId>;
}

export interface EmsWorkOrder {
  id: string;
  index: number;
  code: string;
  title: string;
  difficulty: '入门' | '实训' | '排故' | '大师';
  carModel: string;
  customer: string;
  bounty: number;
  symptom: string;
  brief: string;
  hints: [string, string, string];
  initialFaults: EmsFaultId[];
  parRepairs: number;
  checkPassed: (snap: EmsSnapshotForVerify) => EmsVerifyResult;
}

export const EMS_FAULT_REPAIR_MAP: Record<EmsFaultId, { partId: string; dtc: string; dtcDesc: string; label: string }> = {
  ign_cyl1_open: {
    partId: 'coils',
    dtc: 'P0301',
    dtcDesc: '1 缸检测到失火（独立点火线圈次级击穿）',
    label: '更换独立点火线圈总成',
  },
  inj_cyl3_open: {
    partId: 'injectors',
    dtc: 'P0203',
    dtcDesc: '3 缸喷油器控制电路开路',
    label: '更换电磁喷油器与油轨组件',
  },
  ckp_open: {
    partId: 'ckp',
    dtc: 'P0335',
    dtcDesc: '曲轴位置传感器 A 电路无信号 (60-2 靶轮)',
    label: '更换曲轴位置传感器 (CKP)',
  },
  maf_dirty: {
    partId: 'maf',
    dtc: 'P0102',
    dtcDesc: '空气流量传感器信号电压过低（热膜积碳）',
    label: '清洗并更换热膜式空气流量计 (MAF)',
  },
  o2_dead: {
    partId: 'o2',
    dtc: 'P0134',
    dtcDesc: '前氧传感器 (Bank 1 Sensor 1) 无闭环活性',
    label: '更换氧化锆宽域氧传感器 (O₂)',
  },
};

export const EMS_WORK_ORDERS: EmsWorkOrder[] = [
  {
    id: 'em_01_coil1',
    index: 1,
    code: 'EM-01',
    title: '怠速三缸剧烈抖动（1 缸点火线圈击穿）',
    difficulty: '入门',
    carModel: '大众迈腾 2.0T',
    customer: '陈先生',
    bounty: 550,
    symptom: '客户报修：等红灯时方向盘突突狂抖、踩油门加速无力，发动机故障灯闪烁！',
    brief: '观察 3D 缸顶火花塞跳火、听发动机缺火突突声并查看示波器 CH4 点火触发，定位失效部件并拆换修复。',
    hints: [
      '排查方向：观察 4 个气缸顶部的电弧跳火节奏——正常应按 1-3-4-2 依次闪亮；再打开右上角「示波器」看 CH4 点火脉冲！',
      '诊断线索：1 缸完全失去高压电弧且 CH4 点火触发拉平，若装有 OBD 扫描仪可读出故障码 P0301（1 缸失火）！',
      '精确操作：点击 3D 场景中的「独立点火线圈 (IGN)」或左侧清单对应项，在右侧详情栏点击「🔧 更换独立点火线圈总成」，随后提交验收。',
    ],
    initialFaults: ['ign_cyl1_open'],
    parRepairs: 1,
    checkPassed: (s) => {
      const okCoil = !s.activeFaults.has('ign_cyl1_open') && !s.misfiring;
      const okRpm = s.rpm >= 650;
      const cases = [
        { label: '工况1：1 缸恢复高压跳火、消除缺火抖动', ok: okCoil, detail: okCoil ? '四缸 1-3-4-2 跳火均匀平稳' : '1 缸仍失火抖动 (P0301)' },
        { label: '工况2：发动机稳定运转', ok: okRpm, detail: `${Math.round(s.rpm)} RPM` },
      ];
      return {
        passed: cases.every((c) => c.ok),
        summary: cases.every((c) => c.ok) ? '1 缸点火恢复，发动机平顺如新！' : '1 缸仍有失火抖动，请检查点火系统',
        cases,
      };
    },
  },
  {
    id: 'em_02_inj3',
    index: 2,
    code: 'EM-02',
    title: '踩油门回火无力（3 缸喷油器断路）',
    difficulty: '实训',
    carModel: '本田思域 1.5T',
    customer: '林同学',
    bounty: 680,
    symptom: '客户报修：冷车着车勉强但怠速不稳，急踩油门发闷无力，尾气检测空燃比偏稀（λ > 1.20）！',
    brief: '结合示波器 CH3 喷油脉宽、空燃比 λ 读数与 3D 进气道燃油雾化喷射，定位故障执行器并更换。',
    hints: [
      '排查方向：火花塞 4 缸跳火都正常，但发动机仍抖动且空燃比 λ 飙升至 1.25+（混合气严重偏稀）——问题出在供油侧！',
      '诊断线索：进气道 3 缸喷油雾束消失，OBD 故障码 P0203（3 缸喷油器控制电路开路）！',
      '精确操作：点击「电磁喷油器与油轨 (INJ)」，在右侧点击「🔧 更换电磁喷油器与油轨组件」，然后提交验收。',
    ],
    initialFaults: ['inj_cyl3_open'],
    parRepairs: 1,
    checkPassed: (s) => {
      const okInj = !s.activeFaults.has('inj_cyl3_open') && !s.misfiring;
      const okLam = s.lambdaValue >= 0.94 && s.lambdaValue <= 1.06;
      const cases = [
        { label: '工况1：四缸顺序喷油完全恢复', ok: okInj, detail: okInj ? `喷油脉宽 ${s.injectorPulseMs.toFixed(1)} ms 正常` : '3 缸仍断油缺缸 (P0203)' },
        { label: '工况2：空燃比 λ 回归理论值 1.00', ok: okLam, detail: `当前 λ = ${s.lambdaValue.toFixed(2)}` },
      ];
      return {
        passed: cases.every((c) => c.ok),
        summary: cases.every((c) => c.ok) ? '喷油恢复均衡，混合气空燃比达标！' : '供油异常或混合气依然偏稀',
        cases,
      };
    },
  },
  {
    id: 'em_03_ckp',
    index: 3,
    code: 'EM-03',
    title: '着不了车 · 无油无火（曲轴传感器断路）',
    difficulty: '排故',
    carModel: '奥迪 A4L 40TFSI',
    customer: '赵女士',
    bounty: 850,
    symptom: '客户拖车进店：起动机带得动，但发动机彻底打不着火！实测既没有高压跳火、也没有喷油脉冲！',
    brief: '打开示波器检查 CH1 曲轴 60-2 信号，查明 ECU 同时切断喷油和点火的根本原因并修复着车。',
    hints: [
      '排查方向：同时「无油 + 无火」不是单个线圈或喷油器坏了，而是 ECU 收不到发动机转速基准信号——看示波器 CH1！',
      '诊断线索：CH1 曲轴 60-2 信号拉成一条直线（0 RPM），OBD 报 P0335，确诊曲轴位置传感器 (CKP) 开路！',
      '精确操作：点击发动机正时端底部的「曲轴位置传感器 (CKP)」，在右侧点击「🔧 更换曲轴位置传感器 (CKP)」，随后提交验收。',
    ],
    initialFaults: ['ckp_open'],
    parRepairs: 1,
    checkPassed: (s) => {
      const okCkp = s.ckpSignalAlive && s.rpm >= 650;
      const cases = [
        { label: '工况1：CKP 60-2 转速信号恢复', ok: s.ckpSignalAlive, detail: s.ckpSignalAlive ? '60-2 脉冲与上止点基准正常' : 'CKP 无信号 (P0335)' },
        { label: '工况2：发动机恢复喷油点火顺利着车', ok: okCkp, detail: okCkp ? `稳定运转 ${Math.round(s.rpm)} RPM` : '发动机熄火 0 RPM' },
      ];
      return {
        passed: cases.every((c) => c.ok),
        summary: cases.every((c) => c.ok) ? '曲轴 60-2 信号恢复，发动机一把着车！' : '曲轴信号仍缺失，无法恢复喷油点火',
        cases,
      };
    },
  },
  {
    id: 'em_04_maf',
    index: 4,
    code: 'EM-04',
    title: '排气管冒黑烟油耗暴涨（MAF 进气计量漂移）',
    difficulty: '排故',
    carModel: '丰田凯美瑞 2.5G',
    customer: '王师傅',
    bounty: 920,
    symptom: '客户报修：最近油耗莫名暴涨 40%，急加速排气管冒黑烟，怠速发闷（空燃比严重过浓 λ ≈ 0.78）！',
    brief: '核查实时进气质量流量 MAF 数值与空燃比 λ 偏差，定位进气计量异常传感器并修复。',
    hints: [
      '排查方向：四缸都有油有火不缺缸，但空燃比严重过浓（λ < 0.85）且进气流量 MAF 读数反常偏低（< 1.8 g/s）！',
      '诊断线索：进气道前端热膜元件积碳污染导致进气计量严重漂移，OBD 报 P0102！',
      '精确操作：点击进气管路上的「空气流量传感器 (MAF)」，点击「🔧 清洗并更换热膜式空气流量计 (MAF)」，然后提交验收。',
    ],
    initialFaults: ['maf_dirty'],
    parRepairs: 1,
    checkPassed: (s) => {
      const okMaf = !s.activeFaults.has('maf_dirty') && s.mafGramsPerSec >= 2.5;
      const okLam = s.lambdaValue >= 0.94 && s.lambdaValue <= 1.06;
      const cases = [
        { label: '工况1：MAF 进气质量流量恢复准确', ok: okMaf, detail: `MAF = ${s.mafGramsPerSec.toFixed(1)} g/s` },
        { label: '工况2：消除过浓黑烟，λ 回归 1.00', ok: okLam, detail: `λ = ${s.lambdaValue.toFixed(2)}` },
      ];
      return {
        passed: cases.every((c) => c.ok),
        summary: cases.every((c) => c.ok) ? 'MAF 计量精准恢复，黑烟与高油耗消除！' : '进气计量仍有漂移或混合气过浓',
        cases,
      };
    },
  },
  {
    id: 'em_05_master',
    index: 5,
    code: 'EM-05',
    title: '发动机大师考：氧传感失活 + 点火击穿双暗病',
    difficulty: '大师',
    carModel: '宝马 325Li M 运动',
    customer: 'VIP 车主周总',
    bounty: 1450,
    symptom: 'VIP 疑难车：车身严重缺火抖动、尾气排放年检超标，ECU 长期退回开环喷油无法闭环修正！',
    brief: '分别排查点火系统与排气闭环反馈中的两处隐藏故障（慎防误换好件扣配件费！），通过双工况联合验收。',
    hints: [
      '排查方向：拆成两条线——① 看火花塞与 CH4（1 缸失火）；② 查排气支管闭环修正状态（λ 锁死在开环 0.88 无闭环波动）！',
      '诊断线索：同时存在 P0301（1 缸点火线圈击穿）与 P0134（前氧传感器 O₂ 失活无信号）两处暗病！',
      '精确操作：① 点击「独立点火线圈 (IGN)」更换；② 点击排气歧管上的「氧传感器 (O₂)」更换；③ 提交联合验收。',
    ],
    initialFaults: ['ign_cyl1_open', 'o2_dead'],
    parRepairs: 2,
    checkPassed: (s) => {
      const okIgn = !s.activeFaults.has('ign_cyl1_open') && !s.misfiring;
      const okO2 = s.o2ClosedLoop && s.lambdaValue >= 0.95 && s.lambdaValue <= 1.05;
      const cases = [
        { label: '工况1：四缸点火均匀、消除缺火', ok: okIgn, detail: okIgn ? '四缸跳火正常' : '1 缸仍失火 (P0301)' },
        { label: '工况2：前氧闭环反馈恢复正常', ok: okO2, detail: okO2 ? `闭环 λ = ${s.lambdaValue.toFixed(2)}` : '开环失效 (P0134)' },
      ];
      return {
        passed: cases.every((c) => c.ok),
        summary: cases.every((c) => c.ok) ? '🏆 发动机电控大师大考完美通关！' : '仍有隐藏故障未彻底排除，请逐项核查',
        cases,
      };
    },
  },
];
