import * as THREE from 'three';

/**
 * High-resolution procedural CanvasTextures for photorealistic 3D electronic components:
 * laser-etched IC markings, electrolytic capacitor sleeves, automotive relay pinout caps,
 * AGM battery badges, MCU PCB silkscreens, copper windings, and refined graphite ESD mat.
 */

function createCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  if (!ctx) throw new Error('2D canvas unavailable');
  return [c, ctx];
}

/** Tactile Matte Laboratory ESD Antistatic Silicone Mat with X/Y Metric Ruler & Micro-Grain */
export function createRefinedEsdMatTexture(): THREE.CanvasTexture {
  const [c, ctx] = createCanvas(1024, 512);

  // Restrained low-saturation industrial ESD sage-teal (avoids cartoon green)
  const grad = ctx.createRadialGradient(512, 256, 70, 512, 256, 650);
  grad.addColorStop(0, '#1e4b45');
  grad.addColorStop(0.65, '#173d38');
  grad.addColorStop(1, '#112e2b');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 1024, 512);

  // Fine matte silicone micro-pebble speckle
  for (let i = 0; i < 4200; i++) {
    const x = (i * 197 + 13) % 1024;
    const y = (i * 89 + 7) % 512;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.022)' : 'rgba(0,0,0,0.035)';
    ctx.fillRect(x, y, 2, 2);
  }

  // Subtle perimeter contact-shadow vignette inside raised mat lip
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.32)';
  ctx.lineWidth = 14;
  ctx.strokeRect(7, 7, 1010, 498);

  // Precision 1cm technical gridlines (soft pale mint)
  ctx.strokeStyle = 'rgba(209, 250, 229, 0.09)';
  ctx.lineWidth = 1;
  for (let x = 32; x <= 992; x += 32) {
    ctx.beginPath();
    ctx.moveTo(x, 38);
    ctx.lineTo(x, 470);
    ctx.stroke();
  }
  for (let y = 38; y <= 470; y += 32) {
    ctx.beginPath();
    ctx.moveTo(32, y);
    ctx.lineTo(992, y);
    ctx.stroke();
  }

  // Major 2cm crosshairs
  ctx.strokeStyle = 'rgba(236, 253, 245, 0.22)';
  ctx.lineWidth = 1.25;
  for (let x = 64; x <= 960; x += 64) {
    for (let y = 70; y <= 454; y += 64) {
      ctx.beginPath();
      ctx.moveTo(x - 4.5, y);
      ctx.lineTo(x + 4.5, y);
      ctx.moveTo(x, y - 4.5);
      ctx.lineTo(x, y + 4.5);
      ctx.stroke();
    }
  }

  // Perimeter silkscreen frame + bottom & left millimeter/centimeter ruler scales
  ctx.strokeStyle = 'rgba(236, 253, 245, 0.28)';
  ctx.lineWidth = 1.6;
  ctx.strokeRect(26, 24, 972, 464);

  ctx.fillStyle = 'rgba(236, 253, 245, 0.56)';
  ctx.font = '600 10px monospace';
  for (let mm = 0; mm <= 150; mm++) {
    const x = 32 + mm * 6.4;
    if (x > 985) break;
    const isCm = mm % 10 === 0;
    const isHalf = mm % 5 === 0;
    const tickH = isCm ? 11 : isHalf ? 7 : 4;
    ctx.fillRect(x, 488 - tickH, isCm ? 1.4 : 0.9, tickH);
    if (isCm && mm <= 100) {
      ctx.fillText(`${mm / 10}`, x + 3, 481);
    }
  }
  for (let cm = 0; cm <= 13; cm++) {
    const y = 468 - cm * 32;
    if (y < 34) break;
    ctx.fillRect(26, y, cm % 5 === 0 ? 10 : 5, 1.3);
  }
  ctx.fillText('AUTOLAB ESD SAFE · 10⁶–10⁹ Ω/sq · 500°C', 710, 481);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

