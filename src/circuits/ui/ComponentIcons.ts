import type { ComponentType } from '../types';

/**
 * Crisp, color-coded miniature SVG hardware illustrations (Tinkercad / Fritzing style)
 * for all 36 interactive electronic components in the visual parts drawer.
 */
export function getComponentSvgIcon(type: ComponentType): string {
  switch (type) {
    case 'resistor':
      return `<svg viewBox="0 0 48 28"><line x1="2" y1="14" x2="11" y2="14" stroke="#cbd5e1" stroke-width="2.2"/><line x1="37" y1="14" x2="46" y2="14" stroke="#cbd5e1" stroke-width="2.2"/><rect x="10" y="7" width="28" height="14" rx="5" fill="#d8b989"/><rect x="15" y="7" width="3.5" height="14" fill="#f97316"/><rect x="21" y="7" width="3.5" height="14" fill="#f97316"/><rect x="27" y="7" width="3.5" height="14" fill="#7c3f1d"/><rect x="33" y="7" width="2.5" height="14" fill="#eab308"/></svg>`;
    case 'capacitor':
      return `<svg viewBox="0 0 48 28"><line x1="19" y1="16" x2="19" y2="26" stroke="#cbd5e1" stroke-width="2"/><line x1="29" y1="16" x2="29" y2="26" stroke="#cbd5e1" stroke-width="2"/><circle cx="24" cy="11" r="9" fill="#d98732" stroke="#f5b869" stroke-width="1.2"/></svg>`;
    case 'electrolytic_cap':
      return `<svg viewBox="0 0 48 28"><line x1="20" y1="21" x2="20" y2="27" stroke="#cbd5e1" stroke-width="2"/><line x1="28" y1="21" x2="28" y2="27" stroke="#cbd5e1" stroke-width="2"/><rect x="16" y="4" width="16" height="18" rx="3" fill="#1d4ed8"/><rect x="27" y="4" width="4" height="18" rx="1" fill="#e2e8f0"/><ellipse cx="24" cy="5" rx="8" ry="2.4" fill="#cbd5e1"/></svg>`;
    case 'inductor':
      return `<svg viewBox="0 0 48 28"><circle cx="24" cy="14" r="9" fill="none" stroke="#475569" stroke-width="5"/><circle cx="24" cy="14" r="9" fill="none" stroke="#d97736" stroke-width="4" stroke-dasharray="3 2"/></svg>`;
    case 'potentiometer':
      return `<svg viewBox="0 0 48 28"><rect x="14" y="8" width="20" height="14" rx="3" fill="#2563eb"/><circle cx="24" cy="14" r="7" fill="#1e293b" stroke="#94a3b8" stroke-width="1.5"/><line x1="24" y1="14" x2="29" y2="9" stroke="#38bdf8" stroke-width="2.2" stroke-linecap="round"/></svg>`;
    case 'thermistor':
      return `<svg viewBox="0 0 48 28"><line x1="20" y1="17" x2="20" y2="26" stroke="#cbd5e1" stroke-width="2"/><line x1="28" y1="17" x2="28" y2="26" stroke="#cbd5e1" stroke-width="2"/><ellipse cx="24" cy="11" rx="6.5" ry="8" fill="#16a34a"/><circle cx="22" cy="8" r="2" fill="#86efac" opacity="0.65"/></svg>`;
    case 'ldr':
      return `<svg viewBox="0 0 48 28"><circle cx="24" cy="14" r="9.5" fill="#d98732" stroke="#fcd34d" stroke-width="1.2"/><path d="M18 11h12M18 14h12M18 17h12" stroke="#b91c1c" stroke-width="1.6" stroke-linecap="round"/></svg>`;
    case 'switch':
      return `<svg viewBox="0 0 48 28"><rect x="12" y="13" width="24" height="11" rx="3" fill="#2563eb"/><rect x="20" y="9" width="8" height="5" fill="#cbd5e1"/><line x1="24" y1="11" x2="31" y2="3" stroke="#f1f5f9" stroke-width="3" stroke-linecap="round"/></svg>`;
    case 'pushbutton':
      return `<svg viewBox="0 0 48 28"><rect x="13" y="12" width="22" height="12" rx="3" fill="#334155" stroke="#94a3b8" stroke-width="1.2"/><rect x="18" y="6" width="12" height="8" rx="3" fill="#ef4444"/></svg>`;
    case 'fuse':
      return `<svg viewBox="0 0 48 28"><rect x="6" y="8" width="9" height="12" rx="2" fill="#cbd5e1"/><rect x="33" y="8" width="9" height="12" rx="2" fill="#cbd5e1"/><rect x="15" y="9" width="18" height="10" fill="rgba(186,230,253,0.28)" stroke="#94a3b8"/><path d="M15 14l4-2 5 4 5-4 4 2" fill="none" stroke="#f59e0b" stroke-width="1.6"/></svg>`;
    case 'relay':
      return `<svg viewBox="0 0 48 28"><rect x="9" y="4" width="30" height="20" rx="4" fill="rgba(186,230,253,0.16)" stroke="#7dd3fc" stroke-width="1.4"/><rect x="13" y="8" width="9" height="12" rx="2" fill="#d97736"/><line x1="26" y1="14" x2="34" y2="9" stroke="#facc15" stroke-width="2" stroke-linecap="round"/><circle cx="34" cy="9" r="2" fill="#e2e8f0"/><circle cx="34" cy="18" r="2" fill="#e2e8f0"/></svg>`;
    case 'dc_motor':
      return `<svg viewBox="0 0 48 28"><rect x="9" y="6" width="22" height="16" rx="4" fill="#94a3b8"/><rect x="6" y="7" width="5" height="14" rx="1.5" fill="#1e293b"/><line x1="31" y1="14" x2="38" y2="14" stroke="#e2e8f0" stroke-width="2.5"/><circle cx="39" cy="14" r="6" fill="#2563eb" stroke="#ef4444" stroke-width="2"/></svg>`;
    case 'bulb':
      return `<svg viewBox="0 0 48 28"><rect x="19" y="18" width="10" height="7" rx="2" fill="#d9a441"/><circle cx="24" cy="11" r="8" fill="rgba(254,240,138,0.28)" stroke="#fde047" stroke-width="1.5"/><path d="M21 15l1.5-5 3 2 1.5-2" fill="none" stroke="#f59e0b" stroke-width="1.5"/></svg>`;
    case 'buzzer':
      return `<svg viewBox="0 0 48 28"><circle cx="24" cy="14" r="10" fill="#1e293b" stroke="#64748b" stroke-width="1.5"/><circle cx="24" cy="14" r="3" fill="#eab308"/><path d="M36 9c2 2.5 2 7.5 0 10" fill="none" stroke="#f59e0b" stroke-width="1.6" stroke-linecap="round"/></svg>`;
    case 'diode':
      return `<svg viewBox="0 0 48 28"><line x1="3" y1="14" x2="45" y2="14" stroke="#cbd5e1" stroke-width="2"/><rect x="12" y="8" width="24" height="12" rx="2" fill="#1e293b"/><rect x="30" y="8" width="3.5" height="12" fill="#e2e8f0"/></svg>`;
    case 'zener':
      return `<svg viewBox="0 0 48 28"><line x1="3" y1="14" x2="45" y2="14" stroke="#cbd5e1" stroke-width="2"/><rect x="12" y="8" width="24" height="12" rx="3" fill="#ea580c"/><rect x="30" y="8" width="3.5" height="12" fill="#0f172a"/></svg>`;
    case 'led':
      return `<svg viewBox="0 0 48 28"><line x1="20" y1="19" x2="20" y2="27" stroke="#cbd5e1" stroke-width="2"/><line x1="28" y1="19" x2="28" y2="27" stroke="#cbd5e1" stroke-width="2"/><path d="M16 18V11a8 8 0 0116 0v7z" fill="#ef4444"/><rect x="14" y="17" width="20" height="3" rx="1" fill="#dc2626"/><circle cx="22" cy="9" r="2.2" fill="#fecaca" opacity="0.8"/></svg>`;
    case 'photodiode':
      return `<svg viewBox="0 0 48 28"><path d="M16 19V11a8 8 0 0116 0v8z" fill="#312e81" stroke="#818cf8" stroke-width="1.4"/><line x1="8" y1="6" x2="14" y2="11" stroke="#facc15" stroke-width="1.5"/></svg>`;
    case 'npn':
    case 'pnp':
      return `<svg viewBox="0 0 48 28"><line x1="17" y1="17" x2="17" y2="26" stroke="#cbd5e1" stroke-width="2"/><line x1="24" y1="17" x2="24" y2="26" stroke="#cbd5e1" stroke-width="2"/><line x1="31" y1="17" x2="31" y2="26" stroke="#cbd5e1" stroke-width="2"/><path d="M15 17V9a9 9 0 0118 0v8z" fill="#1e293b"/><rect x="17" y="10" width="14" height="2.5" fill="${type === 'npn' ? '#38bdf8' : '#f59e0b'}"/></svg>`;
    case 'nmos':
    case 'pmos':
    case 'regulator':
      return `<svg viewBox="0 0 48 28"><rect x="16" y="3" width="16" height="8" rx="1.5" fill="#cbd5e1"/><circle cx="24" cy="7" r="2.2" fill="#0f172a"/><rect x="15" y="10" width="18" height="10" rx="1.5" fill="#1e293b"/><rect x="17" y="12" width="14" height="2" fill="${type === 'nmos' ? '#38bdf8' : type === 'pmos' ? '#a855f7' : '#22c55e'}"/><line x1="18" y1="20" x2="18" y2="27" stroke="#cbd5e1" stroke-width="2"/><line x1="24" y1="20" x2="24" y2="27" stroke="#cbd5e1" stroke-width="2"/><line x1="30" y1="20" x2="30" y2="27" stroke="#cbd5e1" stroke-width="2"/></svg>`;
    case 'bridge_rectifier':
      return `<svg viewBox="0 0 48 28"><rect x="12" y="5" width="24" height="16" rx="3" fill="#1e293b" stroke="#64748b"/><text x="15" y="16" fill="#f59e0b" font-size="9" font-family="monospace">~ + -</text></svg>`;
    case 'lm358':
    case 'ne555':
    case 'comparator':
    case 'logic_gate':
    case 'can_transceiver': {
      const lbl = type === 'ne555' ? '555' : type === 'lm358' ? '358' : type === 'comparator' ? '393' : type === 'can_transceiver' ? 'CAN' : 'AND';
      const col = type === 'ne555' ? '#f59e0b' : type === 'lm358' ? '#38bdf8' : type === 'comparator' ? '#22c55e' : type === 'can_transceiver' ? '#a855f7' : '#94a3b8';
      return `<svg viewBox="0 0 48 28"><rect x="10" y="7" width="28" height="14" rx="2" fill="#1e293b" stroke="${col}" stroke-width="1.2"/><path d="M14 4v3M20 4v3M28 4v3M34 4v3M14 21v3M20 21v3M28 21v3M34 21v3" stroke="#cbd5e1" stroke-width="2"/><text x="24" y="17" text-anchor="middle" fill="#e2e8f0" font-size="8.5" font-weight="700" font-family="monospace">${lbl}</text></svg>`;
    }
    case 'mcu':
      return `<svg viewBox="0 0 48 28"><rect x="9" y="4" width="30" height="20" rx="3" fill="#124778" stroke="#38bdf8" stroke-width="1.2"/><rect x="19" y="9" width="10" height="10" rx="1" fill="#0f172a"/><circle cx="34" cy="18" r="2" fill="#c084fc"/></svg>`;
    case 'battery':
      return `<svg viewBox="0 0 48 28"><rect x="8" y="8" width="32" height="17" rx="3" fill="#1e293b"/><rect x="8" y="7" width="32" height="5" rx="2" fill="#dc2626"/><rect x="13" y="3" width="5" height="4" fill="#ef4444"/><rect x="30" y="3" width="5" height="4" fill="#94a3b8"/><text x="24" y="21" text-anchor="middle" fill="#f8fafc" font-size="8" font-family="monospace">12V</text></svg>`;
    case 'dc_source':
    case 'ac_source':
    case 'bench_psu':
    case 'sig_gen': {
      const col = type === 'dc_source' ? '#f87171' : type === 'bench_psu' ? '#38bdf8' : type === 'ac_source' ? '#fbbf24' : '#c084fc';
      const txt = type === 'dc_source' ? 'DC' : type === 'bench_psu' ? 'PSU' : type === 'ac_source' ? 'AC~' : 'GEN';
      return `<svg viewBox="0 0 48 28"><rect x="8" y="4" width="32" height="20" rx="4" fill="#1e293b" stroke="${col}" stroke-width="1.4"/><text x="24" y="17" text-anchor="middle" fill="${col}" font-size="9" font-weight="700" font-family="monospace">${txt}</text></svg>`;
    }
    case 'ground':
      return `<svg viewBox="0 0 48 28"><line x1="24" y1="4" x2="24" y2="14" stroke="#eab308" stroke-width="2.2"/><line x1="13" y1="14" x2="35" y2="14" stroke="#eab308" stroke-width="2.4"/><line x1="17" y1="19" x2="31" y2="19" stroke="#eab308" stroke-width="2.2"/><line x1="21" y1="24" x2="27" y2="24" stroke="#eab308" stroke-width="2"/></svg>`;
  }
}
