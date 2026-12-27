import * as THREE from 'three';
import { CSS2DObject } from 'three/examples/jsm/renderers/CSS2DRenderer.js';
import { getOpticalGlowTexture } from '../../circuits/scene/circuitTextures';
import {
  createBeveledBlock,
  createHelicalSpringGeometry,
  createHexBolt,
  createTriggerWheelGeometry,
  enableShadows,
} from '../../geometry/primitives';
import { MaterialLibrary } from '../../materials/materialLibrary';
import { CHASSIS_PARTS_CATALOG, CHASSIS_TEST_POINTS } from './chassisCatalog';
import type { ChassisPartId, ChassisTelemetry, RoadSurface, ValvePhase } from './chassisTypes';

export interface ChassisPartEntry {
  id: ChassisPartId;
  root: THREE.Group;
  homePos: THREE.Vector3;
  explodeDir: THREE.Vector3;
  shellMeshes: THREE.Mesh[];
  labelObj: CSS2DObject;
  labelEl: HTMLDivElement;
  xray: boolean;
}

export interface ChassisBuiltScene {
  root: THREE.Group;
  parts: Map<ChassisPartId, ChassisPartEntry>;
  testPointMeshes: Map<string, THREE.Mesh>;
  testPointBadges: Map<string, { obj: CSS2DObject; el: HTMLDivElement }>;
  probeRed: THREE.Group;
  probeBlack: THREE.Group;
  updateVisuals: (t: ChassisTelemetry, dt: number, showFlow: boolean) => void;
  disposeLabels: () => void;
}

interface BrakeLineFlow {
  curve: THREE.CatmullRomCurve3;
  beads: THREE.Mesh[];
  mat: THREE.MeshBasicMaterial;
  glowMat: THREE.SpriteMaterial;
  phase: number;
}

