import type { ComponentKnowledgeEntry } from './knowledgeTypes';

export const SEMI_IC_POWER_KNOWLEDGE: Partial<Record<string, ComponentKnowledgeEntry>> = {
  diode: {
    type: 'diode',
    cnName: '普通硅整流二极管 (1N4007)',
    enName: 'Silicon Rectifier Diode (1N4007)',
    categoryLabel: '半导体器件',
    realPhoto: {
      imageUrl: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/9/92/Diode_1N4007.jpg/500px-Diode_1N4007.jpg',
      pageUrl: 'https://commons.wikimedia.org/wiki/File:Diode_1N4007.jpg',
      license: 'CC0',
      attribution: 'Zxelt (Wikimedia Commons)',
      caption: 'DO-41 封装 1N4007 硅整流二极管实物（银灰环端为阴极 K）',
    },
    pinGuide: [
      { pinId: 'a', name: '阳极 A (+)', role: 'P 区正端', desc: '正向导通时电流由 A 流向 K，黑身无环一侧。' },
      { pinId: 'k', name: '阴极 K (−)', role: 'N 区负端', desc: '封装带银白色色环一侧；反向加压时截止阻断电流。' },
    ],
    internalStructureNote: '硅单晶芯片经 P 型与 N 型半导体掺杂形成 PN 结，外包阻燃环氧树脂（DO-41），阴极端印银环标识。',
    plainPrinciple: '电子电路中的“单向止回阀”：当阳极电位高于阴极约 0.7V（硅管死区电压）时耗尽层变窄顺畅导通；反向加压时耗尽层变宽截止阻断，因此能把交流电整流为单向脉动直流，或反向并联在继电器线圈两端吸收断电高压反峰！',
    keyFormula: '硅管正偏导通 Vf ≈ 0.65~0.75V   ·   反偏截止 Id ≈ 0',
    demoKind: 'diode_iv',
    demoTitle: '交互演示：拖动偏置电压 Vd 追踪真实硅二极管伏安特性曲线',
    commonModels: [
      { model: '1N4007 (1A / 1000V)', manufacturer: 'onsemi', specs: 'IF=1A · VRRM=1000V · VF≈0.7–1.0V · DO-41', datasheetUrl: 'https://www.onsemi.com/pdf/datasheet/1n4001-d.pdf' },
      { model: '1N5819 肖特基二极管', manufacturer: 'onsemi', specs: 'IF=1A · VRRM=40V · 低压降 VF≈0.35V · 开关快' },
    ],
    autoApplications: [
      '交流发电机内置六管/八管大电流整流桥（35A–150A 交流变 14.2V 直流）',
      '继电器/喷油器/电磁阀线圈两端并联的续流二极管（保护 ECU 驱动晶体管免受 80V+ 反峰击穿）',
      'ECU 电源入口防蓄电池正负极接反保护与双电源“或门”隔离',
    ],
    dmmTestSteps: [
      '断电并将万用表拨至【二极管挡】（▶|）。',
      '正向测量：红表笔接阳极 A、黑表笔接银环阴极 K → 硅管正常显示 0.500–0.750V（肖特基 0.2–0.4V）。',
      '反向测量：表笔对调 → 应显示 OL（无穷大）；若正反均接近 0.00V 则已击穿短路，均 OL 则内部开路。',
    ],
    failureModes: [
      { cause: '反向浪涌电压超 VRRM 或持续大电流过热', symptom: 'PN 结热击穿短路（正反向均导通），发电机单管击穿会引发交流纹波暴增并烧毁电瓶/定子。' },
      { cause: '短路冲击烧断内部引线', symptom: '双向开路（OL），发电机充电功率下降 1/3 且纹波超过 1.5Vpp。' },
    ],
  },

  zener: {
    type: 'zener',
    cnName: '稳压二极管（齐纳二极管）',
    enName: 'Zener Voltage Regulator Diode',
    categoryLabel: '半导体器件',
    realPhoto: {
      imageUrl: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/1/1f/1N829.jpg/500px-1N829.jpg',
      pageUrl: 'https://commons.wikimedia.org/wiki/File:1N829.jpg',
      license: 'CC BY-SA 4.0',
      attribution: 'Mister rf (Wikimedia Commons)',
      caption: '玻璃封装稳压二极管实物特写（色环端为阴极 K）',
    },
    pinGuide: [
      { pinId: 'k', name: '阴极 K (色环)', role: '稳压高电位端', desc: '稳压工作时反向接入！K 接限流电阻输出正端，钳位稳定电压 Vz。' },
      { pinId: 'a', name: '阳极 A', role: '稳压低电位端', desc: '稳压工作时接参考地 GND；若正向接入则仅呈普通 0.7V 二极管。' },
    ],
    internalStructureNote: '采用重掺杂硅材料制造极窄 PN 结耗尽层，封装在橙红色透明玻璃管（DO-35）内，使其在精确的反向击穿电压 Vz 下实现可逆无损齐纳/雪崩击穿。',
    plainPrinciple: '稳压管故意工作在“反向击穿区”！就像水坝的精密溢洪道：输入电压升高时，稳压管反向电流迅速增大把多余电流泄放掉，将两端电压牢牢锁死在 Vz（如 5.1V），必须串联限流电阻 R1 防止过流烧毁！',
    keyFormula: 'I_R = (Vin − Vz) / R1 = Iz + I_load   (限流电阻不可或缺)',
    demoKind: 'zener_reg',
    demoTitle: '交互演示：扫频调节输入电压 0~16V 观察 5.1V 稳压钳位与 Iz 分配',
    commonModels: [
      { model: '1N4733A (5.1V / 1W) & BZX55C5V1 (5.1V / 0.5W)', manufacturer: 'onsemi / Vishay', specs: 'Vz=5.1V±5% · Pz=0.5W/1W · DO-35/DO-41', datasheetUrl: 'https://www.onsemi.com/pdf/datasheet/1n4728a-d.pdf' },
    ],
    autoApplications: [
      '汽车电子调节器内部基准电压源（将 14.2V 发电电压与内部齐纳基准对比控制励磁 PWM）',
      'ECU 模拟传感器输入口与 CAN/LIN 总线防静电/抛负载瞬态过压钳位保护（TVS 管同源原理）',
    ],
    dmmTestSteps: [
      '万用表二极管挡测正向（红 A 黑 K）约 0.65–0.75V，反向显示 OL（因万用表开路电压仅 2–3V 不足以击穿 5.1V 稳压管）。',
      '测精确 Vz：串联一只 1kΩ 电阻接 12V 直流电源，反接稳压管，直流电压挡直接测其两端即为真实稳压值 Vz。',
    ],
    failureModes: [
      { cause: '漏接限流电阻或负载断路导致全电流压入稳压管（Pz 超限）', symptom: '过热击穿短路（输出拉死 0V）或开路失效（输出电压失控飙升烧毁后级芯片）。' },
    ],
  },

  led: {
    type: 'led',
    cnName: '发光二极管 (LED)',
    enName: 'Light-Emitting Diode (LED)',
    categoryLabel: '半导体器件',
    realPhoto: {
      imageUrl: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/c/cb/RBG-LED.jpg/500px-RBG-LED.jpg',
      pageUrl: 'https://commons.wikimedia.org/wiki/File:RBG-LED.jpg',
      license: 'CC BY-SA 3.0',
      attribution: 'PiccoloNamek (Wikimedia Commons)',
      caption: '常见 5mm 红/绿/蓝直插发光二极管实物照片',
    },
    pinGuide: [
      { pinId: 'a', name: '阳极 A (+)', role: '长引脚 / 内部小支架', desc: '接高电位侧，必须配合限流电阻或恒流驱动！' },
      { pinId: 'k', name: '阴极 K (−)', role: '短引脚 / 外壳平边缺口', desc: '接低电位或低边开关，内部对应较大碗状反射杯。' },
    ],
    internalStructureNote: '由 GaAsP / InGaN 直接带隙化合物半导体芯片粘接在碗状金属反射杯内，金线键合引出，外包兼具聚光透镜作用的彩色/透明环氧树脂。',
    plainPrinciple: '正向导通时电子与空穴在 PN 结复合，直接把能量以特定颜色的光子释放出来！不同颜色发光压降不同（红 ≈1.9V、绿 ≈2.1V、蓝/白 ≈3.1V）；由于导通后动态内阻极小，绝对不能直接并接 12V 电源，必须串限流电阻把电流控在 5–20mA！',
    keyFormula: 'R_limit = (Vcc − Vf) / I_led   (例: (12−2)/0.02 = 500Ω)',
    demoKind: 'led_limit',
    demoTitle: '交互演示：切换颜色与限流电阻观察亮度、压降与过流告警',
    commonModels: [
      { model: 'Osram LW E6SG / Kingbright WP7113 车规 LED', manufacturer: 'ams OSRAM', specs: 'If=20mA · Vf=1.8–3.2V · 寿命 >50,000h · 响应 <100ns' },
    ],
    autoApplications: [
      '汽车 LED 刹车灯（比白炽灯快亮 200ms，高速刹车多留 6 米安全距离）、日行灯与矩阵大灯',
      '仪表盘故障警示灯（发动机 MIL、ABS、机油、高温报警）及车内氛围灯',
    ],
    dmmTestSteps: [
      '万用表拨至【二极管挡】：红接长脚 A、黑接短脚 K，红/黄/绿 LED 应微微发光且显示 1.7–2.2V（蓝/白 LED 需 3V 以上，部分旧表可能测不出微亮）。',
      '反接表笔显示 OL；切忌用电源不串电阻直接点触测试！',
    ],
    failureModes: [
      { cause: '缺少限流电阻或恒流驱动失效导致过流热失控', symptom: '瞬间强闪后芯片金线熔断永久熄灭（开路）或发黑短路。' },
      { cause: '反向击穿电压极低（一般仅 VR=5V）', symptom: '高反压冲击下极易反向击穿失效，汽车 12V 应用常反向串联/并联防反二极管。' },
    ],
  },

  photodiode: {
    type: 'photodiode',
    cnName: '硅光电二极管',
    enName: 'Silicon Photodiode',
    categoryLabel: '半导体器件',
    realPhoto: {
      imageUrl: 'https://upload.wikimedia.org/wikipedia/commons/e/e6/Fotodio.jpg',
      pageUrl: 'https://commons.wikimedia.org/wiki/File:Fotodio.jpg',
      license: 'CC BY-SA 3.0',
      attribution: 'Ulfbastel (Wikimedia Commons)',
      caption: '常见带透镜窗光电二极管实物特写',
    },
    pinGuide: [
      { pinId: 'a', name: '阳极 A', role: 'P 区端', desc: '反偏光电导工作时接低电位/跨阻运放输入。' },
      { pinId: 'k', name: '阴极 K', role: 'N 区端', desc: '反偏工作时接正电位，光照越强反向光电流越大（微安至毫安级）。' },
    ],
    internalStructureNote: '大面积浅结 PIN 型硅光电芯片置入带红外滤光片或透明透镜封装，光线直达耗尽区以微秒/纳秒级高速激发电子-空穴对。',
    plainPrinciple: '与 LED 正好相反——它是“光变电”的高速转换器！通常反向偏置工作：无光时近乎截止；光线射入 PN 结后产生的反向光电流与照度严格成线性正比，响应速度比光敏电阻快上万倍！',
    keyFormula: 'I_photo = S · Φ   (反向光电流与光照度高度线性)',
    demoKind: 'photodiode_lux',
    demoTitle: '交互演示：调节入射光强观察反向光电流线性输出',
    commonModels: [
      { model: 'Vishay BPW34 / BPW41N 硅光电二极管', manufacturer: 'Vishay', specs: '光谱 430–1100nm · 响应时间 20ns · 高线性度', datasheetUrl: 'https://www.vishay.com/docs/81521/bpw34.pdf' },
    ],
    autoApplications: [
      '前挡风玻璃雨量-光照二合一自动雨刮/大灯传感器（红外发射管+光电二极管检测雨滴全反射衰减）',
      '自动空调日照传感器、车用光电隔离耦合器与老式光电式曲轴/方向盘转角传感器',
    ],
    dmmTestSteps: [
      '二极管挡测正偏压降约 0.6–0.7V，遮光测反偏显示 OL。',
      '切至直流毫伏挡（200mV）直测两脚（光伏模式）：遮光接近 0mV，手机灯直射时可测得 200–450mV 开路光生电压！',
    ],
    failureModes: [
      { cause: '前挡风玻璃贴深色隔热膜或硅胶耦合垫进气泡脱落', symptom: '自动雨刮误刷或不刷、大灯常亮不灭。' },
    ],
  },

  npn: {
    type: 'npn',
    cnName: 'NPN 型双极结型三极管 (BJT)',
    enName: 'NPN Bipolar Junction Transistor (2N2222 / S8050)',
    categoryLabel: '半导体器件',
    realPhoto: {
      imageUrl: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/4/4c/2N3904.jpg/500px-2N3904.jpg',
      pageUrl: 'https://commons.wikimedia.org/wiki/File:2N3904.jpg',
      license: 'CC BY 2.0',
      attribution: 'Windell Oskay (Wikimedia Commons)',
      caption: 'TO-92 封装 2N3904 NPN 三极管实物照片（平面朝前从左到右常为 E-B-C）',
    },
    pinGuide: [
      { pinId: 'b', name: '基极 B (Base)', role: '控制输入端', desc: '高电位正偏（Vbe≈0.7V）注入微弱基极电流 Ib，必须串联限流电阻 Rb！' },
      { pinId: 'c', name: '集电极 C (Collector)', role: '主电流流入端', desc: '低边开关接负载下端；放大区满足 Ic = β·Ib，饱和区 Vce ≈ 0.1–0.3V。' },
      { pinId: 'e', name: '发射极 E (Emitter)', role: '公共输出/接地端', desc: '汇总电流 Ie = Ib + Ic，低边开关与共射放大电路常接 GND。' },
    ],
    internalStructureNote: '在同一硅片上制作重掺杂 N++ 发射区、极薄 P 型基区与大面积 N 型集电区，形成背靠背两个 PN 结（发射结 BE 与集电结 BC），绝非两个独立二极管简单对接！',
    plainPrinciple: '三极管是“电流放大水阀”：给基极 B 施加极小的 Ib（如 0.1mA），就能按放大倍数 β（如 100 倍）精准控制集电极 C 流向发射极 E 的大电流 Ic（10mA）。在模拟电路里作线性放大器（放大区），在汽车 ECU 里作低边电子开关（截止区 ↔ 饱和区）！',
    keyFormula: '放大区: Ic = β·Ib, Vbe ≈ 0.7V   ·   饱和区: Vce_sat ≈ 0.15V',
    demoKind: 'bjt_switch',
    demoTitle: '交互演示：调节基极电流 Ib 直观区分截止区、放大区与饱和区',
    commonModels: [
      { model: 'P2N2222A / 2N3904 / S8050 (NPN)', manufacturer: 'onsemi', specs: 'Vceo=40V · Ic_max=200–600mA · hFE(β)=100–300 · TO-92', datasheetUrl: 'https://www.onsemi.com/pdf/datasheet/p2n2222a-d.pdf' },
    ],
    autoApplications: [
      'ECU 低边开关驱动继电器线圈、指示灯与蜂鸣器（5V MCU 口控制 12V 负载）',
      '车载音响前置话筒/传感器微弱信号的共射极小信号电压放大级',
    ],
    dmmTestSteps: [
      '拨至【二极管挡】找基极 B 与判极性：红表笔固定接某脚，黑表笔分别碰另两脚均显示 0.55–0.75V（对调表笔均显 OL）→ 红笔所接必为 NPN 基极 B。',
      '可靠区分发射极 E 与集电极 C 的方法：优先查阅厂商数据手册核对封装引脚（不同体系 TO-92 排列不同：美标 2N2222A/2N3904 平面朝前为 E-B-C，日标 2SC1815 为 E-C-B，欧标 BC547 为 C-B-E）；或使用万用表 hFE 插槽实测（正向放大倍数 β≈100–300 远大于 E/C 反接倒置 β_R≈2–10）。不可仅凭 BE/BC 结几毫伏压降微差作为唯一判断依据。',
      '测 C–E 间正反向均应显示 OL（若接近 0V 则已击穿短路）。',
    ],
    failureModes: [
      { cause: '基极漏接限流电阻直接接 12V 或感性负载缺续流二极管击穿', symptom: 'BE 结烧断开路（永远截止）或 CE 结击穿短路（负载常通不受控）。' },
      { cause: '共射放大器静态工作点 Q 偏置不当（非硬件损坏但失真）', symptom: 'Ib 过小出现顶部截止失真；Ib 过大出现底部饱和失真。' },
    ],
  },

  pnp: {
    type: 'pnp',
    cnName: 'PNP 型双极结型三极管 (BJT)',
    enName: 'PNP Bipolar Junction Transistor (2N3906 / S8550)',
    categoryLabel: '半导体器件',
    realPhoto: {
      imageUrl: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/c/c8/2N3906_Transistors.png/500px-2N3906_Transistors.png',
      pageUrl: 'https://commons.wikimedia.org/wiki/File:2N3906_Transistors.png',
      license: 'CC BY-SA 3.0',
      attribution: 'Wtshymanski (Wikimedia Commons)',
      caption: 'TO-92 封装 2N3906 PNP 互补三极管实物照片',
    },
    pinGuide: [
      { pinId: 'e', name: '发射极 E', role: '正电源接入端', desc: '高边开关时直接接 +12V 正电源，电流由 E 流入后分流至 B 与 C。' },
      { pinId: 'b', name: '基极 B', role: '低电平触发控制端', desc: '当基极被下拉使 Ve − Vb ≈ 0.7V 时导通（低电平有效触发！）。' },
      { pinId: 'c', name: '集电极 C', role: '高边输出端', desc: '向接地负载输出驱动电流，饱和时 Vec_sat ≈ 0.15V。' },
    ],
    internalStructureNote: '与 NPN 互补对称：P++ 发射区 — 薄 N 基区 — P 集电区，主要载流子为空穴，所有工作电压与电流方向与 NPN 完全相反。',
    plainPrinciple: '与 NPN 相反的“拉低导通高边开关”：把发射极 E 挂在 12V 电源上，当基极 B 经电阻接地（拉低电位 0.7V 以上）时，发射结正偏，电流顺畅从 E 流向 C 点亮接地负载；基极悬空或拉高至 12V 时立即截止。',
    keyFormula: '导通条件: Ve − Vb ≥ 0.7V   ·   Ic = β·Ib (E → C)',
    demoKind: 'bjt_switch',
    demoTitle: '交互演示：拉低基极电位观察 PNP 高边导通与电流流向',
    commonModels: [
      { model: '2N3906 / 2N2907A / S8550 (PNP)', manufacturer: 'onsemi', specs: 'Vceo=-40V · Ic=-200~-500mA · 与 2N3904/S8050 互补配对', datasheetUrl: 'https://www.onsemi.com/pdf/datasheet/2n3906-d.pdf' },
    ],
    autoApplications: [
      '车身直接搭铁的大灯、雨刮、后视镜加热等需要“高边开关”切断正电源的汽车电路',
      '与 NPN 组成 OCL/OTL 互补推挽功放输出级（车载收音机/功放模块）',
    ],
    dmmTestSteps: [
      '万用表【二极管挡】：黑表笔固定接某脚，红表笔分别碰另两脚均显示 0.55–0.75V（对调均显 OL）→ 黑笔所接必为 PNP 基极 B。',
      '区分 E / C 引脚应查阅厂商数据手册（如 2N3906 平面朝前 E-B-C，2SA1015 为 E-C-B）或利用万用表 hFE 插槽比较正向放大倍数与倒置放大倍数差异。',
      '测 C–E 间正反向均应为 OL；若对调表笔仍导通则说明已击穿。',
    ],
    failureModes: [
      { cause: '误按 NPN 方式将 E 脚接地、C 脚接正电源导致反接', symptom: '电路逻辑失灵、放大倍数骤降且负载无法正常饱和导通。' },
      { cause: '高边负载对车身搭铁短路无保险保护', symptom: '瞬间大电流烧穿 EC 结，导致芯片炸裂或短路常亮。' },
    ],
  },

  nmos: {
    type: 'nmos',
    cnName: 'N 沟道增强型功率场效应管 (NMOS)',
    enName: 'N-Channel Power MOSFET (IRFZ44N)',
    categoryLabel: '半导体器件',
    realPhoto: {
      imageUrl: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/4/4f/D2PAK.JPG/500px-D2PAK.JPG',
      pageUrl: 'https://commons.wikimedia.org/wiki/File:D2PAK.JPG',
      license: 'CC BY-SA 3.0',
      attribution: 'CyrilB (Wikimedia Commons)',
      caption: '常见 D2PAK 车规大电流贴片功率 MOSFET 实物照片（大背板为漏极散热面）',
    },
    pinGuide: [
      { pinId: 'g', name: '栅极 G (Gate)', role: '电压控制输入端', desc: '经 SiO₂ 绝缘层隔离，稳态电流≈0！Vgs > Vth（2–4V）即开启导通，须接下拉电阻防悬空误导通。' },
      { pinId: 'd', name: '漏极 D (Drain)', role: '大电流输入端', desc: '低边驱动时接电机/喷油器下端，TO-220 背面金属散热片通常与 D 脚相连！' },
      { pinId: 's', name: '源极 S (Source)', role: '公共接地端', desc: '低边开关接 GND，内部自带 S→D 寄生体二极管。' },
    ],
    internalStructureNote: 'P 型硅衬底上制作高掺杂 N+ 源区和漏区，上方覆盖纳米级 SiO₂ 二氧化硅绝缘层与多晶硅栅极，栅极与沟道完全绝缘（无直流基极电流）。',
    plainPrinciple: '“电压控开关之王”：与靠电流驱动的三极管不同，NMOS 只看栅源电压 Vgs！一旦 Vgs 超过开启阈值（如 2.2V–4V），电场在绝缘层下吸出自由电子形成极低阻 N 沟道（Rds_on 仅十几毫欧！），驱动几十安培散热风扇发热也极小，极其适合高频 PWM 调速！',
    keyFormula: 'Vgs > Vth 导通 · P_cond = I² · Rds(on)   (栅极静态功耗≈0)',
    demoKind: 'mosfet_vgs',
    demoTitle: '交互演示：拖动栅源电压 Vgs 观察阈值开启、沟道电阻与漏极电流',
    commonModels: [
      { model: 'IRFZ44N (55V / 49A / 17.5mΩ)', manufacturer: 'Infineon', specs: 'Vds=55V · Id=49A · Rds(on)=17.5mΩ · TO-220', datasheetUrl: 'https://www.infineon.com/dgdl/infineon-irfz44n-datasheet-en.pdf?fileId=db3a304336f68fb5013700688009057f' },
      { model: 'IRL540N / AUIRLR2905 (逻辑电平/车规)', manufacturer: 'Infineon', specs: '5V MCU 直驱完全饱和 · AEC-Q101 车规级' },
    ],
    autoApplications: [
      '汽车电子散热风扇、空调鼓风机 PWM 无级调速功率模块与 EPS 电动助力转向三相 H 桥',
      '发动机 ECU 喷油器、碳罐电磁阀、涡轮增压泄压阀低边大电流驱动及新能源车载逆变器',
    ],
    dmmTestSteps: [
      '先短接 G-S 两脚释放栅极静电荷！万用表【二极管挡】测体二极管：红接 S、黑接 D 显示 0.45–0.65V；红接 D、黑接 S 显示 OL。',
      '触发测试：红笔短触一下 G 脚（给栅电容充电）再回接 D 脚、黑接 S 脚 → 此时 D-S 立即导通近 0V！',
      '再短接 G-S 放电后测 D-S 应立刻恢复 OL，说明开关功能与绝缘栅极均完好。',
    ],
    failureModes: [
      { cause: '栅极悬空缺少下拉电阻或静电 (ESD) 击穿超薄 SiO₂ 氧化层', symptom: '栅漏/栅源短路，器件永久失去控制甚至上电即炸管。' },
      { cause: 'Vgs 驱动电压不足使 MOSFET 长期卡在半导通线性区', symptom: 'Rds 偏大导致 I²R 剧烈过热烧毁（故 5V MCU 驱动应选逻辑电平管或加驱动芯片）。' },
    ],
  },

  pmos: {
    type: 'pmos',
    cnName: 'P 沟道增强型功率场效应管 (PMOS)',
    enName: 'P-Channel Power MOSFET (IRF9540)',
    categoryLabel: '半导体器件',
    realPhoto: null,
    photoPendingReason: '待补充：暂未收录独立标注型号的 P 沟道功率 MOSFET 自由许可实拍图（严禁以 AI 生成图替代），其常见 TO-220/D2PAK 封装外观与 NMOS 相同，请观察右侧 3D 模型与引脚定义。',
    pinGuide: [
      { pinId: 'g', name: '栅极 G', role: '低电平开启端', desc: '当 Vsg = Vs − Vg > |Vth|（即把 G 拉向低电位）时导通！' },
      { pinId: 's', name: '源极 S', role: '高边正电源端', desc: '直接接 +12V 电源正极，栅源间常接 10kΩ 上拉电阻确保默认关断。' },
      { pinId: 'd', name: '漏极 D', role: '高边功率输出端', desc: '向接地负载输出受控 +12V 电源。' },
    ],
    internalStructureNote: 'N 型硅衬底上制作 P+ 源/漏区与绝缘栅极，加负向栅压（Vg < Vs）时在栅下感生 P 型空穴导电沟道。',
    plainPrinciple: '高边无触点电子继电器：把源极 S 接在 12V 蓄电池上，栅极拉高到 12V 时关断；把栅极拉低到 0V 时（Vsg = 12V > Vth）沟道瞬间以极低内阻导通，轻松控制单线搭铁的汽车大灯与模块供电，还能做近零压降的“理想防反接电路”！',
    keyFormula: '导通条件: Vsg = Vs − Vg > |Vth|   (高边电源开关首选)',
    demoKind: 'mosfet_vgs',
    demoTitle: '交互演示：拉低栅极电位观察 PMOS 高边导通与防反接特性',
    commonModels: [
      { model: 'IRF9540N (-100V / -23A / 117mΩ)', manufacturer: 'Infineon', specs: 'Vds=-100V · Id=-23A · TO-220', datasheetUrl: 'https://www.infineon.com/dgdl/infineon-irf9540n-datasheet-en.pdf?fileId=5546d462533600a401535611cf251dc9' },
      { model: 'AOD4185 / IPD50P04P4L 车规 PMOS', manufacturer: 'Infineon / AOS', specs: '-40V · -50A · Rds(on)<10mΩ · 汽车电源防反接' },
    ],
    autoApplications: [
      '汽车电子控制单元（ECU/车机）低损耗 PMOS 电源防反接保护电路（替代传统 0.7V 压降二极管）',
      '车身控制器（BCM）高边大灯/座椅加热/天窗电源智能开关',
    ],
    dmmTestSteps: [
      '短接 G-S 放电后用【二极管挡】测体二极管：红接 D、黑接 S 显示 0.45–0.65V（方向与 NMOS 相反！），红 S 黑 D 显示 OL。',
      '用黑笔短触一下 G 脚（给 G 充电使 Vg < Vs），再测红 S 黑 D 应立刻导通！短接 G-S 后恢复 OL 为好管。',
    ],
    failureModes: [
      { cause: 'Vgs 超过 ±20V 极限（汽车 24V 商用车系统或抛负载未加稳压管钳位）', symptom: '栅氧化层瞬间击穿永久损坏，设计 24V 系统必须在 G-S 间并联 15V 稳压管保护。' },
    ],
  },

  bridge_rectifier: {
    type: 'bridge_rectifier',
    cnName: '全波桥式整流堆',
    enName: 'Full-Wave Bridge Rectifier (KBPC / KBP)',
    categoryLabel: '半导体器件',
    realPhoto: {
      imageUrl: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/b/b1/Brueckengleichrichter_IMGP5380.jpg/500px-Brueckengleichrichter_IMGP5380.jpg',
      pageUrl: 'https://commons.wikimedia.org/wiki/File:Brueckengleichrichter_IMGP5380.jpg',
      license: 'CC BY-SA 2.0 de',
      attribution: 'Smial (Wikimedia Commons)',
      caption: '常见四脚一体化全波整流桥堆实物照片（标有 ~ ~ + − 引脚）',
    },
    pinGuide: [
      { pinId: 'ac1', name: 'AC1 (~)', role: '交流输入端 1', desc: '接交流变压器/交流源一端，两交流端无正负区分。' },
      { pinId: 'ac2', name: 'AC2 (~)', role: '交流输入端 2', desc: '接交流源另一端；切记不可直接把 AC2 与直流负极短接！' },
      { pinId: 'pos', name: '正输出 (+)', role: '脉动直流正极', desc: '正负半周电流均从此脚流出送往滤波电容与负载。' },
      { pinId: 'neg', name: '负输出 (−)', role: '脉动直流负极', desc: '直流回路参考地 GND，输出频率翻倍为 2f！' },
    ],
    internalStructureNote: '将四只匹配硅整流二极管按菱形全桥拓扑封装在同一导热模块内，任意半周总有两只对角二极管串联导通。',
    plainPrinciple: '相比单管半波整流浪费一半负半周能量，全波桥堆把正负半周全都“翻转”成正向脉冲！输出脉动频率翻倍（50Hz 变 100Hz），不仅电源利用率翻倍，后续加电容滤波也轻松得多！注意每次导通串联两只二极管，峰值会损失约 2×0.7V = 1.4V。',
    keyFormula: 'U_peak_out ≈ U_peak_in − 1.4V   ·   f_ripple = 2·f_in',
    demoKind: 'bridge_wave',
    demoTitle: '交互演示：对比半波与全波桥式整流波形及电容滤波效果',
    commonModels: [
      { model: 'MB6S / KBP206 / KBPC3510 (2A–35A)', manufacturer: 'Vishay / Diotec', specs: 'IF=2A–35A · VRRM=600–1000V · VF≈1.1V/管', datasheetUrl: 'https://www.vishay.com/docs/88657/kbpc10.pdf' },
    ],
    autoApplications: [
      '汽车三相交流发电机六管整流桥总成（每相上下一对二极管，输出 6 脉波平滑 14.2V 直流电）',
      '新能源汽车车载充电机（OBC）交流 220V 输入前端整流级与实验室线性直流电源',
    ],
    dmmTestSteps: [
      '断电拨至【二极管挡】，分 4 次测量内部 4 只二极管：',
      '① 黑笔固定接 (+) 脚，红笔分别测 AC1、AC2 → 均应显示 0.5–0.7V，对调均为 OL。',
      '② 红笔固定接 (−) 脚，黑笔分别测 AC1、AC2 → 均应显示 0.5–0.7V，对调均为 OL。任一异常即桥堆损坏！',
    ],
    failureModes: [
      { cause: '输出端大电容短路或散热不良烧毁其中 1 管', symptom: '单管开路导致输出变成半波、纹波暴增；单管击穿则直接造成交流输入端短路烧保险！' },
    ],
  },

  lm358: {
    type: 'lm358',
    cnName: 'LM358 双运算放大器',
    enName: 'LM358 Dual Operational Amplifier',
    categoryLabel: '集成电路',
    realPhoto: {
      imageUrl: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/9/94/LM358N.jpg/500px-LM358N.jpg',
      pageUrl: 'https://commons.wikimedia.org/wiki/File:LM358N.jpg',
      license: 'CC BY-SA 4.0',
      attribution: 'Mister rf (Wikimedia Commons)',
      caption: 'DIP-8 封装 LM358N 通用单/双电源双运放实物照片',
    },
    pinGuide: [
      { pinId: 'in_p', name: 'Pin 3 (IN+)', role: '同相输入端', desc: '高输入阻抗端，输出与该端信号同相变化。' },
      { pinId: 'in_n', name: 'Pin 2 (IN−)', role: '反相输入端', desc: '引入负反馈电阻 Rf 的核心节点，输出与该端信号反相。' },
      { pinId: 'out', name: 'Pin 1 (OUT)', role: '运放输出端', desc: 'LM358 单电源可摆动至近 GND（~0.05V），上限约 VCC − 1.15V。' },
      { pinId: 'vcc', name: 'Pin 8 (VCC)', role: '正电源端', desc: '支持单电源 3–32V 或双电源 ±1.5V ~ ±16V 供电。' },
      { pinId: 'gnd', name: 'Pin 4 (GND/V−)', role: '负电源/地端', desc: '单电源实验接 GND，反相/加减法双极性输出时可接 −12V！' },
    ],
    internalStructureNote: '单颗 DIP-8 集成两路独立的高增益差分输入级 + 中间电压放大级 + 乙类推挽输出级，内部已完成主极点相位补偿，开环直流增益约 100dB（10万倍）。',
    plainPrinciple: '集成运放是模拟电子技术的“万能积木”！开环增益极大，一旦接入负反馈（把输出通过电阻引回 IN−）且输出未顶到电源轨饱和，它就自动遵守两大黄金法则：① 虚短（V+ ≈ V−）；② 虚断（输入电流 I+ ≈ I− ≈ 0）。只需换几个外围电阻就能搭出放大器、跟随器、加法器、减法器、滤波器！注意：开环或饱和时虚短不成立！',
    keyFormula: '同相: Av = 1 + Rf/R1   ·   反相: Av = −Rf/R1   (仅限负反馈线性区)',
    demoKind: 'opamp_gain',
    demoTitle: '交互演示：调节输入电压与 Rf/R1 观察线性放大与电源轨饱和削顶',
    commonModels: [
      { model: 'TI LM358N / LM2904 (车规级 -40~125℃)', manufacturer: 'Texas Instruments', specs: '供电 3–32V · GBW=0.7MHz · 静态电流 0.7mA · DIP-8/SOIC-8', datasheetUrl: 'https://www.ti.com/lit/ds/symlink/lm358.pdf' },
    ],
    autoApplications: [
      '汽车氧传感器/爆震传感器/热膜式空气流量计微弱毫伏信号前置放大与阻抗变换（电压跟随器）',
      '新能源汽车 BMS 分流器毫伏级电流采样差分放大（减法运算电路）与蓄电池电压监测调理',
    ],
    dmmTestSteps: [
      '上电直流电压挡先测 Pin 8 (VCC) 与 Pin 4 (GND) 供电是否正常。',
      '线性负反馈正常工作时，测 Pin 3 (IN+) 与 Pin 2 (IN−) 电位差应 < 5mV（验证“虚短”成立！）。',
      '若 |V+ − V−| 很大且输出死锁在 ~0.05V 或 VCC−1.2V，说明芯片损坏、开环或反馈断路进入饱和区。',
    ],
    failureModes: [
      { cause: '电源 VCC/GND 反接或输入端遭受高于电源轨的汽车抛负载浪涌', symptom: '芯片瞬间发烫冒烟，输出锁死在电源轨或对地短路。' },
      { cause: '误将反馈电阻接到 IN+（正反馈）或单电源放大负信号', symptom: '输出立即锁死饱和（不再满足虚短），无法线性放大。' },
    ],
  },

  ne555: {
    type: 'ne555',
    cnName: 'NE555 精密定时振荡集成电路',
    enName: 'NE555 Precision Timer IC',
    categoryLabel: '集成电路',
    realPhoto: {
      imageUrl: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/2/21/Signetics_NE555N.JPG/500px-Signetics_NE555N.JPG',
      pageUrl: 'https://commons.wikimedia.org/wiki/File:Signetics_NE555N.JPG',
      license: 'CC BY-SA 3.0',
      attribution: 'Stefan506 (Wikimedia Commons)',
      caption: '经典 Signetics 原厂 DIP-8 封装 NE555N 定时芯片实物照片',
    },
    pinGuide: [
      { pinId: 'gnd', name: 'Pin 1 (GND)', role: '接地端', desc: '参考地 0V。' },
      { pinId: 'trig', name: 'Pin 2 (TRIG)', role: '低电平触发端', desc: '电位跌破 1/3 VCC 时置位输出高电平！' },
      { pinId: 'out', name: 'Pin 3 (OUT)', role: '定时方波输出', desc: '可拉/灌 200mA 大电流，直接驱动 LED 或功率管。' },
      { pinId: 'reset', name: 'Pin 4 (RESET)', role: '低有效复位端', desc: '正常振荡接 VCC；拉低接地立即强制复位 OUT=0。' },
      { pinId: 'ctrl', name: 'Pin 5 (CTRL)', role: '控制电压端', desc: '内部 2/3 VCC 分压抽头，悬空或经 10nF 电容接地抗干扰。' },
      { pinId: 'thres', name: 'Pin 6 (THRS)', role: '高电平阈值端', desc: '电位升破 2/3 VCC 时复位输出低电平并开启放电管！' },
      { pinId: 'disch', name: 'Pin 7 (DISCH)', role: '集电极开路放电端', desc: 'OUT 为低时导通接地，为外接定时电容提供放电通道。' },
      { pinId: 'vcc', name: 'Pin 8 (VCC)', role: '电源正端', desc: '支持 4.5V–16V 宽压供电（可直接用 12V 汽车电源）。' },
    ],
    internalStructureNote: '因内部串联三只精确的 5kΩ 电阻分出 1/3 VCC 与 2/3 VCC 两个基准电位而得名“555”，配上下两只比较器、RS 触发器、功率输出级与 Pin 7 放电三极管。',
    plainPrinciple: '外接 R1、R2 与电容 C 后，电容就像钟摆一样被牢牢夹在 1/3 VCC 与 2/3 VCC 之间反复充电→触顶翻转放电→触底翻转再充电！不需要写一行单片机代码，就能稳定输出精准方波、PWM 或延时脉冲！',
    keyFormula: 'f ≈ 1.44 / [(R1 + 2·R2)·C]   ·   D = (R1 + R2) / (R1 + 2·R2)',
    demoKind: 'ne555_astable',
    demoTitle: '交互演示：修改 R1/R2/C 实时观察电容 1/3↔2/3 Vcc 锯齿波与方波频率',
    commonModels: [
      { model: 'TI NE555P / TLC555 (CMOS低功耗)', manufacturer: 'Texas Instruments', specs: 'VCC=4.5–16V · Iout=200mA · 最高 500kHz · DIP-8', datasheetUrl: 'https://www.ti.com/lit/ds/symlink/ne555.pdf' },
    ],
    autoApplications: [
      '汽车转向灯/双闪应急电子闪光器、雨刮间歇刮水定时控制器',
      '汽修教学实验台车速/曲轴方波脉冲模拟信号发生器与 PWM 调光电路',
    ],
    dmmTestSteps: [
      '上电测 Pin 8 (VCC) 与 Pin 4 (RESET) 均为正电源电压；测 Pin 5 (CTRL) 应精确等于 2/3 VCC（如 9V 供电时为 6.0V）。',
      '用示波器或电压表测 Pin 6/2 电容电压应在 1/3~2/3 VCC 间波动；若卡死不动，重点排查 Pin 4 是否悬空接地或定时电容漏电。',
    ],
    failureModes: [
      { cause: 'Pin 7 放电端不慎直连电源正极未串 R1', symptom: 'OUT 翻低瞬间内部放电管直接将电源对地短路，立刻烧毁芯片！' },
      { cause: '外接电解电容老化漏电导致永远充不到 2/3 VCC', symptom: '输出卡死在高电平不再闪烁振荡。' },
    ],
  },

  comparator: {
    type: 'comparator',
    cnName: '电压比较器 (LM393)',
    enName: 'Voltage Comparator IC (LM393)',
    categoryLabel: '集成电路',
    realPhoto: {
      imageUrl: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/3/3f/DOV-1X_-_National_Semiconductor_LM393N_on_printed_circuit_board-9800.jpg/500px-DOV-1X_-_National_Semiconductor_LM393N_on_printed_circuit_board-9800.jpg',
      pageUrl: 'https://commons.wikimedia.org/wiki/File:DOV-1X_-_National_Semiconductor_LM393N_on_printed_circuit_board-9800.jpg',
      license: 'CC BY-SA 4.0',
      attribution: 'Raimond Spekking (Wikimedia Commons)',
      caption: 'PCB 上的经典 National Semiconductor LM393N 双电压比较器实物照片',
    },
    pinGuide: [
      { pinId: 'in_p', name: 'IN+ (同相输入)', role: '被比较信号或基准端', desc: '当 V(IN+) > V(IN−) 时输出立即翻转至高电平！' },
      { pinId: 'in_n', name: 'IN− (反相输入)', role: '阈值基准或信号端', desc: '当 V(IN+) < V(IN−) 时输出立即翻转至低电平！' },
      { pinId: 'out', name: 'OUT (开集电极输出)', role: 'NPN 灌电流输出', desc: 'TI LM393 实片为开集电极（Open-Collector）输出级，输出高电平必须外接上拉电阻 Rpu 至正电源；低电平时内部 NPN 饱和灌流（典型 16mA）。' },
      { pinId: 'vcc', name: 'VCC', role: '电源正极', desc: '单电源 2–36V 宽压工作。' },
      { pinId: 'gnd', name: 'GND', role: '电源地', desc: '参考地 0V。' },
    ],
    internalStructureNote: '去掉了运放内部的频率相位补偿电容，专门追求极高翻转压摆率（纳秒至微秒级），工作在开环或正反馈滞回非线性区，绝不用于线性放大。',
    plainPrinciple: '电路里的“模拟裁判员”：实时对比 IN+ 和 IN− 的电压大小，谁大就往哪边满幅输出（模拟量瞬间变 0/1 数字开关量）。为了防止传感器信号在阈值附近抖动导致报警灯狂闪，工程上必加微小正反馈构成“滞回比较器（施密特触发器）”！',
    keyFormula: 'V+ > V− → OUT = 高电平   ·   V+ < V− → OUT = 低电平  (无虚短!)',
    demoKind: 'comp_thresh',
    demoTitle: '交互演示：拖动传感器电压跨越单限/滞回阈值观察抗抖动翻转',
    commonModels: [
      { model: 'TI LM393P / LM2903 (车规双比较器)', manufacturer: 'Texas Instruments', specs: 'VCC=2–36V · 响应时间 1.3μs · 开集电极 OC 输出（需上拉电阻，典型灌流 16mA）', datasheetUrl: 'https://www.ti.com/lit/ds/symlink/lm393.pdf' },
    ],
    autoApplications: [
      '发动机磁电式曲轴位置传感器（CKP）正弦波→方波整形电路（过零滞回比较器）',
      '冷却液超温硬线保护、蓄电池欠压/过压监控、动力电池过流硬件快断保护',
    ],
    dmmTestSteps: [
      '上电分别测 IN+、IN−、OUT 三脚对地电压。',
      '验证逻辑：IN+ 比 IN− 高 0.1V 以上时 OUT 必为高电平，反之必为低电平；若实物 LM393 输出恒为 0V，检查是否漏接输出上拉电阻！',
    ],
    failureModes: [
      { cause: '实物应用遗漏开集电极（OC）输出上拉电阻，或直接对地接重负载产生分压拉低', symptom: '漏接上拉时输出恒为 0V；接对地重负载时高电平被 Rpu 与负载分压大幅拉低。' },
      { cause: '未加迟滞反馈在临界点叠加干扰噪声', symptom: '输出高频抖动，导致后端继电器发出“哒哒哒”蜂鸣颤动。' },
    ],
  },

  logic_gate: {
    type: 'logic_gate',
    cnName: 'CMOS 数字逻辑门 (74HC系列)',
    enName: 'CMOS Digital Logic Gate IC (74HC00 / 08 / 32 / 86)',
    categoryLabel: '集成电路',
    realPhoto: {
      imageUrl: 'https://upload.wikimedia.org/wikipedia/commons/c/c6/TexasInstruments_7400_chip%2C_view_and_element_placement.jpg',
      pageUrl: 'https://commons.wikimedia.org/wiki/File:TexasInstruments_7400_chip,_view_and_element_placement.jpg',
      license: 'CC BY-SA 3.0',
      attribution: 'Audrius Meskauskas (Wikimedia Commons)',
      caption: 'TI 经典 7400 系列数字逻辑门 DIP-14 集成芯片实物照片',
    },
    pinGuide: [
      { pinId: 'a', name: '输入 A', role: '逻辑输入端 1', desc: '高于 0.5·VCC 判为逻辑“1”，低于 0.5·VCC 判为逻辑“0”。' },
      { pinId: 'b', name: '输入 B', role: '逻辑输入端 2', desc: '与门/或门/与非/或非/异或第二输入（非门 NOT 时仅看 A 端）。' },
      { pinId: 'y', name: '输出 Y', role: '逻辑运算输出', desc: '严格按真值表输出高电平（≈VCC）或低电平（≈0V）。' },
      { pinId: 'vcc', name: 'VCC', role: '正电源', desc: '标准 5V（74HC 支持 2–6V，CD4000 支持 3–15V）。' },
      { pinId: 'gnd', name: 'GND', role: '参考地', desc: '0V 逻辑低电平参考。' },
    ],
    internalStructureNote: '由成对互补的 PMOS 上拉管与 NMOS 下拉管构成 CMOS 逻辑单元，稳态时总有一侧完全关断，静态功耗仅微瓦级，抗干扰容限宽。',
    plainPrinciple: '数字世界的底层决策神经元！只认识“1（高电平）”和“0（低电平）”：AND 全 1 出 1（安全互锁：踩刹车且挂 P 档才允许启动！）、OR 有 1 出 1（任一车门未关即亮警示灯！）、NOT 取反、XOR 相异出 1（奇偶校验）。',
    keyFormula: 'AND: Y=A·B  |  OR: Y=A+B  |  NAND: (A·B)′  |  XOR: A⊕B  |  NOT: A′',
    demoKind: 'logic_truth',
    demoTitle: '交互演示：拨动 A/B 开关实时验证 6 种门电路真值表',
    commonModels: [
      { model: 'TI SN74HC00 (NAND) / 74HC08 (AND) / 74HC32 (OR) / 74HC86 (XOR)', manufacturer: 'Texas Instruments', specs: 'VCC=2–6V · 传输延迟 ~8ns · DIP-14 / SOIC-14', datasheetUrl: 'https://www.ti.com/lit/ds/symlink/sn74hc00.pdf' },
    ],
    autoApplications: [
      '汽车一键启动硬件安全互锁逻辑（P/N 档位 + 制动踏板 + 合法钥匙信号与门判决）',
      '电动车高压互锁（HVIL）硬件急停、安全气囊冗余点火门控及车门未关或门报警',
    ],
    dmmTestSteps: [
      '上电先确认 VCC=5.0V、GND=0.0V。',
      '用直流电压挡逐一改变输入 A/B 高低电平（接 5V 或 0V），核对输出 Y 是否与对应逻辑真值表 100% 一致。',
      '切记：CMOS 未使用的输入引脚绝对不能悬空，必须上拉或下拉！',
    ],
    failureModes: [
      { cause: 'CMOS 输入端悬空受电磁感应漂浮在 ½VCC 阈值区', symptom: '上下 PMOS/NMOS 同时半导通，芯片异常发热且输出高频乱跳。' },
      { cause: '输入端误接 12V 汽车电源（超过 5V 芯片耐压）', symptom: '内部 ESD 钳位二极管过流烧毁，引脚对地短路。' },
    ],
  },

  regulator: {
    type: 'regulator',
    cnName: '三端线性稳压芯片 (LM7805)',
    enName: '3-Terminal Linear Voltage Regulator (LM7805)',
    categoryLabel: '集成电路',
    realPhoto: {
      imageUrl: 'https://upload.wikimedia.org/wikipedia/commons/1/17/Voltage_Regulator.png',
      pageUrl: 'https://commons.wikimedia.org/wiki/File:Voltage_Regulator.png',
      license: 'CC BY-SA 3.0',
      attribution: 'Christoph D (Wikimedia Commons)',
      caption: 'TO-220 封装三端 78xx 系列线性稳压芯片实物照片',
    },
    pinGuide: [
      { pinId: 'in', name: 'Pin 1 (IN)', role: '非稳压直流输入', desc: '需比输出高出压差（7805 要求 Vin ≥ 7V，如 12V 车载蓄电池）。' },
      { pinId: 'gnd', name: 'Pin 2 (GND)', role: '公共地端', desc: '同时连接 TO-220 背面金属散热片，接参考地 0V。' },
      { pinId: 'out', name: 'Pin 3 (OUT)', role: '精密 5.0V 稳压输出', desc: '无论蓄电池在 9–15V 怎么波动，始终输出干净低纹波的 5.00V！' },
    ],
    internalStructureNote: '内部集成带隙精密基准源、误差放大器、大功率串联调整管以及过流限流与 150℃ 过热关断保护电路。',
    plainPrinciple: '像一个自动感应水压的精密减压阀：蓄电池电压从 9V（起动跌落）变到 14.5V（充电）时，内部串联调整管实时自动改变自身压降，把多余电压变成热量消耗掉，死死稳住后端 5.00V 给传感器和单片机供电！',
    keyFormula: 'Vout = 5.0V (需 Vin ≥ 6.8V)   ·   P_heat = (Vin − Vout) · I_load',
    demoKind: 'reg_7805',
    demoTitle: '交互演示：改变输入电压与负载电流观察稳压压差与散热功耗',
    commonModels: [
      { model: 'TI LM7805 / LM340-5.0 & Infineon TLE4275 (车规 LDO)', manufacturer: 'Texas Instruments / Infineon', specs: 'Vout=5.0V±2% · Imax=1.5A · Dropout≈1.8V (LDO<0.5V)', datasheetUrl: 'https://www.ti.com/lit/ds/symlink/lm340.pdf' },
    ],
    autoApplications: [
      '发动机 ECU 内部 12V→5V 传感器基准电源（给节气门 TPS、进气压力 MAP、水温 ECT、霍尔传感器提供精准 5.00V）',
      '车规低压差 LDO（如 TLE4275）在冷车起动电瓶跌至 6V 时依然保证 ECU 不断电复位',
    ],
    dmmTestSteps: [
      '上电直流电压挡：黑笔搭铁，红笔测 IN 脚应约 12V，测 OUT 脚应精准在 4.90–5.10V 之间。',
      '若 IN 有 12V 而 OUT=0V 且芯片滚烫，先断电测 OUT 对地电阻排查是不是外部传感器 5V 线束搭铁短路触发了过热保护！',
    ],
    failureModes: [
      { cause: '大压差大电流（如 14V→5V @ 1A = 9W！）未装散热片', symptom: '芯片温度飙升触发热关断，输出电压间歇性跌落重启。' },
      { cause: '输出端外部传感器线束误碰 +12V 电源倒灌', symptom: '稳压芯片内部调整管反向击穿，烧毁整个 ECU 5V 传感器网络。' },
    ],
  },

  mcu: {
    type: 'mcu',
    cnName: '车规微控制器模块 (MCU / ECU 核心)',
    enName: 'Automotive Microcontroller Unit (MCU)',
    categoryLabel: '集成电路',
    realPhoto: {
      imageUrl: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/6/64/Intel_8742_153056995.jpg/500px-Intel_8742_153056995.jpg',
      pageUrl: 'https://commons.wikimedia.org/wiki/File:Intel_8742_153056995.jpg',
      license: 'CC BY-SA 2.0',
      attribution: 'Ioan Sameli (Wikimedia Commons)',
      caption: '经典单片微控制器芯片实物照片（现代车规采用 QFP/BGA 多核 MCU）',
    },
    pinGuide: [
      { pinId: 'vcc', name: '5V 电源输出', role: '稳压供电轨', desc: '为外围传感器和逻辑电路提供 5V 逻辑电源。' },
      { pinId: 'gnd', name: 'GND', role: '数字参考地', desc: '必须与功率驱动端（MOSFET 源极）共地。' },
      { pinId: 'pwm', name: 'PWM 输出', role: '脉宽调制信号', desc: '按设定频率与占空比（5%–95%）输出 0/5V 方波驱动功率管。' },
      { pinId: 'adc', name: 'ADC 采样', role: '模拟电压采集', desc: '将 0–5V 连续传感器电压量化为数字量供控制算法读取。' },
    ],
    internalStructureNote: '单颗芯片集成 CPU 运算核、Flash 程序存储器、RAM 数据内存、12位 ADC 模数转换器、硬件 PWM 定时器以及 CAN/LIN 车载通信控制器。',
    plainPrinciple: '汽车电子控制单元（ECU）的“大脑”！通过 ADC 引脚实时读取水温、油门、氧传感器等电压，查表运算后通过 PWM 引脚精准控制喷油脉宽、电子节气门开度与散热风扇转速。切记：MCU 引脚只能输出毫安级信号，驱动电机/喷油器必须经过三极管/MOSFET 功率级！',
    keyFormula: 'U_avg = D · V_supply   ·   ADC_code = round(Vin / 5.0 × 4095)',
    demoKind: 'mcu_pwm',
    demoTitle: '交互演示：调节 PWM 占空比与频率观察等效平均电压与波形',
    commonModels: [
      { model: 'Infineon Aurix TC275 / NXP S32K144 / STM32F103', manufacturer: 'Infineon / NXP / ST', specs: '32位 ARM/TriCore · 12位 ADC · 硬件 CAN-FD · AEC-Q100 -40~125℃', datasheetUrl: 'https://www.nxp.com/docs/en/data-sheet/S32K-DS.pdf' },
    ],
    autoApplications: [
      '发动机控制单元（ECM）、防抱死/稳定控制（ABS/ESC）、电动助力转向（EPS）、整车控制器（VCU）与电池管理系统（BMS）核心大脑',
    ],
    dmmTestSteps: [
      '先查供电（5V/3.3V）与搭铁，再用示波器测晶振起振、复位脚电平及 PWM 输出波形。',
      '使用 OBD-II 诊断仪读取通信应答：若全车无法与该模块通信（U 码），重点查供电、搭铁与 CAN 线。',
    ],
    failureModes: [
      { cause: '外围功率驱动管击穿把 12V 高压倒灌入 5V MCU 引脚', symptom: 'MCU 端口永久击穿拉低 5V 供电，整个 ECU 无法诊断通信。' },
      { cause: '进水腐蚀 PCB 引脚或 Flash 数据损坏', symptom: '模块死机、故障灯全亮或间歇性通信丢失。' },
    ],
  },

  can_transceiver: {
    type: 'can_transceiver',
    cnName: '高速 CAN 总线收发器 (TJA1050)',
    enName: 'High-Speed CAN Transceiver (ISO 11898)',
    categoryLabel: '集成电路',
    realPhoto: null,
    photoPendingReason: '待补充：暂未收录明确自由许可的 TJA1050/MCP2551 芯片微距实拍图（严禁以 AI 生成图替代），请旋转右侧 3D DIP-8 封装模型并参考 NXP 官方手册。',
    pinGuide: [
      { pinId: 'txd', name: 'TXD', role: '发送逻辑输入', desc: '接 MCU CAN 控制器：TXD=0（低电平）驱动总线进入显性态！' },
      { pinId: 'rxd', name: 'RXD', role: '接收逻辑输出', desc: '实时把差分总线电平翻译回 0/5V 逻辑电平送给 MCU。' },
      { pinId: 'canh', name: 'CANH', role: '高速差分正线', desc: '隐性 2.5V，显性拉高至 3.5V（与 CANL 呈对称镜像）。' },
      { pinId: 'canl', name: 'CANL', role: '高速差分负线', desc: '隐性 2.5V，显性拉低至 1.5V，显性差压 ΔV = 2.0V！' },
      { pinId: 'vcc', name: 'VCC (5V)', role: '芯片供电', desc: '标准 5.0V 稳压供电。' },
      { pinId: 'gnd', name: 'GND', role: '参考地', desc: '逻辑与收发参考地。' },
    ],
    internalStructureNote: '集成高速差分推挽驱动级（将单端 TXD 转为镜像 CANH/CANL 差分电压）、抗共模干扰差分比较接收器（还原 RXD）以及总线短路热保护电路。',
    plainPrinciple: '汽车 ECU 之间的“抗干扰翻译官”！发动机舱电磁干扰极强，单根信号线极易出错；TJA1050 把数据变成一对镜像反向的差分双绞线（CANH 升 1V、CANL 降 1V），外界干扰同时作用在两根线上相减抵消，实现 500kbps 高速可靠联网！',
    keyFormula: '隐性(1): H=2.5V, L=2.5V (ΔV=0V)  |  显性(0): H=3.5V, L=1.5V (ΔV=2.0V)',
    demoKind: 'can_diff',
    demoTitle: '交互演示：切换 TXD 逻辑 0/1 观察 CANH/CANL 镜像差分电平与差压',
    commonModels: [
      { model: 'NXP TJA1050 / TJA1042 / Microchip MCP2551', manufacturer: 'NXP Semiconductors', specs: '最高 1Mbps (TJA1042 支持 CAN-FD 5Mbps) · ISO 11898-2 · SOIC-8', datasheetUrl: 'https://www.nxp.com/docs/en/product-specification/TJA1050.pdf' },
    ],
    autoApplications: [
      '整车动力高速 CAN（ECM + TCM + ABS/ESC + EPS + 网关）与 OBD-II 诊断口 6/14 脚物理层通信',
    ],
    dmmTestSteps: [
      '断电测 OBD-II 6 脚（CANH）与 14 脚（CANL）间电阻：双 120Ω 终端并联必为 60Ω（120Ω 说明少一端终端，0Ω 说明互短）。',
      '通电测直流平均电压：正常活跃总线 CANH ≈ 2.6–2.8V、CANL ≈ 2.2–2.4V，两者之和恒约 5.0V！',
    ],
    failureModes: [
      { cause: 'CAN 线束磨破对地或对 12V 短路，或雷击/维修误碰强电', symptom: '收发器总线侧损坏拉瘫整条 CAN 网络，全车报 U0073 总线关闭！' },
    ],
  },

  dc_source: {
    type: 'dc_source',
    cnName: '直流稳压电压源',
    enName: 'DC Constant Voltage Source',
    categoryLabel: '电源模块',
    realPhoto: {
      imageUrl: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/e/ee/Netzgeraet.jpg/500px-Netzgeraet.jpg',
      pageUrl: 'https://commons.wikimedia.org/wiki/File:Netzgeraet.jpg',
      license: 'CC BY-SA 3.0',
      attribution: 'Cqdx (Wikimedia Commons)',
      caption: '实验室直流稳压供电电源实物照片',
    },
    pinGuide: [
      { pinId: 'pos', name: '正极 (+)', role: '高电位输出', desc: '红色端子，提供设定恒定直流电动势（含极小等效内阻 0.06Ω）。' },
      { pinId: 'neg', name: '负极 (−)', role: '回流参考端', desc: '黑色端子，通常连接电路公共地 GND（串联双电源可构成 ±12V）。' },
    ],
    internalStructureNote: '由工频/高频隔离变压器、全波整流滤波电路与负反馈线性/开关稳压级构成，对外可戴维南等效为理想恒压源串联极小内阻。',
    plainPrinciple: '电路的能量心脏：持续维持正负极间恒定的电位差（水压差），驱使电荷沿闭合回路流动。切记绝对禁止将正负极直接导线短接，也禁止把两台电压不等的直流源直接并联！',
    keyFormula: 'U_term = E − I · R_int   (交流小信号分析时理想直流电压源视作交流短路!)',
    demoKind: 'source_vi',
    demoTitle: '交互演示：改变负载电阻观察端电压随内阻压降与输出功率变化',
    commonModels: [
      { model: 'Rigol DP832 / 12V/5V 固定基准直流源', manufacturer: 'RIGOL / Keysight', specs: '低纹波 <1mVrms · 过流/短路保护 · 电压精度 ±0.05%' },
    ],
    autoApplications: [
      '实训室为汽车 ECU、仪表盘、车灯及传感器实验板提供干净可控的 5V/12V/24V 模拟供电',
    ],
    dmmTestSteps: [
      '直流电压挡直接测红(+)/黑(−)端开路电压是否与设定值相符。',
      '带额定负载再测端电压，压降极小（<0.1V）说明带载能力良好。',
    ],
    failureModes: [
      { cause: '输出端直接短路或反接并联电池', symptom: '输出电流剧增触发过流保护，无保护电源将烧毁内部调整管或熔断器。' },
    ],
  },

  ac_source: {
    type: 'ac_source',
    cnName: '正弦交流电源',
    enName: 'AC Sinusoidal Voltage Source',
    categoryLabel: '电源模块',
    realPhoto: {
      imageUrl: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/2/2b/Toroidal_transformer.jpg/500px-Toroidal_transformer.jpg',
      pageUrl: 'https://commons.wikimedia.org/wiki/File:Toroidal_transformer.jpg',
      license: 'CC BY-SA 3.0',
      attribution: 'Olle Norell (Wikimedia Commons)',
      caption: '常见环形降压交流变压器实物照片（提供安全隔离低电压正弦交流源）',
    },
    pinGuide: [
      { pinId: 'pos', name: 'L (~) 端', role: '交变相线端', desc: '输出按正弦规律周期性正负交替变化的交变电压 u(t)=Um·sin(2πft)。' },
      { pinId: 'neg', name: 'N (~) 端', role: '交流回流端', desc: '与 L 端构成交流激励回路（桥式整流时 N 端勿与直流地直连！）。' },
    ],
    internalStructureNote: '基于法拉第电磁感应定律的隔离变压器绕组（或交流逆变源），原边交变磁通在副边感应出安全低压隔离正弦交流电。',
    plainPrinciple: '大小和方向随时间按正弦波周而复始交替变化的电源！注意区分三个关键值：峰值 Um、峰峰值 Upp = 2·Um、有效值 Urms = Um / √2 ≈ 0.707·Um（万用表 AC V 挡显示的是有效值！）。',
    keyFormula: 'u(t) = Um·sin(2πft)   ·   Urms = Um / √2   ·   Upp = 2·Um',
    demoKind: 'bridge_wave',
    demoTitle: '交互演示：观察正弦波峰值 Um、峰峰值 Upp 与有效值 Urms 对应关系',
    commonModels: [
      { model: 'AC 12V/9V 隔离环形实验变压器', manufacturer: 'Block / Talema', specs: '安全隔离低压 6–24VAC · 50/60Hz · 用于整流与滤波实验' },
    ],
    autoApplications: [
      '汽车三相交流发电机定子绕组原始感应电动势（经六管桥式整流前）',
      '磁电式曲轴/轮速传感器随转速输出的变幅变频正弦交流感应信号',
    ],
    dmmTestSteps: [
      '万用表拨至【AC V 交流电压挡】测 L–N 两端，读数为有效值 Urms（若用 DC V 挡测纯交流电会显示 0.00V！）。',
    ],
    failureModes: [
      { cause: '次级短路过载导致漆包线过热烧毁或桥堆单管击穿反串', symptom: '变压器严重发烫冒烟，交流输出电压跌落或熔断初级保险丝。' },
    ],
  },

  battery: {
    type: 'battery',
    cnName: '12V 车载铅酸蓄电池',
    enName: '12V Automotive Lead-Acid Battery (AGM/SLI)',
    categoryLabel: '电源模块',
    realPhoto: {
      imageUrl: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/e/ee/Photo-CarBattery.jpg/500px-Photo-CarBattery.jpg',
      pageUrl: 'https://commons.wikimedia.org/wiki/File:Photo-CarBattery.jpg',
      license: 'Public domain',
      attribution: 'Wikimedia Commons (Public Domain)',
      caption: '标准 12V 汽车起动用铅酸蓄电池实物照片',
    },
    pinGuide: [
      { pinId: 'pos', name: '正极柱 (+)', role: '红色粗极柱', desc: '满电静态开路约 12.6V，直径略粗于负极柱以防误接。' },
      { pinId: 'neg', name: '负极柱 (−)', role: '车身搭铁端', desc: '通过粗铜编织搭铁线可靠连接发动机缸体与车身钢架（0V 参考）。' },
    ],
    internalStructureNote: '阻燃聚丙烯壳体内串联 6 格独立单体（每格 2.1V），由二氧化铅（PbO₂）正极板、海绵状纯铅（Pb）负极板、隔板与稀硫酸电解液组成。',
    plainPrinciple: '汽车的“超级起动能量库 + 大电容稳压器”：起动瞬间靠极低内阻（~9mΩ）一口气输出 150–400A 巨流带动起动机；着车后由发电机以 14.2V 反向充电补能，并吸收全车电压尖峰。',
    keyFormula: '满电开路 12.6V (6×2.1V)  ·  着车充电 13.8–14.5V  ·  起动瞬时 ≥9.6V',
    demoKind: 'source_vi',
    demoTitle: '交互演示：模拟起动大电流冲击下蓄电池内阻引起的端电压跌落',
    commonModels: [
      { model: 'VARTA Blue/Silver Dynamic AGM 12V 60Ah–80Ah', manufacturer: 'VARTA / Camel', specs: '12V · CCA 540–800A · 内阻 5–12mΩ · 支持启停' },
    ],
    autoApplications: [
      '全车 12V 主电源：起动机大电流起动、熄火后驻车防盗/ECU 休眠供电及发电机稳压缓冲',
    ],
    dmmTestSteps: [
      '熄火静置测静态开路电压：≥12.5V 良好，12.2V 亏电需补充，<11.8V 严重亏电或单体短路。',
      '起动瞬间监视最低电压：跌破 9.6V 说明电池老化内阻飙升，需用 CCA 电池检测仪实测更换。',
      '怠速 2000rpm 测充电电压：正常 13.8–14.5V（<13.2V 发电机不发电，>15.0V 调节器过充！）。',
    ],
    failureModes: [
      { cause: '长期亏电停放导致极板硫酸盐化或频繁深度放电', symptom: '内阻剧增，空载量着 12.4V 一打马达瞬间掉到 7V，起动机仅“哒哒”响打不着车。' },
      { cause: '极柱硫化生绿锈或搭铁线松动', symptom: '大电流起动时在极柱处产生数伏接触压降，全车断电黑屏。' },
    ],
  },

  bench_psu: {
    type: 'bench_psu',
    cnName: '可调直流稳压电源 (CV/CC)',
    enName: 'Adjustable Bench DC Power Supply (CV/CC)',
    categoryLabel: '电源模块',
    realPhoto: {
      imageUrl: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/9/90/Bench_power_supply.jpg/500px-Bench_power_supply.jpg',
      pageUrl: 'https://commons.wikimedia.org/wiki/File:Bench_power_supply.jpg',
      license: 'CC0',
      attribution: 'Derrick Parker (Wikimedia Commons)',
      caption: '实验台双显可调恒压/恒流直流稳压电源实物照片',
    },
    pinGuide: [
      { pinId: 'pos', name: 'V+ 输出', role: '可调正电源 (0–24V)', desc: '正常为 CV 恒压模式；电流触及限流值自动切换 CC 恒流降压保护！' },
      { pinId: 'neg', name: 'GND 输出', role: '电源参考负极', desc: '接实验电路参考地。' },
    ],
    internalStructureNote: '电压外环 + 电流内环双闭环负反馈精密调节电路，实时采样输出电流，超限瞬间平滑转入恒流输出避免烧毁昂贵被测 ECU。',
    plainPrinciple: '电子工程师最安心的“防烧板神器”！调试新搭好的电路或维修汽车电脑板时，先设定合理电压（如 12V）和较小限流值（如 0.3A）：一旦板子存在短路，电源自动跳入 CC 恒流模式把电压压低，既暴露故障又保住元器件不冒烟！',
    keyFormula: 'I < I_limit → CV恒压(U=U_set)  |  I ≥ I_limit → CC恒流(U=I_limit·R)',
    demoKind: 'source_vi',
    demoTitle: '交互演示：体验恒压 CV 自动转恒流 CC 限流保护机制',
    commonModels: [
      { model: 'UNI-T UTP1306S / Korad KA3005D (30V / 5A)', manufacturer: 'UNI-T / Korad', specs: '0–30V · 0–5A · 自动 CV/CC 切换 · 四位数显' },
    ],
    autoApplications: [
      '汽车电子实训室模拟蓄电池欠压（9V）、正常（12.6V）、发电（14.4V）及过压（16V）工况测试',
      '离车维修 ECU/仪表/车灯总成时限流安全上电排查短路故障',
    ],
    dmmTestSteps: [
      '空载开启输出，直流电压挡核对输出端电压与面板数显误差应 < 0.05V。',
      '验证 CC 保护：先将限流旋钮调至 0.2A，短接红黑鳄鱼夹，CC 指示灯亮且电流稳在 0.20A 说明保护完好。',
    ],
    failureModes: [
      { cause: '误将大功率电瓶直接反灌入未带防倒灌二极管的旧款稳压电源', symptom: '烧毁电源输出端调整管，导致输出失控直通最高电压（如 32V）。' },
    ],
  },

  sig_gen: {
    type: 'sig_gen',
    cnName: '函数信号发生器 (DDS)',
    enName: 'Function / PWM Signal Generator',
    categoryLabel: '电源模块',
    realPhoto: {
      imageUrl: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/e/ec/DDS_function_generator.jpg/500px-DDS_function_generator.jpg',
      pageUrl: 'https://commons.wikimedia.org/wiki/File:DDS_function_generator.jpg',
      license: 'CC BY-SA 2.5',
      attribution: 'Nuno Nogueira (Wikimedia Commons)',
      caption: '实验室数字直接合成（DDS）函数信号发生器实物照片',
    },
    pinGuide: [
      { pinId: 'out', name: 'SIGNAL OUT', role: '波形激励输出端', desc: '可输出精确频率、幅值、偏置的正弦波、方波、三角波与可调占空比 PWM 波。' },
      { pinId: 'gnd', name: 'GND', role: '屏蔽参考地', desc: 'BNC 同轴线外屏蔽层，必须与被测电路共地。' },
    ],
    internalStructureNote: '内部由高稳定晶振、DDS 相位累加器、波形查找表 ROM、高速 DAC 数模转换器与可编程增益衰减及 50Ω 匹配输出级组成。',
    plainPrinciple: '模拟各种传感器和激励信号的“标准发声器”！可以发出干净正弦波测放大器增益与滤波器频响，发出方波测 RC 充放电时间常数，或发出可调占空比 PWM 模拟 ECU 驱动脉冲。',
    keyFormula: 'T = 1 / f   ·   PWM 占空比 D = t_high / T × 100%',
    demoKind: 'mcu_pwm',
    demoTitle: '交互演示：切换正弦/方波/三角/PWM 波形并调节频率与占空比',
    commonModels: [
      { model: 'RIGOL DG1022Z / SIGLENT SDG1032X (双通道 DDS)', manufacturer: 'RIGOL / SIGLENT', specs: '1μHz–30MHz · 正弦/方波/三角/PWM · 50Ω 输出阻抗' },
    ],
    autoApplications: [
      '台架测试发动机 ECU 时模拟曲轴（CKP）、凸轮轴（CMP）霍尔方波或磁电正弦波信号',
      '标定模拟放大电路增益、RC 滤波器 −3dB 截止频率与施密特比较器回差窗口',
    ],
    dmmTestSteps: [
      '连接示波器直接观测输出波形（验证频率、Vpp、直流偏置与占空比）；注意普通信号源带载能力弱（50Ω 内阻），切勿直接驱动电机等重负载！',
    ],
    failureModes: [
      { cause: '输出端误接 12V/24V 直流强电倒灌', symptom: '烧毁内部 50Ω 输出缓冲放大芯片，导致无波形输出或幅值严重衰减。' },
    ],
  },

  ground: {
    type: 'ground',
    cnName: '参考地 / 车身搭铁 (GND)',
    enName: 'Reference Ground / Automotive Chassis Earth',
    categoryLabel: '电源模块',
    realPhoto: null,
    photoPendingReason: '待补充：暂未收录明确自由许可的汽车车身镀铜搭铁螺栓特写实拍图（不采用无关建筑接地棒或 AI 生成图），请结合右侧 3D 搭铁端子与实车单线制结构图理解。',
    pinGuide: [
      { pinId: 'gnd', name: 'GND (0.00V)', role: '全电路零电位基准点', desc: '所有节点电压、万用表搭铁参考与示波器探头夹子的共同 0.00V 基准。' },
    ],
    internalStructureNote: '汽车电气采用“负极搭铁单线制”：钢制车身骨架与发动机金属缸体充当整车公共负极回流母线，各系统线束通过压接铜鼻螺栓紧固在多处车身搭铁点上。',
    plainPrinciple: '电压永远是“相对高度”，没有海拔零点就谈不上山有多高！参考地 GND 就是电路里的“海平面 0.00V”。汽车维修里有一句铁律：“十个疑难怪病，七个查搭铁”——搭铁点生锈氧化后，大电流回流会产生数伏虚高电位，让整个模块逻辑错乱！',
    keyFormula: 'V_GND ≡ 0.00V   ·   搭铁不良压降 ΔU_gnd = I_return · R_rust',
    demoKind: 'ground_ref',
    demoTitle: '交互演示：模拟车身搭铁点生锈氧化引起的“地电位抬升”串扰故障',
    commonModels: [
      { model: '汽车单线制多点星形搭铁（动力地 PGND / 信号地 SGND）', manufacturer: 'ISO / DIN 72552 (端子 31)', specs: '正常搭铁接触压降 < 0.1V（传感器地 < 0.05V）' },
    ],
    autoApplications: [
      '汽车蓄电池负极→车身/变速箱粗编织搭铁线（DIN 31 号端子）与 ECU 独立低噪声传感器地（SGND）',
    ],
    dmmTestSteps: [
      '实车排查搭铁最权威方法为【带载电压降法】：黑表笔直接夹蓄电池负极柱，红表笔点触被测模块搭铁线，开启大负载工作。',
      '正常压降应 < 0.10V（起动瞬间大电流 < 0.30V）；若测得 0.5V 甚至几伏，说明搭铁螺栓松动或生锈腐蚀！',
    ],
    failureModes: [
      { cause: '事故钣金喷漆覆盖搭铁金属面或发动机舱进水生锈', symptom: '出现离奇串电现象（例如踩刹车仪表灯闪、起动无力、多个传感器同时报电压偏高）。' },
    ],
  },
};
