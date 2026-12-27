import type { CanWorkOrder } from './canTypes';

export const CAN_WORK_ORDERS: CanWorkOrder[] = [
  {
    id: 'cn_01_term_r2',
    index: 1,
    code: 'CN-01',
    title: '高速 CAN 波形严重振铃与偶发丢帧',
    difficulty: '入门',
    symptom: '车主报修：仪表偶发闪烁故障灯，故障码读出 U0001；示波器上 CAN-H / CAN-L 信号边沿出现剧烈过冲振铃，错误帧率飙升至 42%！',
    brief: '将万用表切到「Ω 终端电阻」档测量 OBD-II 6–14 脚总阻值，查明波形振铃原因并修复，使总线阻值恢复 60.0Ω 且波形干净。',
    hints: [
      '排查方向：高速 CAN 波形出现剧烈过冲振铃（边沿抖动）是典型阻抗失配特征——切换万用表「Ω 终端电阻」档直读 OBD Pin 6–14 电阻！',
      '测点线索：正常双 120Ω 并联应为 60.0Ω，而本车测得 120.0Ω（且末端 TERM-R2 测点失电），确诊末端 120Ω 终端电阻 R2 缺失/虚焊！',
      '精确操作：点击最右侧的「双端 120Ω 终端电阻 (120Ω)」，在右侧检修栏点击「🔧 补装/焊牢末端 120Ω 终端电阻 R2」，然后提交验收。',
    ],
    initialFaults: ['term_r2_open'],
    parRepairs: 1,
    checkPassed: (_f, eng) => {
      const t = eng.testSnapshot();
      const okR = Math.abs(t.busResistanceOhm - 60) < 2;
      const okWave = !t.ringingActive && !t.busOff && t.errorFrameRate === 0;
      const cases = [
        { label: '工况1：OBD 6–14 脚终端电阻 60Ω', ok: okR, detail: okR ? `实测 ${t.busResistanceOhm.toFixed(1)} Ω` : `阻值异常 (${t.busResistanceOhm.toFixed(1)} Ω)` },
        { label: '工况2：差分方波无振铃、0 错误帧', ok: okWave, detail: okWave ? '波形边沿陡峭干净 · 误帧率 0%' : `仍存在振铃或总线离线 (${t.errorFrameRate}%)` },
      ];
      return { passed: cases.every((c) => c.ok), summary: cases.every((c) => c.ok) ? '终端电阻恢复 60.0Ω，信号反射振铃彻底消除！' : '终端阻抗未恢复 60Ω，仍有信号反射振铃', cases };
    },
  },
  {
    id: 'cn_02_h_gnd',
    index: 2,
    code: 'CN-02',
    title: '全车多系统瘫痪 U0073（CAN-H 对地短路）',
    difficulty: '实训',
    symptom: '车主报修：车辆无法启动，诊断仪连接 OBD-II 后全车动力/底盘节点全部离线，仅报 U0073 总线关闭！',
    brief: '用万用表「DC V」档分别测量「OBD-6 CAN-H」与「OBD-14 CAN-L」对地电压，精准区分短路类型并修复，恢复四节点通信。',
    hints: [
      '排查方向：全车总线瘫痪（Bus-Off）必须分别测 OBD-6 (CAN-H) 和 OBD-14 (CAN-L) 的对地直流电压，看哪根线被拉死了！',
      '测点线索：OBD-14 (CAN-L) 约 2.48V，而 OBD-6 (CAN-H) 被彻底拉低至 0.02V（正常应 ~2.66V），确诊干线「CAN-H 对车身搭铁短路」！',
      '精确操作：点击「OBD-II 诊断座 (OBD)」或「BCM 节点」，在右侧检修栏点击「🔧 修复 CAN-H 对地短路破皮线束」，随后提交验收。',
    ],
    initialFaults: ['can_h_short_gnd'],
    parRepairs: 1,
    checkPassed: (_f, eng) => {
      const t = eng.testSnapshot();
      const okV = t.canHAvgV > 2.4 && t.canHAvgV < 3.1 && !t.busOff;
      const okNodes = Object.values(t.nodeOnline).every(Boolean);
      const cases = [
        { label: '工况1：CAN-H 偏置电平恢复正常', ok: okV, detail: okV ? `CAN-H ${t.canHAvgV.toFixed(2)}V / CAN-L ${t.canLAvgV.toFixed(2)}V` : `CAN-H 仍异常 (${t.canHAvgV.toFixed(2)}V)` },
        { label: '工况2：ECM/ABS/EPS/BCM 全网在线', ok: okNodes, detail: okNodes ? '4 个 ECU 节点全部恢复心跳帧' : '总线仍处于 Bus-Off 瘫痪状态' },
      ];
      return { passed: cases.every((c) => c.ok), summary: cases.every((c) => c.ok) ? 'CAN-H 恢复正常差分偏置，全车 4 节点上线！' : 'CAN-H 故障未解除，总线仍瘫痪', cases };
    },
  },
  {
    id: 'cn_03_hl_short',
    index: 3,
    code: 'CN-03',
    title: 'CAN-H/L 零压差锁死（双绞线互短）',
    difficulty: '排故',
    symptom: '车主报修：底盘线束剐蹭后全车报 U0073 总线关闭；奇特的是测 CAN-H 和 CAN-L 对地居然都是 2.50V，但就是发不出任何报文！',
    brief: '结合示波器差分压差 V_diff 与万用表「Ω 终端电阻」档，查明双线电压都在 2.5V 却无法通信的真凶并修复！',
    hints: [
      '排查方向：CAN-H = 2.50V 且 CAN-L = 2.50V 看似正常，但压差 V_diff 死锁为 0.00V —— 切万用表「Ω 终端电阻」档查 6–14 脚电阻！',
      '测点线索：OBD 6–14 脚电阻低至 0.2 Ω（正常 60.0Ω），说明黄绿双绞线绝缘层磨破导致「CAN-H 与 CAN-L 直接短接」在一起！',
      '精确操作：点击「OBD-II 诊断座 (OBD)」或「BCM 节点」，点击「🔧 分离并绝缘修复 CAN-H / CAN-L 互短线束」，随后提交验收。',
    ],
    initialFaults: ['can_hl_short'],
    parRepairs: 1,
    checkPassed: (_f, eng) => {
      const t = eng.testSnapshot();
      const okR = Math.abs(t.busResistanceOhm - 60) < 2;
      const okCom = !t.busOff && Object.values(t.nodeOnline).every(Boolean);
      const cases = [
        { label: '工况1：双绞线脱离互短恢复 60Ω', ok: okR, detail: okR ? `阻值恢复 ${t.busResistanceOhm.toFixed(1)} Ω` : `仍短路 (${t.busResistanceOhm.toFixed(1)} Ω)` },
        { label: '工况2：差分压差与全网通信恢复', ok: okCom, detail: okCom ? '2.0V 显性压差正常 · 4 节点在线' : '仍处于 Bus-Off 零压差状态' },
      ];
      return { passed: cases.every((c) => c.ok), summary: cases.every((c) => c.ok) ? '双绞线互短修复，差分通信完全恢复！' : 'CAN-H/L 仍互短或总线未恢复', cases };
    },
  },
  {
    id: 'cn_04_abs_stub',
    index: 4,
    code: 'CN-04',
    title: '60Ω 正常的单节点失联（ABS 支线断路）',
    difficulty: '排故',
    symptom: '经典诊断陷阱：OBD-II 测得总线电阻完美 60.0Ω、示波器波形也极漂亮，发动机与转向都能通信，唯独报 U0121 与 ABS 模块失联！',
    brief: '分别测量「OBD-6」与 ABS 专属测点「ABS-CAN 支线」，验证骨干完好而支线开路的规律并修复 ABS 支线！',
    hints: [
      '排查方向：骨干电阻 60Ω 且 ECM/EPS/BCM 全部在线，证明主干双绞线完好——用万用表红表笔点一下 ABS 节点旁的 3D 测点「ABS-CAN」！',
      '测点线索：OBD-6 为 2.66V，但「ABS-CAN 支线」测得 0.00V，确诊 T 型分支点到 ABS 模块之间的独立支线断路（触发 U0121）！',
      '精确操作：点击「ABS / ESC 控制器 (ABS)」，在右侧检修栏点击「🔧 接通并修复 ABS 节点 CAN 支线插头」，然后提交验收。',
    ],
    initialFaults: ['abs_branch_open'],
    parRepairs: 1,
    checkPassed: (_f, eng) => {
      const t = eng.testSnapshot();
      const okAbsV = (t.nodeDcV.tp_abs_can ?? 0) > 2.2;
      const okAbsOn = t.nodeOnline.ecu_abs && t.dtcs.length === 0;
      const cases = [
        { label: '工况1：ABS 支线测点电平恢复', ok: okAbsV, detail: okAbsV ? `ABS-CAN ${(t.nodeDcV.tp_abs_can ?? 0).toFixed(2)}V` : `ABS-CAN 仍无电 (${(t.nodeDcV.tp_abs_can ?? 0).toFixed(2)}V)` },
        { label: '工况2：ABS 0x180 上线且 U0121 清除', ok: okAbsOn, detail: okAbsOn ? 'ABS 在线广播四轮速 · 0 故障码' : 'ABS 仍失联 (U0121)' },
      ];
      return { passed: cases.every((c) => c.ok), summary: cases.every((c) => c.ok) ? 'ABS 支线导通，U0121 清除，全车 4 节点同步通信！' : 'ABS 节点仍处于失联状态', cases };
    },
  },
  {
    id: 'cn_05_can_master',
    index: 5,
    code: 'CN-05',
    title: '大师大考：CAN-L 短 12V + 缺终端电阻双故障',
    difficulty: '大师',
    symptom: '终极网络工单：改装车线束混乱后全车 CAN 瘫痪报 U0073；修完电源短路后千万别大意——隐藏的第二处终端阻抗故障会导致波形持续振铃！',
    brief: '结合「DC V」测双线电压与「Ω 终端电阻」测 6–14 脚阻值，找出并修复全部两处物理层暗病，做到 60.0Ω、0 振铃、0 故障码！',
    hints: [
      '排查方向：先用 DC V 测 OBD-6 和 OBD-14（发现 CAN-L 竟高达 11.82V！），再切 Ω 档测 6–14 脚终端电阻（发现不是 60Ω 而是 120Ω！）。',
      '测点线索：本车同时存在两处故障：①「CAN-L 对 +12V 电源短路」导致全网 Bus-Off；②「末端 120Ω 终端电阻 R2 缺失」导致修复短路后仍有严重振铃！',
      '精确操作：① 点「OBD」或「BCM」→「🔧 解除 CAN-L 对 +12V 电源短路」；② 点「120Ω 终端电阻」→「🔧 补装/焊牢末端 120Ω 终端电阻 R2」；③ 提交验收。',
    ],
    initialFaults: ['can_l_short_bat', 'term_r2_open'],
    parRepairs: 2,
    checkPassed: (_f, eng) => {
      const t = eng.testSnapshot();
      const okVolt = !t.busOff && t.canLAvgV > 2.0 && t.canLAvgV < 2.6;
      const okTerm = Math.abs(t.busResistanceOhm - 60) < 2 && !t.ringingActive;
      const okAll = Object.values(t.nodeOnline).every(Boolean) && t.dtcs.length === 0;
      const cases = [
        { label: '工况1：解除 CAN-L 12V 短路恢复差分偏置', ok: okVolt, detail: okVolt ? `CAN-H ${t.canHAvgV.toFixed(2)}V / CAN-L ${t.canLAvgV.toFixed(2)}V` : `CAN-L 电压异常 (${t.canLAvgV.toFixed(2)}V)` },
        { label: '工况2：终端电阻恢复 60Ω 且无振铃', ok: okTerm, detail: okTerm ? `60.0 Ω · 波形边沿清晰无振铃` : `阻值 ${t.busResistanceOhm.toFixed(1)} Ω · 仍有振铃` },
        { label: '工况3：全车 4 节点在线且 0 故障码', ok: okAll, detail: okAll ? '0 DTC · 全网高速通信健康' : `仍有 ${t.dtcs.length} 个故障码未消除` },
      ];
      return { passed: cases.every((c) => c.ok), summary: cases.every((c) => c.ok) ? '🏆 CAN 总线物理层双故障大师大考完美通关！' : '仍有物理层故障未排查彻底，请同时核查电压与 60Ω 阻值', cases };
    },
  },
];
