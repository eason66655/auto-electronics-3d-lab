import * as THREE from 'three';

/**
 * Procedural industrial CanvasTexture generators for metallic micro-grain,
 * machined surfaces, multi-layer automotive PCB, copper coil windings,
 * ceramic spark plug print, and calibrated lab workbench grid.
 */

function makeCanvas(width: number, height: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Failed to create 2D canvas context');
  }
  return [canvas, ctx];
}

function seededRandom(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/** Sand-cast / die-cast aluminum micro-grain bump texture */
export function createCastMetalBumpTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 256);
  const img = ctx.createImageData(256, 256);
  const rand = seededRandom(4021);
  for (let i = 0; i < img.data.length; i += 4) {
    const v = 112 + Math.floor(rand() * 38);
    img.data[i] = v;
    img.data[i + 1] = v;
    img.data[i + 2] = v;
    img.data[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  // Subtle casting pores
  ctx.fillStyle = 'rgba(70,70,70,0.22)';
  for (let i = 0; i < 180; i++) {
    ctx.beginPath();
    ctx.arc(rand() * 256, rand() * 256, 0.8 + rand() * 1.8, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 4);
  return tex;
}

/** Fine directional brushed machined steel/aluminum bump texture */
export function createBrushedMetalTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 256);
  const rand = seededRandom(9917);
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y++) {
    const shade = 108 + Math.floor(rand() * 44);
    ctx.fillStyle = `rgb(${shade},${shade},${shade})`;
    ctx.fillRect(0, y, 256, 1);
  }
  for (let i = 0; i < 240; i++) {
    const shade = rand() > 0.5 ? 175 : 85;
    ctx.fillStyle = `rgba(${shade},${shade},${shade},0.35)`;
    ctx.fillRect(rand() * 256, rand() * 256, 20 + rand() * 90, 1);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 3);
  return tex;
}

/** Enamelled copper coil winding texture (color + bump) */
export function createCopperWindingTextures(density = 64): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const [cColor, ctxC] = makeCanvas(256, 256);
  const [cBump, ctxB] = makeCanvas(256, 256);
  const step = 256 / density;

  for (let i = 0; i < density; i++) {
    const y = i * step;
    const gradC = ctxC.createLinearGradient(0, y, 0, y + step);
    gradC.addColorStop(0.0, '#6b2f10');
    gradC.addColorStop(0.35, '#d67a38');
    gradC.addColorStop(0.55, '#f0a25e');
    gradC.addColorStop(0.85, '#9d4c1c');
    gradC.addColorStop(1.0, '#5a240b');
    ctxC.fillStyle = gradC;
    ctxC.fillRect(0, y, 256, step + 0.5);

    const gradB = ctxB.createLinearGradient(0, y, 0, y + step);
    gradB.addColorStop(0.0, '#222222');
    gradB.addColorStop(0.5, '#f0f0f0');
    gradB.addColorStop(1.0, '#222222');
    ctxB.fillStyle = gradB;
    ctxB.fillRect(0, y, 256, step + 0.5);
  }

  const map = new THREE.CanvasTexture(cColor);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;

  const bumpMap = new THREE.CanvasTexture(cBump);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;

  return { map, bumpMap };
}

