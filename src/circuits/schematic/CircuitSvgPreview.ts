import { COMPONENT_CATALOG } from '../catalog/componentCatalog';
import { buildNetlist, endpointKey } from '../solver/NetlistBuilder';
import type { CircuitDocument, PlacedComponent, WireEndpoint } from '../types';

interface Pt {
  x: number;
  y: number;
}

interface Box {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  compId: string;
}

const SCALE = 80;

function esc(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function pinPt(comp: PlacedComponent, pinId: string): Pt | null {
  const def = COMPONENT_CATALOG[comp.type];
  const pDef = def?.pins.find((p) => p.id === pinId);
  if (!pDef) return null;
  const cos = Math.cos(comp.rotationY);
  const sin = Math.sin(comp.rotationY);
  const lx = pDef.localPos[0];
  const lz = pDef.localPos[2];
  const rx = lx * cos + lz * sin;
  const rz = -lx * sin + lz * cos;
  return { x: (comp.position[0] + rx) * SCALE, y: (comp.position[2] + rz) * SCALE };
}

function epPt(doc: CircuitDocument, ep: WireEndpoint): Pt | null {
  if (ep.kind === 'pin' && ep.componentId && ep.pinId) {
    const c = doc.components.find((x) => x.id === ep.componentId);
    return c ? pinPt(c, ep.pinId) : null;
  }
  return null;
}

function segHitsBox(a: Pt, b: Pt, box: Box): boolean {
  const minX = Math.min(a.x, b.x);
  const maxX = Math.max(a.x, b.x);
  const minY = Math.min(a.y, b.y);
  const maxY = Math.max(a.y, b.y);
  return !(maxX <= box.x1 || minX >= box.x2 || maxY <= box.y1 || minY >= box.y2);
}

function formatParam(comp: PlacedComponent): string {
  const p = comp.params;
  if (comp.type === 'resistor') {
    const r = Number(p.resistance ?? 330);
    return r >= 1000 ? `${(r / 1000).toFixed(r % 1000 === 0 ? 0 : 1)}kΩ` : `${r}Ω`;
  }
  if (comp.type === 'capacitor' || comp.type === 'electrolytic_cap') return `${p.capacitanceUf ?? 100}μF`;
  if (comp.type === 'inductor') return `${p.inductanceMh ?? 10}mH`;
  if (comp.type === 'dc_source' || comp.type === 'battery' || comp.type === 'bench_psu') return `${p.voltage ?? 12}V`;
  if (comp.type === 'sig_gen' || comp.type === 'ac_source') return `${p.amplitude ?? 2}V ${p.frequency ?? 2}Hz`;
  if (comp.type === 'potentiometer') return `${p.positionPct ?? 50}%`;
  if (comp.type === 'thermistor') return `${p.temperatureC ?? 25}℃`;
  if (comp.type === 'zener') return `Vz=${p.vz ?? 5.1}V`;
  if (comp.type === 'logic_gate') return String(p.gateType ?? 'AND');
  return '';
}

function symbolSvg(comp: PlacedComponent): string {
  const stroke = 'var(--sch-fg, #E8EAED)';
  const fill = 'var(--sch-body, #181C20)';
  const accent = 'var(--ind-accent, #56A8F5)';
  const ok = 'var(--ind-ok, #58BE92)';

  switch (comp.type) {
    case 'resistor':
    case 'thermistor':
    case 'ldr':
      return `
        <path d="M-30 0H-16 M16 0H30" stroke="${stroke}" stroke-width="1.8" fill="none"/>
        <rect x="-16" y="-7.5" width="32" height="15" fill="${fill}" stroke="${stroke}" stroke-width="1.8"/>
        ${comp.type === 'thermistor' ? `<path d="M-12 13L12 -13 M-17 13H-12" stroke="${stroke}" stroke-width="1.5" fill="none"/>` : ''}
        ${comp.type === 'ldr' ? `<path d="M-11 -18L-4 -11 M-3 -18L4 -11" stroke="${accent}" stroke-width="1.4" fill="none"/>` : ''}
      `;
    case 'potentiometer':
      return `
        <path d="M-30 0H-16 M16 0H30" stroke="${stroke}" stroke-width="1.8" fill="none"/>
        <rect x="-16" y="-7.5" width="32" height="15" fill="${fill}" stroke="${stroke}" stroke-width="1.8"/>
        <path d="M0 -22V-8 M-4 -13L0 -8L4 -13" stroke="${accent}" stroke-width="1.6" fill="none"/>
      `;
    case 'capacitor':
    case 'electrolytic_cap':
      return `
        <path d="M-30 0H-4.5 M4.5 0H30 M-4.5 -13V13 M4.5 -13V13" stroke="${stroke}" stroke-width="1.9" fill="none"/>
        ${comp.type === 'electrolytic_cap' ? `<text x="-12" y="-7" font-size="10" font-family="monospace" font-weight="700" fill="${stroke}" text-anchor="middle">+</text>` : ''}
      `;
    case 'inductor':
      return `
        <path d="M-30 0H-18 M18 0H30 M-18 0A4.5 4.5 0 0 1 -9 0A4.5 4.5 0 0 1 0 0A4.5 4.5 0 0 1 9 0A4.5 4.5 0 0 1 18 0" stroke="${stroke}" stroke-width="1.8" fill="none"/>
      `;
    case 'diode':
    case 'zener':
    case 'led':
    case 'photodiode':
      return `
        <path d="M-30 0H-9 M9 0H30" stroke="${stroke}" stroke-width="1.8" fill="none"/>
        <polygon points="-9,-10 -9,10 9,0" fill="${fill}" stroke="${stroke}" stroke-width="1.8"/>
        <path d="M9 -10V10" stroke="${stroke}" stroke-width="1.9" fill="none"/>
        ${comp.type === 'zener' ? `<path d="M9 -10L13 -13 M9 10L5 13" stroke="${stroke}" stroke-width="1.6" fill="none"/>` : ''}
        ${comp.type === 'led' ? `<path d="M2 -12L9 -19 M9 -10L16 -17" stroke="${ok}" stroke-width="1.5" fill="none"/>` : ''}
      `;
    case 'npn':
    case 'pnp':
      return `
        <circle cx="0" cy="0" r="17" fill="${fill}" stroke="${stroke}" stroke-width="1.7"/>
        <path d="M-28 0H-6 M-6 -10V10 M-6 -5L11 -16 M-6 5L11 16" stroke="${stroke}" stroke-width="1.7" fill="none"/>
        ${comp.type === 'npn' ? `<polygon points="10,15 3,14 6,9" fill="${stroke}"/>` : `<polygon points="-4,7 3,8 0,13" fill="${stroke}"/>`}
      `;
    case 'nmos':
    case 'pmos':
      return `
        <circle cx="0" cy="0" r="17" fill="${fill}" stroke="${stroke}" stroke-width="1.7"/>
        <path d="M-28 0H-9 M-9 -10V10 M-4 -11V-4 M-4 -2V2 M-4 4V11 M-4 -8H11V-16 M-4 8H11V16" stroke="${stroke}" stroke-width="1.6" fill="none"/>
      `;
    case 'lm358':
    case 'comparator':
      return `
        <polygon points="-20,-19 -20,19 22,0" fill="${fill}" stroke="${stroke}" stroke-width="1.8"/>
        <text x="-15" y="-5" font-size="11" font-family="monospace" font-weight="700" fill="${stroke}">+</text>
        <text x="-15" y="11" font-size="11" font-family="monospace" font-weight="700" fill="${stroke}">−</text>
      `;
    case 'ground':
      return `<path d="M0 -12V3 M-13 3H13 M-8.5 8.5H8.5 M-4 14H4" stroke="${stroke}" stroke-width="1.9" fill="none"/>`;
    case 'dc_source':
    case 'battery':
    case 'ac_source':
    case 'bench_psu':
    case 'sig_gen':
      return `
        <circle cx="0" cy="0" r="17" fill="${fill}" stroke="${stroke}" stroke-width="1.8"/>
        <text x="0" y="4" font-size="11" font-family="monospace" font-weight="700" fill="${accent}" text-anchor="middle">${comp.type === 'ac_source' || comp.type === 'sig_gen' ? '~' : '±V'}</text>
      `;
    case 'dc_motor':
      return `
        <circle cx="0" cy="0" r="17" fill="${fill}" stroke="${stroke}" stroke-width="1.8"/>
        <text x="0" y="4.5" font-size="12" font-family="monospace" font-weight="700" fill="${ok}" text-anchor="middle">M</text>
      `;
    case 'switch':
    case 'pushbutton':
      return `
        <path d="M-30 0H-12 M12 0H30" stroke="${stroke}" stroke-width="1.8" fill="none"/>
        <path d="M-12 0L12 ${comp.params.closed ? 0 : -10}" stroke="${comp.params.closed ? ok : stroke}" stroke-width="2" fill="none"/>
      `;
    default: {
      const code = COMPONENT_CATALOG[comp.type]?.shortCode ?? comp.type.slice(0, 4).toUpperCase();
      return `
        <rect x="-24" y="-16" width="48" height="32" rx="3" fill="${fill}" stroke="${stroke}" stroke-width="1.7"/>
        <text x="0" y="4" font-size="9.5" font-family="monospace" font-weight="700" fill="${stroke}" text-anchor="middle">${esc(code)}</text>
      `;
    }
  }
}

/**
 * Generates a crisp, standards-compliant IEC Vector SVG Schematic directly from any CircuitDocument.
 * Completely eliminates ASCII text art schematics from the Lab Manual!
 */
export function renderCircuitSvgPreview(doc: CircuitDocument): string {
  if (!doc.components.length) {
    return `<div class="sch-svg-empty">当前空白工作台，无预设连线。</div>`;
  }

  const net = buildNetlist(doc);
  const compBoxes: Box[] = doc.components.map((c) => {
    const cx = c.position[0] * SCALE;
    const cy = c.position[2] * SCALE;
    return { x1: cx - 26, y1: cy - 18, x2: cx + 26, y2: cy + 18, compId: c.id };
  });

  const segs: { a: Pt; b: Pt; nodeId?: number; horiz: boolean }[] = [];
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  const expand = (x: number, y: number, px = 0, py = 0) => {
    minX = Math.min(minX, x - px);
    maxX = Math.max(maxX, x + px);
    minY = Math.min(minY, y - py);
    maxY = Math.max(maxY, y + py);
  };

  for (const c of doc.components) {
    expand(c.position[0] * SCALE, c.position[2] * SCALE, 46, 44);
  }

  // Build obstacle-avoiding orthogonal paths
  doc.wires.forEach((w, idx) => {
    const a = epPt(doc, w.from);
    const b = epPt(doc, w.to);
    if (!a || !b) return;
    const nId = net.endpointToNode.get(endpointKey(w.from));
    const lane = ((idx % 5) - 2) * 8;
    const cands: Pt[][] = [];
    if (Math.abs(a.x - b.x) < 4 || Math.abs(a.y - b.y) < 4) {
      cands.push([a, b]);
      const off = 32 + Math.abs(lane);
      if (Math.abs(a.y - b.y) < 4) {
        cands.push([a, { x: a.x, y: a.y - off }, { x: b.x, y: a.y - off }, b]);
        cands.push([a, { x: a.x, y: a.y + off }, { x: b.x, y: a.y + off }, b]);
      } else {
        cands.push([a, { x: a.x - off, y: a.y }, { x: a.x - off, y: b.y }, b]);
        cands.push([a, { x: a.x + off, y: a.y }, { x: a.x + off, y: b.y }, b]);
      }
    } else {
      const mx = (a.x + b.x) * 0.5 + lane;
      const my = (a.y + b.y) * 0.5 + lane;
      cands.push([a, { x: mx, y: a.y }, { x: mx, y: b.y }, b]);
      cands.push([a, { x: a.x, y: my }, { x: b.x, y: my }, b]);
      cands.push([a, { x: b.x, y: a.y }, b]);
      cands.push([a, { x: a.x, y: b.y }, b]);
    }
    let best = cands[0];
    let bestScore = Infinity;
    for (const pts of cands) {
      let hits = 0;
      let len = 0;
      for (let i = 0; i < pts.length - 1; i++) {
        len += Math.hypot(pts[i + 1].x - pts[i].x, pts[i + 1].y - pts[i].y);
        for (const box of compBoxes) {
          if (box.compId === w.from.componentId || box.compId === w.to.componentId) continue;
          if (segHitsBox(pts[i], pts[i + 1], box)) hits++;
        }
      }
      const sc = hits * 1000 + (pts.length - 2) * 14 + len * 0.08;
      if (sc < bestScore) {
        bestScore = sc;
        best = pts;
      }
    }
    for (let k = 0; k < best.length - 1; k++) {
      const p1 = best[k], p2 = best[k + 1];
      expand(p1.x, p1.y, 12, 12);
      expand(p2.x, p2.y, 12, 12);
      segs.push({ a: p1, b: p2, nodeId: nId, horiz: Math.abs(p1.y - p2.y) <= Math.abs(p1.x - p2.x) });
    }
  });

  // Junction dots where >=2 wire endpoints touch
  const epCnt = new Map<string, { pt: Pt; count: number }>();
  for (const w of doc.wires) {
    for (const ep of [w.from, w.to]) {
      const k = endpointKey(ep);
      const pt = epPt(doc, ep);
      if (!pt) continue;
      const prev = epCnt.get(k);
      epCnt.set(k, { pt, count: (prev?.count ?? 0) + 1 });
    }
  }

  const wiresSvg = segs
    .map(
      (s) =>
        `<line x1="${s.a.x.toFixed(1)}" y1="${s.a.y.toFixed(1)}" x2="${s.b.x.toFixed(1)}" y2="${s.b.y.toFixed(1)}" stroke="var(--sch-wire, #9AA8B8)" stroke-width="2" stroke-linecap="round"/>`
    )
    .join('');

  const junctionsSvg = Array.from(epCnt.values())
    .filter((v) => v.count >= 2)
    .map((v) => `<circle cx="${v.pt.x.toFixed(1)}" cy="${v.pt.y.toFixed(1)}" r="3.6" fill="var(--ind-ok, #58BE92)"/>`)
    .join('');

  const compsSvg = doc.components
    .map((c) => {
      const cx = c.position[0] * SCALE;
      const cy = c.position[2] * SCALE;
      const rotDeg = (-c.rotationY * 180) / Math.PI;
      const pTag = formatParam(c);
      return `
        <g transform="translate(${cx.toFixed(1)}, ${cy.toFixed(1)})">
          <g transform="rotate(${rotDeg.toFixed(1)})">${symbolSvg(c)}</g>
          <text x="0" y="-26" font-size="11" font-family="var(--font-sans), sans-serif" font-weight="600" fill="var(--sch-fg, #E8EAED)" text-anchor="middle">${esc(c.label)}</text>
          ${pTag ? `<text x="0" y="34" font-size="9.5" font-family="var(--font-mono), monospace" fill="var(--ind-text-2, #9AA5B1)" text-anchor="middle">${esc(pTag)}</text>` : ''}
        </g>
      `;
    })
    .join('');

  const pad = 20;
  const vbX = (minX - pad).toFixed(1);
  const vbY = (minY - pad).toFixed(1);
  const vbW = Math.max(220, maxX - minX + pad * 2).toFixed(1);
  const vbH = Math.max(150, maxY - minY + pad * 2).toFixed(1);

  return `
    <div class="sch-svg-card">
      <svg class="sch-svg-diagram" viewBox="${vbX} ${vbY} ${vbW} ${vbH}" preserveAspectRatio="xMidYMid meet" role="img" aria-label="标准 IEC 电路原理图">
        <g class="sch-wires">${wiresSvg}</g>
        <g class="sch-junctions">${junctionsSvg}</g>
        <g class="sch-comps">${compsSvg}</g>
      </svg>
    </div>
  `;
}
