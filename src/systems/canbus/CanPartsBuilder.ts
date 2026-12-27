import * as THREE from 'three';
import { CSS2DObject } from 'three/examples/jsm/renderers/CSS2DRenderer.js';
import { getOpticalGlowTexture } from '../../circuits/scene/circuitTextures';
import { createBeveledBlock, createHexBolt, enableShadows } from '../../geometry/primitives';
import { MaterialLibrary } from '../../materials/materialLibrary';
import { CAN_PARTS_CATALOG, CAN_TEST_POINTS } from './canCatalog';
import type { CanNodeId, CanTelemetry } from './canTypes';

export interface CanPartEntry {
  id: CanNodeId;
  root: THREE.Group;
  homePos: THREE.Vector3;
  explodeDir: THREE.Vector3;
  shellMeshes: THREE.Mesh[];
  labelObj: CSS2DObject;
  labelEl: HTMLDivElement;
  xray: boolean;
}

export interface CanBuiltScene {
  root: THREE.Group;
  parts: Map<CanNodeId, CanPartEntry>;
  testPointMeshes: Map<string, THREE.Mesh>;
  testPointBadges: Map<string, { obj: CSS2DObject; el: HTMLDivElement }>;
  probeRed: THREE.Group;
  probeBlack: THREE.Group;
  updateVisuals: (t: CanTelemetry, dt: number, showFlow: boolean) => void;
  disposeLabels: () => void;
}

const CAN_SHORT_NAMES: Record<CanNodeId, string> = {
  ecu_ecm: '0x100 发动机',
  ecu_abs: '0x180 制动ABS',
  ecu_eps: '0x220 转向EPS',
  ecu_bcm: '0x340 车身BCM',
  obd_dlc: 'OBD-II 16针座',
  term_r: '120Ω 终端电阻',
};

const TP_SHORT: Record<string, string> = {
  tp_obd_4: 'GND4',
  tp_obd_6: 'H-6',
  tp_obd_14: 'L-14',
  tp_ecm_can: 'ECM',
  tp_abs_can: 'ABS',
  tp_term_r2: 'R2',
};

function createProbeHandle(colorHex: number): THREE.Group {
  const g = new THREE.Group();
  const tip = new THREE.Mesh(
    new THREE.ConeGeometry(0.032, 0.34, 12),
    new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.95, roughness: 0.14 })
  );
  tip.rotation.x = Math.PI;
  tip.position.y = 0.17;
  const handle = new THREE.Mesh(
    new THREE.CylinderGeometry(0.068, 0.082, 0.85, 16),
    new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.38, metalness: 0.15 })
  );
  handle.position.y = 0.72;
  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(0.095, 0.022, 8, 16),
    new THREE.MeshBasicMaterial({ color: colorHex, toneMapped: false })
  );
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 0.32;
  g.add(tip, handle, ring);
  g.rotation.z = -0.32;
  g.visible = false;
  return g;
}

/** Creates an authentic 3D helical twisted-pair wire strand (CAN-H yellow + CAN-L green) */
function createTwistedPairSegment(
  start: THREE.Vector3,
  end: THREE.Vector3,
  twists: number,
  radius: number,
  matH: THREE.Material,
  matL: THREE.Material
): THREE.Group {
  const grp = new THREE.Group();
  const dir = new THREE.Vector3().subVectors(end, start);
  const len = dir.length();
  const forward = dir.clone().normalize();
  const up = Math.abs(forward.y) > 0.9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0);
  const right = new THREE.Vector3().crossVectors(forward, up).normalize();
  const orthoUp = new THREE.Vector3().crossVectors(right, forward).normalize();

  const ptsH: THREE.Vector3[] = [];
  const ptsL: THREE.Vector3[] = [];
  const steps = Math.max(24, Math.floor(twists * 10));
  for (let i = 0; i <= steps; i++) {
    const u = i / steps;
    const ang = u * twists * Math.PI * 2;
    const base = new THREE.Vector3().lerpVectors(start, end, u);
    const dx = Math.cos(ang) * radius;
    const dy = Math.sin(ang) * radius;
    ptsH.push(base.clone().addScaledVector(right, dx).addScaledVector(orthoUp, dy));
    ptsL.push(base.clone().addScaledVector(right, -dx).addScaledVector(orthoUp, -dy));
  }
  const tubeH = new THREE.Mesh(
    new THREE.TubeGeometry(new THREE.CatmullRomCurve3(ptsH), steps, 0.024, 8, false),
    matH
  );
  const tubeL = new THREE.Mesh(
    new THREE.TubeGeometry(new THREE.CatmullRomCurve3(ptsL), steps, 0.024, 8, false),
    matL
  );
  grp.add(tubeH, tubeL);
  void len;
  return grp;
}