/** Multi-layer Automotive ECU PCB texture with copper buses, gold pads & silkscreen */
export function createEcuPcbTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(1024, 768);

  // Deep industrial automotive solder-mask green-teal
  ctx.fillStyle = '#0d3d2f';
  ctx.fillRect(0, 0, 1024, 768);

  // Subtle fiberglass weave grid
  ctx.strokeStyle = 'rgba(255,255,255,0.03)';
  ctx.lineWidth = 1;
  for (let x = 0; x < 1024; x += 16) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 768);
    ctx.stroke();
  }
  for (let y = 0; y < 768; y += 16) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(1024, y);
    ctx.stroke();
  }

  // Copper ground plane zones under solder mask (lighter emerald)
  ctx.fillStyle = '#155743';
  ctx.fillRect(40, 40, 944, 688);
  ctx.fillStyle = '#0d3d2f';
  ctx.fillRect(62, 62, 900, 644);

  // High-density copper trace buses radiating from MCU (center 480, 380) to connector (left x=80)
  ctx.strokeStyle = '#1f7a5c';
  ctx.lineWidth = 3;
  for (let i = 0; i < 28; i++) {
    const y0 = 110 + i * 20;
    const midX = 240 + (i % 7) * 18;
    const y1 = 230 + i * 11;
    ctx.beginPath();
    ctx.moveTo(75, y0);
    ctx.lineTo(midX, y0);
    ctx.lineTo(midX + 45, y1);
    ctx.lineTo(440, y1);
    ctx.stroke();
  }

  // Power driver traces to right-side MOSFET stage
  ctx.strokeStyle = '#248f6b';
  ctx.lineWidth = 5;
  for (let i = 0; i < 8; i++) {
    const y = 130 + i * 74;
    ctx.beginPath();
    ctx.moveTo(540, 260 + i * 32);
    ctx.lineTo(660, y);
    ctx.lineTo(890, y);
    ctx.stroke();
  }

  // ENIG Gold mounting & via pads
  ctx.fillStyle = '#d4af37';
  const corners: [number, number][] = [
    [55, 55], [969, 55], [55, 713], [969, 713],
  ];
  for (const [cx, cy] of corners) {
    ctx.beginPath();
    ctx.arc(cx, cy, 22, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#091118';
    ctx.beginPath();
    ctx.arc(cx, cy, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#d4af37';
  }

  // Connector pin solder rows (left edge)
  for (let row = 0; row < 3; row++) {
    for (let col = 0; col < 24; col++) {
      ctx.beginPath();
      ctx.arc(82 + row * 18, 108 + col * 23, 5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Scattered vias
  const rand = seededRandom(7731);
  for (let i = 0; i < 160; i++) {
    const vx = 140 + rand() * 780;
    const vy = 80 + rand() * 600;
    ctx.fillStyle = '#c9a23f';
    ctx.beginPath();
    ctx.arc(vx, vy, 3.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#0a221b';
    ctx.beginPath();
    ctx.arc(vx, vy, 1.4, 0, Math.PI * 2);
    ctx.fill();
  }

  // White industrial silkscreen outlines & labels
  ctx.strokeStyle = 'rgba(235,245,240,0.78)';
  ctx.lineWidth = 2;
  ctx.strokeRect(390, 290, 180, 180); // MCU U1 outline
  ctx.strokeRect(700, 110, 210, 540); // Power stage outline

  ctx.fillStyle = 'rgba(235,245,240,0.88)';
  ctx.font = 'bold 20px monospace';
  ctx.fillText('EMS-ME17 32-BIT CONTROLLER PCB REV 4.2', 200, 92);
  ctx.font = '16px monospace';
  ctx.fillText('U1: TC277 MCU', 405, 280);
  ctx.fillText('Q1-Q4: IGN IGBT / INJ DRV', 704, 100);
  ctx.fillText('J1: 64-PIN SENSORS / CAN', 148, 700);
  ctx.fillText('CAN_H / CAN_L 500kbps', 440, 700);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

/** Spark plug alumina ceramic body texture with blue industrial stripes & code */
export function createSparkCeramicTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(512, 512);
  ctx.fillStyle = '#f2f4f7';
  ctx.fillRect(0, 0, 512, 512);

  // Subtle ceramic glaze horizontal bands
  ctx.fillStyle = '#1e4e8c';
  ctx.fillRect(0, 180, 512, 18);
  ctx.fillRect(0, 208, 512, 8);

  ctx.fillStyle = '#1d3b66';
  ctx.font = 'bold 34px monospace';
  ctx.fillText('EMS-IR7  R', 60, 290);
  ctx.fillText('EMS-IR7  R', 310, 290);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Cast-aluminum ECU top cover laser-etched nameplate texture */
export function createEcuCoverLabelTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(512, 384);
  ctx.fillStyle = '#9aa5b1';
  ctx.fillRect(0, 0, 512, 384);

  // Brushed aluminum sheen lines
  ctx.fillStyle = 'rgba(255,255,255,0.08)';
  for (let y = 0; y < 384; y += 3) {
    ctx.fillRect(0, y, 512, 1);
  }

  // Dark anodized specification plate
  ctx.fillStyle = '#18202c';
  ctx.fillRect(46, 54, 420, 276);
  ctx.strokeStyle = '#64748b';
  ctx.lineWidth = 3;
  ctx.strokeRect(54, 62, 404, 260);

  // Header strip
  ctx.fillStyle = '#0ea5e9';
  ctx.fillRect(54, 62, 404, 44);

  ctx.fillStyle = '#0b111c';
  ctx.font = 'bold 24px monospace';
  ctx.fillText('EMS-LAB  MOTRONIC  ME17.8', 74, 92);

  ctx.fillStyle = '#e2e8f0';
  ctx.font = 'bold 20px monospace';
  ctx.fillText('ENGINE CONTROL UNIT · 12V', 74, 146);
  ctx.fillStyle = '#94a3b8';
  ctx.font = '16px monospace';
  ctx.fillText('P/N: 0 261 S08 412   HW: 4.2', 74, 184);
  ctx.fillText('MCU: 32-BIT TRICORE 200MHz', 74, 214);
  ctx.fillText('CAN: ISO 11898 500kbps', 74, 244);
  ctx.fillText('FIRE ORDER: 1-3-4-2  SEQ-EFI', 74, 274);

  // DataMatrix square mock
  ctx.fillStyle = '#cbd5e1';
  for (let r = 0; r < 7; r++) {
    for (let c = 0; c < 7; c++) {
      if ((r + c * 3) % 2 === 0 || r === 0 || c === 0) {
        ctx.fillRect(368 + c * 9, 130 + r * 9, 7, 7);
      }
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

/** Calibrated industrial dark lab workbench floor grid texture */
export function createLabFloorTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(1024, 1024);
  ctx.fillStyle = '#0d131d';
  ctx.fillRect(0, 0, 1024, 1024);

  // Minor grid (16 subdivisions)
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.055)';
  ctx.lineWidth = 1;
  for (let i = 0; i <= 1024; i += 32) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, 1024);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(1024, i);
    ctx.stroke();
  }

  // Major grid
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.14)';
  ctx.lineWidth = 2;
  for (let i = 0; i <= 1024; i += 256) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, 1024);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(1024, i);
    ctx.stroke();
  }

  // Calibration crosshairs at major intersections
  ctx.strokeStyle = 'rgba(125, 211, 252, 0.35)';
  ctx.lineWidth = 2;
  for (let x = 0; x <= 1024; x += 256) {
    for (let y = 0; y <= 1024; y += 256) {
      ctx.beginPath();
      ctx.moveTo(x - 10, y);
      ctx.lineTo(x + 10, y);
      ctx.moveTo(x, y - 10);
      ctx.lineTo(x, y + 10);
      ctx.stroke();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(8, 8);
  tex.anisotropy = 8;
  return tex;
}

/** Corrugated rubber / conduit bump texture */
export function createCorrugatedBumpTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(64, 256);
  const ribs = 24;
  const step = 256 / ribs;
  for (let i = 0; i < ribs; i++) {
    const y = i * step;
    const g = ctx.createLinearGradient(0, y, 0, y + step);
    g.addColorStop(0, '#1a1a1a');
    g.addColorStop(0.5, '#e8e8e8');
    g.addColorStop(1, '#1a1a1a');
    ctx.fillStyle = g;
    ctx.fillRect(0, y, 64, step + 0.5);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 6);
  return tex;
}
