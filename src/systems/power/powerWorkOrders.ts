import type { PowerWorkOrder } from './powerTypes';

export const POWER_WORK_ORDERS: PowerWorkOrder[] = [
  {
    id: 'pw_01_no_crank',
    index: 1,
    code: 'PW-01',
    title: '拧钥匙毫无反应（起动控制断路）',
    difficulty: '入门',
    symptom: '车主报修：早起拧钥匙至 START 档发动机完全无动静，也听不到起动机电磁开关“咔哒”声，仪表灯光正常。',
    brief: '长按「起动 START」并用万用表检测起动机 50 控制端电压，定位控制回路故障件并更换，使发动机能够顺利起动。',
    hints: [
      '排查方向：仪表灯正常说明蓄电池与主供电没问题；请把万用表黑表笔「搭铁」，红表笔接「STR 50 控制端」，同时长按「START」看有没有 12V 控制信号到达电磁开关。',
      '测点线索：起动时 STR 50 端子读数始终为 0.00V，且起动继电器未吸合——说明上游起动控制供电（保险丝盒内 40A 起动保险丝）内部暗断！',
      '精确操作：点击 3D 场景中的「机舱主配电保险丝盒 (PDC)」，在右侧检修栏点击「🔧 更换起动控制保险丝 (ST 40A)」，随后点击「提交多工况验收」。',
    ],
    initialFaults: ['starter_fuse_open'],
    initialIgnition: 'ig',
    initialRunning: false,
    initialRpm: 850,
    initialLoads: { headlights: false, blower: false, defogger: false },
    parRepairs: 1,
    checkPassed: (_faults, eng) => {
      const tStart = eng.testScenario('start', false, 850, { headlights: false, blower: false, defogger: false });
      const okStart = tStart.engineRunning && tStart.engineRpm >= 700;
      const okCharge = tStart.batteryTerminalV >= 13.7 && tStart.batteryTerminalV <= 14.6;
      const cases = [
        { label: '工况1：拧钥匙冷车起动', ok: okStart, detail: okStart ? `顺利着火怠速 ${Math.round(tStart.engineRpm)} RPM` : `无法起动（50端=${tStart.starterTerminal50V.toFixed(1)}V）` },
        { label: '工况2：着车后供电正常', ok: okCharge, detail: okCharge ? `母线稳定 ${tStart.batteryTerminalV.toFixed(2)}V` : `母线 ${tStart.batteryTerminalV.toFixed(2)}V` },
      ];
      return {
        passed: cases.every((c) => c.ok),
        summary: cases.every((c) => c.ok) ? '起动控制回路恢复正常，验收通过！' : '发动机仍无法正常起动，请继续检测 50 控制回路',
        cases,
      };
    },
  },
  {
    id: 'pw_02_ground_drop',
    index: 2,
    code: 'PW-02',
    title: '起动极慢无力（搭铁虚接压降）',
    difficulty: '实训',
    symptom: '车主报修：起动机能咔哒吸合但盘车有气无力、根本打不着火；静态测电瓶电压 12.6V 正常。',
    brief: '用万用表执行经典「起动搭铁压降测试」（红表笔接车身 GND、黑表笔接 BAT-，长按 START），揪出高阻搭铁故障并修复。',
    hints: [
      '排查方向：起动机能吸合且电瓶静态 12.6V，问题多半是起动大电流回路中存在异常压降——重点测量「车身搭铁 GND」与「电瓶负极 BAT-」之间的起动压降！',
      '测点线索：正常搭铁压降应 < 0.4V；而本车长按 START 时 GND 相对 BAT- 压降飙升至 4V 以上，说明蓄电池主负极搭铁电缆严重氧化虚接！',
      '精确操作：点击 3D 场景中的「12V AGM 蓄电池 (BAT)」，在右侧检修栏点击「🔧 更换主负极搭铁电缆」，再点击「提交多工况验收」。',
    ],
    initialFaults: ['ground_strap_corroded'],
    initialIgnition: 'ig',
    initialRunning: false,
    initialRpm: 850,
    initialLoads: { headlights: false, blower: false, defogger: false },
    parRepairs: 1,
    checkPassed: (_faults, eng) => {
      const tStart = eng.testScenario('start', false, 850, { headlights: false, blower: false, defogger: false });
      const okStart = tStart.engineRunning && tStart.engineRpm >= 700;
      const okGnd = tStart.groundDropV < 0.35;
      const cases = [
        { label: '工况1：大电流起动着火', ok: okStart, detail: okStart ? `起动强劲着火 ${Math.round(tStart.engineRpm)} RPM` : `盘车无力仅 ${Math.round(tStart.engineRpm)} RPM` },
        { label: '工况2：搭铁压降达标 (<0.35V)', ok: okGnd, detail: okGnd ? `搭铁压降仅 ${tStart.groundDropV.toFixed(2)}V` : `搭铁压降过高 (${tStart.groundDropV.toFixed(2)}V)` },
      ];
      return {
        passed: cases.every((c) => c.ok),
        summary: cases.every((c) => c.ok) ? '搭铁压降彻底消除，起动强劲有力！' : '起动压降仍然偏大，请排查搭铁回路',
        cases,
      };
    },
  },
  {
    id: 'pw_03_no_charge',
    index: 3,
    code: 'PW-03',
    title: '电瓶红灯常亮不发电（励磁开路）',
    difficulty: '实训',
    symptom: '车主报修：发动机着车后仪表盘红色蓄电池警告灯一直熄不灭，行驶中车灯越来越暗。',
    brief: '观察示波器 CH1/CH3 与万用表检测发电机 B+ 及调节器 DF 励磁电压，查明不发电真凶并修复，恢复 14.2V 充电。',
    hints: [
      '排查方向：发动机在 850–2000 RPM 运转，先测电瓶端电压（发现仅 ~12.2V 且净电流为负），再看示波器 CH1 定子三相交流与 CH3 调节器励磁波形！',
      '测点线索：定子三相交流波形为 0V、REG DF 端读数接近 0V，说明转子励磁碳刷磨损悬空/开路，转子根本建立不起磁场！',
      '精确操作：点击发电机尾部的「IC 电压调节器与碳刷总成 (REG)」，在右侧检修栏点击「🔧 更换碳刷与励磁组件」，随后点击「提交多工况验收」。',
    ],
    initialFaults: ['regulator_brush_open'],
    initialIgnition: 'ig',
    initialRunning: true,
    initialRpm: 1500,
    initialLoads: { headlights: true, blower: false, defogger: false },
    parRepairs: 1,
    checkPassed: (_faults, eng) => {
      const tIdle = eng.testScenario('ig', true, 850, { headlights: true, blower: false, defogger: false });
      const tCruise = eng.testScenario('ig', true, 2000, { headlights: true, blower: true, defogger: false });
      const okV = tCruise.batteryTerminalV >= 13.8 && tCruise.batteryTerminalV <= 14.55;
      const okLamp = !tIdle.chargeWarningLamp && !tCruise.chargeWarningLamp;
      const cases = [
        { label: '工况1：仪表充电红灯熄灭', ok: okLamp, detail: okLamp ? '正常发电，故障灯已熄灭' : '充电警告灯仍常亮' },
        { label: '工况2：2000 RPM 带载稳压充电', ok: okV, detail: okV ? `母线 ${tCruise.batteryTerminalV.toFixed(2)}V · 发电 ${tCruise.alternatorOutputA.toFixed(1)}A` : `仅 ${tCruise.batteryTerminalV.toFixed(2)}V（需 13.8–14.55V）` },
      ];
      return {
        passed: cases.every((c) => c.ok),
        summary: cases.every((c) => c.ok) ? '励磁与充电系统全面恢复！' : '发电机尚未正常建立磁场输出，请排查励磁部分',
        cases,
      };
    },
  },
  {
    id: 'pw_04_diode_ripple',
    index: 4,
    code: 'PW-04',
    title: '车灯微闪伴异响（整流二极管缺波）',
    difficulty: '排故',
    symptom: '车主报修：着车后蓄电池虽然没彻底亏电，但大灯随转速高频微闪、收音机有强烈交流嗡嗡声！',
    brief: '把万用表切到「AC V 交流纹波」档测 ALT B+，同时观察示波器 CH2 波形特征，定位故障总成并修复使交流纹波 < 0.25V AC。',
    hints: [
      '排查方向：直流电压虽有 13.3V 左右但伴随交流干扰，这是经典的「整流桥故障」——把万用表切至「AC V」档测 ALT B+ 对地交流纹波，同时看示波器 CH2！',
      '测点线索：健康发电机的 B+ 交流纹波应 < 0.20V AC；而本车 AC 纹波高达 0.65–0.90V AC 且示波器 CH2 呈明显缺波锯齿，确诊为硅整流桥 6 只二极管中有 1 只开路！',
      '精确操作：点击 3D 场景中的「硅整流交流发电机 (ALT)」，在右侧检修栏点击「🔧 更换 6 管硅整流桥总成」，随后点击「提交多工况验收」。',
    ],
    initialFaults: ['rectifier_diode_open'],
    initialIgnition: 'ig',
    initialRunning: true,
    initialRpm: 2000,
    initialLoads: { headlights: true, blower: true, defogger: false },
    parRepairs: 1,
    checkPassed: (_faults, eng) => {
      const tLoad = eng.testScenario('ig', true, 2000, { headlights: true, blower: true, defogger: false });
      const acRms = tLoad.nodeAcV.tp_alt_b ?? 9;
      const okRipple = acRms < 0.25 && tLoad.alternatorRippleVpp < 0.4;
      const okV = tLoad.batteryTerminalV >= 13.85 && tLoad.batteryTerminalV <= 14.55;
      const cases = [
        { label: '工况1：B+ 交流纹波达标 (<0.25V AC)', ok: okRipple, detail: okRipple ? `纹波平滑 ${acRms.toFixed(2)}V AC` : `交流纹波严重超标 (${acRms.toFixed(2)}V AC)` },
        { label: '工况2：带大灯+鼓风机稳压输出', ok: okV, detail: okV ? `稳定输出 ${tLoad.batteryTerminalV.toFixed(2)}V` : `带载电压跌至 ${tLoad.batteryTerminalV.toFixed(2)}V` },
      ];
      return {
        passed: cases.every((c) => c.ok),
        summary: cases.every((c) => c.ok) ? '整流桥缺波纹波彻底根除！' : '交流纹波依然超标，请检查发电机整流部分',
        cases,
      };
    },
  },
  {
    id: 'pw_05_overcharge',
    index: 5,
    code: 'PW-05',
    title: '蓄电池发烫过压报警（调节器失控）',
    difficulty: '排故',
    symptom: '车主报修：跑高速时频发灯泡烧毁、蓄电池散发刺鼻酸味，怀疑充电电压失控！',
    brief: '将转速调至 2000–3500 RPM 并观察母线电压与示波器 CH3 (DF PWM) 波形，定位过充故障件并更换，确保高转速稳压在 14.2V。',
    hints: [
      '排查方向：将转速升到 2000 / 3500 RPM，观察电池端电压和示波器 CH3 (调节器 DF 励磁 PWM 占空比) 随转速的变化！',
      '测点线索：正常高转速时调节器应缩小 PWM 占空比限制磁场；本车高转速时 DF 占空比锁死 100%、电压狂飙至 16.5V+ 触发过压警报，确诊为 IC 电压调节器内部驱动管击穿直通！',
      '精确操作：点击发电机尾部的「IC 电压调节器 (REG)」，在右侧检修栏点击「🔧 更换 IC 电子电压调节器」，随后点击「提交多工况验收」。',
    ],
    initialFaults: ['regulator_shorted_full'],
    initialIgnition: 'ig',
    initialRunning: true,
    initialRpm: 2500,
    initialLoads: { headlights: false, blower: false, defogger: false },
    parRepairs: 1,
    checkPassed: (_faults, eng) => {
      const tHigh = eng.testScenario('ig', true, 3500, { headlights: false, blower: false, defogger: false });
      const tLoad = eng.testScenario('ig', true, 2000, { headlights: true, blower: true, defogger: true });
      const okHigh = !tHigh.overchargeWarning && tHigh.batteryTerminalV >= 13.8 && tHigh.batteryTerminalV <= 14.55;
      const okLoad = tLoad.batteryTerminalV >= 13.7 && tLoad.batteryTerminalV <= 14.55;
      const cases = [
        { label: '工况1：3500 RPM 高速轻载不超压', ok: okHigh, detail: okHigh ? `稳压 ${tHigh.batteryTerminalV.toFixed(2)}V · DF=${Math.round(tHigh.regulatorFieldDuty)}%` : `严重过压 ${tHigh.batteryTerminalV.toFixed(2)}V（DF锁死 ${Math.round(tHigh.regulatorFieldDuty)}%）` },
        { label: '工况2：2000 RPM 全负载动态调压', ok: okLoad, detail: okLoad ? `稳压 ${tLoad.batteryTerminalV.toFixed(2)}V · DF=${Math.round(tLoad.regulatorFieldDuty)}%` : `电压异常 ${tLoad.batteryTerminalV.toFixed(2)}V` },
      ];
      return {
        passed: cases.every((c) => c.ok),
        summary: cases.every((c) => c.ok) ? '过压故障消除，高低温/全负载稳压精准！' : '高转速仍存在过压失控，请排查调压模块',
        cases,
      };
    },
  },
  {
    id: 'pw_06_master_double',
    index: 6,
    code: 'PW-06',
    title: '大师大考：打不着火又充不上电',
    difficulty: '大师',
    symptom: '终极综合工单：事故修复车来厂返修，同时存在冷车起动极慢打不着火、且拖车着车后电瓶灯常亮不充电两大顽疾！',
    brief: '分步运用万用表隔离「起动大电流回路」与「发电机→保险丝盒→电瓶充电主回路」中的两处隐藏故障并逐一修复，通过双工况终极验收。',
    hints: [
      '排查方向：先查起动（长按 START 看电瓶电压、起动机 30 柱电压正常且搭铁压降很小，但起动机依旧无力 = 起动机自身电磁开关主触点烧蚀！）；修好起动着车后再比对 ALT B+ 与 PDC 保险盒电压！',
      '测点线索：① 起动机电磁开关 30–C 主触盘烧蚀高阻导致起动乏力；② 着车后测得发电机 ALT B+ 已有 14.25V 正常输出，但 PDC 母排与蓄电池仅 12.2V——说明保险丝盒内 100A 充电主险暗断！',
      '精确操作：① 点击「起动机 (STR)」→「🔧 更换电磁开关主触点组件」；② 点击「保险丝盒 (PDC)」→「🔧 更换 100A 充电主保险丝」；③ 点击「提交多工况验收」。',
    ],
    initialFaults: ['solenoid_contact_burnt', 'alt_main_fuse_open'],
    initialIgnition: 'ig',
    initialRunning: false,
    initialRpm: 850,
    initialLoads: { headlights: true, blower: false, defogger: false },
    parRepairs: 2,
    checkPassed: (_faults, eng) => {
      const tStart = eng.testScenario('start', false, 850, { headlights: false, blower: false, defogger: false });
      const tCharge = eng.testScenario('ig', true, 2000, { headlights: true, blower: true, defogger: false });
      const okStart = tStart.engineRunning && tStart.engineRpm >= 700;
      const okCharge = !tCharge.chargeWarningLamp && tCharge.batteryTerminalV >= 13.85 && tCharge.alternatorOutputA > 25;
      const cases = [
        { label: '工况1：冷车顺利起动着火', ok: okStart, detail: okStart ? `起动成功 ${Math.round(tStart.engineRpm)} RPM` : `起动乏力仅 ${Math.round(tStart.engineRpm)} RPM（查起动机主触点）` },
        { label: '工况2：2000 RPM 带载满流充电', ok: okCharge, detail: okCharge ? `母线 ${tCharge.batteryTerminalV.toFixed(2)}V · 发电 ${tCharge.alternatorOutputA.toFixed(1)}A` : `电瓶 ${tCharge.batteryTerminalV.toFixed(2)}V · 发电输出 ${tCharge.alternatorOutputA.toFixed(1)}A（对比 ALT B+ 与 PDC）` },
      ];
      return {
        passed: cases.every((c) => c.ok),
        summary: cases.every((c) => c.ok) ? '🏆 电源与起动系统大师大考圆满通过！' : '仍有隐藏故障未彻底排除，请继续分段检测',
        cases,
      };
    },
  },
];
