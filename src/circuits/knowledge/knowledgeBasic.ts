import type { ComponentKnowledgeEntry } from './knowledgeTypes';

export const BASIC_KNOWLEDGE: Partial<Record<string, ComponentKnowledgeEntry>> = {
  resistor: {
    type: 'resistor',
    cnName: '固定电阻器',
    enName: 'Fixed Axial Resistor (Carbon / Metal Film)',
    categoryLabel: '基础元件',
    realPhoto: {
      imageUrl: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/c/ce/Electronic-Axial-Lead-Resistors-Array.png/500px-Electronic-Axial-Lead-Resistors-Array.png',
      pageUrl: 'https://commons.wikimedia.org/wiki/File:Electronic-Axial-Lead-Resistors-Array.png',
      license: 'Public domain',
      attribution: 'User:Evan-Amos (Wikimedia Commons)',
      caption: '常见四环/五环色环轴向电阻实物照片',
    },
    pinGuide: [
      { pinId: '1', name: '引脚 1', role: '无极性端子', desc: '电阻无正负方向性，可任意接入串联或并联支路。' },
      { pinId: '2', name: '引脚 2', role: '无极性端子', desc: '与引脚 1 间呈现标称阻值 R，消耗功率 P = I²R。' },
    ],
    internalStructureNote: '高纯度陶瓷棒表面镀碳膜或金属氧化膜，通过激光螺旋刻槽精确微调阻值，两端压接金属端帽与镀锡铜引线。',
    plainPrinciple: '电阻就像水管里的节流阀：电压（水压）一定时，阻值越大，通过的电流（水流）越小。它在电路中承担三大核心任务：限流（保护 LED/基极）、分压（构造参考电位）、上拉/下拉（防止 ECU 输入悬空）。',
    keyFormula: 'I = U / R   ·   P = U·I = I²R = U²/R',
    demoKind: 'ohms_law',
    demoTitle: '交互演示：改变阻值 R 观察电流与热功耗变化',
    commonModels: [
      { model: 'RC0805 / 1/4W 金属膜 1%', manufacturer: 'Yageo / Vishay', specs: '0Ω–10MΩ · ±1% · 0.25W · -55~+155℃', datasheetUrl: 'https://www.vishay.com/docs/28724/mba0204.pdf' },
      { model: 'CRCW-e3 车规贴片电阻 (AEC-Q200)', manufacturer: 'Vishay', specs: '0603/0805/1206 · 抗硫化 · 车规级', datasheetUrl: 'https://www.vishay.com/docs/20035/dcrcwe3.pdf' },
    ],
    autoApplications: [
      '高速 CAN 总线两端 120Ω 终端匹配电阻（并联总阻 60Ω 消除信号反射）',
      '发动机 ECU 冷却液/进气温度 NTC 传感器的 2.5kΩ/1kΩ 精密上拉分压电阻',
      '鼓风机旧式机械挡位串联大功率水泥调速电阻与 LED 尾灯限流电阻',
    ],
    dmmTestSteps: [
      '断电测量！先关闭电源（或拆下一端引脚避免并联回路干扰）。',
      '万用表拨至电阻挡（Ω），根据标称值选合适量程（如测 1kΩ 选 2kΩ 挡）。',
      '红黑表笔不分正负分别接触引脚 1 与引脚 2，实测值在标称值 ±5%（或 ±1%）内为正常；读数 OL 为开路烧毁。',
    ],
    failureModes: [
      { cause: '实际功耗超过额定功率（P > P_rated）导致电阻膜过热碳化', symptom: '外观发黑焦糊，阻值剧增甚至完全开路（OL），所在支路电流归零。' },
      { cause: '潮湿腐蚀或机械振动导致焊点虚焊/引脚氧化', symptom: '接触电阻飘高，传感器采样电压偏漂，引发间歇性故障码。' },
    ],
  },

  capacitor: {
    type: 'capacitor',
    cnName: '陶瓷电容器（无极性）',
    enName: 'Ceramic Disc / MLCC Capacitor',
    categoryLabel: '基础元件',
    realPhoto: {
      imageUrl: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/8/87/Electronic-Component-Ceramic-Capacitor.jpg/500px-Electronic-Component-Ceramic-Capacitor.jpg',
      pageUrl: 'https://commons.wikimedia.org/wiki/File:Electronic-Component-Ceramic-Capacitor.jpg',
      license: 'Public domain',
      attribution: 'Evan-Amos (Wikimedia Commons)',
      caption: '常见径向独石/瓷片无极性电容实物（如 104 = 0.1μF）',
    },
    pinGuide: [
      { pinId: '1', name: '引脚 1', role: '无极性电极', desc: '无正负极区分，可用于交流耦合、高频旁路或 RC 滤波。' },
      { pinId: '2', name: '引脚 2', role: '无极性电极', desc: '与引脚 1 之间直流呈开路、交流呈容抗 Xc = 1/(2πfC)。' },
    ],
    internalStructureNote: '以高介电常数钛酸钡陶瓷片为介质，两面烧结银电极层并焊出引线，外包环氧防潮漆；贴片 MLCC 则由数十层交错电极叠压而成。',
    plainPrinciple: '电容就像微型弹性储水囊：电压升高时吸收电荷（充电），电压下降时释放电荷（放电）。核心口诀是“隔直流、通交流、通高频、阻低频”，且电容两端电压不能瞬间突变。',
    keyFormula: 'i(t) = C·du/dt   ·   Xc = 1 / (2πfC)   ·   τ = R·C',
    demoKind: 'rc_charge',
    demoTitle: '交互演示：调节电容与频率观察充放电与容抗变化',
    commonModels: [
      { model: 'C0G/NP0 & X7R 104 (0.1μF / 50V)', manufacturer: 'Murata / TDK', specs: '10pF–10μF · 耐压 50V · ESR 极低 · AEC-Q200', datasheetUrl: 'https://product.tdk.com/system/files/dam/doc/product/capacitor/ceramic/mlcc/catalog/mlcc_automotive_general_en.pdf' },
    ],
    autoApplications: [
      '发动机 ECU 主板 MCU 每个 VCC 引脚旁的 0.1μF (104) 高频去耦滤波电容',
      '点火线圈初级与交流发电机输出端抑制射频干扰（EMI）的旁路电容',
      '音频与传感器放大电路中的级间交流耦合电容及 RC 低通抗干扰滤波',
    ],
    dmmTestSteps: [
      '先断电并对电容两脚短接放电。',
      '电阻挡（2MΩ 挡）表笔接两脚：好电容显示阻值迅速升至无穷大 OL（不漏电）。',
      '若数字表带电容挡（F），直接测电容量应在标称值 ±10%~20% 内；若电阻挡接近 0Ω 则已击穿短路。',
    ],
    failureModes: [
      { cause: '车内浪涌过压或机械板弯（MLCC 隐裂）', symptom: '介质击穿短路（电阻近 0Ω），拉低 5V/12V 电源母线导致 ECU 无法上电。' },
      { cause: '高温老化导致介质常数衰减', symptom: '容量下降、高频滤波失效，传感器波形叠加毛刺杂波。' },
    ],
  },

  electrolytic_cap: {
    type: 'electrolytic_cap',
    cnName: '铝电解电容器（有极性）',
    enName: 'Aluminum Electrolytic Capacitor',
    categoryLabel: '基础元件',
    realPhoto: {
      imageUrl: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/f/f6/Electrolytic_capacitors-P1090328.JPG/500px-Electrolytic_capacitors-P1090328.JPG',
      pageUrl: 'https://commons.wikimedia.org/wiki/File:Electrolytic_capacitors-P1090328.JPG',
      license: 'CC0',
      attribution: 'Elcap (Wikimedia Commons)',
      caption: '常见径向铝壳电解电容实物（白条纹侧为负极 −，顶部带防爆刻痕）',
    },
    pinGuide: [
      { pinId: 'pos', name: '正极 (+)', role: '阳极铝箔（长脚）', desc: '必须接高电位端，表面覆盖极薄氧化铝绝缘膜，严禁反接！' },
      { pinId: 'neg', name: '负极 (−)', role: '阴极侧（短脚/白条）', desc: '外壳印有白色“−”竖条标记，通常接电源地 GND。' },
    ],
    internalStructureNote: '阳极腐蚀铝箔经阳极氧化生成纳米级 Al₂O₃ 绝缘介质层，与浸渍电解液的电解纸、阴极铝箔卷绕成圆柱芯包，封装于带防爆刻痕的铝壳内。',
    plainPrinciple: '利用极薄的氧化铝膜实现几十至数千微法（μF）的大容量储能，像电源旁的大型蓄水池，能把整流后的脉动波谷填平（滤波稳压），或配合电阻构成秒级延时与 RC 充放电电路。',
    keyFormula: 'ΔU_ripple ≈ I_load / (2·f·C)   (全波整流纹波估算)',
    demoKind: 'ecap_polarity',
    demoTitle: '交互演示：电源滤波平滑度与反接极性危险模拟',
    commonModels: [
      { model: 'Nichicon UHE / Panasonic FR 470μF 25V', manufacturer: 'Nichicon / Panasonic', specs: '10μF–4700μF · 16V–50V · 105℃ 长寿命低 ESR', datasheetUrl: 'https://www.nichicon.co.jp/english/series_items/catalog_pdf/e-uhe.pdf' },
    ],
    autoApplications: [
      '汽车电源模块、功放与 ECU 主供电入口的 470μF–2200μF 大容量稳压滤波与瞬态跌落缓冲',
      '安全气囊控制模块（ACU）内部备用储能电容：碰撞断电后仍维持数百毫秒点火引爆能量',
      '音频/模拟放大电路中的发射极旁路电容（Ce）与低频信号耦合电容',
    ],
    dmmTestSteps: [
      '务必先用电阻或导线将两脚短接彻底放电，防止击坏仪表！',
      '指针表/数字表电阻挡（20kΩ）测两脚：红接正、黑接负时阻值从小缓慢增大至 OL（说明正在充电且未短路）。',
      '电容挡测容量：若实测值低于标称值 80% 或外观鼓包漏液，必须更换。',
    ],
    failureModes: [
      { cause: '极性接反或外加电压超过耐压值', symptom: '氧化膜破坏产生大量氢气，外壳顶部防爆阀鼓包、喷液甚至爆裂。' },
      { cause: '发动机舱长期高温烘烤导致电解液干涸', symptom: '电容量暴跌、等效串联电阻（ESR）飙升，电源纹波剧增引发 ECU 频繁重启。' },
    ],
  },

  inductor: {
    type: 'inductor',
    cnName: '电感器（线圈）',
    enName: 'Toroidal Ferrite Inductor / Choke',
    categoryLabel: '基础元件',
    realPhoto: {
      imageUrl: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/a/a1/Electronic_component_inductors.jpg/500px-Electronic_component_inductors.jpg',
      pageUrl: 'https://commons.wikimedia.org/wiki/File:Electronic_component_inductors.jpg',
      license: 'CC BY-SA 3.0',
      attribution: 'Miguel (Wikimedia Commons)',
      caption: '多种环形/工字磁芯铜绕组电感器实物照片',
    },
    pinGuide: [
      { pinId: '1', name: '引脚 1', role: '绕组起始端', desc: '直流下仅呈现极小铜线直流电阻（DCR），无极性。' },
      { pinId: '2', name: '引脚 2', role: '绕组终止端', desc: '电流突变时会产生自感电动势 e = -L·di/dt 阻碍电流变化。' },
    ],
    internalStructureNote: '高导磁率铁氧体磁环或工字磁芯上紧密绕制多匝漆包铜线，形成闭合低漏磁磁路，兼具磁场储能与高频感抗扼流能力。',
    plainPrinciple: '电感就像机械飞轮，具有“电流惯性”：电流想突然变大时它顶住，电流想突然切断时它会拼命维持原电流，产生极高的反向感应电压尖峰！口诀：“通直流、阻交流、通低频、阻高频”。',
    keyFormula: 'u(t) = L·di/dt   ·   XL = 2πfL   ·   W = ½LI²',
    demoKind: 'rl_choke',
    demoTitle: '交互演示：改变频率观察感抗 XL 与直流/交流阻抗对比',
    commonModels: [
      { model: 'SRR1260A 车规大电流功率电感', manufacturer: 'Bourns', specs: '10μH–1000μH · 饱和电流 1–10A · AEC-Q200', datasheetUrl: 'https://www.bourns.com/docs/Product-Datasheets/SRR1260A.pdf' },
    ],
    autoApplications: [
      '汽车 DC-DC 降压/升压电源（12V→5V/3.3V）的核心储能电感与 LED 恒流驱动电感',
      '车载 CAN 总线共模扼流圈（抑制共模电磁干扰）与电源入口 LC 抗干扰滤波',
      '点火线圈初级/次级电感储能（断电瞬间 di/dt 极大，感应出 25–35kV 点火高压）',
    ],
    dmmTestSteps: [
      '断电后使用万用表低阻挡（200Ω）或通断挡测量两脚直流电阻（DCR）。',
      '正常功率电感通常仅零点几欧至几欧（通断挡蜂鸣）；若测得 OL 说明内部断线。',
      '如需精确电感量（μH/mH），需使用 LCR 电桥测量。',
    ],
    failureModes: [
      { cause: '大电流过载导致漆包线绝缘漆碳化引发匝间短路', symptom: '电感量骤降、磁芯严重发烫，DC-DC 开关电源过流烧毁功率管。' },
      { cause: '车辆强烈震动导致磁芯碎裂或根部引线震断', symptom: '电源支路彻底断路（OL）或电感啸叫异响。' },
    ],
  },

  potentiometer: {
    type: 'potentiometer',
    cnName: '旋转电位器（可变分压器）',
    enName: 'Rotary Potentiometer',
    categoryLabel: '基础元件',
    realPhoto: {
      imageUrl: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/0/0a/Electronic-Component-Potentiometer.jpg/500px-Electronic-Component-Potentiometer.jpg',
      pageUrl: 'https://commons.wikimedia.org/wiki/File:Electronic-Component-Potentiometer.jpg',
      license: 'Public domain',
      attribution: 'Evan-Amos (Wikimedia Commons)',
      caption: '标准三脚碳膜旋转电位器实物照片（左 A、中 W 滑动端、右 B）',
    },
    pinGuide: [
      { pinId: 'a', name: '固定端 A', role: '电阻轨道一端', desc: '常接参考高电位（如 +5V），A-B 间总阻值固定不变。' },
      { pinId: 'w', name: '滑动端 W', role: '电刷抽头输出', desc: '随旋钮位置在 0%–100% 间连续改变分压输出电压 Vw。' },
      { pinId: 'b', name: '固定端 B', role: '电阻轨道另一端', desc: '常接参考地 GND；若将 W 与 B 短接则变为两脚可变电阻。' },
    ],
    internalStructureNote: '马蹄形绝缘基板上印制弧形碳膜或导电塑料电阻轨道，中心转轴带动弹性磷铜电刷在轨道上连续滑动取出分压电位。',
    plainPrinciple: '相当于两个串联且总阻值恒定的电阻 R_AW 与 R_WB。旋钮转动时一个变大、另一个同步变小，因此中间脚 W 输出平滑连续的比例电压，是最经典的机械位移→电压转换器件。',
    keyFormula: 'Vw = Vb + (Va − Vb) · (R_WB / R_total)',
    demoKind: 'pot_divider',
    demoTitle: '交互演示：旋转滑臂观察分压输出与上下段阻值互补',
    commonModels: [
      { model: 'WH148 B10K / Bourns PTV09A', manufacturer: 'Bourns', specs: '1kΩ–100kΩ · 线性 B 型 · 旋转角度 300°', datasheetUrl: 'https://www.bourns.com/docs/Product-Datasheets/PTV09.pdf' },
    ],
    autoApplications: [
      '传统拉线式节气门位置传感器（TPS）与滑片式燃油箱浮子液位传感器',
      '仪表盘背光亮度调节旋钮、大灯高度手动调节拨轮与比较器阈值微调',
    ],
    dmmTestSteps: [
      '电阻挡测固定端 A 与 B 间阻值：应恒等于标称总阻值（如 10kΩ）且转动旋钮不变。',
      '红表笔接 A、黑表笔接中脚 W，缓慢匀速旋转旋钮：阻值应从 ~0Ω 平滑连续升至 10kΩ，无跳变断续！',
      '在线带电测 W 对地电压：旋转时电压应从 0V 至 5V 线性变化（车用 TPS 一般 0.5V–4.5V）。',
    ],
    failureModes: [
      { cause: '碳膜轨道长期在常用区间（如怠速开度）磨损磨穿', symptom: '转动到特定位置时阻值突跳至 OL，导致实车怠速抖动或加速顿挫（P0122/P0123）。' },
      { cause: '灰尘油污渗入造成电刷接触不良', symptom: '输出电压叠加沙沙杂波，调节不线性。' },
    ],
  },

  thermistor: {
    type: 'thermistor',
    cnName: 'NTC 负温度系数热敏电阻',
    enName: 'NTC Thermistor (Temperature Sensor)',
    categoryLabel: '基础元件',
    realPhoto: {
      imageUrl: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/3/3b/NTC_bead.jpg/500px-NTC_bead.jpg',
      pageUrl: 'https://commons.wikimedia.org/wiki/File:NTC_bead.jpg',
      license: 'CC BY-SA 2.0 de',
      attribution: 'Ansgar Hellwig (Wikimedia Commons)',
      caption: '环氧封装 NTC 珠状热敏电阻实物照片',
    },
    pinGuide: [
      { pinId: '1', name: '引脚 1', role: '传感器信号端', desc: '在汽车 ECU 中经精密上拉电阻接 5V 基准，输出随温度降低的模拟电压。' },
      { pinId: '2', name: '引脚 2', role: '传感器搭铁端', desc: '接 ECU 专用传感器地（SGND），无正负极区分。' },
    ],
    internalStructureNote: '由锰（Mn）、镍（Ni）、钴（Co）等过渡金属氧化物高温烧结成半导体陶瓷珠，汽车水温传感器外加黄铜导热螺纹套筒浸入冷却液。',
    plainPrinciple: 'NTC 全称 Negative Temperature Coefficient（负温度系数）：温度越高，半导体内部热激发的自由载流子呈指数倍暴增，电阻值急剧下降！配合 5V 固定上拉电阻，低温高电压、高温低电压。',
    keyFormula: 'R(T) = R25 · exp[ B · (1/(T+273.15) − 1/298.15) ]',
    demoKind: 'ntc_curve',
    demoTitle: '交互演示：拖动水温 0~110℃ 实时解算 B 方程阻值与 ECU 采样电压',
    commonModels: [
      { model: 'Bosch 0280130026 水温 ECT 传感器', manufacturer: 'Bosch / Vishay', specs: 'R25≈2.5kΩ · B=3950K · -40~+130℃', datasheetUrl: 'https://www.vishay.com/docs/29049/ntcle100.pdf' },
    ],
    autoApplications: [
      '发动机冷却液温度传感器（ECT）——决定冷车加浓喷油与电子散热风扇启停',
      '进气温度传感器（IAT）、车内外空调温度传感器及动力电池模组热管理采样',
    ],
    dmmTestSteps: [
      '拔下传感器插头，万用表电阻挡（20kΩ）测两脚阻值，对照室温下标准阻值表（25℃ 约 2.5kΩ）。',
      '用热风吹拂或浸入热水：正常 NTC 阻值应迅速平滑下降（80℃ 约 318Ω）。',
      '插回通电测信号线对地电压：断路卡死 5.0V（报 P0118），短路卡死 0.0V（报 P0117）。',
    ],
    failureModes: [
      { cause: '线束插头氧化/断路（高阻开路）', symptom: 'ECU 误判水温为 -40℃（信号卡 5V），冷热车均疯狂加浓喷油冒黑烟并报 P0118。' },
      { cause: '内部陶瓷裂纹或信号线搭铁短路', symptom: '信号跌至 0V，ECU 误判开锅高温并强启散热风扇高速常转（报 P0117）。' },
    ],
  },

  ldr: {
    type: 'ldr',
    cnName: '光敏电阻（光电导器件）',
    enName: 'Photoresistor / Light Dependent Resistor (LDR)',
    categoryLabel: '基础元件',
    realPhoto: {
      imageUrl: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/b/bb/LDR_1480405_6_7_HDR_Enhancer_1.jpg/500px-LDR_1480405_6_7_HDR_Enhancer_1.jpg',
      pageUrl: 'https://commons.wikimedia.org/wiki/File:LDR_1480405_6_7_HDR_Enhancer_1.jpg',
      license: 'CC BY-SA 3.0',
      attribution: 'Nevit Dilmen (Wikimedia Commons)',
      caption: '常见 CdS 蛇形光导膜光敏电阻实物特写',
    },
    pinGuide: [
      { pinId: '1', name: '引脚 1', role: '无极性电极', desc: '与固定电阻串联分压，把光照强度转换为电压变化。' },
      { pinId: '2', name: '引脚 2', role: '无极性电极', desc: '全黑时可达数百 kΩ，强光下骤降至数百 Ω。' },
    ],
    internalStructureNote: '陶瓷基板表面涂覆蛇形硫化镉（CdS）半导体光导膜，两侧交叉梳状金属电极增大感光面积，顶部覆盖透明防潮树脂窗。',
    plainPrinciple: '基于内光电效应：黑暗时 CdS 材料几乎没有自由电子，阻值极高；当可见光子照在表面时，能量把束缚电子激发为自由电子，光照越强导电能力越强、阻值越低。',
    keyFormula: 'R_LDR ∝ E^(−γ)   (暗阻 ~200kΩ → 亮阻 ~400Ω)',
    demoKind: 'ldr_curve',
    demoTitle: '交互演示：调节环境照度观察阻值与自动大灯触发电位',
    commonModels: [
      { model: 'GL5528 / GL5537 光敏电阻', manufacturer: 'Senba / Token', specs: '亮阻(10Lux) 10–20kΩ · 暗阻 ≥1MΩ · 峰值波长 540nm' },
    ],
    autoApplications: [
      '汽车自动大灯环境光传感器（进隧道变暗自动点亮近光灯）',
      '自动防眩目内后视镜感光检测与自动空调日照强度补偿（部分高配改用硅光电二极管）',
    ],
    dmmTestSteps: [
      '断电，万用表拨至 200kΩ 电阻挡测量两引脚。',
      '用手完全遮住感光窗：阻值应迅速攀升至几十~数百 kΩ。',
      '用手机手电筒直射感光窗：阻值应迅速跌落至 1kΩ 以下，说明光敏特性完好。',
    ],
    failureModes: [
      { cause: '透明树脂窗划伤、脏污发黄或烈日老化', symptom: '灵敏度迟钝，白天大灯误常亮或进隧道延迟开启。' },
      { cause: '受潮导致电极脱焊开路', symptom: '阻值恒定为 OL，自动照明功能失效。' },
    ],
  },

  switch: {
    type: 'switch',
    cnName: '单刀单掷拨动开关',
    enName: 'SPST Toggle Switch',
    categoryLabel: '基础元件',
    realPhoto: {
      imageUrl: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/3/3a/Switches-electrical.agr.jpg/500px-Switches-electrical.agr.jpg',
      pageUrl: 'https://commons.wikimedia.org/wiki/File:Switches-electrical.agr.jpg',
      license: 'CC BY-SA 3.0',
      attribution: 'ArnoldReinhold (Wikimedia Commons)',
      caption: '多种常见机械拨动/翘板电气开关实物照片',
    },
    pinGuide: [
      { pinId: '1', name: '静触点 1', role: '进线端', desc: '通常接电源正极或上游保险丝输出。' },
      { pinId: '2', name: '动触点 2', role: '出线端', desc: '闭合时与引脚 1 导通（接触电阻 < 0.05Ω），断开时完全隔离。' },
    ],
    internalStructureNote: '金属拨柄经弹簧杠杆机构快速切换银合金动触片，利用快动机构减少通断瞬间电弧停留时间，防止触点拉弧粘连。',
    plainPrinciple: '最直接的电路通断控制器件：闭合时形成金属低阻通路（压降几乎为 0V），断开时空气间隙绝缘（承受全电源电压、电流为 0）。',
    keyFormula: '闭合: R_on ≤ 0.05Ω (U≈0V)   ·   断开: R_off → ∞ (I=0)',
    demoKind: 'switch_loop',
    demoTitle: '交互演示：切换通断对比开关两端压降与回路电流',
    commonModels: [
      { model: 'MTS-102 / 车规 12V 20A 翘板开关', manufacturer: 'NKK / C&K', specs: '12VDC 10–20A · 接触电阻 ≤50mΩ · 寿命 ≥50,000次' },
    ],
    autoApplications: [
      '汽车点火开关（OFF/ACC/IG/START 多挡复合开关）、灯光组合开关与空调 A/C 开关',
      '车门门碰开关、刹车灯开关与发动机盖防盗状态开关',
    ],
    dmmTestSteps: [
      '断电用通断蜂鸣挡测两脚：断开显示 OL 无声，闭合应鸣响且阻值 < 0.5Ω。',
      '实车带电“电压降法”更精准：开关闭合带负载时测开关两端电压，超过 0.2V 即说明触点氧化烧蚀！',
    ],
    failureModes: [
      { cause: '频繁切断感性大电流（电机/继电器）拉弧氧化触点', symptom: '接触电阻高达几十欧，开关发烫、大灯变暗或偶发失灵。' },
      { cause: '内部弹簧片疲劳断裂', symptom: '拨柄松垮无卡位，无法可靠闭合或卡死在导通态。' },
    ],
  },

  pushbutton: {
    type: 'pushbutton',
    cnName: '轻触点动按钮（常开）',
    enName: 'Momentary Tactile Pushbutton (NO)',
    categoryLabel: '基础元件',
    realPhoto: null,
    photoPendingReason: '待补充：暂未收录明确自由许可的电子轻触微动按钮特写实拍图（严格不以 AI 生成图替代），请旋转右侧实时 3D 模型观察结构。',
    pinGuide: [
      { pinId: '1', name: '引脚 1', role: '常开输入', desc: '未按下时断开，常配合上拉/下拉电阻接入 MCU 数字口。' },
      { pinId: '2', name: '引脚 2', role: '常开输出', desc: '按下期间瞬间导通，松手依靠内部锅仔片弹力自动复位断开。' },
    ],
    internalStructureNote: '塑料按帽下方压迫不锈钢拱形弹片（锅仔片），按下发生机械翻转瞬间接通底部镀银触点并发出清脆手感，松开自动弹回。',
    plainPrinciple: '与自锁开关不同，轻触按钮只在“按住期间”短暂接通电路，松手自动断开。在数字电路中常产生触发脉冲（需软件或 RC 消抖消除 5–20ms 机械抖动）。',
    keyFormula: '按下瞬间存在 5~20ms 触点弹跳，常用 RC 或软件延时消抖',
    demoKind: 'switch_loop',
    demoTitle: '交互演示：按压触发瞬时导通与松手自动复位',
    commonModels: [
      { model: 'Omron B3F-1000 (6×6mm 轻触开关)', manufacturer: 'Omron', specs: '24VDC 50mA · 按压力 1.5N · 寿命 100万次', datasheetUrl: 'https://omronfs.omron.com/en_US/ecb/products/pdf/en-b3f.pdf' },
    ],
    autoApplications: [
      '一键启动按钮（Start/Stop）、方向盘多功能定速巡航/多媒体按键',
      '中控双闪警示按键、电动车窗点动升降微动开关与电子手刹（EPB）按键',
    ],
    dmmTestSteps: [
      '断电通断挡表笔接两脚：松手应显示 OL，按住按键立即清脆蜂鸣且阻值 < 1Ω。',
      '连续快速按压 10 次，检查是否存在偶发按不响或松手粘连不弹回。',
    ],
    failureModes: [
      { cause: '饮料进水氧化或锅仔片金属疲劳失去弹性', symptom: '按键需要使劲猛按才触发，或一直处于短接卡滞状态。' },
    ],
  },

  fuse: {
    type: 'fuse',
    cnName: '熔断器（保险丝）',
    enName: 'Automotive Fuse / Cartridge Fuse',
    categoryLabel: '基础元件',
    realPhoto: {
      imageUrl: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/7/78/Electrical_fuses%2C_plug-in_type%2C_different_sizes.jpeg/500px-Electrical_fuses%2C_plug-in_type%2C_different_sizes.jpeg',
      pageUrl: 'https://commons.wikimedia.org/wiki/File:Electrical_fuses,_plug-in_type,_different_sizes.jpeg',
      license: 'CC BY-SA 3.0',
      attribution: 'havarhen (Wikimedia Commons)',
      caption: '不同规格色彩编码汽车插片式熔断器实物照片',
    },
    pinGuide: [
      { pinId: '1', name: '进线端 1', role: '电源上游侧', desc: '必须紧靠蓄电池/配电盒正极母线侧安装，保护整段下游线束。' },
      { pinId: '2', name: '出线端 2', role: '负载保护侧', desc: '正常工作压降近 0V；一旦过流熔断即彻底切断下游供电。' },
    ],
    internalStructureNote: '低熔点锌锡合金冲压出中间窄颈熔体片，封装于按国际色标区分安培数的透明阻燃塑料壳（或玻璃管）内，便于目视检查熔断状态。',
    plainPrinciple: '利用焦耳热定律 Q = I²Rt 的“自我牺牲”保护器件：正常电流下散热平衡安然无恙；一旦下游短路电流骤增，窄颈熔体在毫秒至秒级迅速熔化拉断电弧，避免汽车线束起火烧车！',
    keyFormula: 'Q = I² · R_fuse · t   (过流时熔断时间与 I² 成反比)',
    demoKind: 'fuse_trip',
    demoTitle: '交互演示：加大负载电流体验保险丝温升与过流熔断保护',
    commonModels: [
      { model: 'Littelfuse ATO / MINI 汽车插片保险丝', manufacturer: 'Littelfuse', specs: '5A(棕)/10A(红)/15A(蓝)/20A(黄)/30A(绿) · 32VDC', datasheetUrl: 'https://www.littelfuse.com/assetdocs/littelfuse-fuse-257-datasheet?assetguid=9e8b8a42-6758-4fd6-a6fa-5f20055966a3' },
    ],
    autoApplications: [
      '发动机舱主配电盒（PDC）：大电流主保险（100A 发电机、40A ABS 泵、30A 起动机继电器）',
      '驾驶室仪表台保险盒：ECU 供电、燃油泵、大灯、雨刮、点烟器等全车分支线束过流保护',
    ],
    dmmTestSteps: [
      '实车免拔保险丝快查法（直流电压 20V 挡）：黑表笔搭铁，红表笔先后点触保险丝顶部两个金属测试孔——两边均为 12V 正常；一侧 12V 一侧 0V 即已熔断！',
      '拔下保险丝通断挡测量：正常应蜂鸣（<0.5Ω），熔断显示 OL。',
    ],
    failureModes: [
      { cause: '下游线束磨破搭铁短路或执行器（电机/电磁阀）堵转过流', symptom: '熔丝烧断发黑；严禁直接用铜丝或更大安培保险丝替换，必须先排除短路点！' },
      { cause: '保险丝座夹片松动氧化', symptom: '大电流负载处接触电阻发热，烤化塑料外壳甚至引发间歇断电。' },
    ],
  },

  relay: {
    type: 'relay',
    cnName: '汽车五脚电磁继电器 (SPDT)',
    enName: 'Automotive 5-Pin DIN Relay (SPDT)',
    categoryLabel: '基础元件',
    realPhoto: {
      imageUrl: 'https://upload.wikimedia.org/wikipedia/commons/8/8f/AutomotiveRelay.jpg',
      pageUrl: 'https://commons.wikimedia.org/wiki/File:AutomotiveRelay.jpg',
      license: 'CC SA 1.0',
      attribution: 'Leonard G. (Wikimedia Commons)',
      caption: '标准车用 DIN 端子定义 12V 电磁继电器实物照片',
    },
    pinGuide: [
      { pinId: '85', name: '85 脚', role: '控制线圈端 (+)', desc: '与 86 脚之间为 80–150Ω 电磁线圈，通入约 100mA 小电流即可吸合。' },
      { pinId: '86', name: '86 脚', role: '控制线圈端 (−)', desc: '常由 ECU 低边驱动接地控制（注意线圈两端应并联续流二极管或电阻抑峰）。' },
      { pinId: '30', name: '30 脚', role: '主触点公共端 (COM)', desc: '常接来自主保险丝的 12V 大电流供电。' },
      { pinId: '87', name: '87 脚', role: '常开触点 (NO)', desc: '线圈得电吸合时 30→87 接通，驱动大灯/风机/油泵等 10–40A 负载。' },
      { pinId: '87a', name: '87a 脚', role: '常闭触点 (NC)', desc: '线圈失电释放时 30→87a 接通，双继电器组合可实现车窗正反转 H 桥。' },
    ],
    internalStructureNote: '由硅钢铁芯、漆包线控制线圈、复位弹簧、可动衔铁以及银氧化锡大电流触点构成，实现控制回路与功率回路的电气隔离。',
    plainPrinciple: '汽车电路里的“四两拨千斤”开关：ECU 或中控小开关只需提供 0.1A 电流给 85/86 线圈产生磁力，就能吸合粗壮的 30/87 主触点安全通断 30A 大电流，既保护开关又大幅缩短粗电缆长度！',
    keyFormula: 'I_coil = V / R_coil ≈ 12V / 120Ω = 100mA   →   控制 30A 负载',
    demoKind: 'relay_coil',
    demoTitle: '交互演示：切换 85/86 线圈激励观察衔铁在 87a 与 87 间切换',
    commonModels: [
      { model: 'Bosch 0332209150 / Omron G8V 12V 30A', manufacturer: 'Bosch / Omron', specs: '线圈 12VDC ~90Ω · 触点 30A/20A · ISO 280 微型/标准封装', datasheetUrl: 'https://omronfs.omron.com/en_US/ecb/products/pdf/en-g8v.pdf' },
    ],
    autoApplications: [
      '起动机控制继电器、主电源继电器、燃油泵继电器、散热风扇高低速继电器',
      '电动车窗/电动座椅/中控门锁双 SPDT 继电器互锁正反转 H 桥回路',
    ],
    dmmTestSteps: [
      '拔下继电器，电阻挡测 85–86 线圈阻值：正常约 70–150Ω（OL 为线圈断路）。',
      '未通电时测 30–87a 应导通（<0.5Ω），30–87 应断开（OL）。',
      '给 85/86 加 12V 电听到清脆“咔哒”声后，测 30–87 应立即导通（<0.5Ω），30–87a 断开。',
    ],
    failureModes: [
      { cause: '主触点长期开关容性/感性大电流烧蚀氧化产生积碳', symptom: '能听到吸合声，但 30–87 压降高达数伏，电机无力或大灯发暗。' },
      { cause: '线圈漆包线击穿断路或触点大电流焊死粘连', symptom: '继电器不吸合（负载瘫痪）或钥匙拔掉后负载仍常通亏电。' },
    ],
  },

  dc_motor: {
    type: 'dc_motor',
    cnName: '有刷直流电动机',
    enName: 'Brushed Permanent-Magnet DC Motor',
    categoryLabel: '基础元件',
    realPhoto: {
      imageUrl: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/f/f3/Electric_motor.jpg/500px-Electric_motor.jpg',
      pageUrl: 'https://commons.wikimedia.org/wiki/File:Electric_motor.jpg',
      license: 'CC BY-SA 3.0',
      attribution: 'G.N.C. (Wikimedia Commons)',
      caption: '常见永磁直流电机金属外壳与转轴实物照片',
    },
    pinGuide: [
      { pinId: 'pos', name: 'M+ 端', role: '电枢正端', desc: '接正电位、M− 接地时正转；交换极性即可平稳反转。' },
      { pinId: 'neg', name: 'M− 端', role: '电枢负端', desc: '断电瞬间因电枢电感产生反向浪涌，驱动回路需并联续流二极管。' },
    ],
    internalStructureNote: '外壳内壁粘接 N/S 弧形永磁体定子，中心硅钢片转子绕有多组铜线圈并连接铜片换向器，两侧一对弹簧碳刷负责向旋转电枢馈电。',
    plainPrinciple: '通电导体在磁场中受安培力产生转矩（T = Kt·I）带动转轴旋转；转起来后线圈切割磁感线又会产生反电动势（E = Ke·ω）自动限制稳态电流。调电压或 PWM 占空比即可调速，换极性即可反转！',
    keyFormula: 'U = I·Ra + Ke·ω   ·   T = Kt·I   ·   反接电压即反转',
    demoKind: 'motor_pwm',
    demoTitle: '交互演示：调节电压极性与占空比观察正反转及反电动势',
    commonModels: [
      { model: 'Mabuchi FC-280 / RS-550 车用 12V 直流电机', manufacturer: 'Mabuchi Motor', specs: '12VDC · 空载 3000–12000RPM · 堵转电流 2–15A' },
    ],
    autoApplications: [
      '电动车窗升降电机、雨刮电机、空调鼓风机、电子节气门驱动电机、电动后视镜与中控门锁执行器',
      '大功率起动机直流串励/永磁减速电机（瞬间电流 120–300A）',
    ],
    dmmTestSteps: [
      '断电电阻挡测两端子电枢阻值：一般为几欧至十几欧；缓慢转动转轴阻值应平稳无突然跳 OL。',
      '测任一端子对金属外壳阻值应为 OL（验证绕组未碰壳搭铁短路）。',
      '通 12V 直流试转并测空载电流：异常超大电流伴发烫说明匝间短路或轴承卡滞。',
    ],
    failureModes: [
      { cause: '碳刷长期磨损过短与换向器接触不良', symptom: '电机时转时不转，敲击电机外壳又能短暂恢复运转。' },
      { cause: '机械机构卡死引起长时间堵转（反电动势=0）', symptom: '电流飙升至正常值 5–10 倍，迅速烧断保险丝或烧毁绕组绝缘漆。' },
    ],
  },

  bulb: {
    type: 'bulb',
    cnName: '汽车白炽灯泡（阻性负载）',
    enName: 'Automotive Incandescent Bulb',
    categoryLabel: '基础元件',
    realPhoto: {
      imageUrl: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/b/b4/Gluehlampe_01_KMJ.png/500px-Gluehlampe_01_KMJ.png',
      pageUrl: 'https://commons.wikimedia.org/wiki/File:Gluehlampe_01_KMJ.png',
      license: 'CC BY-SA 3.0',
      attribution: 'KMJ (Wikimedia Commons)',
      caption: '透明玻璃壳螺旋钨丝白炽灯泡实物照片',
    },
    pinGuide: [
      { pinId: '1', name: '端子 1', role: '灯丝端（无极性）', desc: '可接大灯继电器输出，亮度与耗散功率 P = U²/R 直接相关。' },
      { pinId: '2', name: '端子 2', role: '灯丝端（无极性）', desc: '接搭铁或低边控制端，灯丝电阻随实际供电电压发光发热。' },
    ],
    internalStructureNote: '充入氩氮惰性气体（或卤素气体）的耐热玻壳内悬挂双螺旋钨丝，通过导电支架引出至底部卡口金属灯座。',
    plainPrinciple: '电流流过细长钨丝产生剧烈焦耳热，将钨丝加热至 2500℃ 以上炽热发光。注意：真实钨丝具有正温度系数（冷态电阻仅为热态的 1/10），点亮瞬间有较大浪涌电流。',
    keyFormula: 'P = U² / R   (12V 21W 转向/刹车灯热态电阻 ≈ 6.9Ω)',
    demoKind: 'bulb_glow',
    demoTitle: '交互演示：改变供电电压与回路接触电阻观察灯泡明暗变化',
    commonModels: [
      { model: 'Philips / Osram P21W (12V 21W) & H7 (12V 55W)', manufacturer: 'Osram / Philips', specs: '12VDC · 5W / 21W / 55W · 汽车照明标准灯座' },
    ],
    autoApplications: [
      '传统卤素远近光前照灯（H4/H7）、转向灯、刹车灯、倒车灯与汽修“试灯”大电流测试负载',
    ],
    dmmTestSteps: [
      '拆下灯泡用电阻挡（200Ω）或通断挡测量两极：好灯泡冷态阻值仅 0.3–3Ω 且蜂鸣；断丝显示 OL。',
      '实车诊断供电线束压降时，用 21W 灯泡做“假负载”比纯万用表更能暴露线路虚接氧化暗病！',
    ],
    failureModes: [
      { cause: '钨丝高温升华变细及车辆颠簸震断，或发电机过压 (>15.5V)', symptom: '灯丝熔断不亮（OL），玻璃内壁发黑；若双侧同时频繁烧毁需立即查发电机调节器过充！' },
    ],
  },

  buzzer: {
    type: 'buzzer',
    cnName: '有源压电蜂鸣器',
    enName: 'Active Piezo Buzzer',
    categoryLabel: '基础元件',
    realPhoto: {
      imageUrl: 'https://upload.wikimedia.org/wikipedia/commons/e/e4/Cjam-piezo-buzzer.png',
      pageUrl: 'https://commons.wikimedia.org/wiki/File:Cjam-piezo-buzzer.png',
      license: 'CC BY-SA 4.0',
      attribution: 'Andy Oakley (Wikimedia Commons)',
      caption: '常见黑色柱状声腔压电蜂鸣器实物照片',
    },
    pinGuide: [
      { pinId: 'pos', name: '正极 (+)', role: '直流驱动正端', desc: '有源蜂鸣器内部自带多谐振荡器，通入额定直流电即鸣响。' },
      { pinId: 'neg', name: '负极 (−)', role: '直流驱动负端', desc: '接 GND 或三极管/比较器低边开关，反接不发声。' },
    ],
    internalStructureNote: '顶部带发声圆孔的亥姆霍兹共鸣腔内置贴有压电陶瓷（PZT）的黄铜振动圆片，有源型底部还集成贴片振荡驱动电路。',
    plainPrinciple: '利用“逆压电效应”：内部振荡器把直流电变成 2–4kHz 音频脉冲加在压电陶瓷片上，陶瓷片随电场高频伸缩弯曲带动金属片振动，经共鸣腔放大发出清脆报警音。',
    keyFormula: 'V > 2.2V 起振鸣响 · f_res ≈ 2.0~4.0 kHz（谐振峰最响）',
    demoKind: 'buzzer_tone',
    demoTitle: '交互演示：改变驱动电压与音频频率观察压电膜振动幅值',
    commonModels: [
      { model: 'TMB12A05 / SFM-27 车用 12V 有源蜂鸣器', manufacturer: 'TDK / CUI', specs: '3–24VDC · 声压 ≥85dB · 频率 2.3–2.9kHz' },
    ],
    autoApplications: [
      '倒车雷达（PDC）障碍物距离提示音、安全带未系报警、车门未关/忘关大灯提示音',
      '仪器仪表（如万用表通断挡）2.4kHz 导通蜂鸣提示',
    ],
    dmmTestSteps: [
      '用万用表二极管挡或电阻挡点触正负极：无源蜂鸣器会有轻微“咔哒”声；有源蜂鸣器内部呈单向电路特性。',
      '直接施加额定直流电压（注意正负）验证能否稳定鸣响及工作电流（通常 10–30mA）。',
    ],
    failureModes: [
      { cause: '正负极反接或驱动电压超标击穿内部振荡管', symptom: '彻底静音或发出微弱沙哑杂音。' },
      { cause: '异物灰尘堵塞发声孔或进水腐蚀陶瓷片电极', symptom: '音量极小或完全无声。' },
    ],
  },
};