/**
 * Constructs the flagship 3D Multi-ECU Automotive CAN Bus Network Diagnostic Bench:
 * - 4 Sculpted Cutaway Brushed-Aluminum ECU Nodes (ECM 0x100, ABS 0x180, EPS 0x220, BCM 0x340)
 * - Authentic Helical Twisted-Pair Yellow (CAN-H) & Green (CAN-L) Backbone + T-Stub Branches
 * - Trapezoidal SAE J1962 16-Pin OBD-II Diagnostic Connector with Highlighted Pin 6 & Pin 14
 * - Pluggable Dual 120-Ohm Termination Resistor Modules (R2 physically lifts/glows red when faulted!)
 * - Live Flying CAN Frame Packets + Interactive Non-Destructive Bitwise Arbitration Collision Animation!
 */
export function buildCanBusBench(mats: MaterialLibrary): CanBuiltScene {
  const root = new THREE.Group();
  root.name = 'can_bus_bench';

  const parts = new Map<CanNodeId, CanPartEntry>();
  const testPointMeshes = new Map<string, THREE.Mesh>();
  const testPointBadges = new Map<string, { obj: CSS2DObject; el: HTMLDivElement }>();
  const glowTex = getOpticalGlowTexture();

  const registerPart = (
    id: CanNodeId,
    pos: [number, number, number],
    explodeDir: [number, number, number],
    labelPos: [number, number, number]
  ): CanPartEntry => {
    const g = new THREE.Group();
    g.name = `can_part_${id}`;
    g.position.set(pos[0], pos[1], pos[2]);
    g.userData.partId = id;

    const spec = CAN_PARTS_CATALOG[id];
    const labelEl = document.createElement('div');
    labelEl.className = 'part-callout';
    labelEl.innerHTML = `<span class="pc-code">${spec.code}</span><span class="pc-name">${CAN_SHORT_NAMES[id]}</span>`;
    const labelObj = new CSS2DObject(labelEl);
    labelObj.position.set(labelPos[0], labelPos[1], labelPos[2]);
    g.add(labelObj);

    const entry: CanPartEntry = {
      id,
      root: g,
      homePos: new THREE.Vector3(...pos),
      explodeDir: new THREE.Vector3(...explodeDir),
      shellMeshes: [],
      labelObj,
      labelEl,
      xray: false,
    };
    parts.set(id, entry);
    root.add(g);
    return entry;
  };

  // =========================================================================
  // 0. INDUSTRIAL AUTOMOTIVE NETWORK DIAGNOSTIC BENCH BASE
  // =========================================================================
  const deck = new THREE.Mesh(createBeveledBlock(8.4, 0.16, 5.2, 0.12, 0.02), mats.benchFrameSteel);
  deck.position.set(0.1, 0.08, 0.1);
  deck.receiveShadow = true;
  root.add(deck);

  // Subtle metallic bus-backbone channel tray
  const busTray = new THREE.Mesh(createBeveledBlock(7.1, 0.08, 0.42, 0.04, 0.01), mats.anodizedDarkGray);
  busTray.position.set(0.05, 0.19, 0.25);
  busTray.receiveShadow = true;
  root.add(busTray);

  // Shared yellow CAN-H and green CAN-L insulated twisted-pair materials!
  const canHWireMat = new THREE.MeshStandardMaterial({
    color: 0xfacc15,
    roughness: 0.36,
    metalness: 0.12,
    emissive: new THREE.Color(0x000000),
    emissiveIntensity: 0,
  });
  const canLWireMat = new THREE.MeshStandardMaterial({
    color: 0x22c55e,
    roughness: 0.36,
    metalness: 0.12,
    emissive: new THREE.Color(0x000000),
    emissiveIntensity: 0,
  });

  // Main Helical Twisted-Pair Backbone (x = -3.15 .. +3.25, y = 0.56, z = 0.25)
  const backbone = createTwistedPairSegment(
    new THREE.Vector3(-3.15, 0.56, 0.25),
    new THREE.Vector3(3.25, 0.56, 0.25),
    22,
    0.042,
    canHWireMat,
    canLWireMat
  );
  root.add(backbone);

  // Standoff cable clips along backbone
  for (const cx of [-2.75, -0.92, 0.92, 2.75]) {
    const clip = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.09, 0.36, 12), mats.anodizedDarkGray);
    clip.position.set(cx, 0.36, 0.25);
    root.add(clip);
    // T-junction splice block
    const splice = new THREE.Mesh(createBeveledBlock(0.18, 0.14, 0.18, 0.03, 0.008), mats.connectorBlue);
    splice.position.set(cx, 0.56, 0.25);
    root.add(splice);
  }

  // =========================================================================
  // 1. FOUR SCULPTED CUTAWAY AUTOMOTIVE ECU NODES (ECM / ABS / EPS / BCM)
  // =========================================================================
  interface EcuVis {
    ledMat: THREE.MeshBasicMaterial;
    haloMat: THREE.SpriteMaterial;
    chipRingMat: THREE.MeshBasicMaterial;
    accentHex: number;
    stubGroup?: THREE.Group;
  }
  const ecuVisuals = new Map<'ecu_ecm' | 'ecu_abs' | 'ecu_eps' | 'ecu_bcm', EcuVis>();

  const ecuDefs: { id: 'ecu_ecm' | 'ecu_abs' | 'ecu_eps' | 'ecu_bcm'; x: number; accent: number; hasR1?: boolean }[] = [
    { id: 'ecu_ecm', x: -2.75, accent: 0x38bdf8, hasR1: true },
    { id: 'ecu_abs', x: -0.92, accent: 0x34d399 },
    { id: 'ecu_eps', x: 0.92, accent: 0xfbbf24 },
    { id: 'ecu_bcm', x: 2.75, accent: 0xc084fc },
  ];

  for (const d of ecuDefs) {
    const part = registerPart(d.id, [d.x, 0.58, -1.25], [d.x * 0.22, 0.8, -0.55], [0, 0.96, -0.1]);

    // Finned Die-Cast Aluminum ECU Enclosure Base
    const base = new THREE.Mesh(createBeveledBlock(1.36, 0.26, 1.18, 0.06, 0.015), mats.castAluminum);
    part.root.add(base);

    // Side cooling fins
    for (let f = -3; f <= 3; f++) {
      const fin = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.03, 0.055), mats.darkCastAluminum);
      fin.position.set(0, -0.02, f * 0.15);
      part.root.add(fin);
    }

    // Internal Green Automotive Multilayer PCB
    const pcb = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.04, 0.98), mats.ecuPcb);
    pcb.position.y = 0.16;
    part.root.add(pcb);

    // Main 32-bit Automotive MCU + High-Speed CAN Transceiver IC (TJA1050)
    const mcu = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.065, 0.34), mats.icPackage);
    mcu.position.set(-0.18, 0.21, -0.08);
    const transceiver = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.055, 0.16), mats.icPackage);
    transceiver.position.set(0.24, 0.21, 0.18);
    part.root.add(mcu, transceiver);

    // Glowing Transceiver Status Ring
    const chipRingMat = new THREE.MeshBasicMaterial({ color: d.accent, toneMapped: false });
    const chipRing = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.018, 8, 20), chipRingMat);
    chipRing.rotation.x = Math.PI / 2;
    chipRing.position.set(0.24, 0.25, 0.18);
    part.root.add(chipRing);

    // Embedded 120-Ohm R1 Terminator Resistor visible inside ECM!
    if (d.hasR1) {
      const rBody = new THREE.Mesh(
        new THREE.CylinderGeometry(0.055, 0.055, 0.26, 14),
        new THREE.MeshStandardMaterial({ color: 0xe7d2a8, roughness: 0.45 })
      );
      rBody.rotation.z = Math.PI / 2;
      rBody.position.set(-0.24, 0.23, 0.28);
      part.root.add(rBody);
    }

    // Front Waterproof Multi-Pin Connector Header
    const hdr = new THREE.Mesh(createBeveledBlock(0.54, 0.18, 0.18, 0.03, 0.008), mats.nylonBlack);
    hdr.position.set(0, 0.08, 0.62);
    part.root.add(hdr);

    // Transparent Cutaway Polycarbonate Lid + Corner Bolts
    const lid = new THREE.Mesh(
      createBeveledBlock(1.32, 0.22, 1.14, 0.05, 0.012),
      new THREE.MeshPhysicalMaterial({
        color: d.accent,
        transparent: true,
        opacity: 0.2,
        roughness: 0.14,
        depthWrite: false,
      })
    );
    lid.position.y = 0.26;
    part.root.add(lid);
    part.shellMeshes.push(lid);

    for (const bx of [-0.56, 0.56]) {
      for (const bz of [-0.46, 0.46]) {
        const bolt = createHexBolt(0.026, 0.032, mats.stainlessSteel);
        bolt.position.set(bx, 0.15, bz);
        part.root.add(bolt);
      }
    }

    // Bright TX/RX Activity Beacon LED + Optical Halo
    const ledMat = new THREE.MeshBasicMaterial({ color: d.accent, toneMapped: false });
    const led = new THREE.Mesh(new THREE.SphereGeometry(0.06, 14, 14), ledMat);
    led.position.set(0.45, 0.34, 0.36);
    part.root.add(led);

    const haloMat = new THREE.SpriteMaterial({
      map: glowTex,
      color: d.accent,
      transparent: true,
      opacity: 0.85,
      blending: THREE.NormalBlending,
      depthWrite: false,
    });
    const halo = new THREE.Sprite(haloMat);
    halo.position.copy(led.position);
    halo.scale.set(0.55, 0.55, 1);
    part.root.add(halo);

    // Twisted-Pair T-Stub Drop Cable connecting ECU directly to Backbone!
    const stubMatH = d.id === 'ecu_abs' ? canHWireMat.clone() : canHWireMat;
    const stubMatL = d.id === 'ecu_abs' ? canLWireMat.clone() : canLWireMat;
    const stub = createTwistedPairSegment(
      new THREE.Vector3(d.x, 0.56, 0.25),
      new THREE.Vector3(d.x, 0.62, -0.62),
      6,
      0.036,
      stubMatH,
      stubMatL
    );
    root.add(stub);

    ecuVisuals.set(d.id, { ledMat, haloMat, chipRingMat, accentHex: d.accent, stubGroup: stub });
  }

  // =========================================================================
  // 2. SAE J1962 16-PIN TRAPEZOIDAL OBD-II DIAGNOSTIC CONNECTOR ('obd_dlc')
  // =========================================================================
  const obdPart = registerPart('obd_dlc', [0.1, 0.48, 1.85], [0, 0.65, 0.9], [0, -0.34, 0.72]);

  // Iconic Trapezoidal OBD-II Black Nylon Housing
  const obdShell = new THREE.Mesh(createBeveledBlock(1.42, 0.48, 0.56, 0.06, 0.015), mats.nylonBlack);
  obdPart.root.add(obdShell);
  obdPart.shellMeshes.push(obdShell);

  const obdFace = new THREE.Mesh(new THREE.BoxGeometry(1.26, 0.36, 0.08), mats.anodizedDarkGray);
  obdFace.position.set(0, 0.02, 0.26);
  obdPart.root.add(obdFace);

  // 2 Rows of 8 Gold-Plated OBD-II Contact Pins (16 Pins Total!)
  // Row 0 (top): Pins 1..8 -> Pin 6 is index 5 (CAN-H Yellow Ring!)
  // Row 1 (bot): Pins 9..16 -> Pin 14 is index 5 (CAN-L Green Ring!)
  for (let row = 0; row < 2; row++) {
    for (let col = 0; col < 8; col++) {
      const px = -0.525 + col * 0.15;
      const py = row === 0 ? 0.09 : -0.07;
      const pin = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.065, 0.14), mats.goldContact);
      pin.position.set(px, py, 0.29);
      obdPart.root.add(pin);

      // Highlight Pin 6 (CAN-H) and Pin 14 (CAN-L) with glowing marker collars!
      if (col === 5) {
        const ringCol = row === 0 ? 0xfacc15 : 0x22ff66;
        const collar = new THREE.Mesh(
          new THREE.TorusGeometry(0.062, 0.016, 8, 18),
          new THREE.MeshBasicMaterial({ color: ringCol, toneMapped: false })
        );
        collar.position.set(px, py, 0.35);
        obdPart.root.add(collar);
      }
    }
  }

  // Twisted-pair diagnostic drop cable from Backbone center to OBD-II DLC!
  const obdDrop = createTwistedPairSegment(
    new THREE.Vector3(0.1, 0.56, 0.25),
    new THREE.Vector3(0.1, 0.52, 1.58),
    8,
    0.038,
    canHWireMat,
    canLWireMat
  );
  root.add(obdDrop);

  // =========================================================================
  // 3. PLUGGABLE DUAL 120-OHM TERMINATION RESISTOR MODULE ('term_r')
  // =========================================================================
  const termPart = registerPart('term_r', [3.25, 0.58, 0.25], [0.85, 0.7, 0.2], [-0.15, 0.96, 0.35]);

  const termSocket = new THREE.Mesh(createBeveledBlock(0.56, 0.24, 0.56, 0.05, 0.012), mats.anodizedDarkGray);
  termPart.root.add(termSocket);

  // Removable 120Ω Plug Module (physically pops up + glows red when R2 is removed/open!)
  const termPlug = new THREE.Group();
  termPlug.position.y = 0.24;
  termPart.root.add(termPlug);

  const plugGlass = new THREE.Mesh(
    createBeveledBlock(0.46, 0.34, 0.46, 0.04, 0.01),
    new THREE.MeshPhysicalMaterial({
      color: 0x34d399,
      transparent: true,
      opacity: 0.26,
      roughness: 0.14,
      depthWrite: false,
    })
  );
  termPlug.add(plugGlass);
  termPart.shellMeshes.push(plugGlass);

  // Classic 120-Ohm Axial Ceramic Resistor with Color Bands (Brown-Red-Brown-Gold)!
  const rCyl = new THREE.Mesh(
    new THREE.CylinderGeometry(0.072, 0.072, 0.32, 16),
    new THREE.MeshStandardMaterial({ color: 0xead4aa, roughness: 0.45 })
  );
  rCyl.rotation.z = Math.PI / 2;
  termPlug.add(rCyl);
  const bandColors = [0x7c2d12, 0xef4444, 0x7c2d12, 0xeab308]; // 1 - 2 - ×10 - ±5% = 120Ω!
  bandColors.forEach((hex, idx) => {
    const band = new THREE.Mesh(
      new THREE.CylinderGeometry(0.076, 0.076, 0.028, 16),
      new THREE.MeshBasicMaterial({ color: hex })
    );
    band.rotation.z = Math.PI / 2;
    band.position.x = -0.095 + idx * 0.062;
    termPlug.add(band);
  });

  const termRingMat = new THREE.MeshBasicMaterial({ color: 0x22ff66, toneMapped: false });
  const termRing = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.022, 10, 24), termRingMat);
  termRing.rotation.x = Math.PI / 2;
  termRing.position.y = 0.18;
  termPlug.add(termRing);

  const termHaloMat = new THREE.SpriteMaterial({
    map: glowTex,
    color: 0x22ff66,
    transparent: true,
    opacity: 0.72,
    blending: THREE.NormalBlending,
    depthWrite: false,
  });
  const termHalo = new THREE.Sprite(termHaloMat);
  termHalo.position.set(0, 0.2, 0);
  termHalo.scale.set(0.7, 0.7, 1);
  termPlug.add(termHalo);

  // =========================================================================
  // 4. LIVE FLYING CAN DATA PACKETS & BITWISE ARBITRATION COLLISION ANIMATION!
  // =========================================================================
  const makePacketOrb = (colorHex: number) => {
    const g = new THREE.Group();
    const coreMat = new THREE.MeshBasicMaterial({ color: colorHex, toneMapped: false });
    const core = new THREE.Mesh(new THREE.CapsuleGeometry(0.062, 0.18, 8, 12), coreMat);
    core.rotation.z = Math.PI / 2;
    const haloMat = new THREE.SpriteMaterial({
      map: glowTex,
      color: colorHex,
      transparent: true,
      opacity: 0.92,
      blending: THREE.NormalBlending,
      depthWrite: false,
    });
    const halo = new THREE.Sprite(haloMat);
    halo.scale.set(0.62, 0.62, 1);
    g.add(core, halo);
    g.visible = false;
    root.add(g);
    return { g, coreMat, haloMat };
  };

  const trafficOrbs = [
    makePacketOrb(0x38bdf8),
    makePacketOrb(0x34d399),
    makePacketOrb(0xfbbf24),
    makePacketOrb(0xc084fc),
  ];

  // Arbitration Collision Drama Orbs: Cyan ECM 0x100 vs Violet BCM 0x340 + Gold Clash Ring!
  const arbEcmOrb = makePacketOrb(0x38bdf8);
  const arbBcmOrb = makePacketOrb(0xc084fc);
  const clashRingMat = new THREE.MeshBasicMaterial({ color: 0xfacc15, transparent: true, opacity: 0, toneMapped: false });
  const clashRing = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.036, 12, 28), clashRingMat);
  clashRing.position.set(0, 0.62, 0.25);
  clashRing.rotation.x = Math.PI / 2;
  clashRing.visible = false;
  root.add(clashRing);

  // =========================================================================
  // 5. SIX CLICKABLE YELLOW 3D TEST POINTS & VIRTUAL DMM PROBE HANDLES
  // =========================================================================
  const tpRingGeo = new THREE.TorusGeometry(0.11, 0.024, 10, 22);
  const tpCoreGeo = new THREE.SphereGeometry(0.052, 12, 12);

  for (const tp of CAN_TEST_POINTS) {
    const mesh = new THREE.Mesh(tpRingGeo, new THREE.MeshBasicMaterial({ color: 0xfacc15, toneMapped: false }));
    mesh.position.set(tp.worldPos[0], tp.worldPos[1], tp.worldPos[2]);
    mesh.rotation.x = Math.PI / 2;
    mesh.userData.testPointId = tp.id;

    const core = new THREE.Mesh(tpCoreGeo, new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false }));
    mesh.add(core);
    root.add(mesh);
    testPointMeshes.set(tp.id, mesh);

    const el = document.createElement('div');
    el.className = 'pin-badge pw-tp-badge';
    el.textContent = TP_SHORT[tp.id] ?? tp.id;
    const obj = new CSS2DObject(el);
    obj.position.set(tp.worldPos[0], tp.worldPos[1] + 0.19, tp.worldPos[2]);
    root.add(obj);
    testPointBadges.set(tp.id, { obj, el });
  }

  const probeRed = createProbeHandle(0xef4444);
  const probeBlack = createProbeHandle(0x1e293b);
  root.add(probeRed, probeBlack);

  for (const [id, entry] of parts) {
    enableShadows(entry.root, true, true);
    entry.root.traverse((obj) => {
      if (!obj.userData.testPointId) obj.userData.partId = id;
    });
  }

  let flowClock = 0;

  const updateVisuals = (t: CanTelemetry, dt: number, showFlow: boolean) => {
    const now = performance.now();
    flowClock += dt * (t.bitrateKbps === 500 ? 1.15 : 0.72);

    // 1. Pluggable 120Ω Terminator R2 physical lift + emerald/crimson ring!
    const targetPlugY = t.termR2Installed ? 0.24 : 0.62;
    termPlug.position.y += (targetPlugY - termPlug.position.y) * Math.min(1, dt * 10);
    termRingMat.color.setHex(t.termR2Installed ? 0x22ff66 : 0xff2222);
    termHaloMat.color.setHex(t.termR2Installed ? 0x22ff66 : 0xff2222);
    termHaloMat.opacity = t.termR2Installed ? 0.7 : 0.55 + 0.4 * Math.sin(now * 0.025);

    // 2. Backbone wire fault emissive pulse
    if (t.busOff) {
      const p = 0.5 + 0.5 * Math.sin(now * 0.02);
      canHWireMat.emissive.setHex(0xff2222);
      canHWireMat.emissiveIntensity = p * 0.9;
      canLWireMat.emissive.setHex(0xff2222);
      canLWireMat.emissiveIntensity = p * 0.9;
    } else if (t.ringingActive) {
      canHWireMat.emissive.setHex(0xf59e0b);
      canHWireMat.emissiveIntensity = 0.35 + 0.25 * Math.sin(now * 0.045);
      canLWireMat.emissive.setHex(0xf59e0b);
      canLWireMat.emissiveIntensity = 0.35 + 0.25 * Math.sin(now * 0.045);
    } else {
      canHWireMat.emissiveIntensity = 0;
      canLWireMat.emissiveIntensity = 0;
    }

    // 3. Per-ECU LED & Transceiver ring live status
    const nodeKeys: ('ecu_ecm' | 'ecu_abs' | 'ecu_eps' | 'ecu_bcm')[] = ['ecu_ecm', 'ecu_abs', 'ecu_eps', 'ecu_bcm'];
    nodeKeys.forEach((k, idx) => {
      const vis = ecuVisuals.get(k)!;
      const on = t.nodeOnline[k];
      if (!on) {
        vis.ledMat.color.setHex(0xff2222);
        vis.haloMat.color.setHex(0xff2222);
        vis.haloMat.opacity = 0.78;
        vis.chipRingMat.color.setHex(0xff2222);
      } else {
        const tx = t.activeTxNode === k;
        const blink = tx ? 0.75 + 0.25 * Math.sin(now * 0.04 + idx) : 0.32;
        vis.ledMat.color.setHex(vis.accentHex);
        vis.haloMat.color.setHex(vis.accentHex);
        vis.haloMat.opacity = blink;
        vis.chipRingMat.color.setHex(tx ? 0xffffff : vis.accentHex);
      }
      // Visually fade ABS branch stub when abs_branch_open!
      if (k === 'ecu_abs' && vis.stubGroup) {
        vis.stubGroup.visible = on || t.busOff;
      }
    });

    // 4. Live Flying CAN Data Packets OR Non-Destructive Bitwise Arbitration Collision Replay!
    if (!showFlow || t.busOff) {
      trafficOrbs.forEach((o) => { o.g.visible = false; });
      arbEcmOrb.g.visible = false;
      arbBcmOrb.g.visible = false;
      clashRing.visible = false;
      return;
    }

    if (t.arbitrationActive) {
      trafficOrbs.forEach((o) => { o.g.visible = false; });
      const u = t.arbitrationProgress; // 0..1
      arbEcmOrb.g.visible = true;
      arbBcmOrb.g.visible = true;

      // Phase 1 (0..0.38): Both ECM (left) and BCM (right) launch simultaneously toward center x=0!
      // Phase 2 (0.38..0.60): Collision arbitration bit-check at center (gold ring flashes!)
      // Phase 3 (0.60..1.0): BCM 0x340 backs off right in defeat; ECM 0x100 sails straight through to +2.8!
      if (u < 0.38) {
        const f = u / 0.38;
        arbEcmOrb.g.position.set(-2.75 + f * 2.65, 0.62, 0.25);
        arbBcmOrb.g.position.set(2.75 - f * 2.65, 0.62, 0.25);
        clashRing.visible = false;
      } else if (u < 0.6) {
        const f = (u - 0.38) / 0.22;
        arbEcmOrb.g.position.set(-0.1, 0.62, 0.25);
        arbBcmOrb.g.position.set(0.1 + f * 0.22, 0.62, 0.25);
        clashRing.visible = true;
        clashRing.scale.setScalar(0.8 + f * 0.9);
        clashRingMat.opacity = 1 - f * 0.5;
      } else {
        const f = (u - 0.6) / 0.4;
        arbEcmOrb.g.position.set(-0.1 + f * 3.05, 0.62, 0.25); // ECM 0x100 WINS unimpeded!
        arbBcmOrb.g.position.set(0.32 + f * 2.43, 0.62, 0.25 - f * 0.65); // BCM retreats to listen!
        clashRing.visible = false;
      }
    } else {
      arbEcmOrb.g.visible = false;
      arbBcmOrb.g.visible = false;
      clashRing.visible = false;

      const onlineCols: number[] = [];
      if (t.nodeOnline.ecu_ecm) onlineCols.push(0x38bdf8);
      if (t.nodeOnline.ecu_abs) onlineCols.push(0x34d399);
      if (t.nodeOnline.ecu_eps) onlineCols.push(0xfbbf24);
      if (t.nodeOnline.ecu_bcm) onlineCols.push(0xc084fc);

      trafficOrbs.forEach((o, i) => {
        if (onlineCols.length === 0) {
          o.g.visible = false;
          return;
        }
        o.g.visible = true;
        const col = t.ringingActive && i % 2 === 1 ? 0xf59e0b : onlineCols[i % onlineCols.length];
        o.coreMat.color.setHex(col);
        o.haloMat.color.setHex(col);
        const dir = i % 2 === 0 ? 1 : -1;
        const u = (flowClock * 0.55 + i * 0.25) % 1;
        const x = dir > 0 ? -3.0 + u * 6.0 : 3.0 - u * 6.0;
        const jitterY = t.ringingActive ? Math.sin(now * 0.08 + i * 2) * 0.08 : 0;
        o.g.position.set(x, 0.62 + jitterY, 0.25);
      });
    }
  };

  const disposeLabels = () => {
    for (const entry of parts.values()) entry.labelEl.remove();
    for (const b of testPointBadges.values()) b.el.remove();
  };

  return {
    root,
    parts,
    testPointMeshes,
    testPointBadges,
    probeRed,
    probeBlack,
    updateVisuals,
    disposeLabels,
  };
}