/** Procedural fine silicone micro-pebble bump map for tactile ESD mat */
export function createEsdMatBumpTexture(): THREE.CanvasTexture {
  const [c, ctx] = createCanvas(256, 256);
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 6500; i++) {
    const x = (i * 97 + 17) % 256;
    const y = (i * 53 + 29) % 256;
    const v = 108 + ((i * 31) % 44);
    ctx.fillStyle = `rgb(${v},${v},${v})`;
    ctx.fillRect(x, y, 2, 2);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(8, 5);
  return tex;
}

/** Natural horizontal oak grain bump map for studio workbench tabletop */
export function createWoodBumpTexture(): THREE.CanvasTexture {
  const [c, ctx] = createCanvas(256, 256);
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y++) {
    const g = 115 + Math.round(Math.sin(y * 0.22) * 14 + Math.cos(y * 0.07) * 10);
    ctx.fillStyle = `rgb(${g},${g},${g})`;
    ctx.fillRect(0, y, 256, 1);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 2);
  return tex;
}

/** Warm Natural Walnut / Oak Studio Workbench Desk Wood Texture */
export function createWoodBenchTexture(): THREE.CanvasTexture {
  const [c, ctx] = createCanvas(512, 512);
  ctx.fillStyle = '#4e3829';
  ctx.fillRect(0, 0, 512, 512);

  // Natural horizontal wood planks & subtle grain fibers
  for (let y = 0; y < 512; y += 2) {
    const wave = Math.sin(y * 0.09) * 10 + Math.cos(y * 0.025) * 14;
    const shade = Math.max(0, Math.min(255, 76 + Math.round(wave)));
    ctx.fillStyle = `rgba(${shade + 18}, ${shade - 4}, ${shade - 22}, 0.45)`;
    ctx.fillRect(0, y, 512, 2);
  }
  // Subtle plank seams
  ctx.fillStyle = 'rgba(24, 15, 10, 0.35)';
  for (let p = 128; p < 512; p += 128) {
    ctx.fillRect(0, p, 512, 2);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 2);
  return tex;
}

