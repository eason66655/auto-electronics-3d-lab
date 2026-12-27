import * as THREE from 'three';
import {
  createAutomotiveConnector,
  createBeveledBlock,
  createHexBolt,
  enableShadows,
  tagPartId,
} from '../../../geometry/primitives';
import type { MaterialLibrary } from '../../../materials/materialLibrary';
import type { LabPartHandle, PartMetadata, SubExplodeBinding } from '../../../types/lab';

export interface ECUBuildResult {
  handle: LabPartHandle;
  statusLedMat: THREE.MeshStandardMaterial;
  connectorWorldAnchor: THREE.Vector3;
}

/**
 * Builds an automotive-grade Motronic ME17 Engine Control Unit (ECU):
 * - Die-cast finned aluminum heatsink housing + mounting brackets
 * - Removable laser-etched top aluminum cover (with 4 corner hex screws)
 * - High-density multi-layer PCB populated with 32-bit QFP-144 MCU,
 *   4x D2PAK power MOSFET/IGBT drivers, electrolytic caps, crystal,
 *   CAN transceiver, SMD passives & live pulsing diagnostic LED
 * - Dual waterproof 64+32 Pin automotive locking header with cam latch
 */
export function buildECU(mats: MaterialLibrary, meta: PartMetadata): ECUBuildResult {
  const root = new THREE.Group();
  root.name = 'part_ecu';

  // Positioned on the right-side lab stand bracket facing viewer cleanly
  root.position.set(3.15, 0.56, 0.08);
  root.rotation.set(0.28, -0.35, -0.05);

  const shellMeshes: THREE.Mesh[] = [];
  const subExplodes: SubExplodeBinding[] = [];

  // =========================================================================
  // 1. DIE-CAST ALUMINUM HEATSINK BASE HOUSING
  // =========================================================================
  const baseGroup = new THREE.Group();

  const lowerTray = new THREE.Mesh(
    createBeveledBlock(1.48, 0.14, 1.12, 0.06, 0.015),
    mats.darkCastAluminum
  );
  lowerTray.position.y = -0.14;
  baseGroup.add(lowerTray);

  // Perimeter raised casting wall (4 sides)
  const wallFront = new THREE.Mesh(createBeveledBlock(1.48, 0.22, 0.07, 0.02, 0.008), mats.darkCastAluminum);
  wallFront.position.set(0, 0.0, 0.525);
  const wallBack = new THREE.Mesh(createBeveledBlock(1.48, 0.22, 0.07, 0.02, 0.008), mats.darkCastAluminum);
  wallBack.position.set(0, 0.0, -0.525);
  const wallRight = new THREE.Mesh(createBeveledBlock(0.07, 0.22, 1.02, 0.02, 0.008), mats.darkCastAluminum);
  wallRight.position.set(0.705, 0.0, 0);
  baseGroup.add(wallFront, wallBack, wallRight);

  // 10 Underside Heatsink Cooling Fins
  for (let i = 0; i < 10; i++) {
    const fz = -0.45 + i * 0.1;
    const fin = new THREE.Mesh(
      new THREE.BoxGeometry(1.36, 0.1, 0.024),
      mats.castAluminum
    );
    fin.position.set(0, -0.24, fz);
    baseGroup.add(fin);
  }

  // 4 Vibration-Isolated Corner Mounting Ears with rubber grommets
  const earCoords: [number, number][] = [
    [-0.78, -0.42], [-0.78, 0.42],
    [0.78, -0.42], [0.78, 0.42],
  ];
  for (const [ex, ez] of earCoords) {
    const ear = new THREE.Mesh(
      createBeveledBlock(0.22, 0.09, 0.22, 0.06, 0.008),
      mats.castAluminum
    );
    ear.position.set(ex, -0.14, ez);
    baseGroup.add(ear);

    const grommet = new THREE.Mesh(
      new THREE.CylinderGeometry(0.065, 0.065, 0.12, 16),
      mats.nylonBlack
    );
    grommet.position.set(ex, -0.14, ez);
    baseGroup.add(grommet);
  }

  root.add(baseGroup);

  // =========================================================================
  // 2. INTERNAL MULTI-LAYER PCB + 3D ELECTRONIC COMPONENTS (Explodes upward!)
  // =========================================================================
  const pcbGroup = new THREE.Group();
  pcbGroup.position.set(0.02, -0.02, 0);

  // FR-4 PCB Substrate with custom detailed traces/pads/silkscreen texture
  const pcbBoard = new THREE.Mesh(
    new THREE.BoxGeometry(1.3, 0.036, 0.96),
    [
      mats.nylonBlack,
      mats.nylonBlack,
      mats.ecuPcb,
      mats.ecuPcb,
      mats.nylonBlack,
      mats.nylonBlack,
    ]
  );
  pcbGroup.add(pcbBoard);

  // --- U1: 32-Bit TriCore QFP-144 MCU Package with 4-side Gull-Wing Leads ---
  const mcuGroup = new THREE.Group();
  mcuGroup.position.set(0.02, 0.045, 0.0);

  const mcuBody = new THREE.Mesh(
    createBeveledBlock(0.28, 0.046, 0.28, 0.012, 0.006),
    mats.icPackage
  );
  mcuGroup.add(mcuBody);

  // Laser pin-1 dot on MCU
  const pinDot = new THREE.Mesh(
    new THREE.CylinderGeometry(0.015, 0.015, 0.004, 12),
    mats.solderSilver
  );
  pinDot.position.set(-0.095, 0.025, -0.095);
  mcuGroup.add(pinDot);

  // Fine metallic leads along all 4 sides of MCU
  const leadGeomH = new THREE.BoxGeometry(0.038, 0.009, 0.009);
  const leadGeomV = new THREE.BoxGeometry(0.009, 0.009, 0.038);
  for (let k = -6; k <= 6; k++) {
    const off = k * 0.019;
    const lLeft = new THREE.Mesh(leadGeomH, mats.solderSilver);
    lLeft.position.set(-0.155, -0.01, off);
    const lRight = new THREE.Mesh(leadGeomH, mats.solderSilver);
    lRight.position.set(0.155, -0.01, off);
    const lTop = new THREE.Mesh(leadGeomV, mats.solderSilver);
    lTop.position.set(off, -0.01, -0.155);
    const lBot = new THREE.Mesh(leadGeomV, mats.solderSilver);
    lBot.position.set(off, -0.01, 0.155);
    mcuGroup.add(lLeft, lRight, lTop, lBot);
  }
  pcbGroup.add(mcuGroup);

  // --- Q1–Q4: D2PAK Power MOSFET / IGBT Injector & Ignition Drivers ---
  for (let i = 0; i < 4; i++) {
    const qz = -0.3 + i * 0.2;
    const mosfet = new THREE.Group();
    mosfet.position.set(0.42, 0.04, qz);

    // Copper thermal tab soldered to PCB
    const tab = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.014, 0.13), mats.solderSilver);
    tab.position.set(0.02, -0.014, 0);
    mosfet.add(tab);

    // Molded epoxy power package
    const pkg = new THREE.Mesh(createBeveledBlock(0.11, 0.048, 0.12, 0.008, 0.004), mats.icPackage);
    pkg.position.set(-0.01, 0.006, 0);
    mosfet.add(pkg);

    // 3 power legs
    for (const lz of [-0.036, 0, 0.036]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.01, 0.014), mats.solderSilver);
      leg.position.set(-0.085, -0.012, lz);
      mosfet.add(leg);
    }
    pcbGroup.add(mosfet);
  }

  // --- 4x Aluminum SMD Electrolytic Filter Capacitors ---
  const capCoords: [number, number, number][] = [
    [-0.32, 0.08, -0.32],
    [-0.16, 0.08, -0.32],
    [0.24, 0.07, -0.34],
    [0.24, 0.07, 0.34],
  ];
  for (const [cx, cy, cz] of capCoords) {
    const cap = new THREE.Mesh(
      new THREE.CylinderGeometry(0.058, 0.058, 0.125, 20),
      mats.stainlessSteel
    );
    cap.position.set(cx, cy, cz);
    pcbGroup.add(cap);

    const capBase = new THREE.Mesh(new THREE.BoxGeometry(0.125, 0.02, 0.125), mats.nylonBlack);
    capBase.position.set(cx, 0.025, cz);
    pcbGroup.add(capBase);

    const polarity = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.006, 0.08), mats.connectorBlue);
    polarity.position.set(cx - 0.025, cy + 0.064, cz);
    pcbGroup.add(polarity);
  }

  // --- CAN Transceiver SOIC-8, Power Regulator IC & 20MHz Quartz Crystal ---
  const canIc = new THREE.Mesh(createBeveledBlock(0.12, 0.032, 0.08, 0.006, 0.003), mats.icPackage);
  canIc.position.set(-0.24, 0.035, 0.28);
  pcbGroup.add(canIc);

  const crystal = new THREE.Mesh(createBeveledBlock(0.09, 0.028, 0.05, 0.012, 0.004), mats.chromePlated);
  crystal.position.set(-0.02, 0.032, 0.24);
  pcbGroup.add(crystal);

  // Shielded SMD Power Choke Inductor
  const choke = new THREE.Mesh(createBeveledBlock(0.14, 0.075, 0.14, 0.015, 0.006), mats.magnetDark);
  choke.position.set(0.22, 0.055, -0.14);
  pcbGroup.add(choke);

  // Dense SMD Resistor & MLCC Capacitor Arrays for realistic electronics density
  const smdCapGeom = new THREE.BoxGeometry(0.038, 0.018, 0.022);
  for (let i = 0; i < 16; i++) {
    const sx = -0.34 + (i % 8) * 0.06;
    const sz = i < 8 ? -0.14 : 0.14;
    if (Math.abs(sx) < 0.16) continue;
    const smd = new THREE.Mesh(smdCapGeom, i % 2 === 0 ? mats.brass : mats.icPackage);
    smd.position.set(sx, 0.026, sz);
    pcbGroup.add(smd);
  }

  // Live MCU Heartbeat Diagnostic LED (pulsed in simulation loop)
  const statusLedMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x38bdf8,
    emissiveIntensity: 1.6,
    roughness: 0.2,
    clippingPlanes: mats.clippingPlanes,
  });
  const statusLed = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.024, 0.028), statusLedMat);
  statusLed.position.set(-0.18, 0.032, 0.08);
  pcbGroup.add(statusLed);

  // --- Dual Waterproof Automotive 64-Pin + 32-Pin Header Assembly ---
  const headerGroup = new THREE.Group();
  headerGroup.position.set(-0.68, 0.05, 0);

  const connMain = createAutomotiveConnector(
    16,
    0.52,
    0.22,
    0.26,
    mats.nylonBlack,
    mats.connectorBlue,
    mats.goldContact
  );
  connMain.rotation.y = -Math.PI / 2;
  connMain.position.set(-0.08, 0.02, -0.18);
  headerGroup.add(connMain);

  const connAux = createAutomotiveConnector(
    12,
    0.34,
    0.22,
    0.26,
    mats.connectorGray,
    mats.connectorRed,
    mats.goldContact
  );
  connAux.rotation.y = -Math.PI / 2;
  connAux.position.set(-0.08, 0.02, 0.28);
  headerGroup.add(connAux);

  // Cam-locking lever arm on ECU harness plug
  const latchArm = new THREE.Mesh(
    createBeveledBlock(0.05, 0.045, 0.56, 0.01, 0.004),
    mats.connectorRed
  );
  latchArm.position.set(-0.14, 0.15, -0.18);
  headerGroup.add(latchArm);

  pcbGroup.add(headerGroup);
  root.add(pcbGroup);

  // =========================================================================
  // 3. REMOVABLE CAST-ALUMINUM TOP COVER WITH LASER-ETCHED PLATE (Explodes UP)
  // =========================================================================
  const coverGroup = new THREE.Group();
  coverGroup.position.set(0, 0.14, 0);

  const coverShell = new THREE.Mesh(
    createBeveledBlock(1.48, 0.075, 1.12, 0.06, 0.015),
    mats.castAluminum
  );
  shellMeshes.push(coverShell);
  coverGroup.add(coverShell);

  // Top laser-etched Motronic ME17 nameplate
  const nameplate = new THREE.Mesh(
    new THREE.PlaneGeometry(1.16, 0.86),
    mats.ecuCoverPlate
  );
  nameplate.rotation.x = -Math.PI / 2;
  nameplate.position.y = 0.04;
  shellMeshes.push(nameplate);
  coverGroup.add(nameplate);

  // 4 Stainless Corner Cover Screws
  for (const [sx, sz] of [[-0.63, -0.45], [-0.63, 0.45], [0.63, -0.45], [0.63, 0.45]]) {
    const screw = createHexBolt(0.036, 0.032, mats.stainlessSteel);
    screw.position.set(sx, 0.036, sz);
    coverGroup.add(screw);
  }

  root.add(coverGroup);

  // Internal sub-assembly explode choreography:
  // Cover lifts high first, PCB rises midway so every IC & trace is showcased!
  subExplodes.push(
    {
      object: coverGroup,
      basePos: coverGroup.position.clone(),
      offset: new THREE.Vector3(0, 0.92, 0),
      startT: 0,
      endT: 0.75,
    },
    {
      object: pcbGroup,
      basePos: pcbGroup.position.clone(),
      offset: new THREE.Vector3(0, 0.36, 0),
      startT: 0.25,
      endT: 1.0,
    }
  );

  enableShadows(root, true, true);
  tagPartId(root, meta.id);

  // Compute connector world anchor for wiring harness convergence
  root.updateMatrixWorld(true);
  const connectorWorldAnchor = new THREE.Vector3(-0.82, 0.06, 0.0).applyMatrix4(root.matrixWorld);

  const handle: LabPartHandle = {
    id: meta.id,
    meta,
    root,
    shellMeshes,
    labelAnchor: new THREE.Vector3(-0.1, 0.45, 0),
    assemblyBasePos: root.position.clone(),
    assemblyExplodeOffset: new THREE.Vector3(0.55, 0.22, 0.2),
    subExplodes,
    visible: true,
    xray: false,
    localExplode: 0,
  };

  return { handle, statusLedMat, connectorWorldAnchor };
}
