import * as THREE from 'three';
import { CSS2DObject } from 'three/examples/jsm/renderers/CSS2DRenderer.js';
import { getOpticalGlowTexture } from '../../circuits/scene/circuitTextures';
import {
  createBeveledBlock,
  createGearGeometry,
  createHelicalSpringGeometry,
  createHexBolt,
  enableShadows,
} from '../../geometry/primitives';
import { MaterialLibrary } from '../../materials/materialLibrary';
import { POWER_PARTS_CATALOG, POWER_TEST_POINTS } from './powerCatalog';
import type { PowerPartId, PowerTelemetry } from './powerTypes';

export interface PowerPartEntry {
  id: PowerPartId;
  root: THREE.Group;
  homePos: THREE.Vector3;
  explodeDir: THREE.Vector3;
  shellMeshes: THREE.Mesh[];
  labelObj: CSS2DObject;
  labelEl: HTMLDivElement;
  xray: boolean;
}

export interface PowerBuiltScene {
  root: THREE.Group;
  parts: Map<PowerPartId, PowerPartEntry>;
  testPointMeshes: Map<string, THREE.Mesh>;
  testPointBadges: Map<string, { obj: CSS2DObject; el: HTMLDivElement }>;
  probeRed: THREE.Group;
  probeBlack: THREE.Group;
  updateVisuals: (t: PowerTelemetry, dt: number, showFlow: boolean) => void;
  disposeLabels: () => void;
}

function makeCableCurve(pts: [number, number, number][]): THREE.CatmullRomCurve3 {
  return new THREE.CatmullRomCurve3(pts.map(([x, y, z]) => new THREE.Vector3(x, y, z)));
}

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

/**
 * Constructs the complete high-detail cutaway 3D Automotive Power & Starting System Test Bench:
 * - Cutaway 12V 60Ah AGM Battery (6 cells, PbO2/Pb plates, separators, busbars, magic eye)
 * - 68-Tooth Flywheel Ring Gear & Crank Serpentine Pulley + Flat Ribbed Belt
 * - Cutaway Solenoid-Engaged Reduction Starter (dual coils, sliding plunger, shift fork, 11T pinion)
 * - Cutaway 3-Phase Claw-Pole Alternator (12-pole rotor, U/V/W stator, 6-diode rectifier bridge)
 * - Rear IC Voltage Regulator & Twin Copper Slip-Ring Carbon Brush Pack
 * - Transparent-Lid Under-Hood Fuse Box (PDC) & 3-Pack Transparent DIN Relays
 * - Live Front Dash Warning Lamps + Halogen Load Headlamps + Heavy Bidirectional Flow Cables + 8 Test Points!
 */