/** Laser-etched DIP IC / TO-220 top marking texture */
export function createIcSilkscreenTexture(
  partCode: string,
  subText: string,
  accentHex = '#38bdf8'
): THREE.CanvasTexture {
  const [c, ctx] = createCanvas(256, 160);

  // Matte black epoxy finish with micro-grain
  ctx.fillStyle = '#191e26';
  ctx.fillRect(0, 0, 256, 160);
  ctx.fillStyle = 'rgba(255,255,255,0.025)';
  for (let i = 0; i < 420; i++) {
    ctx.fillRect((i * 73) % 256, (i * 41) % 160, 2, 2);
  }

  // Pin-1 laser index dot on bottom-left
  ctx.fillStyle = 'rgba(226, 232, 240, 0.72)';
  ctx.beginPath();
  ctx.arc(28, 130, 8, 0, Math.PI * 2);
  ctx.fill();

  // Thin color-coded family accent bar
  ctx.fillStyle = accentHex;
  ctx.fillRect(18, 16, 220, 5);

  // Laser-etched light-gray industrial marking
  ctx.fillStyle = '#d4dce6';
  ctx.font = 'bold 34px monospace';
  ctx.fillText(partCode, 22, 76);

  ctx.fillStyle = '#8b99ac';
  ctx.font = '600 17px monospace';
  ctx.fillText(subText, 22, 108);

  ctx.fillStyle = '#5c6b7e';
  ctx.font = '13px monospace';
  ctx.fillText('2648 AUTO-GRADE', 56, 136);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/** Glossy aluminum electrolytic capacitor cylindrical jacket with polarity stripe */
export function createElectrolyticSleeveTexture(labelText = '470μF 25V'): THREE.CanvasTexture {
  const [c, ctx] = createCanvas(512, 256);

  // Deep metallic cobalt-navy sleeve
  const g = ctx.createLinearGradient(0, 0, 512, 0);
  g.addColorStop(0, '#0f203c');
  g.addColorStop(0.45, '#193560');
  g.addColorStop(1, '#0d1b33');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 512, 256);

  // Silver polarity stripe centered around +X side (u ≈ 0.25 in Three.js Cylinder UV)
  ctx.fillStyle = '#dce4ee';
  ctx.fillRect(102, 0, 56, 256);

  // Minus signs down the negative stripe
  ctx.fillStyle = '#17253d';
  ctx.font = 'bold 34px monospace';
  for (let y = 44; y < 245; y += 54) {
    ctx.fillRect(118, y - 8, 24, 7);
  }

  // Printed specs on opposite side
  ctx.fillStyle = '#cbd5e1';
  ctx.font = 'bold 28px monospace';
  ctx.fillText(labelText, 210, 102);
  ctx.font = '600 20px monospace';
  ctx.fillStyle = '#94a3b8';
  ctx.fillText('105°C LOW-ESR', 210, 146);
  ctx.fillText('AUTO-ELEC', 210, 184);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Stamped aluminum cross-vent score top cap for electrolytic capacitors */
export function createCapVentTopTexture(): THREE.CanvasTexture {
  const [c, ctx] = createCanvas(128, 128);
  const g = ctx.createRadialGradient(64, 64, 4, 64, 64, 62);
  g.addColorStop(0, '#eef2f6');
  g.addColorStop(0.7, '#c2ccd8');
  g.addColorStop(1, '#8b97a6');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);

  // Stamped Y/K explosion relief score lines
  ctx.strokeStyle = 'rgba(40, 52, 68, 0.55)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(22, 64);
  ctx.lineTo(106, 64);
  ctx.moveTo(64, 22);
  ctx.lineTo(64, 106);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Automotive 12V AGM Battery front specification label */
export function createBatteryLabelTexture(): THREE.CanvasTexture {
  const [c, ctx] = createCanvas(512, 256);
  ctx.fillStyle = '#121720';
  ctx.fillRect(0, 0, 512, 256);

  ctx.fillStyle = '#b91c1c';
  ctx.fillRect(16, 16, 480, 56);

  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 30px monospace';
  ctx.fillText('AUTOLAB AGM · 12V 60Ah', 34, 54);

  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 3;
  ctx.strokeRect(16, 84, 480, 154);

  ctx.fillStyle = '#e2e8f0';
  ctx.font = 'bold 26px monospace';
  ctx.fillText('CCA 640A (EN) · 12.6V DC', 34, 134);
  ctx.fillStyle = '#94a3b8';
  ctx.font = '18px monospace';
  ctx.fillText('AUTOMOTIVE START-STOP BATTERY', 34, 174);
  ctx.fillText('(+) RED TERMINAL   (-) BLACK GND', 34, 212);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Automotive DIN 5-pin Relay transparent top etched pinout diagram */
export function createRelayTopCapTexture(): THREE.CanvasTexture {
  const [c, ctx] = createCanvas(256, 192);
  ctx.clearRect(0, 0, 256, 192);

  ctx.fillStyle = 'rgba(226, 232, 240, 0.86)';
  ctx.font = 'bold 18px monospace';
  ctx.fillText('12V 40A SPDT', 14, 28);

  ctx.strokeStyle = 'rgba(226, 232, 240, 0.72)';
  ctx.lineWidth = 2.5;
  // Coil box symbol (85-86)
  ctx.strokeRect(24, 58, 36, 72);
  ctx.beginPath();
  ctx.moveTo(24, 58);
  ctx.lineTo(60, 130);
  ctx.stroke();

  // Contact diagram (30 -> 87a / 87)
  ctx.beginPath();
  ctx.moveTo(118, 94);
  ctx.lineTo(154, 94);
  ctx.lineTo(192, 66);
  ctx.moveTo(194, 62);
  ctx.lineTo(226, 62);
  ctx.moveTo(194, 126);
  ctx.lineTo(226, 126);
  ctx.stroke();

  ctx.font = 'bold 16px monospace';
  ctx.fillText('85', 30, 50);
  ctx.fillText('86', 30, 152);
  ctx.fillText('30', 110, 84);
  ctx.fillText('87a', 194, 52);
  ctx.fillText('87', 200, 148);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Automotive MCU Breakout PCB texture with gold traces, mounting holes & pin silkscreen */
export function createMcuPcbTexture(): THREE.CanvasTexture {
  const [c, ctx] = createCanvas(256, 256);
  ctx.fillStyle = '#0f3968';
  ctx.fillRect(0, 0, 256, 256);

  // Subtle fiberglass copper bus lines
  ctx.strokeStyle = '#1b5a9e';
  ctx.lineWidth = 3;
  for (let i = 0; i < 10; i++) {
    ctx.beginPath();
    ctx.moveTo(40 + i * 19, 120);
    ctx.lineTo(40 + i * 19, 235);
    ctx.stroke();
  }

  // White PCB border & labels
  ctx.strokeStyle = 'rgba(226, 232, 240, 0.65)';
  ctx.lineWidth = 2;
  ctx.strokeRect(10, 10, 236, 236);

  ctx.fillStyle = '#e2e8f0';
  ctx.font = 'bold 16px monospace';
  ctx.fillText('AUTO-MCU32', 24, 34);
  ctx.font = 'bold 15px monospace';
  ctx.fillText('5V   GND  PWM  ADC', 24, 234);

  // Gold header pads
  ctx.fillStyle = '#e6be54';
  for (const x of [36, 94, 152, 210]) {
    ctx.beginPath();
    ctx.arc(x, 210, 9, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Mini Bench Power / Signal Generator OLED Faceplate texture */
export function createSourceFaceplateTexture(
  title: string,
  subtitle: string,
  accentHex: string
): THREE.CanvasTexture {
  const [c, ctx] = createCanvas(256, 160);
  ctx.fillStyle = '#171d26';
  ctx.fillRect(0, 0, 256, 160);

  // Brushed horizontal anodized lines
  ctx.fillStyle = 'rgba(255,255,255,0.03)';
  for (let y = 0; y < 160; y += 3) ctx.fillRect(0, y, 256, 1);

  // Recessed mini OLED bezel
  ctx.fillStyle = '#070c12';
  ctx.fillRect(16, 16, 224, 84);
  ctx.strokeStyle = accentHex;
  ctx.lineWidth = 2.5;
  ctx.strokeRect(16, 16, 224, 84);

  ctx.fillStyle = accentHex;
  ctx.font = 'bold 26px monospace';
  ctx.fillText(title, 28, 54);

  ctx.fillStyle = '#cbd5e1';
  ctx.font = '600 16px monospace';
  ctx.fillText(subtitle, 28, 84);

  // Polarity symbols above binding posts
  ctx.fillStyle = '#f87171';
  ctx.font = 'bold 24px monospace';
  ctx.fillText('+', 54, 138);
  ctx.fillStyle = '#94a3b8';
  ctx.fillText('-', 186, 138);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Striated enamelled copper coil winding texture for relays & inductors */
export function createMicroCopperCoilTexture(): THREE.CanvasTexture {
  const [c, ctx] = createCanvas(128, 256);
  const rows = 44;
  const h = 256 / rows;
  for (let i = 0; i < rows; i++) {
    const y = i * h;
    const g = ctx.createLinearGradient(0, y, 0, y + h);
    g.addColorStop(0, '#6a2e0e');
    g.addColorStop(0.42, '#dc803c');
    g.addColorStop(0.6, '#f4ad6c');
    g.addColorStop(1, '#5d250a');
    ctx.fillStyle = g;
    ctx.fillRect(0, y, 128, h + 0.5);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

/**
 * Photographic exponential-falloff radial glow sprite texture.
 * Replaces harsh translucent halo spheres on LEDs, halogen bulbs, spark arcs & signal pulses!
 */
let cachedOpticalGlowTex: THREE.CanvasTexture | null = null;
export function getOpticalGlowTexture(): THREE.CanvasTexture {
  if (cachedOpticalGlowTex) return cachedOpticalGlowTex;
  const [c, ctx] = createCanvas(128, 128);
  const grad = ctx.createRadialGradient(64, 64, 2, 64, 64, 62);
  grad.addColorStop(0.0, 'rgba(255, 255, 255, 1.0)');
  grad.addColorStop(0.18, 'rgba(255, 255, 255, 0.72)');
  grad.addColorStop(0.42, 'rgba(255, 255, 255, 0.25)');
  grad.addColorStop(0.72, 'rgba(255, 255, 255, 0.06)');
  grad.addColorStop(1.0, 'rgba(255, 255, 255, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  cachedOpticalGlowTex = tex;
  return tex;
}

/**
 * High-resolution 2048×1024 MB-102 Solderless Breadboard Top Silkscreen Texture:
 * Authentic a–e / f–j row letters, 1..30 column numbers, red (+) & blue (-) rail lines,
 * subtle satin ivory ABS grain & recessed DIP trough shading!
 */
export function createBreadboardTopTexture(): THREE.CanvasTexture {
  const [c, ctx] = createCanvas(2048, 1024);

  // Satin matte warm-ivory ABS plastic finish
  const bg = ctx.createLinearGradient(0, 0, 0, 1024);
  bg.addColorStop(0, '#f3f5f8');
  bg.addColorStop(0.5, '#eaeef3');
  bg.addColorStop(1, '#e4e9f0');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 2048, 1024);

  // Board dimensions in BreadboardBuilder: width = 32.4*P, depth = 18.0*P
  // Helper to convert board local (x/P, z/P) into UV pixel coords (u: -16.2..+16.2, v: -9.0..+9.0)
  const pxX = (colUnits: number) => ((colUnits + 16.2) / 32.4) * 2048;
  const pxY = (rowUnits: number) => ((rowUnits + 9.0) / 18.0) * 1024;

  // Subtle horizontal groove lines separating power rails from central terminal blocks
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.42)';
  ctx.lineWidth = 3;
  for (const rz of [-6.05, 6.05]) {
    ctx.beginPath();
    ctx.moveTo(24, pxY(rz));
    ctx.lineTo(2024, pxY(rz));
    ctx.stroke();
  }

  // Soft shaded center DIP IC channel
  ctx.fillStyle = '#dde3ec';
  ctx.fillRect(24, pxY(-0.75), 2000, pxY(0.75) - pxY(-0.75));
  ctx.strokeStyle = 'rgba(100, 116, 139, 0.35)';
  ctx.lineWidth = 2;
  ctx.strokeRect(24, pxY(-0.75), 2000, pxY(0.75) - pxY(-0.75));

  // Crisp Red (+) and Blue (-) power rail stripes & printed + / - polarity symbols
  const drawRailLine = (zUnits: number, color: string, sym: '+' | '-') => {
    const y = pxY(zUnits);
    ctx.fillStyle = color;
    ctx.fillRect(pxX(-13.0), y - 4, pxX(13.0) - pxX(-13.0), 8);
    ctx.font = 'bold 34px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(sym, pxX(-14.2), y);
    ctx.fillText(sym, pxX(14.2), y);
  };
  drawRailLine(-8.42, '#dc2626', '+');
  drawRailLine(-6.22, '#2563eb', '-');
  drawRailLine(6.22, '#dc2626', '+');
  drawRailLine(8.42, '#2563eb', '-');

  // Column numbers (1, 5, 10, 15, 20, 25, 30) centered cleanly between power rail stripes and rows a / j
  ctx.fillStyle = '#475569';
  ctx.font = 'bold 20px monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (let col = 0; col < 30; col++) {
    const num = col + 1;
    if (num === 1 || num % 5 === 0) {
      const cx = pxX(col - 14.5);
      ctx.fillText(String(num), cx, pxY(-5.91));
      ctx.fillText(String(num), cx, pxY(5.91));
    }
  }

  // Row letters (a..e, f..j) on both left & right margins!
  const rows: [string, number][] = [
    ['a', -5.5], ['b', -4.5], ['c', -3.5], ['d', -2.5], ['e', -1.5],
    ['f', 1.5], ['g', 2.5], ['h', 3.5], ['i', 4.5], ['j', 5.5],
  ];
  ctx.fillStyle = '#334155';
  ctx.font = 'bold 26px monospace';
  for (const [letter, rz] of rows) {
    const y = pxY(rz);
    ctx.fillText(letter, pxX(-15.35), y);
    ctx.fillText(letter, pxX(15.35), y);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}
