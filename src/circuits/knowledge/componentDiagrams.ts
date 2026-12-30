import type { ComponentType } from '../types';

/**
 * Standard GB/T 4728 & IEC 60617 engineering circuit symbols for all 36 components.
 * Clean high-contrast vector paths on a 200x110 canvas for dark engineering panels.
 */
export function getStandardSchematicSvg(type: ComponentType): string {
  const wrap = (body: string) =>
    `<svg viewBox="0 0 200 110" class="kn-svg" xmlns="http://www.w3.org/2000/svg">${body}</svg>`;

  switch (type) {
    case 'resistor':
      return wrap(`
        <line x1="18" y1="55" x2="60" y2="55" stroke="#94a3b8" stroke-width="2.6"/>
        <rect x="60" y="38" width="80" height="34" fill="none" stroke="#38bdf8" stroke-width="2.6" rx="2"/>
        <line x1="140" y1="55" x2="182" y2="55" stroke="#94a3b8" stroke-width="2.6"/>
        <text x="100" y="25" text-anchor="middle" fill="#e2e8f0" font-size="13" font-family="monospace">R (GB/IEC)</text>
        <text x="26" y="47" fill="#cbd5e1" font-size="11">1</text>
        <text x="168" y="47" fill="#cbd5e1" font-size="11">2</text>
      `);
    case 'capacitor':
      return wrap(`
        <line x1="22" y1="55" x2="88" y2="55" stroke="#94a3b8" stroke-width="2.6"/>
        <line x1="88" y1="24" x2="88" y2="86" stroke="#38bdf8" stroke-width="3.2"/>
        <line x1="112" y1="24" x2="112" y2="86" stroke="#38bdf8" stroke-width="3.2"/>
        <line x1="112" y1="55" x2="178" y2="55" stroke="#94a3b8" stroke-width="2.6"/>
        <text x="100" y="18" text-anchor="middle" fill="#e2e8f0" font-size="12" font-family="monospace">C (无极性)</text>
      `);
    case 'electrolytic_cap':
      return wrap(`
        <line x1="22" y1="55" x2="86" y2="55" stroke="#94a3b8" stroke-width="2.6"/>
        <rect x="82" y="25" width="8" height="60" fill="none" stroke="#38bdf8" stroke-width="2.4"/>
        <rect x="110" y="25" width="8" height="60" fill="#38bdf8"/>
        <line x1="118" y1="55" x2="178" y2="55" stroke="#94a3b8" stroke-width="2.6"/>
        <text x="64" y="42" fill="#f87171" font-size="18" font-weight="700">+</text>
        <text x="132" y="42" fill="#94a3b8" font-size="18" font-weight="700">−</text>
        <text x="100" y="102" text-anchor="middle" fill="#cbd5e1" font-size="11">有极性电解电容 (严禁反接)</text>
      `);
    case 'inductor':
      return wrap(`
        <line x1="18" y1="62" x2="48" y2="62" stroke="#94a3b8" stroke-width="2.6"/>
        <path d="M48 62 A13 13 0 0 1 74 62 A13 13 0 0 1 100 62 A13 13 0 0 1 126 62 A13 13 0 0 1 152 62" fill="none" stroke="#f59e0b" stroke-width="2.8"/>
        <line x1="152" y1="62" x2="182" y2="62" stroke="#94a3b8" stroke-width="2.6"/>
        <line x1="50" y1="38" x2="150" y2="38" stroke="#64748b" stroke-width="2"/>
        <line x1="50" y1="43" x2="150" y2="43" stroke="#64748b" stroke-width="2"/>
        <text x="100" y="24" text-anchor="middle" fill="#e2e8f0" font-size="12" font-family="monospace">L (铁氧体磁芯电感)</text>
      `);
    case 'potentiometer':
      return wrap(`
        <line x1="20" y1="66" x2="58" y2="66" stroke="#94a3b8" stroke-width="2.6"/>
        <rect x="58" y="50" width="84" height="32" fill="none" stroke="#38bdf8" stroke-width="2.6" rx="2"/>
        <line x1="142" y1="66" x2="180" y2="66" stroke="#94a3b8" stroke-width="2.6"/>
        <line x1="100" y1="16" x2="100" y2="44" stroke="#f59e0b" stroke-width="2.6"/>
        <polygon points="100,49 94,39 106,39" fill="#f59e0b"/>
        <text x="24" y="58" fill="#cbd5e1" font-size="11">A</text>
        <text x="170" y="58" fill="#cbd5e1" font-size="11">B</text>
        <text x="112" y="26" fill="#f59e0b" font-size="11">W (滑动端)</text>
      `);
    case 'thermistor':
      return wrap(`
        <line x1="18" y1="58" x2="58" y2="58" stroke="#94a3b8" stroke-width="2.6"/>
        <rect x="58" y="42" width="84" height="32" fill="none" stroke="#22c55e" stroke-width="2.6"/>
        <line x1="142" y1="58" x2="182" y2="58" stroke="#94a3b8" stroke-width="2.6"/>
        <path d="M52 84 L68 84 L136 28" fill="none" stroke="#f59e0b" stroke-width="2.4"/>
        <text x="142" y="34" fill="#f59e0b" font-size="12" font-weight="700">−t° (NTC)</text>
      `);
    case 'ldr':
      return wrap(`
        <circle cx="100" cy="60" r="32" fill="none" stroke="#64748b" stroke-width="1.6" stroke-dasharray="4 3"/>
        <line x1="20" y1="60" x2="72" y2="60" stroke="#94a3b8" stroke-width="2.4"/>
        <rect x="72" y="48" width="56" height="24" fill="none" stroke="#f59e0b" stroke-width="2.4"/>
        <line x1="128" y1="60" x2="180" y2="60" stroke="#94a3b8" stroke-width="2.4"/>
        <path d="M58 14 L76 32 M72 10 L90 28" stroke="#fde047" stroke-width="2.2"/>
        <polygon points="79,35 71,32 76,27" fill="#fde047"/>
        <polygon points="93,31 85,28 90,23" fill="#fde047"/>
        <text x="135" y="24" fill="#fde047" font-size="11">光敏 LDR</text>
      `);
    case 'switch':
      return wrap(`
        <line x1="20" y1="62" x2="70" y2="62" stroke="#94a3b8" stroke-width="2.6"/>
        <circle cx="72" cy="62" r="4" fill="#38bdf8"/>
        <line x1="75" y1="60" x2="128" y2="34" stroke="#38bdf8" stroke-width="3" stroke-linecap="round"/>
        <circle cx="130" cy="62" r="4" fill="none" stroke="#38bdf8" stroke-width="2.4"/>
        <line x1="134" y1="62" x2="180" y2="62" stroke="#94a3b8" stroke-width="2.6"/>
        <text x="100" y="96" text-anchor="middle" fill="#cbd5e1" font-size="11">SPST 单刀单掷开关</text>
      `);
    case 'pushbutton':
      return wrap(`
        <line x1="20" y1="68" x2="68" y2="68" stroke="#94a3b8" stroke-width="2.6"/>
        <circle cx="70" cy="68" r="3.5" fill="#38bdf8"/>
        <circle cx="130" cy="68" r="3.5" fill="#38bdf8"/>
        <line x1="132" y1="68" x2="180" y2="68" stroke="#94a3b8" stroke-width="2.6"/>
        <line x1="66" y1="50" x2="134" y2="50" stroke="#ef4444" stroke-width="3"/>
        <line x1="100" y1="24" x2="100" y2="50" stroke="#ef4444" stroke-width="2.4"/>
        <line x1="86" y1="24" x2="114" y2="24" stroke="#ef4444" stroke-width="3"/>
        <text x="100" y="98" text-anchor="middle" fill="#cbd5e1" font-size="11">常开点动按钮 (NO)</text>
      `);
    case 'fuse':
      return wrap(`
        <line x1="18" y1="55" x2="182" y2="55" stroke="#f59e0b" stroke-width="2.6"/>
        <rect x="60" y="38" width="80" height="34" fill="none" stroke="#38bdf8" stroke-width="2.6" rx="2"/>
        <text x="100" y="26" text-anchor="middle" fill="#e2e8f0" font-size="12" font-family="monospace">FU 熔断器</text>
      `);
    case 'relay':
      return wrap(`
        <rect x="22" y="32" width="44" height="50" fill="none" stroke="#f59e0b" stroke-width="2.4"/>
        <line x1="44" y1="14" x2="44" y2="32" stroke="#94a3b8" stroke-width="2.2"/>
        <line x1="44" y1="82" x2="44" y2="100" stroke="#94a3b8" stroke-width="2.2"/>
        <line x1="22" y1="82" x2="66" y2="32" stroke="#f59e0b" stroke-width="1.6"/>
        <line x1="66" y1="57" x2="118" y2="57" stroke="#64748b" stroke-width="1.8" stroke-dasharray="4 3"/>
        <line x1="100" y1="88" x2="126" y2="88" stroke="#94a3b8" stroke-width="2.4"/>
        <line x1="126" y1="88" x2="152" y2="42" stroke="#38bdf8" stroke-width="2.8"/>
        <circle cx="155" cy="38" r="3.5" fill="#22c55e"/><circle cx="164" cy="68" r="3.5" fill="#f97316"/>
        <text x="50" y="24" fill="#f59e0b" font-size="10">85</text><text x="50" y="98" fill="#f59e0b" font-size="10">86</text>
        <text x="102" y="82" fill="#cbd5e1" font-size="10">30</text><text x="163" y="42" fill="#22c55e" font-size="10">87a</text><text x="172" y="72" fill="#f97316" font-size="10">87</text>
      `);
    case 'dc_motor':
      return wrap(`
        <line x1="20" y1="55" x2="64" y2="55" stroke="#ef4444" stroke-width="2.6"/>
        <line x1="136" y1="55" x2="180" y2="55" stroke="#94a3b8" stroke-width="2.6"/>
        <circle cx="100" cy="55" r="30" fill="none" stroke="#38bdf8" stroke-width="2.8"/>
        <rect x="64" y="46" width="8" height="18" fill="#64748b"/>
        <rect x="128" y="46" width="8" height="18" fill="#64748b"/>
        <text x="100" y="61" text-anchor="middle" fill="#e2e8f0" font-size="22" font-weight="700" font-family="monospace">M</text>
        <text x="44" y="45" fill="#ef4444" font-size="13">+</text><text x="150" y="45" fill="#94a3b8" font-size="13">−</text>
      `);
    case 'bulb':
      return wrap(`
        <line x1="20" y1="55" x2="72" y2="55" stroke="#94a3b8" stroke-width="2.6"/>
        <line x1="128" y1="55" x2="180" y2="55" stroke="#94a3b8" stroke-width="2.6"/>
        <circle cx="100" cy="55" r="28" fill="none" stroke="#fde047" stroke-width="2.8"/>
        <line x1="80" y1="35" x2="120" y2="75" stroke="#fde047" stroke-width="2.4"/>
        <line x1="120" y1="35" x2="80" y2="75" stroke="#fde047" stroke-width="2.4"/>
        <text x="100" y="102" text-anchor="middle" fill="#cbd5e1" font-size="11">EL 指示灯 / 汽车灯泡</text>
      `);
    case 'buzzer':
      return wrap(`
        <line x1="25" y1="42" x2="76" y2="42" stroke="#ef4444" stroke-width="2.4"/>
        <line x1="25" y1="68" x2="76" y2="68" stroke="#94a3b8" stroke-width="2.4"/>
        <path d="M76 26 L122 26 L122 84 L76 84 Z" fill="none" stroke="#f59e0b" stroke-width="2.6"/>
        <path d="M122 30 L146 18 L146 92 L122 80" fill="none" stroke="#f59e0b" stroke-width="2.4"/>
        <path d="M156 40 Q168 55 156 70 M166 32 Q182 55 166 78" fill="none" stroke="#38bdf8" stroke-width="2"/>
        <text x="36" y="36" fill="#ef4444" font-size="12">+</text><text x="36" y="84" fill="#94a3b8" font-size="12">−</text>
      `);
    case 'diode':
      return wrap(`
        <line x1="20" y1="55" x2="78" y2="55" stroke="#94a3b8" stroke-width="2.6"/>
        <polygon points="78,32 78,78 122,55" fill="none" stroke="#38bdf8" stroke-width="2.8"/>
        <line x1="122" y1="30" x2="122" y2="80" stroke="#38bdf8" stroke-width="3.2"/>
        <line x1="122" y1="55" x2="180" y2="55" stroke="#94a3b8" stroke-width="2.6"/>
        <text x="44" y="45" fill="#ef4444" font-size="12">A (+)</text>
        <text x="132" y="45" fill="#94a3b8" font-size="12">K (−)</text>
      `);
    case 'zener':
      return wrap(`
        <line x1="20" y1="55" x2="78" y2="55" stroke="#94a3b8" stroke-width="2.6"/>
        <polygon points="78,32 78,78 122,55" fill="none" stroke="#f97316" stroke-width="2.8"/>
        <polyline points="112,26 122,32 122,78 132,84" fill="none" stroke="#f97316" stroke-width="3"/>
        <line x1="122" y1="55" x2="180" y2="55" stroke="#94a3b8" stroke-width="2.6"/>
        <text x="44" y="45" fill="#cbd5e1" font-size="11">A</text><text x="136" y="45" fill="#f97316" font-size="11">K (稳压端)</text>
      `);
    case 'led':
      return wrap(`
        <line x1="20" y1="62" x2="76" y2="62" stroke="#94a3b8" stroke-width="2.6"/>
        <polygon points="76,40 76,84 118,62" fill="none" stroke="#ef4444" stroke-width="2.8"/>
        <line x1="118" y1="38" x2="118" y2="86" stroke="#ef4444" stroke-width="3.2"/>
        <line x1="118" y1="62" x2="180" y2="62" stroke="#94a3b8" stroke-width="2.6"/>
        <path d="M104 34 L124 14 M118 40 L138 20" stroke="#fde047" stroke-width="2.2"/>
        <polygon points="127,11 120,14 125,19" fill="#fde047"/><polygon points="141,17 134,20 139,25" fill="#fde047"/>
        <text x="36" y="52" fill="#ef4444" font-size="11">A (+长脚)</text><text x="132" y="52" fill="#94a3b8" font-size="11">K (−短脚)</text>
      `);
    case 'photodiode':
      return wrap(`
        <line x1="20" y1="64" x2="76" y2="64" stroke="#94a3b8" stroke-width="2.6"/>
        <polygon points="76,42 76,86 118,64" fill="none" stroke="#818cf8" stroke-width="2.8"/>
        <line x1="118" y1="40" x2="118" y2="88" stroke="#818cf8" stroke-width="3.2"/>
        <line x1="118" y1="64" x2="180" y2="64" stroke="#94a3b8" stroke-width="2.6"/>
        <path d="M126 12 L106 32 M140 18 L120 38" stroke="#fde047" stroke-width="2.2"/>
        <polygon points="103,35 110,32 105,27" fill="#fde047"/><polygon points="117,41 124,38 119,33" fill="#fde047"/>
        <text x="36" y="54" fill="#cbd5e1" font-size="11">A</text><text x="132" y="54" fill="#cbd5e1" font-size="11">K (常反偏工作)</text>
      `);
    case 'npn':
      return wrap(`
        <circle cx="104" cy="55" r="34" fill="none" stroke="#475569" stroke-width="1.6"/>
        <line x1="30" y1="55" x2="88" y2="55" stroke="#f59e0b" stroke-width="2.6"/>
        <line x1="88" y1="30" x2="88" y2="80" stroke="#38bdf8" stroke-width="3.6"/>
        <line x1="88" y1="44" x2="132" y2="20" stroke="#38bdf8" stroke-width="2.6"/>
        <line x1="88" y1="66" x2="132" y2="90" stroke="#38bdf8" stroke-width="2.6"/>
        <polygon points="128,88 114,86 120,76" fill="#38bdf8"/>
        <text x="38" y="46" fill="#f59e0b" font-size="12">B</text>
        <text x="138" y="24" fill="#38bdf8" font-size="12">C</text>
        <text x="138" y="94" fill="#38bdf8" font-size="12">E (箭头向外)</text>
      `);
    case 'pnp':
      return wrap(`
        <circle cx="104" cy="55" r="34" fill="none" stroke="#475569" stroke-width="1.6"/>
        <line x1="30" y1="55" x2="88" y2="55" stroke="#38bdf8" stroke-width="2.6"/>
        <line x1="88" y1="30" x2="88" y2="80" stroke="#f59e0b" stroke-width="3.6"/>
        <line x1="88" y1="44" x2="132" y2="20" stroke="#f59e0b" stroke-width="2.6"/>
        <line x1="88" y1="66" x2="132" y2="90" stroke="#f59e0b" stroke-width="2.6"/>
        <polygon points="94,41 108,39 102,49" fill="#f59e0b"/>
        <text x="38" y="46" fill="#38bdf8" font-size="12">B</text>
        <text x="138" y="24" fill="#f59e0b" font-size="12">E (箭头向内)</text>
        <text x="138" y="94" fill="#f59e0b" font-size="12">C</text>
      `);
    case 'nmos':
      return wrap(`
        <line x1="28" y1="64" x2="78" y2="64" stroke="#f59e0b" stroke-width="2.6"/>
        <line x1="78" y1="28" x2="78" y2="82" stroke="#f59e0b" stroke-width="3"/>
        <line x1="90" y1="26" x2="90" y2="42" stroke="#38bdf8" stroke-width="3"/>
        <line x1="90" y1="48" x2="90" y2="64" stroke="#38bdf8" stroke-width="3"/>
        <line x1="90" y1="70" x2="90" y2="86" stroke="#38bdf8" stroke-width="3"/>
        <line x1="90" y1="34" x2="136" y2="34" stroke="#38bdf8" stroke-width="2.4"/><line x1="136" y1="34" x2="136" y2="12" stroke="#38bdf8" stroke-width="2.4"/>
        <line x1="90" y1="56" x2="136" y2="56" stroke="#38bdf8" stroke-width="2.4"/><line x1="136" y1="56" x2="136" y2="96" stroke="#38bdf8" stroke-width="2.4"/>
        <line x1="90" y1="78" x2="136" y2="78" stroke="#38bdf8" stroke-width="2.4"/>
        <polygon points="94,56 106,50 106,62" fill="#38bdf8"/>
        <text x="32" y="54" fill="#f59e0b" font-size="12">G</text><text x="144" y="22" fill="#38bdf8" font-size="12">D</text><text x="144" y="96" fill="#38bdf8" font-size="12">S (增强型NMOS)</text>
      `);
    case 'pmos':
      return wrap(`
        <line x1="28" y1="64" x2="78" y2="64" stroke="#c084fc" stroke-width="2.6"/>
        <line x1="78" y1="28" x2="78" y2="82" stroke="#c084fc" stroke-width="3"/>
        <line x1="90" y1="26" x2="90" y2="42" stroke="#a855f7" stroke-width="3"/>
        <line x1="90" y1="48" x2="90" y2="64" stroke="#a855f7" stroke-width="3"/>
        <line x1="90" y1="70" x2="90" y2="86" stroke="#a855f7" stroke-width="3"/>
        <line x1="90" y1="34" x2="136" y2="34" stroke="#a855f7" stroke-width="2.4"/><line x1="136" y1="34" x2="136" y2="12" stroke="#a855f7" stroke-width="2.4"/>
        <line x1="90" y1="56" x2="136" y2="56" stroke="#a855f7" stroke-width="2.4"/><line x1="136" y1="56" x2="136" y2="96" stroke="#a855f7" stroke-width="2.4"/>
        <line x1="90" y1="78" x2="136" y2="78" stroke="#a855f7" stroke-width="2.4"/>
        <polygon points="116,56 104,50 104,62" fill="#a855f7"/>
        <text x="32" y="54" fill="#c084fc" font-size="12">G</text><text x="144" y="22" fill="#a855f7" font-size="12">S</text><text x="144" y="96" fill="#a855f7" font-size="12">D (增强型PMOS)</text>
      `);
    case 'bridge_rectifier':
      return wrap(`
        <polygon points="100,16 146,55 100,94 54,55" fill="none" stroke="#38bdf8" stroke-width="2.2"/>
        <line x1="20" y1="55" x2="54" y2="55" stroke="#f59e0b" stroke-width="2.4"/>
        <line x1="146" y1="55" x2="180" y2="55" stroke="#ef4444" stroke-width="2.4"/>
        <text x="26" y="48" fill="#f59e0b" font-size="12">~</text>
        <text x="100" y="13" text-anchor="middle" fill="#f59e0b" font-size="11">AC1 (~)</text>
        <text x="100" y="106" text-anchor="middle" fill="#f59e0b" font-size="11">AC2 (~)</text>
        <text x="156" y="48" fill="#ef4444" font-size="13">+</text>
        <text x="92" y="59" fill="#cbd5e1" font-size="11">4D桥</text>
      `);
    case 'lm358':
      return wrap(`
        <polygon points="62,18 62,92 142,55" fill="none" stroke="#38bdf8" stroke-width="2.8"/>
        <line x1="20" y1="38" x2="62" y2="38" stroke="#22c55e" stroke-width="2.4"/>
        <line x1="20" y1="72" x2="62" y2="72" stroke="#f59e0b" stroke-width="2.4"/>
        <line x1="142" y1="55" x2="184" y2="55" stroke="#38bdf8" stroke-width="2.6"/>
        <line x1="94" y1="8" x2="94" y2="33" stroke="#ef4444" stroke-width="2"/>
        <line x1="94" y1="77" x2="94" y2="102" stroke="#94a3b8" stroke-width="2"/>
        <text x="70" y="43" fill="#22c55e" font-size="15" font-weight="700">+</text>
        <text x="70" y="77" fill="#f59e0b" font-size="16" font-weight="700">−</text>
        <text x="102" y="16" fill="#ef4444" font-size="10">V+</text>
        <text x="102" y="102" fill="#94a3b8" font-size="10">V−</text>
        <text x="152" y="47" fill="#38bdf8" font-size="11">OUT</text>
      `);
    case 'comparator':
      return wrap(`
        <polygon points="62,18 62,92 142,55" fill="none" stroke="#22c55e" stroke-width="2.8"/>
        <line x1="20" y1="38" x2="62" y2="38" stroke="#22c55e" stroke-width="2.4"/>
        <line x1="20" y1="72" x2="62" y2="72" stroke="#f59e0b" stroke-width="2.4"/>
        <line x1="142" y1="55" x2="184" y2="55" stroke="#22c55e" stroke-width="2.6"/>
        <polyline points="84,64 96,64 96,46 108,46" fill="none" stroke="#fde047" stroke-width="2"/>
        <text x="69" y="43" fill="#22c55e" font-size="14">+</text><text x="70" y="77" fill="#f59e0b" font-size="15">−</text>
        <text x="150" y="46" fill="#22c55e" font-size="10">CMP OUT</text>
      `);
    case 'ne555':
      return wrap(`
        <rect x="52" y="14" width="96" height="82" fill="none" stroke="#f59e0b" stroke-width="2.4" rx="4"/>
        <text x="100" y="58" text-anchor="middle" fill="#e2e8f0" font-size="16" font-weight="700" font-family="monospace">NE555</text>
        <text x="18" y="30" fill="#cbd5e1" font-size="10">2 TRIG</text><text x="18" y="54" fill="#cbd5e1" font-size="10">6 THRS</text><text x="18" y="78" fill="#cbd5e1" font-size="10">7 DISC</text>
        <text x="152" y="30" fill="#ef4444" font-size="10">8 VCC</text><text x="152" y="54" fill="#38bdf8" font-size="10">3 OUT</text><text x="152" y="78" fill="#94a3b8" font-size="10">1 GND</text>
      `);
    case 'logic_gate':
      return wrap(`
        <line x1="24" y1="38" x2="66" y2="38" stroke="#22c55e" stroke-width="2.4"/>
        <line x1="24" y1="72" x2="66" y2="72" stroke="#22c55e" stroke-width="2.4"/>
        <path d="M66 22 L104 22 A33 33 0 0 1 104 88 L66 88 Z" fill="none" stroke="#38bdf8" stroke-width="2.8"/>
        <line x1="137" y1="55" x2="180" y2="55" stroke="#f59e0b" stroke-width="2.6"/>
        <text x="26" y="32" fill="#cbd5e1" font-size="11">A</text><text x="26" y="66" fill="#cbd5e1" font-size="11">B</text>
        <text x="94" y="60" text-anchor="middle" fill="#e2e8f0" font-size="14" font-family="monospace">&amp;</text>
        <text x="154" y="47" fill="#f59e0b" font-size="11">Y</text>
      `);
    case 'regulator':
      return wrap(`
        <rect x="60" y="22" width="80" height="48" fill="none" stroke="#22c55e" stroke-width="2.6" rx="4"/>
        <line x1="18" y1="46" x2="60" y2="46" stroke="#ef4444" stroke-width="2.6"/>
        <line x1="140" y1="46" x2="182" y2="46" stroke="#38bdf8" stroke-width="2.6"/>
        <line x1="100" y1="70" x2="100" y2="100" stroke="#94a3b8" stroke-width="2.4"/>
        <text x="100" y="51" text-anchor="middle" fill="#e2e8f0" font-size="14" font-family="monospace">7805</text>
        <text x="22" y="38" fill="#ef4444" font-size="10">IN(12V)</text><text x="144" y="38" fill="#38bdf8" font-size="10">OUT(5V)</text><text x="108" y="94" fill="#94a3b8" font-size="10">GND</text>
      `);
    case 'mcu':
      return wrap(`
        <rect x="52" y="18" width="96" height="74" fill="none" stroke="#38bdf8" stroke-width="2.4" rx="5"/>
        <text x="100" y="52" text-anchor="middle" fill="#e2e8f0" font-size="14" font-weight="700" font-family="monospace">MCU</text>
        <text x="100" y="70" text-anchor="middle" fill="#38bdf8" font-size="10">PWM / ADC</text>
        <line x1="16" y1="36" x2="52" y2="36" stroke="#ef4444" stroke-width="2.2"/><line x1="16" y1="72" x2="52" y2="72" stroke="#94a3b8" stroke-width="2.2"/>
        <line x1="148" y1="36" x2="184" y2="36" stroke="#a855f7" stroke-width="2.2"/><line x1="148" y1="72" x2="184" y2="72" stroke="#22c55e" stroke-width="2.2"/>
      `);
    case 'can_transceiver':
      return wrap(`
        <rect x="56" y="18" width="88" height="74" fill="none" stroke="#a855f7" stroke-width="2.4" rx="4"/>
        <text x="100" y="50" text-anchor="middle" fill="#e2e8f0" font-size="12" font-weight="700" font-family="monospace">TJA1050</text>
        <text x="100" y="68" text-anchor="middle" fill="#c084fc" font-size="10">ISO 11898</text>
        <line x1="16" y1="36" x2="56" y2="36" stroke="#38bdf8" stroke-width="2.2"/><line x1="16" y1="74" x2="56" y2="74" stroke="#22c55e" stroke-width="2.2"/>
        <line x1="144" y1="36" x2="184" y2="36" stroke="#f59e0b" stroke-width="2.2"/><line x1="144" y1="74" x2="184" y2="74" stroke="#22c55e" stroke-width="2.2"/>
        <text x="18" y="30" fill="#cbd5e1" font-size="9">TXD</text><text x="18" y="68" fill="#cbd5e1" font-size="9">RXD</text>
        <text x="148" y="30" fill="#f59e0b" font-size="9">CANH</text><text x="148" y="68" fill="#22c55e" font-size="9">CANL</text>
      `);
    case 'dc_source':
    case 'bench_psu':
      return wrap(`
        <circle cx="100" cy="55" r="28" fill="none" stroke="#ef4444" stroke-width="2.6"/>
        <line x1="20" y1="55" x2="72" y2="55" stroke="#ef4444" stroke-width="2.6"/>
        <line x1="128" y1="55" x2="180" y2="55" stroke="#94a3b8" stroke-width="2.6"/>
        <text x="84" y="61" fill="#ef4444" font-size="18" font-weight="700">+</text>
        <text x="110" y="61" fill="#94a3b8" font-size="18" font-weight="700">−</text>
        ${type === 'bench_psu' ? '<line x1="74" y1="84" x2="128" y2="26" stroke="#38bdf8" stroke-width="2"/><polygon points="131,23 122,26 127,31" fill="#38bdf8"/>' : ''}
        <text x="100" y="102" text-anchor="middle" fill="#cbd5e1" font-size="11">${type === 'bench_psu' ? '可调恒压/恒流直流源' : '独立直流电压源 (DC)'}</text>
      `);
    case 'ac_source':
      return wrap(`
        <circle cx="100" cy="55" r="28" fill="none" stroke="#f59e0b" stroke-width="2.6"/>
        <line x1="20" y1="55" x2="72" y2="55" stroke="#f59e0b" stroke-width="2.6"/>
        <line x1="128" y1="55" x2="180" y2="55" stroke="#94a3b8" stroke-width="2.6"/>
        <path d="M84 55 Q92 38 100 55 T116 55" fill="none" stroke="#f59e0b" stroke-width="2.6"/>
        <text x="100" y="102" text-anchor="middle" fill="#cbd5e1" font-size="11">正弦交流电压源 (~AC)</text>
      `);
    case 'battery':
      return wrap(`
        <line x1="20" y1="55" x2="82" y2="55" stroke="#ef4444" stroke-width="2.6"/>
        <line x1="82" y1="24" x2="82" y2="86" stroke="#ef4444" stroke-width="3"/>
        <line x1="94" y1="38" x2="94" y2="72" stroke="#94a3b8" stroke-width="5"/>
        <line x1="106" y1="24" x2="106" y2="86" stroke="#ef4444" stroke-width="3"/>
        <line x1="118" y1="38" x2="118" y2="72" stroke="#94a3b8" stroke-width="5"/>
        <line x1="118" y1="55" x2="180" y2="55" stroke="#94a3b8" stroke-width="2.6"/>
        <text x="64" y="42" fill="#ef4444" font-size="16">+</text><text x="132" y="42" fill="#94a3b8" font-size="16">−</text>
        <text x="100" y="102" text-anchor="middle" fill="#cbd5e1" font-size="11">12V 车载蓄电池组 (GB)</text>
      `);
    case 'sig_gen':
      return wrap(`
        <circle cx="100" cy="52" r="28" fill="none" stroke="#c084fc" stroke-width="2.6"/>
        <line x1="20" y1="52" x2="72" y2="52" stroke="#c084fc" stroke-width="2.4"/>
        <line x1="128" y1="52" x2="180" y2="52" stroke="#94a3b8" stroke-width="2.4"/>
        <polyline points="82,58 88,42 98,42 98,62 110,62 116,46" fill="none" stroke="#c084fc" stroke-width="2.2"/>
        <text x="100" y="99" text-anchor="middle" fill="#cbd5e1" font-size="11">函数信号发生器 (正弦/方波/三角/PWM)</text>
      `);
    case 'ground':
      return wrap(`
        <line x1="100" y1="16" x2="100" y2="56" stroke="#eab308" stroke-width="2.8"/>
        <line x1="64" y1="56" x2="136" y2="56" stroke="#eab308" stroke-width="3"/>
        <line x1="76" y1="70" x2="124" y2="70" stroke="#eab308" stroke-width="2.8"/>
        <line x1="88" y1="84" x2="112" y2="84" stroke="#eab308" stroke-width="2.6"/>
        <text x="100" y="104" text-anchor="middle" fill="#eab308" font-size="11">GND / 车身搭铁 (0.00V)</text>
      `);
  }
}