export function buildPowerSystemBench(mats: MaterialLibrary): PowerBuiltScene {
  const root = new THREE.Group();
  root.name = 'power_system_bench';

  const parts = new Map<PowerPartId, PowerPartEntry>();
  const testPointMeshes = new Map<string, THREE.Mesh>();
  const testPointBadges = new Map<string, { obj: CSS2DObject; el: HTMLDivElement }>();

  const registerPart = (
    id: PowerPartId,
    pos: [number, number, number],
    explodeDir: [number, number, number],
    labelY: number
  ): PowerPartEntry => {
    const g = new THREE.Group();
    g.name = `power_part_${id}`;
    g.position.set(pos[0], pos[1], pos[2]);
    g.userData.partId = id;

    const spec = POWER_PARTS_CATALOG[id];
    const labelEl = document.createElement('div');
    labelEl.className = 'part-callout';
    labelEl.innerHTML = `<span class="pc-code">${spec.code}</span><span class="pc-name">${spec.name}</span>`;
    const labelObj = new CSS2DObject(labelEl);
    labelObj.position.set(0, labelY, 0);
    g.add(labelObj);

    const entry: PowerPartEntry = {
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
  // 0. INDUSTRIAL AUTOMOTIVE ELECTRICAL TEST BENCH BASE + LIVE FRONT DASH STRIP
  // =========================================================================
  const benchBase = new THREE.Mesh(createBeveledBlock(10.2, 0.28, 5.8, 0.14, 0.03), mats.anodizedDarkGray);
  benchBase.position.set(0, -0.14, -0.35);
  const benchTopPlate = new THREE.Mesh(createBeveledBlock(9.85, 0.05, 5.45, 0.1, 0.012), mats.benchFrameSteel);
  benchTopPlate.position.set(0, 0.01, -0.35);
  const frontCyanTrim = new THREE.Mesh(
    new THREE.BoxGeometry(9.6, 0.045, 0.05),
    new THREE.MeshBasicMaterial({ color: 0x38bdf8, toneMapped: false })
  );
  frontCyanTrim.position.set(0, 0.02, 2.42);
  root.add(benchBase, benchTopPlate, frontCyanTrim);

  // Corner machined rubber isolation feet
  for (const [fx, fz] of [[-4.7, -2.9], [4.7, -2.9], [-4.7, 2.2], [4.7, 2.2]]) {
    const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.26, 0.16, 18), mats.siliconeBoot);
    foot.position.set(fx, -0.36, fz);
    root.add(foot);
  }

  // Front Simulated Vehicle Headlight Load Pair + Dashboard Charge/Overcharge Indicator Jewels!
  const dashPod = new THREE.Mesh(createBeveledBlock(3.8, 0.34, 0.56, 0.06, 0.014), mats.anodizedDarkGray);
  dashPod.position.set(0, 0.2, 2.02);
  root.add(dashPod);

  const chargeLampMat = new THREE.MeshBasicMaterial({ color: 0x450a0a, toneMapped: false });
  const chargeLamp = new THREE.Mesh(new THREE.SphereGeometry(0.085, 16, 14), chargeLampMat);
  chargeLamp.position.set(-0.55, 0.39, 2.02);
  const chargeGlowMat = new THREE.SpriteMaterial({ map: getOpticalGlowTexture(), color: 0xff1e2d, transparent: true, opacity: 0, depthWrite: false, toneMapped: false });
  const chargeGlow = new THREE.Sprite(chargeGlowMat);
  chargeGlow.position.set(-0.55, 0.44, 2.02);
  chargeGlow.scale.set(0.95, 0.95, 1);

  const overLampMat = new THREE.MeshBasicMaterial({ color: 0x451a03, toneMapped: false });
  const overLamp = new THREE.Mesh(new THREE.SphereGeometry(0.085, 16, 14), overLampMat);
  overLamp.position.set(0.55, 0.39, 2.02);
  const overGlowMat = new THREE.SpriteMaterial({ map: getOpticalGlowTexture(), color: 0xff6b00, transparent: true, opacity: 0, depthWrite: false, toneMapped: false });
  const overGlow = new THREE.Sprite(overGlowMat);
  overGlow.position.set(0.55, 0.44, 2.02);
  overGlow.scale.set(0.95, 0.95, 1);

  // Twin automotive front headlight load mockups on dashPod flanks!
  const hlLensMat = new THREE.MeshPhysicalMaterial({ color: 0xdbeafe, emissive: 0xffd166, emissiveIntensity: 0, roughness: 0.12, transparent: true, opacity: 0.85 });
  const hlGlowMat = new THREE.SpriteMaterial({ map: getOpticalGlowTexture(), color: 0xffcf5c, transparent: true, opacity: 0, depthWrite: false, toneMapped: false });
  const hlSprites: THREE.Sprite[] = [];
  for (const hx of [-1.45, 1.45]) {
    const bezel = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.2, 0.24, 22), mats.stainlessSteel);
    bezel.rotation.x = Math.PI / 2;
    bezel.position.set(hx, 0.26, 2.22);
    const lens = new THREE.Mesh(new THREE.SphereGeometry(0.16, 20, 14, 0, Math.PI * 2, 0, Math.PI / 2), hlLensMat);
    lens.rotation.x = Math.PI / 2;
    lens.position.set(hx, 0.26, 2.32);
    const sp = new THREE.Sprite(hlGlowMat);
    sp.position.set(hx, 0.28, 2.48);
    sp.scale.set(1.5, 1.5, 1);
    hlSprites.push(sp);
    root.add(bezel, lens, sp);
  }
  const hlLight = new THREE.PointLight(0xffd275, 0, 4.2, 1.6);
  hlLight.position.set(0, 0.55, 2.55);
  root.add(chargeLamp, chargeGlow, overLamp, overGlow, hlLight);

  // =========================================================================
  // 1. CUTAWAY 12V 60Ah AGM BATTERY ([-3.5, 0, 0.8])
  // =========================================================================
  const bat = registerPart('battery', [-3.5, 0, 0.8], [-1.35, 0.55, 0.65], 1.75);
  // Outer polypropylene case with front cutaway opening!
  const batRear = new THREE.Mesh(createBeveledBlock(1.88, 1.06, 0.62, 0.06, 0.018), mats.nylonBlack);
  batRear.position.set(0, 0.54, -0.26);
  const batLeftWall = new THREE.Mesh(createBeveledBlock(0.14, 1.06, 1.14, 0.03, 0.012), mats.nylonBlack);
  batLeftWall.position.set(-0.87, 0.54, 0);
  const batRightWall = batLeftWall.clone();
  batRightWall.position.x = 0.87;
  const batFloor = new THREE.Mesh(createBeveledBlock(1.88, 0.12, 1.14, 0.04, 0.012), mats.nylonBlack);
  batFloor.position.set(0, 0.07, 0);
  // Crimson cutaway frame border along the open front window!
  const cutEdgeH = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.045, 0.045), mats.cutawaySectionRed);
  cutEdgeH.position.set(0, 0.14, 0.55);
  const cutEdgeTop = cutEdgeH.clone();
  cutEdgeTop.position.y = 1.04;
  for (const sx of [-0.82, 0.82]) {
    const cutEdgeV = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.92, 0.045), mats.cutawaySectionRed);
    cutEdgeV.position.set(sx, 0.59, 0.55);
    bat.root.add(cutEdgeV);
  }
  bat.shellMeshes.push(batRear, batLeftWall, batRightWall);
  bat.root.add(batRear, batLeftWall, batRightWall, batFloor, cutEdgeH, cutEdgeTop);

  // Internal 6 Series 2.1V Cells: alternating PbO2 dark brown positive + silver Pb negative plates + white AGM separators!
  const posPlateMat = new THREE.MeshStandardMaterial({ color: 0x5c2c16, roughness: 0.65, metalness: 0.3 });
  const negPlateMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.45, metalness: 0.72 });
  const agmSepMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.88, metalness: 0.02 });
  for (let cell = 0; cell < 6; cell++) {
    const cx = -0.68 + cell * 0.272;
    // Cell partition divider
    if (cell > 0) {
      const div = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.86, 0.96), mats.anodizedDarkGray);
      div.position.set(cx - 0.136, 0.54, 0.04);
      bat.root.add(div);
    }
    // 5 interleaved electrode plates per cell
    for (let pl = 0; pl < 5; pl++) {
      const px = cx - 0.088 + pl * 0.044;
      const plate = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.72, 0.82), pl % 2 === 0 ? posPlateMat : negPlateMat);
      plate.position.set(px, 0.52, 0.08);
      bat.root.add(plate);
      if (pl < 4) {
        const sep = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.74, 0.84), agmSepMat);
        sep.position.set(px + 0.022, 0.52, 0.08);
        bat.root.add(sep);
      }
    }
    // Top lead inter-cell series connector strap
    const strap = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.05, 0.12), mats.machinedSteel);
    strap.position.set(cx + (cell % 2 === 0 ? 0.05 : -0.05), 0.95, 0.26);
    bat.root.add(strap);
  }

  // Crimson AGM Top Lid + 6 vent caps + Optical Hydrometer "Magic Eye" + SAE Tapered Posts
  const batLid = new THREE.Mesh(createBeveledBlock(1.94, 0.14, 1.2, 0.06, 0.018), mats.valveCoverAnodized);
  batLid.position.set(0, 1.12, 0);
  bat.shellMeshes.push(batLid);
  bat.root.add(batLid);
  for (let i = 0; i < 6; i++) {
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.08, 0.05, 16), mats.nylonBlack);
    cap.position.set(-0.68 + i * 0.272, 1.21, -0.22);
    bat.root.add(cap);
  }
  const eyeMat = new THREE.MeshBasicMaterial({ color: 0x22ff66, toneMapped: false });
  const magicEye = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.068, 0.05, 18), eyeMat);
  magicEye.position.set(0, 1.21, 0.25);
  bat.root.add(magicEye);

  // Red (+) & Black (-) SAE Posts + Clamps
  const posCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.15, 0.06, 18), mats.connectorRed);
  posCollar.position.set(-0.45, 1.21, 0.25);
  const posPost = new THREE.Mesh(new THREE.CylinderGeometry(0.082, 0.098, 0.24, 18), mats.stainlessSteel);
  posPost.position.set(-0.45, 1.32, 0.25);
  const negCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.15, 0.06, 18), mats.nylonBlack);
  negCollar.position.set(0.45, 1.21, 0.25);
  const negPost = new THREE.Mesh(new THREE.CylinderGeometry(0.082, 0.098, 0.24, 18), mats.stainlessSteel);
  negPost.position.set(0.45, 1.32, 0.25);
  bat.root.add(posCollar, posPost, negCollar, negPost);

  // =========================================================================
  // 2. 68-TOOTH ENGINE FLYWHEEL RING GEAR & CRANK PULLEY ([-0.2, 0, 0.2])
  // =========================================================================
  const flw = registerPart('flywheel', [-0.2, 0, 0.2], [0, 0.9, 0.4], 2.55);
  const flwPedestal = new THREE.Mesh(createBeveledBlock(0.56, 1.15, 1.45, 0.06, 0.015), mats.castIronExhaust);
  flwPedestal.position.set(0, 0.58, -0.3);
  flw.root.add(flwPedestal);

  const flwSpinGroup = new THREE.Group();
  flwSpinGroup.position.set(0, 1.22, 0);
  // 68-tooth steel starter ring gear!
  const ringGear = new THREE.Mesh(createGearGeometry(1.06, 68, 0.075, 0.16, 0.9, 0), mats.machinedSteel);
  ringGear.position.z = 0.25;
  const flwDisc = new THREE.Mesh(new THREE.CylinderGeometry(0.92, 0.94, 0.2, 40), mats.castIronExhaust);
  flwDisc.rotation.x = Math.PI / 2;
  flwDisc.position.z = 0.25;
  const flwHub = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.34, 0.32, 24), mats.stainlessSteel);
  flwHub.rotation.x = Math.PI / 2;
  flwHub.position.z = 0.28;
  flwSpinGroup.add(ringGear, flwDisc, flwHub);
  for (let b = 0; b < 6; b++) {
    const a = (b / 6) * Math.PI * 2;
    const bolt = createHexBolt(0.045, 0.05, mats.stainlessSteel);
    bolt.rotation.x = Math.PI / 2;
    bolt.position.set(Math.cos(a) * 0.2, Math.sin(a) * 0.2, 0.45);
    flwSpinGroup.add(bolt);
  }
  // Crankshaft extension shaft + Rear Serpentine Pulley driving the Alternator!
  const crankShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 1.65, 22), mats.machinedSteel);
  crankShaft.rotation.x = Math.PI / 2;
  crankShaft.position.z = -0.35;
  const crankPulley = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.46, 0.24, 32), mats.anodizedDarkGray);
  crankPulley.rotation.x = Math.PI / 2;
  crankPulley.position.z = -1.02;
  flwSpinGroup.add(crankShaft, crankPulley);
  flw.root.add(flwSpinGroup);

  // Serpentine Drive Belt connecting Crank Pulley (-0.2, 1.22, -0.82) to Alternator Pulley (2.0, 1.22, -0.82)!
  const beltShape = new THREE.Shape();
  beltShape.absarc(-0.2, 1.22, 0.5, Math.PI * 0.5, Math.PI * 1.5, false);
  beltShape.lineTo(2.0, 1.22 - 0.3);
  beltShape.absarc(2.0, 1.22, 0.3, -Math.PI * 0.5, Math.PI * 0.5, false);
  beltShape.closePath();
  const beltHole = new THREE.Path();
  beltHole.absarc(-0.2, 1.22, 0.44, Math.PI * 0.5, Math.PI * 1.5, false);
  beltHole.lineTo(2.0, 1.22 - 0.24);
  beltHole.absarc(2.0, 1.22, 0.24, -Math.PI * 0.5, Math.PI * 0.5, false);
  beltHole.closePath();
  beltShape.holes.push(beltHole);
  const beltGeom = new THREE.ExtrudeGeometry(beltShape, { depth: 0.18, bevelEnabled: false, curveSegments: 24 });
  beltGeom.translate(0, 0, -0.09);
  const serpBelt = new THREE.Mesh(beltGeom, mats.timingBeltRubber);
  serpBelt.position.z = -0.82;
  root.add(serpBelt);

  // =========================================================================
  // 3. CUTAWAY SOLENOID-ENGAGED REDUCTION STARTER MOTOR ([1.9, 0, 0.8])
  // =========================================================================
  const str = registerPart('starter', [1.9, 0, 0.8], [1.1, 0.5, 0.8], 2.15);
  const strMount = new THREE.Mesh(createBeveledBlock(0.95, 0.35, 0.72, 0.05, 0.012), mats.castAluminum);
  strMount.position.set(0.25, 0.2, 0);
  str.root.add(strMount);

  // Cutaway Main DC Motor Barrel (half-cylinder cutaway revealing copper commutator + armature!)
  const strShell = new THREE.Mesh(
    new THREE.CylinderGeometry(0.42, 0.42, 1.32, 32, 1, true, -Math.PI * 0.25, Math.PI * 1.35),
    mats.anodizedDarkGray
  );
  strShell.rotation.z = Math.PI / 2;
  strShell.position.set(0.45, 0.72, 0);
  const strEndCap = new THREE.Mesh(new THREE.CylinderGeometry(0.43, 0.41, 0.16, 28), mats.castAluminum);
  strEndCap.rotation.z = Math.PI / 2;
  strEndCap.position.set(1.16, 0.72, 0);
  const strCutRim = new THREE.Mesh(new THREE.BoxGeometry(1.32, 0.04, 0.04), mats.cutawaySectionRed);
  strCutRim.position.set(0.45, 1.02, 0.3);
  str.shellMeshes.push(strShell, strEndCap);
  str.root.add(strShell, strEndCap, strCutRim);

  // Rotating Starter Armature + Copper Commutator + Copper Windings!
  const strArmature = new THREE.Group();
  strArmature.position.set(0.45, 0.72, 0);
  const armCore = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.78, 24), mats.copperPrimary);
  armCore.rotation.z = Math.PI / 2;
  armCore.position.x = -0.08;
  const commutator = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.26, 24), mats.brass);
  commutator.rotation.z = Math.PI / 2;
  commutator.position.x = 0.48;
  const armShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 2.05, 18), mats.machinedSteel);
  armShaft.rotation.z = Math.PI / 2;
  armShaft.position.x = -0.42;
  strArmature.add(armCore, commutator, armShaft);
  str.root.add(strArmature);

  // Sliding Overrunning Clutch & 11-Tooth Pinion Gear (physically slides into Flywheel Ring Gear on START!)
  const pinionSlider = new THREE.Group();
  pinionSlider.position.set(-0.48, 0.72, 0);
  const clutchDrum = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.28, 22), mats.stainlessSteel);
  clutchDrum.rotation.z = Math.PI / 2;
  clutchDrum.position.x = 0.12;
  const pinionGear = new THREE.Mesh(createGearGeometry(0.19, 11, 0.045, 0.24, 0.07, 0), mats.machinedSteel);
  pinionGear.rotation.y = Math.PI / 2;
  pinionGear.position.x = -0.18;
  pinionSlider.add(clutchDrum, pinionGear);
  str.root.add(pinionSlider);

  // Top Piggyback Cutaway Electromagnetic Solenoid Switch (Pull-In + Hold-In Coils, Plunger, Contact Disc!)
  const solShell = new THREE.Mesh(
    new THREE.CylinderGeometry(0.25, 0.25, 0.96, 28, 1, true, 0, Math.PI * 1.2),
    mats.stainlessSteel
  );
  solShell.rotation.z = Math.PI / 2;
  solShell.position.set(0.15, 1.38, 0);
  str.shellMeshes.push(solShell);
  str.root.add(solShell);

  const solCoilMat = mats.copperPrimary.clone();
  const solCoil = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.62, 24), solCoilMat);
  solCoil.rotation.z = Math.PI / 2;
  solCoil.position.set(0.08, 1.38, 0);
  const solPlunger = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.56, 20), mats.machinedSteel);
  solPlunger.rotation.z = Math.PI / 2;
  solPlunger.position.set(-0.08, 1.38, 0);
  const solDiscMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, metalness: 0.9, roughness: 0.2, emissive: 0x000000 });
  const solContactDisc = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.05, 18), solDiscMat);
  solContactDisc.rotation.z = Math.PI / 2;
  solContactDisc.position.set(0.45, 1.38, 0);
  const solSparkMat = new THREE.SpriteMaterial({ map: getOpticalGlowTexture(), color: 0x38bdf8, transparent: true, opacity: 0, depthWrite: false, toneMapped: false });
  const solSpark = new THREE.Sprite(solSparkMat);
  solSpark.position.set(0.54, 1.38, 0.14);
  solSpark.scale.set(0.75, 0.75, 1);

  // Pivoting Shift Fork connecting Solenoid Plunger to Overrunning Clutch!
  const shiftForkPivot = new THREE.Group();
  shiftForkPivot.position.set(-0.36, 1.04, 0);
  const forkBar = new THREE.Mesh(createBeveledBlock(0.08, 0.72, 0.14, 0.02, 0.008), mats.brass);
  shiftForkPivot.add(forkBar);
  str.root.add(solCoil, solPlunger, solContactDisc, solSpark, shiftForkPivot);

  // Heavy Brass 30 & 50 Studs on Solenoid cap
  const stud30 = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.18, 14), mats.brass);
  stud30.position.set(0.62, 1.54, 0.16);
  const stud50 = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.14, 12), mats.stainlessSteel);
  stud50.position.set(0.62, 1.48, -0.14);
  str.root.add(stud30, stud50);

  // =========================================================================
  // 4. CUTAWAY 3-PHASE CLAW-POLE ALTERNATOR ([2.0, 0, -1.4])
  // =========================================================================
  const alt = registerPart('alternator', [2.0, 0, -1.4], [0.9, 0.75, -0.9], 2.25);
  const altPedestal = new THREE.Mesh(createBeveledBlock(0.9, 0.65, 0.75, 0.05, 0.014), mats.castAluminum);
  altPedestal.position.set(0, 0.33, 0);
  alt.root.add(altPedestal);

  // Ventilated ribbed cast-aluminum cutaway stator housing + crimson section lips!
  const altShell = new THREE.Mesh(
    new THREE.CylinderGeometry(0.66, 0.66, 0.92, 32, 1, true, -Math.PI * 0.15, Math.PI * 1.3),
    mats.castAluminum
  );
  altShell.rotation.x = Math.PI / 2;
  altShell.position.set(0, 1.22, 0);
  const altCutRing = new THREE.Mesh(new THREE.TorusGeometry(0.66, 0.026, 10, 32, Math.PI * 0.85), mats.cutawaySectionRed);
  altCutRing.position.set(0, 1.22, 0.45);
  alt.shellMeshes.push(altShell);
  alt.root.add(altShell, altCutRing);

  // Laminated Iron Stator + 3-Phase Color-Coded U/V/W Stator Windings!
  const phaseColors = [0xd97706, 0xef4444, 0x38bdf8];
  const statorCoilMats = phaseColors.map((hex) => new THREE.MeshStandardMaterial({ color: hex, metalness: 0.78, roughness: 0.28, emissive: hex, emissiveIntensity: 0 }));
  for (let s = 0; s < 12; s++) {
    const a = (s / 12) * Math.PI * 2;
    const wCoil = new THREE.Mesh(new THREE.TorusGeometry(0.095, 0.038, 8, 14), statorCoilMats[s % 3]);
    wCoil.position.set(Math.cos(a) * 0.5, 1.22 + Math.sin(a) * 0.5, 0);
    wCoil.rotation.z = a;
    alt.root.add(wCoil);
  }

  // Spinning 12-Pole Interlocking Claw-Pole Rotor + Inner Copper Field Winding!
  const altRotor = new THREE.Group();
  altRotor.position.set(0, 1.22, 0);
  const fieldCoilMat = mats.copperPrimary.clone();
  const fieldCoil = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.48, 24), fieldCoilMat);
  fieldCoil.rotation.x = Math.PI / 2;
  const altShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 1.68, 18), mats.machinedSteel);
  altShaft.rotation.x = Math.PI / 2;
  altShaft.position.z = 0.05;
  const altPulley = new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.27, 0.24, 28), mats.anodizedDarkGray);
  altPulley.rotation.x = Math.PI / 2;
  altPulley.position.z = 0.58;
  // Stamped 8-blade external alternator cooling fan behind pulley!
  const altFanHub = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.38, 0.03, 24), mats.stainlessSteel);
  altFanHub.rotation.x = Math.PI / 2;
  altFanHub.position.z = 0.43;
  altRotor.add(fieldCoil, altShaft, altPulley, altFanHub);
  for (let fb = 0; fb < 8; fb++) {
    const fa = (fb / 8) * Math.PI * 2;
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.04, 0.09), mats.stainlessSteel);
    blade.position.set(Math.cos(fa) * 0.29, Math.sin(fa) * 0.29, 0.46);
    blade.rotation.z = fa + 0.38;
    blade.rotation.x = 0.35;
    altRotor.add(blade);
  }
  // 12 interlocking triangular steel claw poles!
  for (let p = 0; p < 12; p++) {
    const a = (p / 12) * Math.PI * 2;
    const side = p % 2 === 0 ? 1 : -1;
    const claw = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.46, 4), mats.machinedSteel);
    claw.rotation.x = side > 0 ? Math.PI / 2 : -Math.PI / 2;
    claw.position.set(Math.cos(a) * 0.34, Math.sin(a) * 0.34, side * 0.05);
    altRotor.add(claw);
  }
  alt.root.add(altRotor);

  // Rear Horseshoe 6-Diode Silicon Bridge Rectifier Assembly!
  const rectPlate = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.075, 10, 24, Math.PI * 1.25), mats.castAluminum);
  rectPlate.position.set(0, 1.22, -0.52);
  rectPlate.rotation.z = -Math.PI * 0.12;
  alt.root.add(rectPlate);
  const diodeCanMats: THREE.MeshStandardMaterial[] = [];
  for (let d = 0; d < 6; d++) {
    const a = -0.15 + (d / 5) * Math.PI * 1.15;
    const dm = new THREE.MeshStandardMaterial({ color: d < 3 ? 0xef4444 : 0x38bdf8, metalness: 0.72, roughness: 0.25, emissive: 0x000000 });
    diodeCanMats.push(dm);
    const can = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.068, 0.14, 16), dm);
    can.rotation.x = Math.PI / 2;
    can.position.set(Math.cos(a) * 0.42, 1.22 + Math.sin(a) * 0.42, -0.58);
    alt.root.add(can);
  }
  const bPlusStud = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.058, 0.22, 16), mats.brass);
  bPlusStud.position.set(0.66, 1.35, -0.32);
  alt.root.add(bPlusStud);

  // =========================================================================
  // 5. REAR IC VOLTAGE REGULATOR & SLIP-RING BRUSH PACK ([2.85, 0, -1.4])
  // =========================================================================
  const reg = registerPart('regulator', [2.85, 0, -1.4], [1.45, 0.65, -0.75], 1.85);
  const regBase = new THREE.Mesh(createBeveledBlock(0.68, 0.54, 0.56, 0.05, 0.014), mats.nylonBlack);
  regBase.position.set(0.18, 1.02, 0);
  const regHeatsink = new THREE.Mesh(createBeveledBlock(0.72, 0.14, 0.58, 0.03, 0.01), mats.castAluminum);
  regHeatsink.position.set(0.18, 1.34, 0);
  reg.shellMeshes.push(regBase);
  reg.root.add(regBase, regHeatsink);

  // Twin copper slip rings + dual spring-loaded carbon brushes!
  const slipGroup = new THREE.Group();
  slipGroup.position.set(-0.34, 1.22, 0);
  for (const sz of [-0.09, 0.09]) {
    const ring = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.065, 22), mats.brass);
    ring.rotation.x = Math.PI / 2;
    ring.position.z = sz;
    slipGroup.add(ring);
    const brush = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.06, 0.055), mats.benchFrameSteel);
    brush.position.set(-0.18, 1.22, sz);
    const bSpring = new THREE.Mesh(createHelicalSpringGeometry(0.024, 0.14, 5, 0.006), mats.stainlessSteel);
    bSpring.rotation.z = Math.PI / 2;
    bSpring.position.set(-0.02, 1.22, sz);
    reg.root.add(brush, bSpring);
  }
  reg.root.add(slipGroup);

  // Live DF PWM Field Duty Indicator LED + Glow Halo on Regulator Top!
  const dfLedMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8, toneMapped: false });
  const dfLed = new THREE.Mesh(new THREE.SphereGeometry(0.07, 14, 14), dfLedMat);
  dfLed.position.set(0.25, 1.44, 0.12);
  const dfGlowMat = new THREE.SpriteMaterial({ map: getOpticalGlowTexture(), color: 0x38bdf8, transparent: true, opacity: 0.6, depthWrite: false, toneMapped: false });
  const dfGlow = new THREE.Sprite(dfGlowMat);
  dfGlow.position.set(0.25, 1.48, 0.12);
  dfGlow.scale.set(0.7, 0.7, 1);
  reg.root.add(dfLed, dfGlow);

  // =========================================================================
  // 6. UNDER-HOOD POWER DISTRIBUTION FUSE BOX ([-1.1, 0, -1.7])
  // =========================================================================
  const pdc = registerPart('fusebox', [-1.1, 0, -1.7], [-0.4, 0.85, -1.1], 1.72);
  pdc.labelObj.position.set(-0.55, 1.72, -0.22);
  const pdcBody = new THREE.Mesh(createBeveledBlock(1.75, 0.52, 1.15, 0.07, 0.018), mats.nylonBlack);
  pdcBody.position.set(0, 0.28, 0);
  const pdcLidMat = new THREE.MeshPhysicalMaterial({ color: 0xd8ecff, roughness: 0.12, transparent: true, opacity: 0.26, depthWrite: false });
  const pdcLid = new THREE.Mesh(createBeveledBlock(1.78, 0.24, 1.18, 0.07, 0.016), pdcLidMat);
  pdcLid.position.set(0, 0.66, 0);
  pdc.shellMeshes.push(pdcLid);
  pdc.root.add(pdcBody, pdcLid);

  // Internal heavy copper busbar + 6 color-coded ATO automotive blade fuses!
  const busBar = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.05, 0.14), mats.brass);
  busBar.position.set(0, 0.56, -0.26);
  pdc.root.add(busBar);
  const fuseColors = [0xef4444, 0xf97316, 0xeab308, 0x3b82f6, 0x22c55e, 0xa855f7];
  const fuseMats: THREE.MeshStandardMaterial[] = [];
  for (let f = 0; f < 6; f++) {
    const fm = new THREE.MeshStandardMaterial({ color: fuseColors[f], roughness: 0.28, metalness: 0.1, emissive: fuseColors[f], emissiveIntensity: 0.25 });
    fuseMats.push(fm);
    const blade = new THREE.Mesh(createBeveledBlock(0.16, 0.24, 0.34, 0.02, 0.008), fm);
    blade.position.set(-0.6 + f * 0.24, 0.62, 0.14);
    pdc.root.add(blade);
  }

  // =========================================================================
  // 7. 3-PACK TRANSPARENT DIN RELAY MODULE ([-3.3, 0, -1.7])
  // =========================================================================
  const rly = registerPart('relays', [-3.3, 0, -1.7], [-1.25, 0.75, -1.0], 1.55);
  const rlyRail = new THREE.Mesh(createBeveledBlock(1.86, 0.16, 0.96, 0.05, 0.014), mats.anodizedDarkGray);
  rlyRail.position.set(0, 0.1, 0);
  rly.root.add(rlyRail);

  const relayVisuals: { blade: THREE.Mesh; ledMat: THREE.MeshBasicMaterial; glowMat: THREE.SpriteMaterial }[] = [];
  for (let r = 0; r < 3; r++) {
    const rx = -0.58 + r * 0.58;
    const base = new THREE.Mesh(createBeveledBlock(0.46, 0.14, 0.62, 0.03, 0.01), mats.nylonBlack);
    base.position.set(rx, 0.24, 0);
    const shell = new THREE.Mesh(createBeveledBlock(0.44, 0.58, 0.58, 0.04, 0.012), pdcLidMat);
    shell.position.set(rx, 0.6, 0);
    rly.shellMeshes.push(shell);
    const coil = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.34, 18), mats.copperPrimary);
    coil.position.set(rx, 0.52, -0.08);
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.28, 0.09), mats.brass);
    blade.position.set(rx, 0.56, 0.16);
    const lm = new THREE.MeshBasicMaterial({ color: 0x334155, toneMapped: false });
    const led = new THREE.Mesh(new THREE.SphereGeometry(0.052, 12, 12), lm);
    led.position.set(rx, 0.92, 0.14);
    const gm = new THREE.SpriteMaterial({ map: getOpticalGlowTexture(), color: 0x22ff66, transparent: true, opacity: 0, depthWrite: false, toneMapped: false });
    const gl = new THREE.Sprite(gm);
    gl.position.set(rx, 0.96, 0.14);
    gl.scale.set(0.55, 0.55, 1);
    rly.root.add(base, shell, coil, blade, led, gl);
    relayVisuals.push({ blade, ledMat: lm, glowMat: gm });
  }

  // =========================================================================
  // 8. HEAVY-GAUGE POWER CABLES + BIDIRECTIONAL CURRENT FLOW CHEVRONS!
  // =========================================================================
  interface PowerCableFlow {
    curve: THREE.CatmullRomCurve3;
    beads: THREE.Mesh[];
    mat: THREE.MeshBasicMaterial;
    glowMat: THREE.SpriteMaterial;
    phase: number;
  }
  const cables: Record<'starter30' | 'chargeBPlus' | 'ctrl50' | 'ground', PowerCableFlow> = {} as any;
  const coneGeom = new THREE.ConeGeometry(0.078, 0.21, 10);
  coneGeom.rotateX(Math.PI / 2);

  const addCable = (
    key: 'starter30' | 'chargeBPlus' | 'ctrl50' | 'ground',
    pts: [number, number, number][],
    radius: number,
    cableColor: number,
    flowColor: number
  ) => {
    const curve = makeCableCurve(pts);
    const mesh = new THREE.Mesh(
      new THREE.TubeGeometry(curve, 36, radius, 10, false),
      new THREE.MeshStandardMaterial({ color: cableColor, roughness: 0.48, metalness: 0.14 })
    );
    mesh.castShadow = true;
    root.add(mesh);

    const mat = new THREE.MeshBasicMaterial({ color: flowColor, toneMapped: false });
    const glowMat = new THREE.SpriteMaterial({ map: getOpticalGlowTexture(), color: flowColor, transparent: true, opacity: 0.88, depthWrite: false, toneMapped: false });
    const beads: THREE.Mesh[] = [];
    for (let i = 0; i < 4; i++) {
      const m = new THREE.Mesh(coneGeom, mat);
      const sp = new THREE.Sprite(glowMat);
      sp.scale.set(0.42, 0.42, 1);
      m.add(sp);
      m.visible = false;
      root.add(m);
      beads.push(m);
    }
    cables[key] = { curve, beads, mat, glowMat, phase: 0 };
  };

  addCable('starter30', [[-3.95, 1.32, 1.05], [-3.95, 0.35, 1.72], [-1.2, 0.25, 1.72], [1.4, 0.38, 1.5], [2.52, 1.54, 0.96]], 0.068, 0xdc2626, 0xff5500);
  addCable('chargeBPlus', [[2.66, 1.35, -1.72], [2.2, 0.45, -2.42], [-1.1, 0.62, -2.15], [-2.5, 0.45, -0.5], [-3.95, 1.32, 1.05]], 0.056, 0xef4444, 0x22ff88);
  addCable('ctrl50', [[-1.1, 0.62, -1.35], [-2.2, 0.32, -1.55], [-3.88, 0.42, -1.35], [-2.6, 0.22, -0.15], [1.1, 0.42, 0.2], [2.52, 1.48, 0.66]], 0.036, 0x38bdf8, 0x38bdf8);
  addCable('ground', [[-3.05, 1.32, 1.05], [-2.75, 0.24, 1.45], [-0.2, 0.24, 1.15]], 0.064, 0x1e293b, 0x94a3b8);

  // =========================================================================
  // 9. 8 CLICKABLE 3D MULTIMETER TEST POINTS + RED/BLACK PROBE HANDLES!
  // =========================================================================
  const tpGeom = new THREE.CylinderGeometry(0.082, 0.095, 0.1, 18);
  const tpRingGeom = new THREE.RingGeometry(0.105, 0.16, 20);
  const tpRingMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8, side: THREE.DoubleSide, transparent: true, opacity: 0.82, depthTest: false });
  const tpMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, metalness: 0.9, roughness: 0.18 });

  for (const tp of POWER_TEST_POINTS) {
    const m = new THREE.Mesh(tpGeom, tpMat);
    m.position.set(tp.worldPos[0], tp.worldPos[1], tp.worldPos[2]);
    m.userData.testPointId = tp.id;
    const ring = new THREE.Mesh(tpRingGeom, tpRingMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.06;
    m.add(ring);
    root.add(m);
    testPointMeshes.set(tp.id, m);

    const el = document.createElement('div');
    el.className = 'pin-badge power-tp-badge';
    el.textContent = tp.label.split(' ')[0];
    const obj = new CSS2DObject(el);
    obj.position.set(tp.worldPos[0], tp.worldPos[1] + 0.28, tp.worldPos[2]);
    root.add(obj);
    testPointBadges.set(tp.id, { obj, el });
  }

  const probeRed = createProbeHandle(0xef4444);
  const probeBlack = createProbeHandle(0x1e293b);
  root.add(probeRed, probeBlack);

  // Tag all meshes with their owning PowerPartId for smooth 3D raycasting
  for (const [id, entry] of parts) {
    enableShadows(entry.root, true, true);
    entry.root.traverse((obj) => {
      if (!obj.userData.testPointId) {
        obj.userData.partId = id;
      }
    });
  }

  // Reusable vectors for per-frame bidirectional cable flow animation
  const posTmp = new THREE.Vector3();
  const tanTmp = new THREE.Vector3();
  const lookTmp = new THREE.Vector3();

  const updateCableFlow = (c: PowerCableFlow, currentSigned: number, dt: number, show: boolean, colorPos: number, colorNeg: number) => {
    const absI = Math.abs(currentSigned);
    if (!show || absI < 0.8) {
      for (const b of c.beads) b.visible = false;
      return;
    }
    const dir = currentSigned >= 0 ? 1 : -1;
    const col = dir > 0 ? colorPos : colorNeg;
    c.mat.color.setHex(col);
    c.glowMat.color.setHex(col);
    const speed = Math.min(1.6, 0.25 + Math.log10(absI + 1) * 0.45);
    c.phase = (c.phase + dt * speed * dir + 10) % 1;
    c.beads.forEach((b, i) => {
      b.visible = true;
      const u = (c.phase + i / c.beads.length) % 1;
      c.curve.getPointAt(u, posTmp);
      c.curve.getTangentAt(u, tanTmp);
      if (dir < 0) tanTmp.negate();
      b.position.copy(posTmp);
      lookTmp.copy(posTmp).add(tanTmp);
      b.lookAt(lookTmp);
    });
  };

  const updateVisuals = (t: PowerTelemetry, dt: number, showFlow: boolean) => {
    // 1. Flywheel, Alternator Rotor & Slip Rings rotation
    flwSpinGroup.rotation.z = -t.flywheelAngle;
    altRotor.rotation.z = -t.alternatorAngle;
    slipGroup.rotation.z = -t.alternatorAngle;

    // 2. Starter Solenoid plunger, Shift Fork rocking, Pinion Gear physical meshing & Armature spinning!
    const p = t.solenoidPlunger;
    solPlunger.position.x = -0.08 + p * 0.22;
    solContactDisc.position.x = 0.45 + p * 0.08;
    shiftForkPivot.rotation.z = p * 0.48;
    pinionSlider.position.x = -0.48 - p * 0.46; // Physically slides left right into Flywheel 68T ring gear!
    if (t.cranking) {
      strArmature.rotation.x = t.starterArmatureAngle;
      pinionSlider.rotation.x = t.starterArmatureAngle;
    }
    solCoilMat.emissive.setHex(p > 0.2 ? 0xf59e0b : 0x000000);
    solCoilMat.emissiveIntensity = p * 1.4;
    solDiscMat.emissive.setHex(t.cranking ? 0x38bdf8 : 0x000000);
    solDiscMat.emissiveIntensity = t.cranking ? 2.2 : 0;
    solSparkMat.opacity = t.cranking ? 0.45 + 0.45 * Math.sin(performance.now() * 0.06) : 0;

    // 3. Alternator field coil & 3-phase stator coil glow proportional to output
    const fieldGlow = (t.regulatorFieldCurrentA / 4.5) * (t.engineRunning ? 1 : 0.25);
    fieldCoilMat.emissive.setHex(t.overchargeWarning ? 0xff2200 : 0x38bdf8);
    fieldCoilMat.emissiveIntensity = fieldGlow * 1.5;
    statorCoilMats.forEach((m, idx) => {
      const wave = t.engineRunning && t.alternatorOutputA > 0.5 ? 0.5 + 0.5 * Math.sin(performance.now() * 0.015 + idx * 2.09) : 0;
      m.emissiveIntensity = wave * Math.min(1.4, t.alternatorOutputA / 35);
    });

    // 4. Regulator DF PWM live indicator LED
    if (t.overchargeWarning) {
      dfLedMat.color.setHex(0xff2222);
      dfGlowMat.color.setHex(0xff2222);
      dfGlowMat.opacity = 0.92;
    } else if (t.regulatorFieldCurrentA > 0.1) {
      const hi = t.dfPwmLevel > 4;
      dfLedMat.color.setHex(hi ? 0x38bdf8 : 0x1e3a8a);
      dfGlowMat.color.setHex(0x38bdf8);
      dfGlowMat.opacity = hi ? 0.85 : 0.15;
    } else {
      dfLedMat.color.setHex(0x334155);
      dfGlowMat.opacity = 0;
    }

    // 5. Battery magic eye + Dashboard Warning Lamps + Front Headlight Load Mockups!
    eyeMat.color.setHex(t.batterySoc > 65 ? 0x22ff66 : t.batterySoc > 35 ? 0xf59e0b : 0xef4444);
    chargeLampMat.color.setHex(t.chargeWarningLamp ? 0xff1e2d : 0x3b0a0e);
    chargeGlowMat.opacity = t.chargeWarningLamp ? 0.92 : 0;
    overLampMat.color.setHex(t.overchargeWarning ? 0xff7b00 : 0x3b1a04);
    overGlowMat.opacity = t.overchargeWarning ? 0.65 + 0.35 * Math.sin(performance.now() * 0.02) : 0;

    const hlOn = t.relayHeadlightOn;
    const hlBright = hlOn ? Math.min(1.3, (t.batteryTerminalV / 13.5) ** 2) : 0;
    hlLensMat.emissiveIntensity = hlBright * 3.8;
    hlGlowMat.opacity = hlBright * 0.88;
    hlLight.intensity = hlBright * 5.2;

    // 6. 3 Transparent Relays (0: Starter, 1: Main IG, 2: Headlight)
    const rStates = [t.relayStarterOn, t.relayMainOn, t.relayHeadlightOn];
    const rCols = [0x38bdf8, 0x22ff66, 0xfbbf24];
    relayVisuals.forEach((rv, i) => {
      const on = rStates[i];
      rv.blade.rotation.x = on ? 0.22 : -0.18;
      rv.ledMat.color.setHex(on ? rCols[i] : 0x334155);
      rv.glowMat.color.setHex(rCols[i]);
      rv.glowMat.opacity = on ? 0.88 : 0;
    });

    // 7. Heavy Bidirectional Power Cable Current Flow Chevrons!
    updateCableFlow(cables.starter30, t.starterCurrentA, dt, showFlow, 0xff5500, 0xff5500);
    // chargeBPlus: + when charging ALT->BAT (emerald!), - when discharging BAT->PDC (amber!)
    const chargeFlow = t.alternatorOutputA > 0.5 ? t.alternatorOutputA : -t.loadTotalA;
    updateCableFlow(cables.chargeBPlus, chargeFlow, dt, showFlow, 0x22ff88, 0xf59e0b);
    updateCableFlow(cables.ctrl50, t.relayStarterOn ? 25 : 0, dt, showFlow, 0x38bdf8, 0x38bdf8);
    updateCableFlow(cables.ground, -(t.starterCurrentA + t.loadTotalA), dt, showFlow, 0x38bdf8, 0xfbbf24);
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