function makeCurve(pts: [number, number, number][]): THREE.CatmullRomCurve3 {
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

const CHASSIS_SHORT_NAMES: Record<ChassisPartId, string> = {
  hcu_abs: 'ABS/ESC 液压阀块',
  esc_ecu: 'ESC 横摆陀螺',
  wss_fl: '左前轮速传感',
  wss_fr: '右前轮速传感',
  brakes: '四轮通风制动',
  eps_sensor: 'EPS 扭矩传感',
  eps_motor: 'EPS 助力齿条',
};

const TP_SHORT_CODES: Record<string, string> = {
  tp_ch_gnd: 'GND',
  tp_wss_fl: 'WSS-L',
  tp_wss_fr: 'WSS-R',
  tp_abs_pwr: '40A',
  tp_hcu_out: 'EV-FL',
  tp_yrs_sig: 'YRS',
  tp_eps_t1: 'T1',
  tp_eps_mot: 'EPS',
};

const VALVE_PHASE_COLORS: Record<ValvePhase, number> = {
  idle: 0x334155,
  build: 0xff3b30,
  hold: 0xf59e0b,
  dump: 0x22d3ee,
};

/**
 * Constructs the flagship cutaway 3D Automotive Chassis Electronics Test Bench (ABS + ESC + EPS):
 * - Dual-Lane Dynamic Scrolling Road Deck (Dry / Wet / Ice / Split-mu Left-Dry Right-Ice!)
 * - 4 Corner Ventilated Cross-Drilled Brake Discs, Glowing Red Floating Calipers & Pivoting Front Knuckles
 * - Front Left/Right 48-Tooth Steel Tone Rings & Cutaway Active Hall Wheel Speed Sensors
 * - Cutaway 8-Solenoid ABS/ESC HCU Valve Block (4 Inlet + 4 Outlet glowing coils, spinning return pump, twin accumulators)
 * - 4 Translucent Hydraulic Brake Hard-Lines with live Build(red) / Hold(amber) / Dump(cyan) pressure flow chevrons!
 * - Center ESC Stability Controller & Yaw-Rate IMU with 3D Holographic Counter-Yaw Torque Arc + Chassis Yaw Motion
 * - Interactive 3D Steering Wheel, Cutaway Glowing Torsion-Bar Torque Sensor & Brushless EPS Rack-and-Pinion Assist!
 * - 8 Clickable Yellow 3D Multimeter Test Points + Red/Black Virtual Probes
 */
export function buildChassisBench(mats: MaterialLibrary): ChassisBuiltScene {
  const root = new THREE.Group();
  root.name = 'chassis_electronics_bench';

  const parts = new Map<ChassisPartId, ChassisPartEntry>();
  const testPointMeshes = new Map<string, THREE.Mesh>();
  const testPointBadges = new Map<string, { obj: CSS2DObject; el: HTMLDivElement }>();

  // Chassis dynamic yaw pivot (physically sways on ice/split-mu when ESC fails!)
  const yawPivot = new THREE.Group();
  yawPivot.name = 'chassis_yaw_pivot';
  root.add(yawPivot);

  const registerPart = (
    id: ChassisPartId,
    pos: [number, number, number],
    explodeDir: [number, number, number],
    labelPos: [number, number, number],
    parent: THREE.Object3D = yawPivot
  ): ChassisPartEntry => {
    const g = new THREE.Group();
    g.name = `chassis_part_${id}`;
    g.position.set(pos[0], pos[1], pos[2]);
    g.userData.partId = id;

    const spec = CHASSIS_PARTS_CATALOG[id];
    const labelEl = document.createElement('div');
    labelEl.className = 'part-callout';
    labelEl.innerHTML = `<span class="pc-code">${spec.code}</span><span class="pc-name">${CHASSIS_SHORT_NAMES[id]}</span>`;
    const labelObj = new CSS2DObject(labelEl);
    labelObj.position.set(labelPos[0], labelPos[1], labelPos[2]);
    g.add(labelObj);

    const entry: ChassisPartEntry = {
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
    parent.add(g);
    return entry;
  };

  // =========================================================================
  // 0. DUAL-LANE ANIMATED ROAD-GRIP TEST ROLLER DECK (DRY / WET / ICE / SPLIT-MU)
  // =========================================================================
  const roadGroup = new THREE.Group();
  roadGroup.position.set(0, -0.02, 0.05);
  root.add(roadGroup);

  const leftLaneMat = new THREE.MeshStandardMaterial({
    color: 0x1d2532,
    roughness: 0.78,
    metalness: 0.14,
  });
  const rightLaneMat = new THREE.MeshStandardMaterial({
    color: 0x1d2532,
    roughness: 0.78,
    metalness: 0.14,
  });

  const leftLane = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.1, 6.2), leftLaneMat);
  leftLane.position.set(-1.72, -0.05, 0);
  leftLane.receiveShadow = true;
  const rightLane = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.1, 6.2), rightLaneMat);
  rightLane.position.set(1.72, -0.05, 0);
  rightLane.receiveShadow = true;
  roadGroup.add(leftLane, rightLane);

  // Outer deck metallic rim frame
  const deckFrame = new THREE.Mesh(
    new THREE.BoxGeometry(7.05, 0.08, 6.42),
    mats.benchFrameSteel
  );
  deckFrame.position.set(0, -0.09, 0);
  deckFrame.receiveShadow = true;
  roadGroup.add(deckFrame);

  // Center split-mu divider strip
  const dividerMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.55 });
  const centerDivider = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.015, 6.1), dividerMat);
  centerDivider.position.set(0, 0.01, 0);
  roadGroup.add(centerDivider);

  // Scrolling road speed chevrons/stripes on left and right lanes so vehicle motion is unmistakably alive!
  const leftStripes: THREE.Mesh[] = [];
  const rightStripes: THREE.Mesh[] = [];
  const leftStripeMat = new THREE.MeshBasicMaterial({ color: 0x64748b, transparent: true, opacity: 0.35 });
  const rightStripeMat = new THREE.MeshBasicMaterial({ color: 0x64748b, transparent: true, opacity: 0.35 });
  for (let i = 0; i < 8; i++) {
    const z = -2.8 + i * 0.8;
    const ls = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.012, 0.12), leftStripeMat);
    ls.position.set(-2.15, 0.008, z);
    roadGroup.add(ls);
    leftStripes.push(ls);

    const rs = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.012, 0.12), rightStripeMat);
    rs.position.set(2.15, 0.008, z);
    roadGroup.add(rs);
    rightStripes.push(rs);
  }

  // =========================================================================
  // 1. TUBULAR ALUMINUM CHASSIS SUBFRAME + LIVE DASH MIL WARNING STRIP
  // =========================================================================
  const frameGroup = new THREE.Group();
  yawPivot.add(frameGroup);

  const railGeo = new THREE.BoxGeometry(0.14, 0.12, 4.1);
  for (const sx of [-0.92, 0.92]) {
    const rail = new THREE.Mesh(railGeo, mats.anodizedDarkGray);
    rail.position.set(sx, 0.58, 0.05);
    rail.castShadow = true;
    frameGroup.add(rail);
  }
  const crossZ = [-1.72, -0.45, 0.65, 1.78];
  for (const cz of crossZ) {
    const cross = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.1, 0.14), mats.anodizedDarkGray);
    cross.position.set(0, 0.58, cz);
    cross.castShadow = true;
    frameGroup.add(cross);
  }
  // Center structural tunnel plate
  const centerPlate = new THREE.Mesh(createBeveledBlock(1.75, 0.07, 3.2, 0.06, 0.015), mats.darkCastAluminum);
  centerPlate.position.set(0, 0.56, 0.08);
  centerPlate.receiveShadow = true;
  frameGroup.add(centerPlate);

  // Suspension double-wishbone control arms to all 4 corners
  const armMat = mats.castAluminum;
  const cornerCoords: [number, number][] = [
    [-2.15, -1.65],
    [2.15, -1.65],
    [-2.15, 1.75],
    [2.15, 1.75],
  ];
  for (const [cx, cz] of cornerCoords) {
    const dir = Math.sign(cx);
    for (const dy of [-0.07, 0.14]) {
      const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.042, 1.15, 10), armMat);
      arm.rotation.z = Math.PI / 2;
      arm.position.set(dir * 1.48, 0.58 + dy, cz);
      frameGroup.add(arm);
    }
    // Vertical coilover damper shock
    const shock = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, 0.52, 12), mats.chromePlated);
    shock.position.set(dir * 1.68, 0.92, cz);
    const spring = new THREE.Mesh(
      createHelicalSpringGeometry(0.082, 0.36, 5.5, 0.016),
      new THREE.MeshStandardMaterial({ color: 0xeab308, metalness: 0.4, roughness: 0.35 })
    );
    spring.position.set(dir * 1.68, 0.94, cz);
    frameGroup.add(shock, spring);
  }

  // Front-center MIL Dashboard Status Pod (ABS / ESC / EPS glowing lamps right on the chassis!)
  const dashPod = new THREE.Mesh(createBeveledBlock(1.42, 0.24, 0.26, 0.04, 0.01), mats.nylonBlack);
  dashPod.position.set(0, 0.74, 2.08);
  dashPod.rotation.x = -0.35;
  frameGroup.add(dashPod);

  const glowTex = getOpticalGlowTexture();
  const makeDashLamp = (x: number, offHex: number) => {
    const lampMat = new THREE.MeshBasicMaterial({ color: offHex, toneMapped: false });
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.055, 14, 14), lampMat);
    bulb.position.set(x, 0.81, 2.18);
    frameGroup.add(bulb);
    const haloMat = new THREE.SpriteMaterial({
      map: glowTex,
      color: offHex,
      transparent: true,
      opacity: 0,
      blending: THREE.NormalBlending,
      depthWrite: false,
    });
    const halo = new THREE.Sprite(haloMat);
    halo.position.copy(bulb.position).add(new THREE.Vector3(0, 0.01, 0.04));
    halo.scale.set(0.45, 0.45, 1);
    frameGroup.add(halo);
    return { lampMat, haloMat };
  };
  const absDashLamp = makeDashLamp(-0.42, 0x3b2a06);
  const escDashLamp = makeDashLamp(0.0, 0x3b2a06);
  const epsDashLamp = makeDashLamp(0.42, 0x3b0a0e);

  // =========================================================================
  // 2. PART: FOUR-CORNER VENTILATED DISC BRAKES & FLOATING CALIPERS ('brakes')
  // =========================================================================
  const brakesPart = registerPart('brakes', [0, 0, 0], [0, 0.35, 0], [1.75, 1.48, 1.95]);

  interface WheelVisual {
    steerPivot: THREE.Group;
    spinGroup: THREE.Group;
    caliperMat: THREE.MeshStandardMaterial;
    caliperGlowMat: THREE.SpriteMaterial;
    skidPoolMat: THREE.MeshBasicMaterial;
  }
  const wheelVisuals: WheelVisual[] = [];

  for (let i = 0; i < 4; i++) {
    const [wx, wz] = cornerCoords[i];
    const side = Math.sign(wx); // -1 left, +1 right
    const isFront = i < 2;

    const cornerRoot = new THREE.Group();
    cornerRoot.position.set(wx, 0.68, wz);
    brakesPart.root.add(cornerRoot);

    const steerPivot = new THREE.Group();
    cornerRoot.add(steerPivot);

    // Steering knuckle / upright casting
    const knuckle = new THREE.Mesh(createBeveledBlock(0.18, 0.42, 0.28, 0.04, 0.01), mats.castAluminum);
    knuckle.position.set(-side * 0.22, 0, 0);
    steerPivot.add(knuckle);

    // Spinning rotor + translucent cutaway wheel rim + low-profile tire!
    const spinGroup = new THREE.Group();
    steerPivot.add(spinGroup);

    // Cross-drilled ventilated brake disc rotor
    const rotorMat = mats.machinedSteel;
    const rotor = new THREE.Mesh(new THREE.CylinderGeometry(0.44, 0.44, 0.075, 32), rotorMat);
    rotor.rotation.z = Math.PI / 2;
    spinGroup.add(rotor);

    // Inner rotor hat & 5 wheel lug bolts
    const hat = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.2, 0.14, 20), mats.anodizedDarkGray);
    hat.rotation.z = Math.PI / 2;
    spinGroup.add(hat);
    for (let b = 0; b < 5; b++) {
      const a = (b / 5) * Math.PI * 2;
      const lug = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.17, 6), mats.chromePlated);
      lug.rotation.z = Math.PI / 2;
      lug.position.set(0, Math.cos(a) * 0.12, Math.sin(a) * 0.12);
      spinGroup.add(lug);
      // Cross-drilled cooling slot accents on rotor face so wheel rotation is super obvious!
      const slot = new THREE.Mesh(
        new THREE.BoxGeometry(0.082, 0.18, 0.024),
        new THREE.MeshBasicMaterial({ color: 0x0f172a })
      );
      slot.position.set(0, Math.cos(a) * 0.31, Math.sin(a) * 0.31);
      slot.rotation.x = -a;
      spinGroup.add(slot);
    }

    // Cutaway performance tire + 5-spoke rim (outer half cut back slightly to showcase red caliper + rotor!)
    const tireMat = mats.timingBeltRubber;
    const tire = new THREE.Mesh(new THREE.TorusGeometry(0.56, 0.135, 16, 36), tireMat);
    tire.rotation.y = Math.PI / 2;
    tire.position.x = side * 0.05;
    spinGroup.add(tire);
    brakesPart.shellMeshes.push(tire);

    // 5-spoke translucent metallic rim spokes (gives unmistakable spin feedback without hiding brake disc!)
    const spokeMat = new THREE.MeshStandardMaterial({
      color: 0x94a3b8,
      metalness: 0.85,
      roughness: 0.22,
      transparent: true,
      opacity: 0.42,
    });
    for (let s = 0; s < 5; s++) {
      const a = (s / 5) * Math.PI * 2;
      const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.46, 0.065), spokeMat);
      spoke.position.set(side * 0.12, Math.cos(a) * 0.22, Math.sin(a) * 0.22);
      spoke.rotation.x = -a;
      spinGroup.add(spoke);
    }
    // White tire sidewall indicator stripe so lockup vs spinning is unmistakable from far away!
    const marker = new THREE.Mesh(
      new THREE.BoxGeometry(0.03, 0.14, 0.055),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8, toneMapped: false })
    );
    marker.position.set(side * 0.18, 0.56, 0);
    spinGroup.add(marker);

    // Bold Red Floating Brake Caliper mounted on knuckle (does NOT spin with rotor!)
    const caliperMat = new THREE.MeshStandardMaterial({
      color: 0xdc2626,
      metalness: 0.38,
      roughness: 0.32,
      emissive: new THREE.Color(0x000000),
      emissiveIntensity: 0,
    });
    const caliper = new THREE.Mesh(createBeveledBlock(0.18, 0.32, 0.24, 0.04, 0.014), caliperMat);
    caliper.position.set(0, 0.18, isFront ? 0.34 : -0.34);
    steerPivot.add(caliper);

    // Optical hydraulic clamp / lockup glow aura on caliper
    const caliperGlowMat = new THREE.SpriteMaterial({
      map: glowTex,
      color: 0xff3b30,
      transparent: true,
      opacity: 0,
      blending: THREE.NormalBlending,
      depthWrite: false,
    });
    const caliperGlow = new THREE.Sprite(caliperGlowMat);
    caliperGlow.position.set(side * 0.14, 0.18, isFront ? 0.36 : -0.36);
    caliperGlow.scale.set(0.92, 0.92, 1);
    steerPivot.add(caliperGlow);

    // Tire contact-patch skid / lockup red floor pool!
    const skidPoolMat = new THREE.MeshBasicMaterial({
      map: glowTex,
      color: 0xff2222,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    const skidPool = new THREE.Mesh(new THREE.PlaneGeometry(0.95, 1.35), skidPoolMat);
    skidPool.rotation.x = -Math.PI / 2;
    skidPool.position.set(0, -0.66, 0);
    cornerRoot.add(skidPool);

    wheelVisuals.push({
      steerPivot,
      spinGroup,
      caliperMat,
      caliperGlowMat,
      skidPoolMat,
    });
  }

  // =========================================================================
  // 3. PARTS: FRONT-LEFT & FRONT-RIGHT HALL WHEEL SPEED SENSORS ('wss_fl', 'wss_fr')
  // =========================================================================
  const buildWssAssembly = (id: 'wss_fl' | 'wss_fr', side: -1 | 1) => {
    const part = registerPart(
      id,
      [side * 1.72, 0.68, -1.65],
      [side * 0.85, 0.55, -0.65],
      [side * 0.48, 0.08, 0.55]
    );

    // 48-Tooth Steel Reluctor Tone Ring (real machined teeth!)
    const toneRing = new THREE.Mesh(
      createTriggerWheelGeometry(0.28, 0.23, 0.12, 0.045, 48, 0),
      mats.machinedSteel
    );
    toneRing.rotation.y = Math.PI / 2;
    part.root.add(toneRing);

    // Cutaway Active Hall Sensor Probe pointing right at the 48 teeth with visible air-gap
    const probeHousing = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.062, 0.28, 16), mats.nylonBlack);
    probeHousing.position.set(-side * 0.02, 0.38, 0);
    part.root.add(probeHousing);
    part.shellMeshes.push(probeHousing);

    // Internal visible copper bias coil + Hall IC tip
    const hallCore = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.14, 14), mats.copperPrimary);
    hallCore.position.set(-side * 0.02, 0.34, 0);
    part.root.add(hallCore);

    const connector = new THREE.Mesh(createBeveledBlock(0.12, 0.14, 0.1, 0.02, 0.008), mats.connectorBlue);
    connector.position.set(-side * 0.02, 0.55, 0);
    part.root.add(connector);

    // Vivid live square-wave pulse indicator LED + optical halo
    const ledMat = new THREE.MeshBasicMaterial({ color: 0x22ff66, toneMapped: false });
    const led = new THREE.Mesh(new THREE.SphereGeometry(0.048, 12, 12), ledMat);
    led.position.set(-side * 0.02, 0.65, 0);
    part.root.add(led);

    const haloMat = new THREE.SpriteMaterial({
      map: glowTex,
      color: 0x22ff66,
      transparent: true,
      opacity: 0.7,
      blending: THREE.NormalBlending,
      depthWrite: false,
    });
    const halo = new THREE.Sprite(haloMat);
    halo.position.copy(led.position);
    halo.scale.set(0.5, 0.5, 1);
    part.root.add(halo);

    return { toneRing, ledMat, haloMat };
  };

  const wssFlVis = buildWssAssembly('wss_fl', -1);
  const wssFrVis = buildWssAssembly('wss_fr', 1);

  // =========================================================================
  // 4. PART: CUTAWAY 8-SOLENOID ABS/ESC HYDRAULIC CONTROL UNIT ('hcu_abs')
  // =========================================================================
  const hcuPart = registerPart('hcu_abs', [-0.72, 0.96, -0.45], [-0.55, 0.95, -0.3], [-0.15, 1.32, 0.22]);

  // CNC Machined Brushed Aluminum Valve Block
  const valveBlock = new THREE.Mesh(createBeveledBlock(0.92, 0.44, 0.72, 0.05, 0.014), mats.castAluminum);
  hcuPart.root.add(valveBlock);

  // Transparent cutaway top cap exposing all 8 copper solenoid valve coils!
  const valveCover = new THREE.Mesh(
    createBeveledBlock(0.88, 0.34, 0.68, 0.04, 0.01),
    new THREE.MeshPhysicalMaterial({
      color: 0x93c5fd,
      roughness: 0.14,
      metalness: 0.05,
      transparent: true,
      opacity: 0.24,
      depthWrite: false,
    })
  );
  valveCover.position.y = 0.38;
  hcuPart.root.add(valveCover);
  hcuPart.shellMeshes.push(valveCover);

  // 8 Solenoid Coils: Row 0 (z = -0.16) = 4 Inlet Valves (Normally Open), Row 1 (z = +0.16) = 4 Outlet Valves (Normally Closed)
  const inletRingMats: THREE.MeshBasicMaterial[] = [];
  const outletRingMats: THREE.MeshBasicMaterial[] = [];
  const outletGlowMats: THREE.SpriteMaterial[] = [];
  for (let i = 0; i < 4; i++) {
    const x = -0.3 + i * 0.2;
    // Inlet coil (amber on HOLD/DUMP)
    const inCoil = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.068, 0.22, 16), mats.copperPrimary);
    inCoil.position.set(x, 0.33, -0.16);
    const inRingMat = new THREE.MeshBasicMaterial({ color: 0x334155, toneMapped: false });
    const inRing = new THREE.Mesh(new THREE.TorusGeometry(0.072, 0.018, 8, 18), inRingMat);
    inRing.rotation.x = Math.PI / 2;
    inRing.position.set(x, 0.44, -0.16);
    hcuPart.root.add(inCoil, inRing);
    inletRingMats.push(inRingMat);

    // Outlet dump coil (bright cyan on DUMP!)
    const outCoil = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.068, 0.22, 16), mats.copperSecondary);
    outCoil.position.set(x, 0.33, 0.16);
    const outRingMat = new THREE.MeshBasicMaterial({ color: 0x334155, toneMapped: false });
    const outRing = new THREE.Mesh(new THREE.TorusGeometry(0.072, 0.018, 8, 18), outRingMat);
    outRing.rotation.x = Math.PI / 2;
    outRing.position.set(x, 0.44, 0.16);
    const outGlowMat = new THREE.SpriteMaterial({
      map: glowTex,
      color: 0x22d3ee,
      transparent: true,
      opacity: 0,
      blending: THREE.NormalBlending,
      depthWrite: false,
    });
    const outGlow = new THREE.Sprite(outGlowMat);
    outGlow.position.set(x, 0.47, 0.16);
    outGlow.scale.set(0.42, 0.42, 1);
    hcuPart.root.add(outCoil, outRing, outGlow);
    outletRingMats.push(outRingMat);
    outletGlowMats.push(outGlowMat);
  }

  // Side-mounted Eccentric DC Return Pump Motor (visible spinning copper armature!)
  const pumpShell = new THREE.Mesh(
    new THREE.CylinderGeometry(0.22, 0.22, 0.48, 20, 1, false, 0, Math.PI * 1.45),
    mats.anodizedDarkGray
  );
  pumpShell.rotation.z = Math.PI / 2;
  pumpShell.position.set(-0.68, 0.04, 0);
  hcuPart.root.add(pumpShell);
  hcuPart.shellMeshes.push(pumpShell);

  const pumpRotor = new THREE.Group();
  pumpRotor.position.set(-0.68, 0.04, 0);
  const pumpCore = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.4, 16), mats.copperPrimary);
  pumpCore.rotation.z = Math.PI / 2;
  const pumpStripe = new THREE.Mesh(
    new THREE.BoxGeometry(0.42, 0.05, 0.33),
    new THREE.MeshBasicMaterial({ color: 0x38bdf8, toneMapped: false })
  );
  pumpRotor.add(pumpCore, pumpStripe);
  hcuPart.root.add(pumpRotor);

  const pumpGlowMat = new THREE.SpriteMaterial({
    map: glowTex,
    color: 0x38bdf8,
    transparent: true,
    opacity: 0,
    blending: THREE.NormalBlending,
    depthWrite: false,
  });
  const pumpGlow = new THREE.Sprite(pumpGlowMat);
  pumpGlow.position.set(-0.68, 0.04, 0.24);
  pumpGlow.scale.set(0.75, 0.75, 1);
  hcuPart.root.add(pumpGlow);

  // Twin vertical low-pressure hydraulic accumulators on front face of HCU
  const accumPistons: THREE.Mesh[] = [];
  for (const ax of [-0.22, 0.22]) {
    const glass = new THREE.Mesh(
      new THREE.CylinderGeometry(0.1, 0.1, 0.34, 16),
      new THREE.MeshPhysicalMaterial({
        color: 0xe2e8f0,
        transparent: true,
        opacity: 0.3,
        roughness: 0.15,
        depthWrite: false,
      })
    );
    glass.position.set(ax, -0.32, 0.18);
    const piston = new THREE.Mesh(
      new THREE.CylinderGeometry(0.082, 0.082, 0.1, 14),
      new THREE.MeshStandardMaterial({ color: 0x22d3ee, metalness: 0.5, roughness: 0.25 })
    );
    piston.position.set(ax, -0.26, 0.18);
    hcuPart.root.add(glass, piston);
    accumPistons.push(piston);
  }

  // 4 Translucent Hydraulic Brake Hard-Lines connecting HCU directly to all 4 calipers!
  const brakeLines: BrakeLineFlow[] = [];
  const linePaths: [number, number, number][][] = [
    [[-1.0, 1.0, -0.6], [-1.5, 0.92, -1.15], [-2.05, 0.86, -1.35]], // FL
    [[-0.45, 1.0, -0.6], [0.85, 0.92, -1.05], [2.05, 0.86, -1.35]], // FR
    [[-1.0, 1.0, -0.2], [-1.35, 0.78, 0.85], [-2.05, 0.86, 1.45]],  // RL
    [[-0.45, 1.0, -0.2], [0.95, 0.78, 0.95], [2.05, 0.86, 1.45]],   // RR
  ];
  const beadGeo = new THREE.ConeGeometry(0.048, 0.14, 8);
  beadGeo.rotateX(Math.PI / 2);

  for (let i = 0; i < 4; i++) {
    const curve = makeCurve(linePaths[i]);
    const tube = new THREE.Mesh(
      new THREE.TubeGeometry(curve, 28, 0.032, 10, false),
      new THREE.MeshPhysicalMaterial({
        color: 0x94a3b8,
        roughness: 0.25,
        metalness: 0.65,
        transparent: true,
        opacity: 0.42,
      })
    );
    yawPivot.add(tube);

    const bMat = new THREE.MeshBasicMaterial({ color: 0xff3b30, toneMapped: false });
    const gMat = new THREE.SpriteMaterial({
      map: glowTex,
      color: 0xff3b30,
      transparent: true,
      opacity: 0.75,
      blending: THREE.NormalBlending,
      depthWrite: false,
    });
    const beads: THREE.Mesh[] = [];
    for (let k = 0; k < 5; k++) {
      const m = new THREE.Mesh(beadGeo, bMat);
      const sp = new THREE.Sprite(gMat);
      sp.scale.set(0.26, 0.26, 1);
      m.add(sp);
      m.visible = false;
      yawPivot.add(m);
      beads.push(m);
    }
    brakeLines.push({ curve, beads, mat: bMat, glowMat: gMat, phase: i * 0.23 });
  }

  // =========================================================================
  // 5. PART: CENTER ESC STABILITY CONTROLLER & YAW-RATE IMU ('esc_ecu')
  // =========================================================================
  const escPart = registerPart('esc_ecu', [0.05, 0.76, 0.42], [0, 0.95, 0.55], [0.05, 1.05, 0.55]);

  const escBase = new THREE.Mesh(createBeveledBlock(0.78, 0.18, 0.62, 0.05, 0.012), mats.anodizedDarkGray);
  escPart.root.add(escBase);
  const escPcb = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.035, 0.5), mats.ecuPcb);
  escPcb.position.y = 0.11;
  escPart.root.add(escPcb);
  // Central MEMS Yaw-Rate Gyro Chip
  const gyroChip = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.06, 0.24), mats.icPackage);
  gyroChip.position.y = 0.15;
  escPart.root.add(gyroChip);

  const escGlass = new THREE.Mesh(
    createBeveledBlock(0.76, 0.16, 0.6, 0.04, 0.01),
    new THREE.MeshPhysicalMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.22,
      roughness: 0.12,
      depthWrite: false,
    })
  );
  escGlass.position.y = 0.19;
  escPart.root.add(escGlass);
  escPart.shellMeshes.push(escGlass);

  // Corner mounting hex bolts
  for (const bx of [-0.32, 0.32]) {
    for (const bz of [-0.24, 0.24]) {
      const bolt = createHexBolt(0.025, 0.03, mats.stainlessSteel);
      bolt.position.set(bx, 0.1, bz);
      escPart.root.add(bolt);
    }
  }

  const yrsRingMat = new THREE.MeshBasicMaterial({ color: 0x22ff88, toneMapped: false });
  const yrsRing = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.022, 10, 24), yrsRingMat);
  yrsRing.rotation.x = Math.PI / 2;
  yrsRing.position.y = 0.2;
  escPart.root.add(yrsRing);

  // Dramatic 3D Holographic Yaw-Correction Torque Arc hovering above chassis center!
  const escHoloGroup = new THREE.Group();
  escHoloGroup.position.set(0, 1.38, 0.05);
  escHoloGroup.visible = false;
  escPart.root.add(escHoloGroup);

  const escArcMat = new THREE.MeshBasicMaterial({
    color: 0x22d3ee,
    transparent: true,
    opacity: 0.9,
    toneMapped: false,
  });
  const escArcMesh = new THREE.Mesh(new THREE.TorusGeometry(0.72, 0.042, 12, 32, Math.PI * 1.15), escArcMat);
  escArcMesh.rotation.x = Math.PI / 2;
  const escArrowHead = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.28, 12), escArcMat);
  escArrowHead.position.set(Math.cos(Math.PI * 1.15) * 0.72, 0, Math.sin(Math.PI * 1.15) * 0.72);
  escArrowHead.rotation.z = -Math.PI / 2;
  escArrowHead.rotation.y = Math.PI * 0.65;
  escHoloGroup.add(escArcMesh, escArrowHead);

  // =========================================================================
  // 6. PART: INTERACTIVE 3D STEERING WHEEL & TORSION-BAR TORQUE SENSOR ('eps_sensor')
  // =========================================================================
  const epsSensorPart = registerPart('eps_sensor', [-0.62, 1.48, -1.85], [-0.45, 1.1, -0.55], [-0.08, 1.32, -0.35]);

  const colTilt = new THREE.Group();
  colTilt.rotation.x = 0.56; // Ergonomic automotive steering column rake angle
  epsSensorPart.root.add(colTilt);

  // Transparent cutaway column tube showing glowing elastic torsion bar!
  const colTube = new THREE.Mesh(
    new THREE.CylinderGeometry(0.11, 0.11, 1.05, 18),
    new THREE.MeshPhysicalMaterial({
      color: 0x94a3b8,
      transparent: true,
      opacity: 0.26,
      roughness: 0.16,
      depthWrite: false,
    })
  );
  colTube.position.y = -0.12;
  colTilt.add(colTube);
  epsSensorPart.shellMeshes.push(colTube);

  // Internal glowing helical elastic torsion bar!
  const torsionMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    metalness: 0.6,
    roughness: 0.22,
    emissive: new THREE.Color(0x0ea5e9),
    emissiveIntensity: 0.5,
  });
  const torsionBar = new THREE.Mesh(createHelicalSpringGeometry(0.052, 0.72, 8, 0.015), torsionMat);
  torsionBar.position.y = -0.1;
  colTilt.add(torsionBar);

  // Dual Complementary Hall Torque Sensor Ring Housing (T1 / T2)
  const tasBox = new THREE.Mesh(createBeveledBlock(0.32, 0.22, 0.28, 0.04, 0.01), mats.connectorBlue);
  tasBox.position.y = -0.22;
  colTilt.add(tasBox);

  const tasLedMat = new THREE.MeshBasicMaterial({ color: 0x22ff88, toneMapped: false });
  const tasLed = new THREE.Mesh(new THREE.SphereGeometry(0.042, 12, 12), tasLedMat);
  tasLed.position.set(0.18, -0.22, 0.08);
  colTilt.add(tasLed);

  // Detailed 3-Spoke Sport Steering Wheel on top of shaft!
  const wheelGroup = new THREE.Group();
  wheelGroup.position.y = 0.48;
  colTilt.add(wheelGroup);

  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.048, 14, 36), mats.timingBeltRubber);
  rim.rotation.x = Math.PI / 2;
  // Vivid top-center racing alignment band so steering rotation angle is crystal clear!
  const topBand = new THREE.Mesh(
    new THREE.TorusGeometry(0.42, 0.053, 12, 12, 0.24),
    new THREE.MeshBasicMaterial({ color: 0x38bdf8, toneMapped: false })
  );
  topBand.rotation.x = Math.PI / 2;
  topBand.rotation.z = -Math.PI / 2 - 0.12;

  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.14, 0.09, 20), mats.anodizedDarkGray);
  wheelGroup.add(rim, topBand, hub);

  const spokeAngles = [0, Math.PI, -Math.PI / 2];
  for (const ang of spokeAngles) {
    const sp = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.042, 0.068), mats.castAluminum);
    sp.position.set(Math.cos(ang) * 0.21, 0, Math.sin(ang) * 0.21);
    sp.rotation.y = -ang;
    wheelGroup.add(sp);
  }

  // =========================================================================
  // 7. PART: CUTAWAY EPS BRUSHLESS ASSIST MOTOR, WORM GEARBOX & RACK ('eps_motor')
  // =========================================================================
  const epsMotorPart = registerPart('eps_motor', [0.0, 0.7, -1.78], [0.25, 0.45, -1.05], [0.65, 0.86, -0.78]);

  // Horizontal Steering Rack Housing spanning front axle
  const rackHousing = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 2.35, 18), mats.castAluminum);
  rackHousing.rotation.z = Math.PI / 2;
  epsMotorPart.root.add(rackHousing);
  epsMotorPart.shellMeshes.push(rackHousing);

  // Sliding Steel Steering Rack Bar & Left/Right Tie Rods (physically translate left/right!)
  const slidingRack = new THREE.Group();
  const rackShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, 3.72, 14), mats.chromePlated);
  rackShaft.rotation.z = Math.PI / 2;
  slidingRack.add(rackShaft);
  for (const sx of [-1.45, 1.45]) {
    // Accordion rubber dust boot
    const boot = new THREE.Mesh(new THREE.CylinderGeometry(0.092, 0.068, 0.34, 14), mats.timingBeltRubber);
    boot.rotation.z = Math.PI / 2;
    boot.position.x = sx;
    slidingRack.add(boot);
  }
  epsMotorPart.root.add(slidingRack);

  // Transparent Worm-Gear Reduction Box
  const wormBox = new THREE.Mesh(
    new THREE.CylinderGeometry(0.22, 0.22, 0.24, 22),
    new THREE.MeshPhysicalMaterial({
      color: 0x93c5fd,
      transparent: true,
      opacity: 0.26,
      roughness: 0.14,
      depthWrite: false,
    })
  );
  wormBox.position.set(0.45, 0.08, -0.05);
  wormBox.rotation.x = Math.PI / 2;
  epsMotorPart.root.add(wormBox);
  epsMotorPart.shellMeshes.push(wormBox);

  const wormGear = new THREE.Mesh(
    createTriggerWheelGeometry(0.17, 0.135, 0.05, 0.09, 24, 0),
    mats.brass
  );
  wormGear.position.set(0.45, 0.08, -0.05);
  epsMotorPart.root.add(wormGear);

  // Cutaway Brushless EPS Assist Motor (copper stator + spinning rotor + vivid assist halo!)
  const epsMotorShell = new THREE.Mesh(
    new THREE.CylinderGeometry(0.21, 0.21, 0.62, 22, 1, false, 0, Math.PI * 1.45),
    mats.valveCoverAnodized
  );
  epsMotorShell.rotation.z = Math.PI / 2;
  epsMotorShell.position.set(0.95, 0.12, -0.18);
  epsMotorPart.root.add(epsMotorShell);
  epsMotorPart.shellMeshes.push(epsMotorShell);

  const epsRotor = new THREE.Group();
  epsRotor.position.set(0.95, 0.12, -0.18);
  const epsStatorCoilMat = new THREE.MeshStandardMaterial({
    color: 0xd97706,
    metalness: 0.65,
    roughness: 0.28,
    emissive: new THREE.Color(0x000000),
    emissiveIntensity: 0,
  });
  const epsCore = new THREE.Mesh(new THREE.CylinderGeometry(0.145, 0.145, 0.52, 18), epsStatorCoilMat);
  epsCore.rotation.z = Math.PI / 2;
  const epsSpinBar = new THREE.Mesh(
    new THREE.BoxGeometry(0.55, 0.04, 0.31),
    new THREE.MeshBasicMaterial({ color: 0x38bdf8, toneMapped: false })
  );
  epsRotor.add(epsCore, epsSpinBar);
  epsMotorPart.root.add(epsRotor);

  const epsAssistHaloMat = new THREE.SpriteMaterial({
    map: glowTex,
    color: 0x38bdf8,
    transparent: true,
    opacity: 0,
    blending: THREE.NormalBlending,
    depthWrite: false,
  });
  const epsAssistHalo = new THREE.Sprite(epsAssistHaloMat);
  epsAssistHalo.position.set(0.95, 0.12, -0.42);
  epsAssistHalo.scale.set(0.95, 0.95, 1);
  epsMotorPart.root.add(epsAssistHalo);

  // =========================================================================
  // 8. 8 CLICKABLE YELLOW 3D TEST POINTS & VIRTUAL DMM PROBE HANDLES
  // =========================================================================
  const tpRingGeo = new THREE.TorusGeometry(0.11, 0.024, 10, 22);
  const tpCoreGeo = new THREE.SphereGeometry(0.052, 12, 12);

  for (const tp of CHASSIS_TEST_POINTS) {
    const tpMat = new THREE.MeshBasicMaterial({ color: 0xfacc15, toneMapped: false });
    const mesh = new THREE.Mesh(tpRingGeo, tpMat);
    mesh.position.set(tp.worldPos[0], tp.worldPos[1], tp.worldPos[2]);
    mesh.rotation.x = Math.PI / 2;
    mesh.userData.testPointId = tp.id;

    const core = new THREE.Mesh(tpCoreGeo, new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false }));
    mesh.add(core);
    root.add(mesh);
    testPointMeshes.set(tp.id, mesh);

    const el = document.createElement('div');
    el.className = 'pin-badge pw-tp-badge';
    el.textContent = TP_SHORT_CODES[tp.id] ?? tp.id;
    const obj = new CSS2DObject(el);
    obj.position.set(tp.worldPos[0], tp.worldPos[1] + 0.19, tp.worldPos[2]);
    root.add(obj);
    testPointBadges.set(tp.id, { obj, el });
  }

  const probeRed = createProbeHandle(0xef4444);
  const probeBlack = createProbeHandle(0x1e293b);
  root.add(probeRed, probeBlack);

  // Tag all meshes with owning partId for raycasting
  for (const [id, entry] of parts) {
    enableShadows(entry.root, true, true);
    entry.root.traverse((obj) => {
      if (!obj.userData.testPointId) {
        obj.userData.partId = id;
      }
    });
  }

  // Surface road material updater
  let lastSurface: RoadSurface | null = null;
  const applyRoadSurface = (s: RoadSurface) => {
    if (s === lastSurface) return;
    lastSurface = s;
    const setAsphalt = (m: THREE.MeshStandardMaterial, wet: boolean) => {
      m.color.setHex(wet ? 0x132030 : 0x1c2430);
      m.roughness = wet ? 0.16 : 0.82;
      m.metalness = wet ? 0.36 : 0.12;
      m.emissive.setHex(0x000000);
      m.emissiveIntensity = 0;
    };
    const setIce = (m: THREE.MeshStandardMaterial) => {
      m.color.setHex(0x38bdf8);
      m.roughness = 0.12;
      m.metalness = 0.25;
      m.emissive.setHex(0x0284c7);
      m.emissiveIntensity = 0.28;
    };
    if (s === 'dry') {
      setAsphalt(leftLaneMat, false);
      setAsphalt(rightLaneMat, false);
      leftStripeMat.color.setHex(0x94a3b8);
      rightStripeMat.color.setHex(0x94a3b8);
      dividerMat.color.setHex(0x475569);
    } else if (s === 'wet') {
      setAsphalt(leftLaneMat, true);
      setAsphalt(rightLaneMat, true);
      leftStripeMat.color.setHex(0x38bdf8);
      rightStripeMat.color.setHex(0x38bdf8);
      dividerMat.color.setHex(0x38bdf8);
    } else if (s === 'ice') {
      setIce(leftLaneMat);
      setIce(rightLaneMat);
      leftStripeMat.color.setHex(0xe0f2fe);
      rightStripeMat.color.setHex(0xe0f2fe);
      dividerMat.color.setHex(0xbae6fd);
    } else {
      // SPLIT-MU: Left Dry Asphalt (0.90) vs Right Crystalline Ice (0.18)!
      setAsphalt(leftLaneMat, false);
      setIce(rightLaneMat);
      leftStripeMat.color.setHex(0xfbbf24);
      rightStripeMat.color.setHex(0xe0f2fe);
      dividerMat.color.setHex(0xf59e0b);
    }
  };

  let roadScroll = 0;
  let pumpAngle = 0;
  let epsMotorAngle = 0;
  const posTmp = new THREE.Vector3();
  const tanTmp = new THREE.Vector3();
  const lookTmp = new THREE.Vector3();

  const updateVisuals = (t: ChassisTelemetry, dt: number, showFlow: boolean) => {
    const now = performance.now();
    applyRoadSurface(t.surface);

    // 1. Scroll road-deck stripes proportional to vehicle ground speed!
    roadScroll = (roadScroll + dt * (t.vehicleSpeedKmh / 14)) % 0.8;
    for (let i = 0; i < leftStripes.length; i++) {
      const z = -2.8 + i * 0.8 + roadScroll;
      leftStripes[i].position.z = z > 3.0 ? z - 6.4 : z;
      rightStripes[i].position.z = leftStripes[i].position.z;
    }

    // 2. Chassis visual fishtail/yaw motion & front wheel steering pivot!
    yawPivot.rotation.y = t.chassisYawVisualRad;
    const steerRad = THREE.MathUtils.degToRad(t.steerAngleDeg);
    wheelVisuals[0].steerPivot.rotation.y = -steerRad;
    wheelVisuals[1].steerPivot.rotation.y = -steerRad;

    // 3. Per-wheel rotation, caliper pressure glow, lockup skid warning & 4 brake lines!
    for (let i = 0; i < 4; i++) {
      const w = t.wheels[i];
      const vis = wheelVisuals[i];
      vis.spinGroup.rotation.x = -w.angleRad;

      const pNorm = Math.min(1, w.pressureMpa / 10);
      if (w.locked) {
        const pulse = 0.65 + 0.35 * Math.sin(now * 0.03);
        vis.caliperMat.emissive.setHex(0xff1e2d);
        vis.caliperMat.emissiveIntensity = 1.9 * pulse;
        vis.caliperGlowMat.color.setHex(0xff1e2d);
        vis.caliperGlowMat.opacity = 0.92 * pulse;
        vis.skidPoolMat.opacity = 0.85 * pulse;
      } else if (w.escActive) {
        vis.caliperMat.emissive.setHex(0x22d3ee);
        vis.caliperMat.emissiveIntensity = 1.8;
        vis.caliperGlowMat.color.setHex(0x22d3ee);
        vis.caliperGlowMat.opacity = 0.88;
        vis.skidPoolMat.opacity = 0.25;
      } else if (w.valvePhase === 'dump') {
        vis.caliperMat.emissive.setHex(0x22d3ee);
        vis.caliperMat.emissiveIntensity = 1.3;
        vis.caliperGlowMat.color.setHex(0x22d3ee);
        vis.caliperGlowMat.opacity = 0.72;
        vis.skidPoolMat.opacity = 0;
      } else if (pNorm > 0.05) {
        vis.caliperMat.emissive.setHex(w.valvePhase === 'hold' ? 0xf59e0b : 0xff453a);
        vis.caliperMat.emissiveIntensity = pNorm * 1.25;
        vis.caliperGlowMat.color.setHex(w.valvePhase === 'hold' ? 0xf59e0b : 0xff453a);
        vis.caliperGlowMat.opacity = pNorm * 0.65;
        vis.skidPoolMat.opacity = 0;
      } else {
        vis.caliperMat.emissiveIntensity = 0;
        vis.caliperGlowMat.opacity = 0;
        vis.skidPoolMat.opacity = 0;
      }

      // HCU 8 Solenoid Valve Coils live phase color!
      inletRingMats[i].color.setHex(
        w.valvePhase === 'hold' || w.valvePhase === 'dump' ? 0xf59e0b : w.valvePhase === 'build' ? 0xff3b30 : 0x334155
      );
      outletRingMats[i].color.setHex(w.valvePhase === 'dump' ? 0x22d3ee : 0x334155);
      outletGlowMats[i].opacity = w.valvePhase === 'dump' ? 0.92 : 0;

      // Hydraulic brake line animated pressure chevrons
      const bl = brakeLines[i];
      if (!showFlow || w.valvePhase === 'idle' || w.pressureMpa < 0.4) {
        for (const b of bl.beads) b.visible = false;
      } else {
        const col = VALVE_PHASE_COLORS[w.valvePhase];
        bl.mat.color.setHex(col);
        bl.glowMat.color.setHex(col);
        const dir = w.valvePhase === 'dump' ? -1 : 1;
        const spd = w.valvePhase === 'hold' ? 0.08 : w.valvePhase === 'dump' ? 1.55 : 0.95;
        bl.phase = (bl.phase + dt * spd * dir + 10) % 1;
        bl.beads.forEach((b, k) => {
          b.visible = true;
          const u = (bl.phase + k / bl.beads.length) % 1;
          bl.curve.getPointAt(u, posTmp);
          bl.curve.getTangentAt(u, tanTmp);
          if (dir < 0) tanTmp.negate();
          b.position.copy(posTmp);
          lookTmp.copy(posTmp).add(tanTmp);
          b.lookAt(lookTmp);
        });
      }
    }

    // 4. Front 48-tooth WSS tone rings & live Hall square-wave pulse LEDs
    wssFlVis.toneRing.rotation.x = -t.wheels[0].angleRad;
    wssFrVis.toneRing.rotation.x = -t.wheels[1].angleRad;
    const flAlive = (t.nodeFreqHz.tp_wss_fl ?? 0) > 1;
    const flHi = flAlive && t.wheels[0].wssSignalV > 2.5;
    wssFlVis.ledMat.color.setHex(flAlive ? (flHi ? 0x22ff66 : 0x064e3b) : 0xef4444);
    wssFlVis.haloMat.color.setHex(flAlive ? 0x22ff66 : 0xef4444);
    wssFlVis.haloMat.opacity = flAlive ? (flHi ? 0.85 : 0.18) : 0.55;

    const frAlive = (t.nodeFreqHz.tp_wss_fr ?? 0) > 1;
    const frHi = frAlive && t.wheels[1].wssSignalV > 2.5;
    wssFrVis.ledMat.color.setHex(frAlive ? (frHi ? 0x22ff66 : 0x064e3b) : 0xef4444);
    wssFrVis.haloMat.opacity = frAlive ? (frHi ? 0.85 : 0.18) : 0.2;

    // 5. HCU Return Pump spinning & twin hydraulic accumulators pulsing
    if (t.hcuPumpRunning) {
      pumpAngle += dt * 26;
      pumpRotor.rotation.x = pumpAngle;
      pumpGlowMat.opacity = 0.72 + 0.25 * Math.sin(now * 0.04);
      accumPistons.forEach((p, idx) => {
        p.position.y = -0.28 + Math.sin(now * 0.032 + idx * Math.PI) * 0.07;
      });
    } else {
      pumpGlowMat.opacity = 0;
      accumPistons.forEach((p) => {
        p.position.y = -0.26;
      });
    }

    // 6. ESC Holographic Counter-Yaw Torque Arc & YRS IMU status
    const yrsHealthy = (t.nodeDcV.tp_yrs_sig ?? 0) > 0.5;
    yrsRingMat.color.setHex(!yrsHealthy ? 0xff2222 : t.escActive ? 0x22d3ee : 0x22ff88);
    if (t.escActive || Math.abs(t.yawErrorDegS) > 9) {
      escHoloGroup.visible = true;
      escArcMat.color.setHex(t.escActive ? 0x22d3ee : 0xff2222);
      escHoloGroup.rotation.y += dt * (t.yawErrorDegS >= 0 ? -3.4 : 3.4);
    } else {
      escHoloGroup.visible = false;
    }

    // 7. EPS Steering Wheel, Glowing Torsion Bar, Rack-and-Pinion & Brushless Assist Motor!
    wheelGroup.rotation.y = -steerRad * 3.8;
    slidingRack.position.x = (t.steerAngleDeg / 32) * 0.28;
    wormGear.rotation.z = -steerRad * 6.5;

    const absAssist = Math.abs(t.epsAssistTorqueNm);
    const steerSign = Math.sign(t.steerAngleDeg);
    if (t.epsHeavyWarning) {
      torsionMat.emissive.setHex(0xff2222);
      torsionMat.emissiveIntensity = 1.4;
      tasLedMat.color.setHex(0xff2222);
      epsStatorCoilMat.emissiveIntensity = 0;
      epsAssistHaloMat.opacity = 0;
    } else {
      const col = steerSign >= 0 ? 0xf59e0b : 0x22d3ee;
      torsionMat.emissive.setHex(Math.abs(t.steerAngleDeg) > 2 ? col : 0x0ea5e9);
      torsionMat.emissiveIntensity = 0.35 + Math.min(1.6, Math.abs(t.driverTorqueNm) * 0.35);
      tasLedMat.color.setHex(0x22ff88);
      if (absAssist > 0.6) {
        epsMotorAngle += dt * absAssist * 2.2 * (steerSign || 1);
        epsRotor.rotation.x = epsMotorAngle;
        epsStatorCoilMat.emissive.setHex(col);
        epsStatorCoilMat.emissiveIntensity = Math.min(1.8, t.epsMotorCurrentA / 16);
        epsAssistHaloMat.color.setHex(col);
        epsAssistHaloMat.opacity = Math.min(0.92, t.epsMotorCurrentA / 24);
      } else {
        epsStatorCoilMat.emissiveIntensity = 0;
        epsAssistHaloMat.opacity = 0;
      }
    }

    // 8. Front Chassis MIL Warning Lamps (ABS / ESC / EPS)
    absDashLamp.lampMat.color.setHex(t.absLampOn ? 0xf59e0b : t.absActive ? 0x22d3ee : 0x2d240b);
    absDashLamp.haloMat.color.setHex(t.absLampOn ? 0xf59e0b : 0x22d3ee);
    absDashLamp.haloMat.opacity = t.absLampOn ? 0.9 : t.absActive ? 0.55 + 0.4 * Math.sin(now * 0.03) : 0;

    escDashLamp.lampMat.color.setHex(t.escLampOn ? 0xf59e0b : t.escActive ? 0x38bdf8 : 0x2d240b);
    escDashLamp.haloMat.color.setHex(t.escLampOn ? 0xf59e0b : 0x38bdf8);
    escDashLamp.haloMat.opacity = t.escLampOn ? 0.9 : t.escActive ? 0.6 + 0.4 * Math.sin(now * 0.035) : 0;

    epsDashLamp.lampMat.color.setHex(t.epsLampOn ? 0xff1e2d : 0x330d12);
    epsDashLamp.haloMat.color.setHex(0xff1e2d);
    epsDashLamp.haloMat.opacity = t.epsLampOn ? 0.94 : 0;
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