/**
 * Educational cutaway / internal physical structure SVG diagrams for all 36 components.
 */
export function getInternalStructureSvg(type: ComponentType): string {
  const wrap = (body: string) =>
    `<svg viewBox="0 0 240 120" class="kn-svg" xmlns="http://www.w3.org/2000/svg">${body}</svg>`;

  switch (type) {
    case 'resistor':
      return wrap(`
        <line x1="10" y1="60" x2="48" y2="60" stroke="#cbd5e1" stroke-width="4"/>
        <line x1="192" y1="60" x2="230" y2="60" stroke="#cbd5e1" stroke-width="4"/>
        <rect x="44" y="34" width="18" height="52" rx="4" fill="#94a3b8"/>
        <rect x="178" y="34" width="18" height="52" rx="4" fill="#94a3b8"/>
        <rect x="62" y="38" width="116" height="44" fill="#d8be94" stroke="#92400e" stroke-width="1.5"/>
        <path d="M74 38 L86 82 M94 38 L106 82 M114 38 L126 82 M134 38 L146 82 M154 38 L166 82" stroke="#1e293b" stroke-width="4"/>
        <text x="120" y="22" text-anchor="middle" fill="#38bdf8" font-size="10">螺旋激光刻槽碳膜 / 金属膜</text>
        <text x="120" y="106" text-anchor="middle" fill="#cbd5e1" font-size="10">高铝陶瓷芯棒 + 金属端帽 + 绝缘漆</text>
      `);
    case 'capacitor':
      return wrap(`
        <rect x="64" y="24" width="112" height="62" rx="18" fill="rgba(217,135,50,0.22)" stroke="#d98732" stroke-width="2"/>
        <rect x="92" y="34" width="8" height="42" fill="#e2e8f0"/>
        <rect x="100" y="34" width="40" height="42" fill="#38bdf8" opacity="0.35"/>
        <rect x="140" y="34" width="8" height="42" fill="#e2e8f0"/>
        <line x1="96" y1="76" x2="96" y2="108" stroke="#cbd5e1" stroke-width="3"/>
        <line x1="144" y1="76" x2="144" y2="108" stroke="#cbd5e1" stroke-width="3"/>
        <text x="120" y="18" text-anchor="middle" fill="#f59e0b" font-size="10">银电极板 — 陶瓷电介质 — 银电极板</text>
        <text x="120" y="59" text-anchor="middle" fill="#e2e8f0" font-size="10">陶瓷介质 εr</text>
      `);
    case 'electrolytic_cap':
      return wrap(`
        <rect x="68" y="18" width="104" height="74" rx="8" fill="rgba(37,99,235,0.22)" stroke="#38bdf8" stroke-width="2"/>
        <rect x="82" y="28" width="12" height="54" fill="#ef4444" opacity="0.8"/>
        <rect x="94" y="28" width="8" height="54" fill="#fde047"/>
        <rect x="102" y="28" width="38" height="54" fill="#0ea5e9" opacity="0.45"/>
        <rect x="140" y="28" width="12" height="54" fill="#94a3b8"/>
        <line x1="88" y1="82" x2="88" y2="110" stroke="#ef4444" stroke-width="3"/>
        <line x1="146" y1="82" x2="146" y2="110" stroke="#cbd5e1" stroke-width="3"/>
        <text x="120" y="13" text-anchor="middle" fill="#fde047" font-size="10">顶部防爆刻痕阀</text>
        <text x="120" y="58" text-anchor="middle" fill="#f8fafc" font-size="9">电解液浸渍纸</text>
        <text x="88" y="116" text-anchor="middle" fill="#ef4444" font-size="9">阳极铝箔+Al₂O₃</text>
        <text x="160" y="116" text-anchor="middle" fill="#cbd5e1" font-size="9">阴极箔</text>
      `);
    case 'inductor':
      return wrap(`
        <circle cx="120" cy="60" r="34" fill="none" stroke="#475569" stroke-width="16"/>
        <circle cx="120" cy="60" r="34" fill="none" stroke="#d97736" stroke-width="10" stroke-dasharray="6 4"/>
        <circle cx="120" cy="60" r="20" fill="none" stroke="#38bdf8" stroke-width="1.6" stroke-dasharray="3 3"/>
        <text x="120" y="16" text-anchor="middle" fill="#f59e0b" font-size="10">漆包铜线绕组 + 环形铁氧体磁芯</text>
        <text x="120" y="64" text-anchor="middle" fill="#38bdf8" font-size="10">闭合磁通 Φ</text>
        <text x="120" y="112" text-anchor="middle" fill="#cbd5e1" font-size="10">磁场储能 W = ½LI² · 通直流阻交流</text>
      `);
    case 'potentiometer':
      return wrap(`
        <path d="M52 84 A68 68 0 1 1 188 84" fill="none" stroke="#475569" stroke-width="12" stroke-linecap="round"/>
        <path d="M52 84 A68 68 0 0 1 142 20" fill="none" stroke="#38bdf8" stroke-width="10" stroke-linecap="round"/>
        <line x1="120" y1="78" x2="142" y2="24" stroke="#f59e0b" stroke-width="4" stroke-linecap="round"/>
        <circle cx="120" cy="78" r="10" fill="#1e293b" stroke="#f59e0b" stroke-width="2.5"/>
        <text x="38" y="102" fill="#cbd5e1" font-size="10">A端</text>
        <text x="120" y="106" text-anchor="middle" fill="#f59e0b" font-size="10">W电刷转轴</text>
        <text x="192" y="102" fill="#cbd5e1" font-size="10">B端</text>
        <text x="120" y="12" text-anchor="middle" fill="#38bdf8" font-size="10">碳膜电阻轨道 (R_AW + R_WB = R总)</text>
      `);
    case 'thermistor':
      return wrap(`
        <ellipse cx="120" cy="52" rx="46" ry="34" fill="rgba(22,163,74,0.22)" stroke="#22c55e" stroke-width="2"/>
        <circle cx="120" cy="52" r="20" fill="#1e293b" stroke="#86efac" stroke-width="1.8"/>
        <text x="120" y="55" text-anchor="middle" fill="#86efac" font-size="9">Mn-Ni-Co氧化物</text>
        <line x1="100" y1="72" x2="100" y2="108" stroke="#cbd5e1" stroke-width="3"/>
        <line x1="140" y1="72" x2="140" y2="108" stroke="#cbd5e1" stroke-width="3"/>
        <text x="120" y="14" text-anchor="middle" fill="#f59e0b" font-size="10">温度升高 → 载流子激增 → 阻值指数下降</text>
        <text x="120" y="116" text-anchor="middle" fill="#cbd5e1" font-size="10">环氧树脂/黄铜护套 + 烧结半导体陶瓷珠</text>
      `);
    case 'ldr':
      return wrap(`
        <circle cx="120" cy="56" r="36" fill="rgba(217,135,50,0.2)" stroke="#f59e0b" stroke-width="2"/>
        <path d="M92 42 H148 V50 H92 V58 H148 V66 H92 V74 H148" fill="none" stroke="#ef4444" stroke-width="3"/>
        <text x="120" y="14" text-anchor="middle" fill="#fde047" font-size="10">光照射 CdS 硫化镉蛇形光导膜 → 电子跃迁</text>
        <text x="120" y="110" text-anchor="middle" fill="#cbd5e1" font-size="10">透明封装窗口 + 交叉梳状电极 + 陶瓷基底</text>
      `);
    case 'switch':
    case 'pushbutton':
      return wrap(`
        <rect x="44" y="34" width="152" height="58" rx="8" fill="rgba(30,41,59,0.7)" stroke="#64748b" stroke-width="2"/>
        <rect x="64" y="64" width="26" height="12" fill="#e0b14d"/><rect x="150" y="64" width="26" height="12" fill="#e0b14d"/>
        <line x1="78" y1="64" x2="156" y2="44" stroke="#38bdf8" stroke-width="4" stroke-linecap="round"/>
        <path d="M116 14 L116 42" stroke="#ef4444" stroke-width="4"/>
        <text x="120" y="108" text-anchor="middle" fill="#cbd5e1" font-size="10">银合金动静触点 + 复位弹簧 + 绝缘壳体</text>
      `);
    case 'fuse':
      return wrap(`
        <rect x="34" y="36" width="172" height="44" rx="6" fill="rgba(186,230,253,0.12)" stroke="#94a3b8" stroke-width="2"/>
        <rect x="34" y="36" width="26" height="44" fill="#cbd5e1"/><rect x="180" y="36" width="26" height="44" fill="#cbd5e1"/>
        <path d="M60 58 L95 58 L108 50 L132 66 L145 58 L180 58" fill="none" stroke="#f59e0b" stroke-width="3"/>
        <circle cx="120" cy="58" r="14" fill="none" stroke="#ef4444" stroke-dasharray="3 2"/>
        <text x="120" y="24" text-anchor="middle" fill="#ef4444" font-size="10">薄弱颈缩熔体段（I²Rt 过热熔断）</text>
        <text x="120" y="102" text-anchor="middle" fill="#cbd5e1" font-size="10">锌锡合金熔丝 + 透明防爆壳 + 铜端盖</text>
      `);
    case 'relay':
      return wrap(`
        <rect x="28" y="22" width="184" height="78" rx="6" fill="rgba(56,189,248,0.08)" stroke="#38bdf8" stroke-width="1.6"/>
        <rect x="44" y="36" width="46" height="48" rx="4" fill="#b45309" stroke="#f59e0b" stroke-width="2"/>
        <rect x="59" y="30" width="16" height="60" fill="#64748b"/>
        <line x1="112" y1="84" x2="144" y2="38" stroke="#facc15" stroke-width="4" stroke-linecap="round"/>
        <circle cx="152" cy="36" r="5" fill="#22c55e"/><circle cx="164" cy="68" r="5" fill="#ef4444"/>
        <text x="67" y="64" text-anchor="middle" fill="#fef3c7" font-size="9">85/86线圈</text>
        <text x="180" y="40" fill="#22c55e" font-size="9">87a常闭</text>
        <text x="180" y="72" fill="#ef4444" font-size="9">87常开</text>
        <text x="120" y="114" text-anchor="middle" fill="#cbd5e1" font-size="10">电磁铁吸合衔铁 → 30公共动触片由 87a 切换至 87</text>
      `);
    case 'dc_motor':
      return wrap(`
        <rect x="34" y="22" width="26" height="68" rx="4" fill="#dc2626"/><text x="47" y="60" text-anchor="middle" fill="#fff" font-size="12">N</text>
        <rect x="180" y="22" width="26" height="68" rx="4" fill="#2563eb"/><text x="193" y="60" text-anchor="middle" fill="#fff" font-size="12">S</text>
        <circle cx="120" cy="56" r="30" fill="none" stroke="#d97736" stroke-width="7"/>
        <circle cx="120" cy="56" r="11" fill="#e0b14d" stroke="#0f172a" stroke-width="2"/>
        <rect x="98" y="51" width="10" height="10" fill="#1e293b"/><rect x="132" y="51" width="10" height="10" fill="#1e293b"/>
        <text x="120" y="14" text-anchor="middle" fill="#38bdf8" font-size="10">定子永磁极 + 铜绕组电枢 + 碳刷换向器</text>
        <text x="120" y="108" text-anchor="middle" fill="#cbd5e1" font-size="10">安培力 F=BIL 驱动旋转，换向器每半周翻转电流方向</text>
      `);
    case 'bulb':
      return wrap(`
        <circle cx="120" cy="48" r="32" fill="rgba(254,240,138,0.16)" stroke="#fde047" stroke-width="2"/>
        <path d="M106 76 L108 42 Q114 30 120 42 Q126 30 132 42 L134 76" fill="none" stroke="#f59e0b" stroke-width="2.6"/>
        <rect x="100" y="76" width="40" height="22" rx="3" fill="#d9a441"/>
        <text x="120" y="113" text-anchor="middle" fill="#cbd5e1" font-size="10">惰性气体玻壳 + 螺旋钨丝（焦耳热白炽发光）</text>
      `);
    case 'buzzer':
      return wrap(`
        <rect x="52" y="26" width="136" height="64" rx="10" fill="#1e293b" stroke="#64748b" stroke-width="2"/>
        <rect x="74" y="42" width="92" height="10" fill="#e0b14d"/>
        <rect x="84" y="52" width="72" height="10" fill="#e2e8f0"/>
        <text x="120" y="18" text-anchor="middle" fill="#f59e0b" font-size="10">助声共鸣腔 + 金属振动片 + 压电陶瓷片 (PZT)</text>
        <text x="120" y="108" text-anchor="middle" fill="#cbd5e1" font-size="10">逆压电效应：交变电场驱动陶瓷片高速弯曲振动发声</text>
      `);
    case 'diode':
    case 'zener':
    case 'led':
    case 'photodiode': {
      const tag =
        type === 'zener'
          ? '重掺杂薄耗尽层（安全齐纳击穿）'
          : type === 'led'
            ? 'GaN / AlGaInP 直接带隙复合发光'
            : type === 'photodiode'
              ? '光生电子-空穴对在反偏电场下分离'
              : 'PN 结单向导电（正偏耗尽层变窄）';
      return wrap(`
        <rect x="40" y="32" width="68" height="52" fill="rgba(239,68,68,0.3)" stroke="#ef4444" stroke-width="2"/>
        <rect x="108" y="32" width="24" height="52" fill="rgba(250,204,21,0.28)" stroke="#facc15" stroke-dasharray="3 2"/>
        <rect x="132" y="32" width="68" height="52" fill="rgba(56,189,248,0.3)" stroke="#38bdf8" stroke-width="2"/>
        <text x="74" y="62" text-anchor="middle" fill="#fca5a5" font-size="14" font-weight="700">P 区</text>
        <text x="120" y="62" text-anchor="middle" fill="#fde047" font-size="9">耗尽层</text>
        <text x="166" y="62" text-anchor="middle" fill="#7dd3fc" font-size="14" font-weight="700">N 区</text>
        <text x="120" y="20" text-anchor="middle" fill="#e2e8f0" font-size="10">${tag}</text>
        <text x="74" y="102" text-anchor="middle" fill="#ef4444" font-size="10">阳极 A (+)</text>
        <text x="166" y="102" text-anchor="middle" fill="#38bdf8" font-size="10">阴极 K (−)</text>
      `);
    }
    case 'npn':
    case 'pnp': {
      const isNpn = type === 'npn';
      const c1 = isNpn ? '#38bdf8' : '#ef4444';
      const c2 = isNpn ? '#ef4444' : '#38bdf8';
      const t1 = isNpn ? 'N++' : 'P++';
      const t2 = isNpn ? '薄 P' : '薄 N';
      const t3 = isNpn ? 'N 型' : 'P 型';
      return wrap(`
        <rect x="20" y="30" width="64" height="54" fill="${c1}" fill-opacity="0.26" stroke="${c1}" stroke-width="2"/>
        <rect x="84" y="30" width="50" height="54" fill="${c2}" fill-opacity="0.30" stroke="${c2}" stroke-width="2"/>
        <rect x="134" y="30" width="86" height="54" fill="${c1}" fill-opacity="0.18" stroke="${c1}" stroke-width="2"/>
        <text x="52" y="52" text-anchor="middle" fill="#e2e8f0" font-size="11" font-weight="700">${t1}</text>
        <text x="52" y="68" text-anchor="middle" fill="#cbd5e1" font-size="9.5">发射区 E</text>
        <text x="109" y="52" text-anchor="middle" fill="#e2e8f0" font-size="11" font-weight="700">${t2}</text>
        <text x="109" y="68" text-anchor="middle" fill="#cbd5e1" font-size="9.5">基区 B</text>
        <text x="177" y="52" text-anchor="middle" fill="#e2e8f0" font-size="11" font-weight="700">${t3}</text>
        <text x="177" y="68" text-anchor="middle" fill="#cbd5e1" font-size="9.5">集电区 C</text>
        <text x="120" y="18" text-anchor="middle" fill="#f59e0b" font-size="9.5">重掺杂发射区 + 极薄基区 + 大面积集电区</text>
        <text x="120" y="104" text-anchor="middle" fill="#cbd5e1" font-size="9.5">发射结正偏、集电结反偏 → Ic = β·Ib 电流控制</text>
      `);
    }
    case 'nmos':
    case 'pmos': {
      const isN = type === 'nmos';
      return wrap(`
        <rect x="34" y="54" width="172" height="42" fill="rgba(100,116,139,0.28)" stroke="#64748b" stroke-width="1.8"/>
        <rect x="52" y="54" width="36" height="22" fill="${isN ? '#38bdf8' : '#ef4444'}" fill-opacity="0.45"/>
        <rect x="152" y="54" width="36" height="22" fill="${isN ? '#38bdf8' : '#ef4444'}" fill-opacity="0.45"/>
        <rect x="88" y="44" width="64" height="10" fill="#fde047" opacity="0.75"/>
        <rect x="92" y="32" width="56" height="12" fill="#94a3b8"/>
        <rect x="88" y="54" width="64" height="8" fill="#22c55e" opacity="0.7"/>
        <text x="120" y="20" text-anchor="middle" fill="#fde047" font-size="10">金属栅极 G + SiO₂ 绝缘氧化层（输入阻抗≈∞）</text>
        <text x="70" y="69" text-anchor="middle" fill="#fff" font-size="10">${isN ? 'N+ S' : 'P+ S'}</text>
        <text x="170" y="69" text-anchor="middle" fill="#fff" font-size="10">${isN ? 'N+ D' : 'P+ D'}</text>
        <text x="120" y="88" text-anchor="middle" fill="#cbd5e1" font-size="10">${isN ? 'P型衬底 + 感生N反型沟道' : 'N型衬底 + 感生P反型沟道'}</text>
      `);
    }
    case 'bridge_rectifier':
      return wrap(`
        <polygon points="120,18 178,58 120,98 62,58" fill="none" stroke="#38bdf8" stroke-width="2.2"/>
        <circle cx="91" cy="38" r="8" fill="#1e293b" stroke="#22c55e" stroke-width="2"/><text x="91" y="41" text-anchor="middle" fill="#22c55e" font-size="9">D1</text>
        <circle cx="149" cy="38" r="8" fill="#1e293b" stroke="#22c55e" stroke-width="2"/><text x="149" y="41" text-anchor="middle" fill="#22c55e" font-size="9">D2</text>
        <circle cx="91" cy="78" r="8" fill="#1e293b" stroke="#f59e0b" stroke-width="2"/><text x="91" y="81" text-anchor="middle" fill="#f59e0b" font-size="9">D3</text>
        <circle cx="149" cy="78" r="8" fill="#1e293b" stroke="#f59e0b" stroke-width="2"/><text x="149" y="81" text-anchor="middle" fill="#f59e0b" font-size="9">D4</text>
        <text x="34" y="62" fill="#f59e0b" font-size="10">AC1/2</text>
        <text x="188" y="62" fill="#ef4444" font-size="10">+ / −</text>
        <text x="120" y="114" text-anchor="middle" fill="#cbd5e1" font-size="10">四管桥臂交替成对导通，正负半周均输出同向脉动直流</text>
      `);
    case 'lm358':
      return wrap(`
        <rect x="8" y="32" width="68" height="46" rx="5" fill="rgba(56,189,248,0.18)" stroke="#38bdf8"/>
        <rect x="86" y="32" width="68" height="46" rx="5" fill="rgba(245,158,11,0.18)" stroke="#f59e0b"/>
        <rect x="164" y="32" width="68" height="46" rx="5" fill="rgba(34,197,94,0.18)" stroke="#22c55e"/>
        <line x1="76" y1="55" x2="86" y2="55" stroke="#cbd5e1" stroke-width="2"/><line x1="154" y1="55" x2="164" y2="55" stroke="#cbd5e1" stroke-width="2"/>
        <text x="42" y="52" text-anchor="middle" fill="#e2e8f0" font-size="9">差分输入级</text><text x="42" y="66" text-anchor="middle" fill="#7dd3fc" font-size="8.5">高阻抑零漂</text>
        <text x="120" y="52" text-anchor="middle" fill="#e2e8f0" font-size="9">高增益中间级</text><text x="120" y="66" text-anchor="middle" fill="#fcd34d" font-size="8.5">Aol≈100dB</text>
        <text x="198" y="52" text-anchor="middle" fill="#e2e8f0" font-size="9">推挽输出级</text><text x="198" y="66" text-anchor="middle" fill="#86efac" font-size="8.5">低输出阻抗</text>
        <text x="120" y="102" text-anchor="middle" fill="#cbd5e1" font-size="9.5">DIP-8 内含双独立运放，深度负反馈决定闭环增益</text>
      `);
    case 'ne555':
      return wrap(`
        <rect x="20" y="20" width="38" height="74" rx="4" fill="rgba(245,158,11,0.16)" stroke="#f59e0b"/>
        <text x="39" y="42" text-anchor="middle" fill="#fcd34d" font-size="9">5kΩ</text>
        <text x="39" y="58" text-anchor="middle" fill="#fcd34d" font-size="9">5kΩ</text>
        <text x="39" y="74" text-anchor="middle" fill="#fcd34d" font-size="9">5kΩ</text>
        <rect x="74" y="24" width="52" height="28" rx="4" fill="rgba(56,189,248,0.18)" stroke="#38bdf8"/><text x="100" y="42" text-anchor="middle" fill="#e2e8f0" font-size="9">上比较器2/3V</text>
        <rect x="74" y="62" width="52" height="28" rx="4" fill="rgba(56,189,248,0.18)" stroke="#38bdf8"/><text x="100" y="80" text-anchor="middle" fill="#e2e8f0" font-size="9">下比较器1/3V</text>
        <rect x="142" y="34" width="44" height="46" rx="4" fill="rgba(34,197,94,0.18)" stroke="#22c55e"/><text x="164" y="60" text-anchor="middle" fill="#e2e8f0" font-size="9">RS触发器</text>
        <rect x="196" y="34" width="30" height="46" rx="4" fill="rgba(168,85,247,0.22)" stroke="#a855f7"/><text x="211" y="60" text-anchor="middle" fill="#e2e8f0" font-size="9">输出</text>
        <text x="120" y="110" text-anchor="middle" fill="#cbd5e1" font-size="10">3×5kΩ 分压器 + 双比较器 + RS 锁存器 + Pin7 放电管</text>
      `);
    case 'comparator':
      return wrap(`
        <rect x="26" y="30" width="76" height="52" rx="5" fill="rgba(34,197,94,0.18)" stroke="#22c55e"/>
        <rect x="126" y="30" width="88" height="52" rx="5" fill="rgba(245,158,11,0.18)" stroke="#f59e0b"/>
        <line x1="102" y1="56" x2="126" y2="56" stroke="#cbd5e1" stroke-width="2"/>
        <text x="64" y="54" text-anchor="middle" fill="#e2e8f0" font-size="10">无相位补偿</text><text x="64" y="69" text-anchor="middle" fill="#86efac" font-size="9">高速差分级</text>
        <text x="170" y="54" text-anchor="middle" fill="#e2e8f0" font-size="10">开关输出级</text><text x="170" y="69" text-anchor="middle" fill="#fcd34d" font-size="9">集电极开路/推挽</text>
        <text x="120" y="106" text-anchor="middle" fill="#cbd5e1" font-size="10">专门工作在非线性饱和翻转区，实现模拟→数字阈值判决</text>
      `);
    case 'logic_gate':
      return wrap(`
        <rect x="44" y="20" width="152" height="34" rx="5" fill="rgba(168,85,247,0.2)" stroke="#a855f7"/>
        <rect x="44" y="62" width="152" height="34" rx="5" fill="rgba(56,189,248,0.2)" stroke="#38bdf8"/>
        <text x="120" y="41" text-anchor="middle" fill="#e2e8f0" font-size="10">PMOS 上拉网络 (VCC → 输出高电平 1)</text>
        <text x="120" y="83" text-anchor="middle" fill="#e2e8f0" font-size="10">NMOS 下拉网络 (输出低电平 0 → GND)</text>
        <text x="120" y="112" text-anchor="middle" fill="#cbd5e1" font-size="10">互补 CMOS 结构：静态功耗近乎为零，抗干扰阈值 ≈ ½VCC</text>
      `);
    case 'regulator':
      return wrap(`
        <rect x="20" y="34" width="54" height="44" rx="5" fill="rgba(239,68,68,0.18)" stroke="#ef4444"/><text x="47" y="59" text-anchor="middle" fill="#e2e8f0" font-size="10">调整管</text>
        <rect x="92" y="34" width="56" height="44" rx="5" fill="rgba(56,189,248,0.18)" stroke="#38bdf8"/><text x="120" y="59" text-anchor="middle" fill="#e2e8f0" font-size="10">误差放大</text>
        <rect x="166" y="34" width="54" height="44" rx="5" fill="rgba(34,197,94,0.18)" stroke="#22c55e"/><text x="193" y="59" text-anchor="middle" fill="#e2e8f0" font-size="10">带隙基准</text>
        <line x1="74" y1="56" x2="92" y2="56" stroke="#cbd5e1" stroke-width="2"/><line x1="148" y1="56" x2="166" y2="56" stroke="#cbd5e1" stroke-width="2"/>
        <text x="120" y="104" text-anchor="middle" fill="#cbd5e1" font-size="10">闭环负反馈动态调节导通压降，多余功耗以热量由散热片散发</text>
      `);
    case 'mcu':
      return wrap(`
        <rect x="22" y="20" width="60" height="36" rx="4" fill="rgba(56,189,248,0.2)" stroke="#38bdf8"/><text x="52" y="42" text-anchor="middle" fill="#e2e8f0" font-size="10">CPU 内核</text>
        <rect x="92" y="20" width="58" height="36" rx="4" fill="rgba(245,158,11,0.2)" stroke="#f59e0b"/><text x="121" y="42" text-anchor="middle" fill="#e2e8f0" font-size="10">Flash/RAM</text>
        <rect x="160" y="20" width="58" height="36" rx="4" fill="rgba(168,85,247,0.2)" stroke="#a855f7"/><text x="189" y="42" text-anchor="middle" fill="#e2e8f0" font-size="10">定时器PWM</text>
        <rect x="22" y="66" width="94" height="30" rx="4" fill="rgba(34,197,94,0.2)" stroke="#22c55e"/><text x="69" y="85" text-anchor="middle" fill="#e2e8f0" font-size="10">12位 ADC 采集模块</text>
        <rect x="124" y="66" width="94" height="30" rx="4" fill="rgba(239,68,68,0.2)" stroke="#ef4444"/><text x="171" y="85" text-anchor="middle" fill="#e2e8f0" font-size="10">CAN / LIN 通信外设</text>
      `);
    case 'can_transceiver':
      return wrap(`
        <rect x="20" y="26" width="84" height="32" rx="4" fill="rgba(56,189,248,0.2)" stroke="#38bdf8"/><text x="62" y="46" text-anchor="middle" fill="#e2e8f0" font-size="10">TXD 差分驱动器</text>
        <rect x="20" y="66" width="84" height="32" rx="4" fill="rgba(34,197,94,0.2)" stroke="#22c55e"/><text x="62" y="86" text-anchor="middle" fill="#e2e8f0" font-size="10">RXD 差分比较器</text>
        <rect x="132" y="34" width="86" height="56" rx="4" fill="rgba(168,85,247,0.2)" stroke="#a855f7"/>
        <text x="175" y="56" text-anchor="middle" fill="#f59e0b" font-size="10">CANH 3.5V/2.5V</text>
        <text x="175" y="74" text-anchor="middle" fill="#86efac" font-size="10">CANL 1.5V/2.5V</text>
        <line x1="104" y1="42" x2="132" y2="54" stroke="#cbd5e1" stroke-width="2"/><line x1="132" y1="70" x2="104" y2="82" stroke="#cbd5e1" stroke-width="2"/>
      `);
    case 'battery':
      return wrap(`
        <rect x="26" y="26" width="188" height="68" rx="6" fill="rgba(30,41,59,0.7)" stroke="#94a3b8" stroke-width="2"/>
        <g fill="#ef4444" opacity="0.75"><rect x="38" y="36" width="22" height="48" rx="2"/><rect x="68" y="36" width="22" height="48" rx="2"/><rect x="98" y="36" width="22" height="48" rx="2"/><rect x="128" y="36" width="22" height="48" rx="2"/><rect x="158" y="36" width="22" height="48" rx="2"/><rect x="188" y="36" width="18" height="48" rx="2"/></g>
        <text x="120" y="18" text-anchor="middle" fill="#ef4444" font-size="10">6 格 2.1V 单体电池串联 → 满电开路 12.6V</text>
        <text x="120" y="112" text-anchor="middle" fill="#cbd5e1" font-size="10">PbO₂ 正极板 + 稀硫酸电解液 + 海绵状铅负极板</text>
      `);
    case 'dc_source':
    case 'ac_source':
    case 'bench_psu':
    case 'sig_gen':
      return wrap(`
        <rect x="22" y="32" width="54" height="46" rx="5" fill="rgba(245,158,11,0.18)" stroke="#f59e0b"/><text x="49" y="59" text-anchor="middle" fill="#e2e8f0" font-size="10">${type === 'sig_gen' ? 'DDS晶振' : '隔离变压'}</text>
        <rect x="93" y="32" width="54" height="46" rx="5" fill="rgba(56,189,248,0.18)" stroke="#38bdf8"/><text x="120" y="59" text-anchor="middle" fill="#e2e8f0" font-size="10">${type === 'sig_gen' ? 'DAC波形' : '整流稳压'}</text>
        <rect x="164" y="32" width="54" height="46" rx="5" fill="rgba(34,197,94,0.18)" stroke="#22c55e"/><text x="191" y="59" text-anchor="middle" fill="#e2e8f0" font-size="10">${type === 'bench_psu' ? 'CV/CC保护' : '缓冲输出'}</text>
        <line x1="76" y1="55" x2="93" y2="55" stroke="#cbd5e1" stroke-width="2"/><line x1="147" y1="55" x2="164" y2="55" stroke="#cbd5e1" stroke-width="2"/>
        <text x="120" y="104" text-anchor="middle" fill="#cbd5e1" font-size="10">内部等效为理想激励源 + 串联内阻 R_int（保护短路与限制电流）</text>
      `);
    case 'ground':
      return wrap(`
        <rect x="28" y="66" width="184" height="24" rx="4" fill="rgba(148,163,184,0.22)" stroke="#94a3b8" stroke-width="2"/>
        <line x1="64" y1="26" x2="64" y2="66" stroke="#eab308" stroke-width="3"/>
        <line x1="120" y1="26" x2="120" y2="66" stroke="#eab308" stroke-width="3"/>
        <line x1="176" y1="26" x2="176" y2="66" stroke="#eab308" stroke-width="3"/>
        <text x="120" y="82" text-anchor="middle" fill="#eab308" font-size="10">汽车钢制车身 / 公共低阻搭铁母线 (0.00V)</text>
        <text x="120" y="18" text-anchor="middle" fill="#cbd5e1" font-size="10">单线制公共回流路径 · 所有节点电位均以参考地为 0V</text>
      `);
  }
}
