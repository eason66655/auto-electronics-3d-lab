import type { ChassisWorkOrder } from './chassisTypes';

export const CHASSIS_WORK_ORDERS: ChassisWorkOrder[] = [
  {
    id: 'ch_01_wss_fl',
    index: 1,
    code: 'CH-01',
    title: '左前轮急刹抱死（霍尔轮速断路）',
    difficulty: '入门',
    symptom: '车主报修：仪表盘 ABS 故障灯常亮，在冰雪/雨天重踩刹车时左前轮直接抱死拖滑，其余三轮正常点刹。',
    brief: '用万用表对比测量「WSS-FL」与「WSS-FR」轮速频率/电压并看示波器 CH1，定位故障件并更换，恢复左前轮 ABS 防抱死。',
    hints: [
      '排查方向：先看示波器 CH1 左前轮速脉冲，再点击 3D 测点「WSS-FL」和「WSS-FR」切万用表「频率 Hz」档对比两前轮脉冲信号！',
      '测点线索：60 km/h 行驶时右前轮 WSS-FR 有 400+ Hz 正常脉冲与 2.6V 直流均值，而左前轮 WSS-FL 为 0.0 Hz / 0.00V，确诊左前轮速传感器断路！',
      '精确操作：点击「左前霍尔轮速传感器 (WSS-L)」，在右侧检修栏点击「🔧 更换左前霍尔轮速传感器」，随后点「提交多工况验收」。',
    ],
    initialFaults: ['wss_fl_open'],
    initialSurface: 'ice',
    initialSpeedKmh: 60,
    initialBrakePct: 80,
    initialSteerDeg: 0,
    parRepairs: 1,
    checkPassed: (_f, eng) => {
      const t = eng.testScenario('ice', 60, 85, 0);
      const okSig = (t.nodeFreqHz.tp_wss_fl ?? 0) > 150;
      const okNoLock = !t.wheels[0].locked && t.wheels[0].slipPct < 40 && !t.absLampOn;
      const cases = [
        { label: '工况1：左前轮速信号恢复正常', ok: okSig, detail: okSig ? `脉冲 ${(t.nodeFreqHz.tp_wss_fl ?? 0).toFixed(0)} Hz` : `信号丢失 (${(t.nodeFreqHz.tp_wss_fl ?? 0).toFixed(0)} Hz)` },
        { label: '工况2：冰雪重刹左前轮防抱死', ok: okNoLock, detail: okNoLock ? `滑移率 ${Math.round(t.wheels[0].slipPct)}% · ABS正常` : `左前轮抱死 (${Math.round(t.wheels[0].slipPct)}%)` },
      ];
      return { passed: cases.every((c) => c.ok), summary: cases.every((c) => c.ok) ? '左前轮速与 ABS 防抱死完全恢复！' : '左前轮仍有信号缺失或抱死风险', cases };
    },
  },
  {
    id: 'ch_02_abs_pump',
    index: 2,
    code: 'CH-02',
    title: '冰雪急刹四轮全抱死（ABS主泵失电）',
    difficulty: '实训',
    symptom: '车主报修：仪表 ABS/ESC 双黄灯亮起，冰雪路面紧急制动时踏板丝毫不弹脚，四个轮子瞬间全部抱死失控！',
    brief: '测量轮速信号与 ABS 泵主供电端「ABS-40A」，查明整套 ABS 液压泵失灵的真凶并修复，通过冰雪紧急制动验收。',
    hints: [
      '排查方向：四轮轮速信号若正常（WSS-FL/FR 均有频率），说明问题在 ABS 液压总成公用供电——测「ABS-40A 泵供电」对地电压！',
      '测点线索：正常「ABS-40A」常电应为 12.6V，而本车测得 0.00V，确诊 ABS 40A 回油泵主供电保险丝暗断！',
      '精确操作：点击「ABS/ESC 液压调节器 (HCU)」，在右侧检修栏点击「🔧 更换 ABS 40A 主泵供电保险丝」，随后提交验收。',
    ],
    initialFaults: ['abs_pump_fuse_open'],
    initialSurface: 'ice',
    initialSpeedKmh: 60,
    initialBrakePct: 85,
    initialSteerDeg: 0,
    parRepairs: 1,
    checkPassed: (_f, eng) => {
      const t = eng.testScenario('ice', 60, 85, 0);
      const okPwr = (t.nodeDcV.tp_abs_pwr ?? 0) > 11.5;
      const okAbs = t.wheels.every((w) => !w.locked) && !t.absLampOn;
      const cases = [
        { label: '工况1：ABS 40A 主供电恢复', ok: okPwr, detail: okPwr ? `供电 ${(t.nodeDcV.tp_abs_pwr ?? 0).toFixed(1)}V` : `无电 (${(t.nodeDcV.tp_abs_pwr ?? 0).toFixed(1)}V)` },
        { label: '工况2：冰雪重刹四轮防抱死', ok: okAbs, detail: okAbs ? '四轮全部稳定控滑防抱死' : '仍有车轮抱死或故障灯亮' },
      ];
      return { passed: cases.every((c) => c.ok), summary: cases.every((c) => c.ok) ? 'ABS 泵主供电恢复，四轮防抱死达标！' : 'ABS 系统仍无法建立防抱死调制', cases };
    },
  },
  {
    id: 'ch_03_hcu_valve',
    index: 3,
    code: 'CH-03',
    title: '左前轮泄压失败抱死（出液电磁阀卡滞）',
    difficulty: '排故',
    symptom: '车主报修：轮速传感器刚换新且 ABS 主供电正常，但冰雪重刹时唯独左前轮油压泄不下去、持续抱死！',
    brief: '观察示波器 CH2 左前制动油压曲线并用万用表测「HCU-EV 出液阀」，定位液压阀体内部故障并更换修复。',
    hints: [
      '排查方向：左前轮速传感器 WSS-FL 正常、ABS-40A 12.6V 正常，但左前轮压力（CH2）一直憋在高压降不下来——说明左前通道无法执行「减压」！',
      '测点线索：重刹时测「HCU-EV 出液阀」始终为 0.00V / 0 Hz，确诊 HCU 内部左前常闭出液电磁阀线圈开路/卡死！',
      '精确操作：点击「ABS/ESC 液压调节器 (HCU)」，在右侧检修栏点击「🔧 更换 HCU 左前出液电磁阀总成」，再点「提交多工况验收」。',
    ],
    initialFaults: ['hcu_outlet_stuck'],
    initialSurface: 'ice',
    initialSpeedKmh: 60,
    initialBrakePct: 85,
    initialSteerDeg: 0,
    parRepairs: 1,
    checkPassed: (_f, eng) => {
      const t = eng.testScenario('ice', 60, 85, 0);
      const okFl = !t.wheels[0].locked && t.wheels[0].pressureMpa < 6.5 && !t.absLampOn;
      const cases = [
        { label: '工况1：左前通道恢复减压调制', ok: okFl, detail: okFl ? `油压受控 ${t.wheels[0].pressureMpa.toFixed(1)} MPa · 滑移 ${Math.round(t.wheels[0].slipPct)}%` : `左前憋压 ${t.wheels[0].pressureMpa.toFixed(1)} MPa 抱死` },
      ];
      return { passed: okFl, summary: okFl ? '出液电磁阀恢复高频泄压，左前轮防抱死正常！' : '左前轮仍无法正常减压，请检查 HCU 阀组', cases };
    },
  },
  {
    id: 'ch_04_esc_yrs',
    index: 4,
    code: 'CH-04',
    title: '对开路面甩尾失控（横摆率传感器故障）',
    difficulty: '排故',
    symptom: '车主报修：ESC 车身稳定指示灯常亮，在左干右冰对开路面急刹或冰雪急转时车身剧烈甩尾，ESC 毫不介入！',
    brief: '用万用表测量底盘质心「YRS 横摆信号」并与示波器 CH3 偏航曲线对照，定位 ESC 失灵元凶并修复。',
    hints: [
      '排查方向：先看 ABS 轮速正常、但 ESC 单独报故障且车身发生剧烈偏航角偏差——用万用表测「YRS 横摆信号」对地电压！',
      '测点线索：正常横摆率传感器输出应围绕 2.50V 上下随偏航变化；本车 YRS 读数跌死在 0.05V，确诊横摆角速度 IMU 传感器失效！',
      '精确操作：点击底盘中央的「ESC 稳定控制器与横摆率 IMU (ESC)」，点击「🔧 更换横摆角速度 IMU 传感器」，随后提交验收。',
    ],
    initialFaults: ['yrs_sensor_fault'],
    initialSurface: 'split',
    initialSpeedKmh: 70,
    initialBrakePct: 80,
    initialSteerDeg: 0,
    parRepairs: 1,
    checkPassed: (_f, eng) => {
      const tSplit = eng.testScenario('split', 70, 80, 0);
      const okYrs = (tSplit.nodeDcV.tp_yrs_sig ?? 0) > 1.0;
      const okStab = tSplit.escActive && Math.abs(tSplit.yawErrorDegS) < 8 && !tSplit.escLampOn;
      const cases = [
        { label: '工况1：YRS 陀螺信号恢复正常', ok: okYrs, detail: okYrs ? `YRS 信号 ${(tSplit.nodeDcV.tp_yrs_sig ?? 0).toFixed(2)}V` : `YRS 信号丢失 (${(tSplit.nodeDcV.tp_yrs_sig ?? 0).toFixed(2)}V)` },
        { label: '工况2：左干右冰对开急刹 ESC 纠偏', ok: okStab, detail: okStab ? `ESC 介入 · 偏航偏差压制至 ${Math.abs(tSplit.yawErrorDegS).toFixed(1)}°/s` : `ESC 未纠偏 · 偏航失控 ${Math.abs(tSplit.yawErrorDegS).toFixed(1)}°/s` },
      ];
      return { passed: cases.every((c) => c.ok), summary: cases.every((c) => c.ok) ? 'ESC 陀螺传感与主动差动纠偏全部恢复！' : 'ESC 仍无法抑制车身甩尾偏航', cases };
    },
  },
  {
    id: 'ch_05_eps_torque',
    index: 5,
    code: 'CH-05',
    title: '方向盘重如石头（EPS 扭矩传感器失效）',
    difficulty: '实训',
    symptom: '车主报修：原地打方向盘像开老式卡车一样极其沉重，仪表红色方向盘 EPS 故障灯亮起！',
    brief: '左右转动底栏方向盘滑块，同时用万用表测量「EPS-T1 扭矩主信号」与「EPS-60A」，排查转向失助真凶并修复。',
    hints: [
      '排查方向：EPS 没助力通常要么是「输入端扭矩传感器无信号」，要么是「执行端助力电机断电」——先打方向盘测「EPS-T1」是否围绕 2.50V 随手力变化！',
      '测点线索：转动方向盘时 EPS-T1 始终卡死 0.05V（正常居中 2.50V，左/右打在 0.8–4.2V 变化），确诊转向管柱扭杆扭矩传感器失效！',
      '精确操作：点击转向柱上的「EPS 转向扭矩传感器 (TAS)」，点击「🔧 更换转向扭杆扭矩传感器」，随后点「提交多工况验收」。',
    ],
    initialFaults: ['eps_torque_fault'],
    initialSurface: 'dry',
    initialSpeedKmh: 15,
    initialBrakePct: 0,
    initialSteerDeg: 24,
    parRepairs: 1,
    checkPassed: (_f, eng) => {
      const tTurn = eng.testScenario('dry', 15, 0, 24);
      const okSig = tTurn.epsT1Voltage > 3.2 && Math.abs(tTurn.epsT1Voltage + tTurn.epsT2Voltage - 5.0) < 0.2;
      const okAssist = !tTurn.epsLampOn && Math.abs(tTurn.driverTorqueNm) < 6.5 && tTurn.epsMotorCurrentA > 12;
      const cases = [
        { label: '工况1：双路扭矩 T1+T2=5.0V 校验', ok: okSig, detail: okSig ? `T1=${tTurn.epsT1Voltage.toFixed(2)}V · T2=${tTurn.epsT2Voltage.toFixed(2)}V` : `扭矩信号失效 (${tTurn.epsT1Voltage.toFixed(2)}V)` },
        { label: '工况2：低速转向轻盈助力恢复', ok: okAssist, detail: okAssist ? `手力降至 ${Math.abs(tTurn.driverTorqueNm).toFixed(1)} N·m · 助力 ${tTurn.epsMotorCurrentA.toFixed(0)}A` : `手力过重 ${Math.abs(tTurn.driverTorqueNm).toFixed(1)} N·m` },
      ];
      return { passed: cases.every((c) => c.ok), summary: cases.every((c) => c.ok) ? 'EPS 扭矩传感与电动助力恢复轻盈！' : 'EPS 助力仍未恢复，请检测扭矩传感器与电机', cases };
    },
  },
  {
    id: 'ch_06_chassis_master',
    index: 6,
    code: 'CH-06',
    title: '大师大考：冰雪抱死 + 转向失助双暗病',
    difficulty: '大师',
    symptom: '终极底盘工单：底盘综合故障车同时报 ABS 灯与 EPS 红灯——冰雪重刹左前抱死，且打方向盘毫无电动助力！',
    brief: '分别排查制动系统与电动转向系统中的两处隐蔽故障（注意区分扭矩传感器好坏与助力电机驱动好坏！），通过 ABS + EPS 双系统联合验收。',
    hints: [
      '排查方向：拆成两条线——① 制动侧：测左前轮速 WSS-FL（若 0 Hz 则传感器断路）；② 转向侧：转动方向盘先测 EPS-T1（发现 T1 正常 3.7V！）再测 EPS-60A 电机端（0.0V）！',
      '测点线索：① 左前轮速传感器 WSS-FL 断路；② 扭矩传感器完好，但「EPS 助力电机驱动回路」内部开路导致无助力电流！',
      '精确操作：① 点击「左前轮速传感器 (WSS-L)」→「🔧 更换左前霍尔轮速传感器」；② 点击「EPS 助力电机 (EPS)」→「🔧 更换 EPS 无刷助力电机总成」；③ 提交联合验收。',
    ],
    initialFaults: ['wss_fl_open', 'eps_motor_open'],
    initialSurface: 'ice',
    initialSpeedKmh: 60,
    initialBrakePct: 80,
    initialSteerDeg: 22,
    parRepairs: 2,
    checkPassed: (_f, eng) => {
      const tAbs = eng.testScenario('ice', 60, 85, 0);
      const tEps = eng.testScenario('dry', 15, 0, 24);
      const okAbs = !tAbs.absLampOn && !tAbs.wheels[0].locked && (tAbs.nodeFreqHz.tp_wss_fl ?? 0) > 150;
      const okEps = !tEps.epsLampOn && tEps.epsMotorCurrentA > 12 && Math.abs(tEps.driverTorqueNm) < 6.5;
      const cases = [
        { label: '工况1：冰雪重刹 ABS 正常防抱死', ok: okAbs, detail: okAbs ? `WSS-FL ${(tAbs.nodeFreqHz.tp_wss_fl ?? 0).toFixed(0)}Hz · 无抱死` : `WSS-FL 丢失或左前抱死` },
        { label: '工况2：低速转向 EPS 电动助力正常', ok: okEps, detail: okEps ? `助力电流 ${tEps.epsMotorCurrentA.toFixed(0)}A · 手力 ${Math.abs(tEps.driverTorqueNm).toFixed(1)} N·m` : `助力电流 ${tEps.epsMotorCurrentA.toFixed(0)}A（查 EPS 电机）` },
      ];
      return { passed: cases.every((c) => c.ok), summary: cases.every((c) => c.ok) ? '🏆 底盘电控 ABS + EPS 大师大考圆满通过！' : '仍有隐藏底盘故障未修复，请逐项核查', cases };
    },
  },
];
