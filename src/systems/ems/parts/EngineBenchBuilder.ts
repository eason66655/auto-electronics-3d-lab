import * as THREE from 'three';
import {
  createBeveledBlock,
  createGearGeometry,
  createHelicalSpringGeometry,
  createHexBolt,
  enableShadows,
  tagPartId,
} from '../../../geometry/primitives';
import type { MaterialLibrary } from '../../../materials/materialLibrary';
import type { LabPartHandle, PartMetadata } from '../../../types/lab';

export const CYL_X = [-1.425, -0.475, 0.475, 1.425] as const;
// Standard Inline-4 1-3-4-2 phase offsets in degrees of crankshaft rotation (0..720)
// Cyl 1: 0 deg, Cyl 3: 180 deg, Cyl 4: 360 deg, Cyl 2: 540 deg
export const CYL_PHASE_DEG = [0, 540, 180, 360] as const;

export interface ValveUnitRef {
  stemGroup: THREE.Group;
  springMesh: THREE.Mesh;
  baseY: number;
  cylIndex: number;
  isIntake: boolean;
}

export interface EngineBenchAnimatedRefs {
  crankshaftGroup: THREE.Group;
  intakeCamGroup: THREE.Group;
  exhaustCamGroup: THREE.Group;
  crankGear: THREE.Mesh;
  intakeCamGear: THREE.Mesh;
  exhaustCamGear: THREE.Mesh;
  waterPumpPulley: THREE.Group;
  pistons: THREE.Group[];
  conrods: THREE.Group[];
  valves: ValveUnitRef[];
}

export interface EngineBenchBuildResult {
  handle: LabPartHandle;
  animated: EngineBenchAnimatedRefs;
}

const CRANK_RADIUS = 0.32;
const CONROD_LENGTH = 1.08;

/** Creates a smooth flat synchronous timing belt ribbon extruded along a closed spline */
function createFlatBeltRibbon(
  pointsYZ: [number, number][],
  beltWidth: number,
  beltThickness: number
): THREE.ExtrudeGeometry {
  const closedLoop = [...pointsYZ, pointsYZ[0]].map(([y, z]) => new THREE.Vector2(z, y));
  const smoothPts = new THREE.SplineCurve(closedLoop).getPoints(72);

  const outer = new THREE.Shape();
  const innerPts: [number, number][] = [];

  const cy = 1.5;
  const cz = 0.0;
  for (let i = 0; i < smoothPts.length - 1; i++) {
    const z = smoothPts[i].x;
    const y = smoothPts[i].y;
    if (i === 0) outer.moveTo(z, y);
    else outer.lineTo(z, y);

    const dy = y - cy;
    const dz = z - cz;
    const len = Math.hypot(dy, dz) || 1;
    innerPts.push([y - (dy / len) * beltThickness, z - (dz / len) * beltThickness]);
  }
  outer.closePath();

  const hole = new THREE.Path();
  for (let i = innerPts.length - 1; i >= 0; i--) {
    const [y, z] = innerPts[i];
    if (i === innerPts.length - 1) hole.moveTo(z, y);
    else hole.lineTo(z, y);
  }
  hole.closePath();
  outer.holes.push(hole);

  const geom = new THREE.ExtrudeGeometry(outer, {
    depth: beltWidth,
    bevelEnabled: true,
    bevelThickness: 0.005,
    bevelSize: 0.004,
    bevelSegments: 1,
    curveSegments: 12,
  });
  geom.translate(0, 0, -beltWidth / 2);
  geom.rotateY(-Math.PI / 2);
  geom.computeVertexNormals();
  return geom;
}

/** Creates a 3-bolt triangular exhaust flange */
function createTriangularFlange(radius: number, thickness: number, boreRadius: number): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 - Math.PI / 2;
    const nextA = ((i + 1) / 3) * Math.PI * 2 - Math.PI / 2;
    const x1 = Math.cos(a) * radius;
    const y1 = Math.sin(a) * radius;
    const x2 = Math.cos(nextA) * radius;
    const y2 = Math.sin(nextA) * radius;
    const mx = (x1 + x2) * 0.42;
    const my = (y1 + y2) * 0.42;
    if (i === 0) shape.moveTo(x1, y1);
    shape.quadraticCurveTo(mx, my, x2, y2);
  }
  const hole = new THREE.Path();
  hole.absarc(0, 0, boreRadius, 0, Math.PI * 2, true);
  shape.holes.push(hole);

  const g = new THREE.ExtrudeGeometry(shape, {
    depth: thickness,
    bevelEnabled: true,
    bevelThickness: 0.008,
    bevelSize: 0.008,
    bevelSegments: 1,
  });
  g.translate(0, 0, -thickness / 2);
  g.computeVertexNormals();
  return g;
}

export function buildEngineBench(
  mats: MaterialLibrary,
  meta: PartMetadata
): EngineBenchBuildResult {
  const root = new THREE.Group();
  root.name = 'part_engine_bench';
  const shellMeshes: THREE.Mesh[] = [];

  // =========================================================================
  // 1. HEAVY-DUTY AUTOMOTIVE LAB DYNAMOMETER STAND
  // =========================================================================
  const standGroup = new THREE.Group();

  // Welded steel rectangular base frame (perimeter beams + recessed deck plate)
  const basePlate = new THREE.Mesh(
    createBeveledBlock(6.55, 0.1, 2.95, 0.12, 0.018),
    mats.benchFrameSteel
  );
  basePlate.position.set(0.55, -1.52, 0.1);
  standGroup.add(basePlate);

  // 4 Vibration-Damping Leveling Feet under stand corners
  for (const fx of [-2.45, 3.55]) {
    for (const fz of [-1.18, 1.38]) {
      const footPad = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 0.07, 18), mats.nylonBlack);
      footPad.position.set(fx, -1.585, fz);
      const footStem = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.08, 12), mats.stainlessSteel);
      footStem.position.set(fx, -1.54, fz);
      standGroup.add(footPad, footStem);
    }
  }

  // Brushed aluminum extruded T-slot side trim rails
  for (const zOff of [-1.32, 1.52]) {
    const rail = new THREE.Mesh(
      createBeveledBlock(6.3, 0.08, 0.1, 0.018, 0.01),
      mats.darkCastAluminum
    );
    rail.position.set(0.55, -1.46, zOff);
    standGroup.add(rail);

    const slotGroove = new THREE.Mesh(new THREE.BoxGeometry(6.15, 0.022, 0.106), mats.anodizedDarkGray);
    slotGroove.position.set(0.55, -1.46, zOff);
    standGroup.add(slotGroove);
  }

  // 4 Structural Box-Section Cradle Pillars + Triangular Gussets + Elastomer Engine Mounts
  const legPositions: [number, number][] = [
    [-1.78, -0.82], [-1.78, 0.82],
    [1.78, -0.82], [1.78, 0.82],
  ];
  for (const [lx, lz] of legPositions) {
    const pillar = new THREE.Mesh(
      createBeveledBlock(0.16, 1.36, 0.16, 0.025, 0.01),
      mats.benchFrameSteel
    );
    pillar.position.set(lx, -0.82, lz);
    standGroup.add(pillar);

    // Base flange with 2 anchor bolts
    const baseFoot = new THREE.Mesh(createBeveledBlock(0.32, 0.05, 0.32, 0.03, 0.008), mats.anodizedDarkGray);
    baseFoot.position.set(lx, -1.45, lz);
    standGroup.add(baseFoot);
    for (const bx of [-0.1, 0.1]) {
      const b = createHexBolt(0.024, 0.026, mats.stainlessSteel);
      b.position.set(lx + bx, -1.425, lz + (lz > 0 ? 0.1 : -0.1));
      standGroup.add(b);
    }

    // Cast aluminum engine mount arm + vulcanized rubber isolator puck
    const mountArm = new THREE.Mesh(createBeveledBlock(0.24, 0.12, 0.34, 0.03, 0.01), mats.castAluminum);
    mountArm.position.set(lx, -0.15, lz * 0.86);
    standGroup.add(mountArm);

    const rubberIsolator = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.12, 0.1, 18), mats.nylonBlack);
    rubberIsolator.position.set(lx, -0.06, lz * 0.94);
    standGroup.add(rubberIsolator);

    const mountBolt = createHexBolt(0.032, 0.034, mats.stainlessSteel);
    mountBolt.position.set(lx, -0.01, lz * 0.94);
    standGroup.add(mountBolt);

    // Welded diagonal steel brace strut
    const brace = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.72, 0.08), mats.anodizedDarkGray);
    brace.position.set(lx, -1.2, lz * 1.18);
    brace.rotation.x = lz > 0 ? -0.42 : 0.42;
    standGroup.add(brace);
  }

  // Longitudinal tie beams linking front & rear stand legs
  for (const lz of [-0.82, 0.82]) {
    const tieBeam = new THREE.Mesh(createBeveledBlock(3.6, 0.11, 0.11, 0.02, 0.008), mats.benchFrameSteel);
    tieBeam.position.set(0, -1.18, lz);
    standGroup.add(tieBeam);
  }

  // ECU Instrument Pedestal Arm (+X = 3.15)
  const ecuPost = new THREE.Mesh(createBeveledBlock(0.2, 1.72, 0.22, 0.03, 0.012), mats.benchFrameSteel);
  ecuPost.position.set(3.15, -0.64, 0.05);
  standGroup.add(ecuPost);

  const ecuCrossBeam = new THREE.Mesh(createBeveledBlock(1.42, 0.12, 0.18, 0.02, 0.01), mats.benchFrameSteel);
  ecuCrossBeam.position.set(2.46, -0.98, 0.05);
  standGroup.add(ecuCrossBeam);

  const ecuGusset = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.08, 0.12), mats.anodizedDarkGray);
  ecuGusset.position.set(2.8, -0.58, 0.05);
  ecuGusset.rotation.z = 0.78;
  standGroup.add(ecuGusset);

  root.add(standGroup);

  // =========================================================================
  // 2. CAST ALUMINUM DEEP-SUMP OIL PAN WITH BOLTED FLANGE & DRAIN PLUG
  // =========================================================================
  const panGroup = new THREE.Group();

  // Machined upper oil pan mounting rail flange + 14 M6 bolts
  const panFlange = new THREE.Mesh(createBeveledBlock(4.14, 0.08, 1.48, 0.06, 0.012), mats.castAluminum);
  panFlange.position.set(0, -0.34, 0);
  shellMeshes.push(panFlange);
  panGroup.add(panFlange);

  for (let bx = -1.85; bx <= 1.85; bx += 0.616) {
    for (const bz of [-0.67, 0.67]) {
      const pb = createHexBolt(0.026, 0.028, mats.stainlessSteel);
      pb.rotation.x = Math.PI;
      pb.position.set(bx, -0.38, bz);
      panGroup.add(pb);
    }
  }

  // Upper shallow pan body + deeper rear oil sump reservoir (realistic stepped sump profile!)
  const panUpper = new THREE.Mesh(createBeveledBlock(3.88, 0.42, 1.28, 0.1, 0.025), mats.anodizedDarkGray);
  panUpper.position.set(0.0, -0.58, 0.0);
  shellMeshes.push(panUpper);
  panGroup.add(panUpper);

  const panDeepSump = new THREE.Mesh(createBeveledBlock(2.2, 0.36, 1.18, 0.12, 0.025), mats.anodizedDarkGray);
  panDeepSump.position.set(0.75, -0.92, 0.0);
  shellMeshes.push(panDeepSump);
  panGroup.add(panDeepSump);

  // Underside aluminum oil-cooling heat-dissipation fins
  for (let i = -4; i <= 4; i++) {
    const fin = new THREE.Mesh(new THREE.BoxGeometry(2.05, 0.045, 0.024), mats.darkCastAluminum);
    fin.position.set(0.75, -1.11, i * 0.11);
    panGroup.add(fin);
  }

  // Brass hex magnetic oil drain plug + copper crush washer on sump side
  const drainBoss = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.085, 0.06, 16), mats.darkCastAluminum);
  drainBoss.rotation.x = Math.PI / 2;
  drainBoss.position.set(1.45, -0.94, 0.6);
  const drainPlug = createHexBolt(0.045, 0.045, mats.brass);
  drainPlug.rotation.x = Math.PI / 2;
  drainPlug.position.set(1.45, -0.94, 0.625);
  panGroup.add(drainBoss, drainPlug);

  root.add(panGroup);

  // =========================================================================
  // 3. PRECISION SEMI-CUTAWAY CYLINDER BLOCK (With Ribbing, Core Plugs,
  //    Crimson Teaching Cutaway Edges, Spin-On Oil Filter & Dipstick!)
  // =========================================================================
  const blockGroup = new THREE.Group();

  // Rear solid block casting (-Z side)
  const rearWall = new THREE.Mesh(createBeveledBlock(4.12, 2.16, 0.44, 0.06, 0.02), mats.engineBlockMetal);
  rearWall.position.set(0.0, 0.8, -0.54);
  shellMeshes.push(rearWall);
  blockGroup.add(rearWall);

  // External cast stiffening webs & 3 Brass Core (Freeze) Plugs on rear wall
  for (let i = 0; i < 4; i++) {
    const rx = CYL_X[i];
    const ribV = new THREE.Mesh(createBeveledBlock(0.07, 1.55, 0.06, 0.015, 0.008), mats.darkCastAluminum);
    ribV.position.set(rx + 0.46, 0.9, -0.76);
    blockGroup.add(ribV);
  }
  for (const px of [-1.05, 0.0, 1.05]) {
    const plugBoss = new THREE.Mesh(new THREE.CylinderGeometry(0.155, 0.165, 0.05, 22), mats.engineBlockMetal);
    plugBoss.rotation.x = Math.PI / 2;
    plugBoss.position.set(px, 1.18, -0.76);
    const brassPlug = new THREE.Mesh(new THREE.CylinderGeometry(0.125, 0.125, 0.045, 22), mats.brass);
    brassPlug.rotation.x = Math.PI / 2;
    brassPlug.position.set(px, 1.18, -0.775);
    blockGroup.add(plugBoss, brassPlug);
  }

  // Front-Right Solid Casting Half (covers Cyl 3 & 4, leaving Cyl 1 & 2 open cutaway!)
  const frontRightWall = new THREE.Mesh(createBeveledBlock(2.08, 2.12, 0.36, 0.05, 0.02), mats.engineBlockMetal);
  frontRightWall.position.set(1.02, 0.82, 0.56);
  shellMeshes.push(frontRightWall);
  blockGroup.add(frontRightWall);

  // Structural cast criss-cross stiffening ribs & brass freeze plug on front-right block face
  for (const ry of [0.32, 0.96, 1.54]) {
    const hRib = new THREE.Mesh(createBeveledBlock(1.88, 0.055, 0.055, 0.012, 0.006), mats.darkCastAluminum);
    hRib.position.set(1.04, ry, 0.745);
    blockGroup.add(hRib);
  }
  for (const rx of [0.48, 1.18, 1.78]) {
    const vRib = new THREE.Mesh(createBeveledBlock(0.055, 1.72, 0.055, 0.012, 0.006), mats.darkCastAluminum);
    vRib.position.set(rx, 0.84, 0.745);
    blockGroup.add(vRib);
  }
  const frontPlug = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.04, 22), mats.brass);
  frontPlug.rotation.x = Math.PI / 2;
  frontPlug.position.set(0.84, 1.24, 0.75);
  blockGroup.add(frontPlug);

  // Spin-on Automotive Oil Filter Canister + Cast Aluminum Oil Cooler Boss (front-right lower block)
  const oilFilterGroup = new THREE.Group();
  oilFilterGroup.position.set(1.42, 0.35, 0.84);
  oilFilterGroup.rotation.set(0.45, 0.25, -0.18);

  const filterHousing = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.21, 0.14, 24), mats.castAluminum);
  filterHousing.rotation.x = Math.PI / 2;
  const filterCan = new THREE.Mesh(new THREE.CylinderGeometry(0.165, 0.165, 0.42, 24), mats.oilFilterBlue);
  filterCan.rotation.x = Math.PI / 2;
  filterCan.position.z = 0.26;
  const filterEndFlute = new THREE.Mesh(new THREE.CylinderGeometry(0.155, 0.165, 0.08, 14), mats.oilFilterBlue);
  filterEndFlute.rotation.x = Math.PI / 2;
  filterEndFlute.position.z = 0.49;
  const filterGasket = new THREE.Mesh(new THREE.TorusGeometry(0.166, 0.016, 8, 24), mats.nylonBlack);
  filterGasket.position.z = 0.06;
  oilFilterGroup.add(filterHousing, filterCan, filterEndFlute, filterGasket);
  blockGroup.add(oilFilterGroup);

  // Oil Dipstick Tube & Yellow Pull Ring beside Cylinder 4
  const dipCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(1.88, -0.1, 0.62),
    new THREE.Vector3(1.94, 0.75, 0.78),
    new THREE.Vector3(1.92, 1.72, 0.92),
    new THREE.Vector3(1.85, 2.38, 0.95),
  ]);
  const dipTube = new THREE.Mesh(new THREE.TubeGeometry(dipCurve, 24, 0.026, 10, false), mats.anodizedDarkGray);
  const dipHandle = new THREE.Mesh(new THREE.TorusGeometry(0.068, 0.018, 10, 20), mats.connectorYellow);
  dipHandle.position.set(1.85, 2.48, 0.95);
  dipHandle.rotation.y = 0.4;
  blockGroup.add(dipTube, dipHandle);

  // Cutaway Section Walls & Museum-Grade Crimson Cut-Face Trim around Cyl 1 & 2!
  const cutEdgeMid = new THREE.Mesh(new THREE.BoxGeometry(0.032, 2.12, 0.37), mats.cutawaySectionRed);
  cutEdgeMid.position.set(-0.015, 0.82, 0.56);
  blockGroup.add(cutEdgeMid);

  const leftEndWall = new THREE.Mesh(createBeveledBlock(0.24, 2.14, 1.48, 0.04, 0.015), mats.engineBlockMetal);
  leftEndWall.position.set(-1.96, 0.82, 0.0);
  shellMeshes.push(leftEndWall);
  blockGroup.add(leftEndWall);

  const rightEndWall = new THREE.Mesh(createBeveledBlock(0.24, 2.14, 1.48, 0.04, 0.015), mats.engineBlockMetal);
  rightEndWall.position.set(1.96, 0.82, 0.0);
  shellMeshes.push(rightEndWall);
  blockGroup.add(rightEndWall);

  // Precision Machined Deck Plate + Red Cutaway Front Lip on Cyl 1–2
  const topDeck = new THREE.Mesh(createBeveledBlock(4.18, 0.13, 1.54, 0.04, 0.012), mats.machinedSteel);
  topDeck.position.set(0, 1.88, 0);
  shellMeshes.push(topDeck);
  blockGroup.add(topDeck);

  // 4 Honed Cast-Iron Cylinder Liners + Water Jacket Passages (Cyl 1 & 2 dramatically cutaway!)
  for (let i = 0; i < 4; i++) {
    const isCutaway = i < 2;
    const linerGeom = new THREE.CylinderGeometry(
      0.415,
      0.415,
      1.38,
      36,
      1,
      true,
      isCutaway ? Math.PI * 0.54 : 0,
      isCutaway ? Math.PI * 0.92 : Math.PI * 2
    );
    const liner = new THREE.Mesh(linerGeom, mats.machinedSteel);
    liner.position.set(CYL_X[i], 1.18, 0);
    blockGroup.add(liner);

    const jacketGeom = new THREE.CylinderGeometry(
      0.468,
      0.468,
      1.36,
      36,
      1,
      true,
      isCutaway ? Math.PI * 0.56 : 0,
      isCutaway ? Math.PI * 0.88 : Math.PI * 2
    );
    const jacket = new THREE.Mesh(jacketGeom, mats.darkCastAluminum);
    jacket.position.set(CYL_X[i], 1.18, 0);
    blockGroup.add(jacket);

    // Crimson cutaway section wall strips along the sliced bore edges of Cyl 1 & 2
    if (isCutaway) {
      for (const side of [-1, 1]) {
        const edgeStrip = new THREE.Mesh(new THREE.BoxGeometry(0.056, 1.37, 0.03), mats.cutawaySectionRed);
        edgeStrip.position.set(CYL_X[i] + side * 0.44, 1.18, 0.03);
        blockGroup.add(edgeStrip);
      }
    }
  }

  // 5 Forged Main Bearing Bulkheads & Bolted Main Caps supporting Crankshaft
  for (const bx of [-1.9, -0.95, 0.0, 0.95, 1.9]) {
    const bulkhead = new THREE.Mesh(createBeveledBlock(0.14, 0.66, 1.16, 0.04, 0.01), mats.darkCastAluminum);
    bulkhead.position.set(bx, -0.04, -0.14);
    blockGroup.add(bulkhead);

    const mainCap = new THREE.Mesh(createBeveledBlock(0.16, 0.24, 0.52, 0.04, 0.01), mats.machinedSteel);
    mainCap.position.set(bx, -0.22, 0.0);
    blockGroup.add(mainCap);
  }

  root.add(blockGroup);

  // =========================================================================
  // 4. FORGED CRANKSHAFT, 72-TOOTH FLYWHEEL, 4 PISTONS & H-BEAM CONRODS
  // =========================================================================
  const crankshaftGroup = new THREE.Group();
  crankshaftGroup.position.set(0, 0, 0);

  const mainJournal = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 4.78, 24), mats.machinedSteel);
  mainJournal.rotation.z = Math.PI / 2;
  mainJournal.position.x = -0.18;
  crankshaftGroup.add(mainJournal);

  // High-Detail Flywheel at Rear (+X = 2.18) with Real 72-Tooth Starter Ring Gear & 6 Crank Bolts!
  const flywheelG = new THREE.Group();
  flywheelG.position.set(2.18, 0, 0);

  const fwDisc = new THREE.Mesh(new THREE.CylinderGeometry(0.73, 0.73, 0.13, 48), mats.darkCastAluminum);
  fwDisc.rotation.z = Math.PI / 2;
  flywheelG.add(fwDisc);

  const fwFriction = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.62, 0.145, 40), mats.machinedSteel);
  fwFriction.rotation.z = Math.PI / 2;
  flywheelG.add(fwFriction);

  // Real Toothed Starter Ring Gear around flywheel perimeter
  const ringGear = new THREE.Mesh(
    createGearGeometry(0.76, 68, 0.045, 0.08, 0.7, 0),
    mats.stainlessSteel
  );
  ringGear.rotation.y = Math.PI / 2;
  ringGear.position.x = -0.025;
  flywheelG.add(ringGear);

  // 6 Flywheel Hub Bolts
  for (let b = 0; b < 6; b++) {
    const ba = (b / 6) * Math.PI * 2;
    const fb = createHexBolt(0.032, 0.035, mats.chromePlated);
    fb.rotation.z = -Math.PI / 2;
    fb.position.set(0.075, Math.cos(ba) * 0.2, Math.sin(ba) * 0.2);
    flywheelG.add(fb);
  }
  crankshaftGroup.add(flywheelG);

  // Forged Crank Throws (Flat-plane Inline-4: 1 & 4 at 0°, 2 & 3 at 180°)
  const throwAngles = [0, Math.PI, Math.PI, 0];
  for (let i = 0; i < 4; i++) {
    const cx = CYL_X[i];
    const ang = throwAngles[i];
    const py = Math.cos(ang) * CRANK_RADIUS;
    const pz = Math.sin(ang) * CRANK_RADIUS;

    const pin = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.105, 0.34, 20), mats.chromePlated);
    pin.rotation.z = Math.PI / 2;
    pin.position.set(cx, py, pz);
    crankshaftGroup.add(pin);

    // Sculpted counterweight cheeks
    for (const side of [-0.22, 0.22]) {
      const web = new THREE.Mesh(createBeveledBlock(0.11, 0.72, 0.38, 0.14, 0.018), mats.darkCastAluminum);
      web.position.set(cx + side, 0, 0);
      web.rotation.x = ang;
      crankshaftGroup.add(web);
    }
  }
  root.add(crankshaftGroup);

  // 4 Machined Pistons (skirt cutouts, 3 rings, valve reliefs) + Forged H-Beam Conrods with Rod Bolts
  const pistons: THREE.Group[] = [];
  const conrods: THREE.Group[] = [];

  for (let i = 0; i < 4; i++) {
    const cx = CYL_X[i];
    const pistonG = new THREE.Group();
    pistonG.position.set(cx, 1.35, 0);

    // Upper ring land crown
    const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.37, 0.37, 0.24, 36), mats.machinedSteel);
    crown.position.y = 0.13;
    pistonG.add(crown);

    // Tapered slipper skirt below ring land
    const skirt = new THREE.Mesh(new THREE.CylinderGeometry(0.355, 0.348, 0.22, 32), mats.castAluminum);
    skirt.position.y = -0.07;
    pistonG.add(skirt);

    // Recessed combustion bowl & 4 valve relief pockets on piston top
    const domeDish = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.23, 0.032, 24), mats.anodizedDarkGray);
    domeDish.position.y = 0.252;
    pistonG.add(domeDish);

    // 2 Compression rings + 1 Oil control ring
    for (const [ry, mat] of [[0.21, mats.chromePlated], [0.155, mats.anodizedDarkGray], [0.1, mats.brass]] as const) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.374, 0.012, 8, 36), mat);
      ring.rotation.x = Math.PI / 2;
      ring.position.y = ry;
      pistonG.add(ring);
    }

    // Wrist pin (gudgeon pin) with circlip ends
    const wristPin = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.068, 0.68, 18), mats.chromePlated);
    wristPin.rotation.z = Math.PI / 2;
    wristPin.position.y = -0.04;
    pistonG.add(wristPin);

    root.add(pistonG);
    pistons.push(pistonG);

    // Forged H-Beam Connecting Rod with Split Big-End Cap & ARP-Style Rod Bolts
    const rodG = new THREE.Group();
    rodG.position.set(cx, 0, 0);

    const bigEnd = new THREE.Mesh(new THREE.TorusGeometry(0.145, 0.055, 12, 26), mats.machinedSteel);
    bigEnd.rotation.y = Math.PI / 2;
    rodG.add(bigEnd);

    // Big-end bearing cap bolt ears
    for (const bz of [-0.18, 0.18]) {
      const ear = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.14, 0.06), mats.machinedSteel);
      ear.position.set(0, -0.02, bz);
      const rodBolt = createHexBolt(0.02, 0.035, mats.anodizedDarkGray);
      rodBolt.rotation.x = Math.PI;
      rodBolt.position.set(0, -0.09, bz);
      rodG.add(ear, rodBolt);
    }

    // H-Beam shank (web + two raised flanges)
    const beamWeb = new THREE.Mesh(new THREE.BoxGeometry(0.045, CONROD_LENGTH * 0.78, 0.13), mats.darkCastAluminum);
    beamWeb.position.y = CONROD_LENGTH * 0.5;
    const flangeL = new THREE.Mesh(new THREE.BoxGeometry(0.1, CONROD_LENGTH * 0.76, 0.028), mats.machinedSteel);
    flangeL.position.set(0, CONROD_LENGTH * 0.5, -0.06);
    const flangeR = new THREE.Mesh(new THREE.BoxGeometry(0.1, CONROD_LENGTH * 0.76, 0.028), mats.machinedSteel);
    flangeR.position.set(0, CONROD_LENGTH * 0.5, 0.06);
    rodG.add(beamWeb, flangeL, flangeR);

    const smallEnd = new THREE.Mesh(new THREE.TorusGeometry(0.092, 0.035, 10, 22), mats.brass);
    smallEnd.rotation.y = Math.PI / 2;
    smallEnd.position.y = CONROD_LENGTH;
    rodG.add(smallEnd);

    root.add(rodG);
    conrods.push(rodG);
  }

  // =========================================================================
  // 5. CUTAWAY DOHC 16V CYLINDER HEAD, ANIMATED VALVETRAIN & SCULPTED VALVE COVER
  // =========================================================================
  const headGroup = new THREE.Group();

  // Multi-Layer Steel (MLS) Copper Head Gasket Seam
  const headGasket = new THREE.Mesh(new THREE.BoxGeometry(4.18, 0.035, 1.58), mats.copperSolid);
  headGasket.position.set(0, 1.955, 0);
  headGroup.add(headGasket);

  // Cylinder Head — Right Half Solid + Rear Wall Solid, Front-Left Cutaway Window Exposing Valves!
  const headRear = new THREE.Mesh(createBeveledBlock(4.16, 0.82, 0.96, 0.05, 0.018), mats.castAluminum);
  headRear.position.set(0, 2.38, -0.32);
  shellMeshes.push(headRear);
  headGroup.add(headRear);

  const headFrontRight = new THREE.Mesh(createBeveledBlock(2.26, 0.82, 0.72, 0.05, 0.018), mats.castAluminum);
  headFrontRight.position.set(0.95, 2.38, 0.45);
  shellMeshes.push(headFrontRight);
  headGroup.add(headFrontRight);

  // Left-end cylinder head vertical wall + thermostat/coolant outlet neck
  const headLeftCap = new THREE.Mesh(createBeveledBlock(0.28, 0.82, 1.62, 0.04, 0.015), mats.castAluminum);
  headLeftCap.position.set(-1.94, 2.38, 0);
  shellMeshes.push(headLeftCap);
  headGroup.add(headLeftCap);

  // Crimson cutaway frame on open Cylinder 1–2 valve inspection bay!
  const headCutRight = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.82, 0.72), mats.cutawaySectionRed);
  headCutRight.position.set(-0.185, 2.38, 0.45);
  headGroup.add(headCutRight);

  // Coolant Thermostat Neck & Brass Temperature Sensor Boss on left-front head side
  const thermoNeck = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.17, 0.36, 20), mats.castAluminum);
  thermoNeck.rotation.z = Math.PI / 2;
  thermoNeck.position.set(-2.16, 2.42, 0.42);
  const thermoFlange = new THREE.Mesh(createBeveledBlock(0.06, 0.38, 0.38, 0.08, 0.008), mats.machinedSteel);
  thermoFlange.position.set(-2.06, 2.42, 0.42);
  const ectSensor = createHexBolt(0.048, 0.08, mats.brass);
  ectSensor.position.set(-2.14, 2.57, 0.42);
  headGroup.add(thermoNeck, thermoFlange, ectSensor);

  // ANIMATED POPPET VALVES + HELICAL VALVE SPRINGS + TITANIUM RETAINERS (Visible in Cutaway Cyl 1 & 2!)
  const valves: ValveUnitRef[] = [];
  const valveSpringGeom = createHelicalSpringGeometry(0.068, 0.34, 5.5, 0.012);

  for (let i = 0; i < 2; i++) {
    const cx = CYL_X[i];
    // 2 Intake valves per cutaway cylinder on +Z side (angled 18° like real pent-roof DOHC!)
    for (const dx of [-0.14, 0.14]) {
      const valveHolder = new THREE.Group();
      valveHolder.position.set(cx + dx, 2.36, 0.32);
      valveHolder.rotation.x = 0.24;

      const stemGroup = new THREE.Group();
      // Stainless valve stem
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.56, 12), mats.chromePlated);
      stem.position.y = 0.04;
      // Flared poppet valve tulip head sitting at combustion chamber roof
      const headCone = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.115, 0.065, 20), mats.stainlessSteel);
      headCone.position.y = -0.25;
      // Upper tappet bucket & titanium spring retainer
      const retainer = new THREE.Mesh(new THREE.CylinderGeometry(0.082, 0.075, 0.045, 18), mats.machinedSteel);
      retainer.position.y = 0.28;
      const bucket = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.095, 0.09, 20), mats.anodizedDarkGray);
      bucket.position.y = 0.35;
      stemGroup.add(stem, headCone, retainer, bucket);

      // Helical valve spring (scales slightly as valve compresses!)
      const springMesh = new THREE.Mesh(valveSpringGeom, mats.stainlessSteel);
      springMesh.position.y = 0.11;

      // Valve guide bronze boss
      const guide = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.042, 0.18, 14), mats.brass);
      guide.position.y = 0.02;

      valveHolder.add(stemGroup, springMesh, guide);
      headGroup.add(valveHolder);

      valves.push({
        stemGroup,
        springMesh,
        baseY: 0,
        cylIndex: i,
        isIntake: true,
      });
    }
  }

  // Sculpted Multi-Tier DOHC Valve Cover (Stepped Cam Towers + Machined Silver Ribs + Gasket + CNC Oil Cap!)
  // Black Viton perimeter gasket rim
  const vcGasket = new THREE.Mesh(createBeveledBlock(4.12, 0.036, 1.56, 0.08, 0.008), mats.nylonBlack);
  vcGasket.position.set(0, 2.8, 0);
  headGroup.add(vcGasket);

  for (const bankZ of [-0.52, 0.52]) {
    const isIntakeBank = bankZ > 0;
    // On front-left intake bank, keep a stepped cutaway reveal over Cyl 1 cam lobes; right half closed!
    const coverLen = isIntakeBank ? 2.55 : 4.08;
    const coverX = isIntakeBank ? 0.76 : 0.0;

    const bankMain = new THREE.Mesh(
      createBeveledBlock(coverLen, 0.36, 0.52, 0.09, 0.024),
      mats.valveCoverAnodized
    );
    bankMain.position.set(coverX, 3.0, bankZ);
    shellMeshes.push(bankMain);
    headGroup.add(bankMain);

    // Raised stepped cam-tower cap with brushed aluminum twin ribs on top
    const bankCrown = new THREE.Mesh(
      createBeveledBlock(coverLen - 0.16, 0.1, 0.34, 0.06, 0.015),
      mats.valveCoverAnodized
    );
    bankCrown.position.set(coverX, 3.21, bankZ);
    shellMeshes.push(bankCrown);
    headGroup.add(bankCrown);

    for (const rOff of [-0.075, 0.075]) {
      const accentRib = new THREE.Mesh(
        new THREE.BoxGeometry(coverLen - 0.32, 0.025, 0.032),
        mats.machinedSteel
      );
      accentRib.position.set(coverX, 3.265, bankZ + rOff);
      headGroup.add(accentRib);
    }

    // Perimeter stainless valve cover M6 flange bolts with rubber washers
    const boltStart = isIntakeBank ? -0.35 : -1.78;
    for (let bx = boltStart; bx <= 1.82; bx += 0.54) {
      const boss = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.064, 0.12, 14), mats.darkCastAluminum);
      boss.position.set(bx, 3.16, bankZ * 1.38);
      const bolt = createHexBolt(0.034, 0.036, mats.stainlessSteel);
      bolt.position.set(bx, 3.22, bankZ * 1.38);
      headGroup.add(boss, bolt);
    }
  }

  // Crimson cutaway edge on the front intake valve cover opening exposing spinning cam lobes!
  const vcCutEdge = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.38, 0.52), mats.cutawaySectionRed);
  vcCutEdge.position.set(-0.52, 3.0, 0.52);
  headGroup.add(vcCutEdge);

  // Machined Camshaft Bearing Cap Bridges over exposed front Intake Camshaft!
  for (const bx of [-1.85, -0.95]) {
    const camBridge = new THREE.Mesh(createBeveledBlock(0.14, 0.24, 0.38, 0.04, 0.01), mats.castAluminum);
    camBridge.position.set(bx, 2.98, 0.34);
    for (const bz of [0.22, 0.46]) {
      const cb = createHexBolt(0.024, 0.026, mats.stainlessSteel);
      cb.position.set(bx, 3.1, bz);
      headGroup.add(cb);
    }
    headGroup.add(camBridge);
  }

  // Central Spark Plug Valley Aluminum Boss Collars + Cross Bridge Ribs
  for (let i = 0; i < 4; i++) {
    const wellCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.24, 0.34, 24), mats.castAluminum);
    wellCollar.position.set(CYL_X[i], 2.94, 0);
    headGroup.add(wellCollar);
  }

  // CNC Billet Knurled Oil Filler Cap + PCV Breather Barb on right valve cover
  const oilCapBase = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.18, 0.1, 24), mats.nylonBlack);
  oilCapBase.position.set(1.52, 3.28, 0.52);
  const oilCapGrip = new THREE.Mesh(createBeveledBlock(0.32, 0.075, 0.11, 0.03, 0.01), mats.machinedSteel);
  oilCapGrip.position.set(1.52, 3.36, 0.52);
  oilCapGrip.rotation.y = 0.5;
  headGroup.add(oilCapBase, oilCapGrip);

  root.add(headGroup);

  // Twin Rotating Camshafts (Intake z=+0.34, Exhaust z=-0.34)
  const buildCamshaft = (zPos: number, phaseShift: number): THREE.Group => {
    const camG = new THREE.Group();
    camG.position.set(0, 2.94, zPos);

    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 4.55, 22), mats.machinedSteel);
    shaft.rotation.z = Math.PI / 2;
    shaft.position.x = -0.05;
    camG.add(shaft);

    const lobeShape = new THREE.Shape();
    lobeShape.absarc(0, 0, 0.118, 0, Math.PI * 2, false);
    const lobeGeom = new THREE.ExtrudeGeometry(lobeShape, {
      depth: 0.085,
      bevelEnabled: true,
      bevelSize: 0.009,
      bevelThickness: 0.009,
      bevelSegments: 1,
    });
    lobeGeom.scale(1.0, 1.44, 1.0);
    lobeGeom.translate(0, 0.045, -0.0425);

    for (let i = 0; i < 4; i++) {
      const lobeAngle = (CYL_PHASE_DEG[i] * 0.5 * Math.PI) / 180 + phaseShift;
      for (const offset of [-0.14, 0.14]) {
        const lobe = new THREE.Mesh(lobeGeom, mats.chromePlated);
        lobe.rotation.y = Math.PI / 2;
        lobe.rotation.x = lobeAngle;
        lobe.position.set(CYL_X[i] + offset, 0, 0);
        camG.add(lobe);
      }
    }
    return camG;
  };

  const intakeCamGroup = buildCamshaft(0.34, 0.35);
  const exhaustCamGroup = buildCamshaft(-0.34, -0.55);
  root.add(intakeCamGroup, exhaustCamGroup);

  // =========================================================================
  // 6. FRONT TIMING BACKPLATE, WATER PUMP, SPOKED GEARS & FLAT TIMING BELT
  // =========================================================================
  const timingX = -2.28;

  // Cast Aluminum Timing Backplate Shield behind gears
  const timingBackplate = new THREE.Mesh(createBeveledBlock(0.06, 3.25, 1.38, 0.32, 0.015), mats.darkCastAluminum);
  timingBackplate.position.set(-2.12, 1.5, 0);
  root.add(timingBackplate);

  // Crankshaft Timing Sprocket + Harmonic Damper Flange
  const crankGear = new THREE.Mesh(createGearGeometry(0.28, 22, 0.05, 0.16, 0.11, 0), mats.machinedSteel);
  crankGear.rotation.y = Math.PI / 2;
  crankGear.position.set(timingX, 0, 0);
  root.add(crankGear);

  // Spoked Camshaft Timing Sprockets + Center Washers & Hex Bolts
  const camGearGeom = createGearGeometry(0.42, 44, 0.052, 0.15, 0.09, 5);
  const intakeCamGear = new THREE.Mesh(camGearGeom, mats.machinedSteel);
  intakeCamGear.rotation.y = Math.PI / 2;
  intakeCamGear.position.set(timingX, 2.94, 0.34);
  const inCamBolt = createHexBolt(0.065, 0.06, mats.anodizedDarkGray);
  inCamBolt.rotation.z = Math.PI / 2;
  inCamBolt.position.set(-0.08, 0, 0);
  intakeCamGear.add(inCamBolt);
  root.add(intakeCamGear);

  const exhaustCamGear = new THREE.Mesh(camGearGeom, mats.machinedSteel);
  exhaustCamGear.rotation.y = Math.PI / 2;
  exhaustCamGear.position.set(timingX, 2.94, -0.34);
  const exCamBolt = createHexBolt(0.065, 0.06, mats.anodizedDarkGray);
  exCamBolt.rotation.z = Math.PI / 2;
  exCamBolt.position.set(-0.08, 0, 0);
  exhaustCamGear.add(exCamBolt);
  root.add(exhaustCamGear);

  // Water Pump Pulley + Spring Tensioner Idler Roller (animated!)
  const waterPumpPulley = new THREE.Group();
  waterPumpPulley.position.set(timingX, 1.48, 0.45);
  const wpGear = new THREE.Mesh(createGearGeometry(0.2, 18, 0.036, 0.16, 0.05, 4), mats.stainlessSteel);
  wpGear.rotation.y = Math.PI / 2;
  const wpHub = createHexBolt(0.045, 0.05, mats.anodizedDarkGray);
  wpHub.rotation.z = Math.PI / 2;
  wpHub.position.x = -0.08;
  waterPumpPulley.add(wpGear, wpHub);
  root.add(waterPumpPulley);

  // Rear-side hydraulic timing belt tensioner roller
  const tensioner = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.17, 24), mats.stainlessSteel);
  tensioner.rotation.z = Math.PI / 2;
  tensioner.position.set(timingX, 1.48, -0.45);
  const tensCap = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.19, 18), mats.connectorBlue);
  tensCap.rotation.z = Math.PI / 2;
  tensCap.position.set(timingX, 1.48, -0.45);
  root.add(tensioner, tensCap);

  // Authentic Smooth Flat Synchronous Timing Belt Ribbon wrapping cam gears, tensioner, water pump & crank sprocket cleanly
  const beltProfileYZ: [number, number][] = [
    [-0.38, 0.0],
    [-0.25, 0.30],
    [0.12, 0.40],
    [1.48, 0.70],
    [2.94, 0.80],
    [3.32, 0.62],
    [3.40, 0.34],
    [3.40, -0.34],
    [3.32, -0.62],
    [2.94, -0.80],
    [1.48, -0.67],
    [0.12, -0.40],
    [-0.25, -0.30],
  ];
  const beltRibbon = new THREE.Mesh(
    createFlatBeltRibbon(beltProfileYZ, 0.165, 0.045),
    mats.timingBeltRubber
  );
  beltRibbon.position.x = timingX;
  root.add(beltRibbon);

  // =========================================================================
  // 7. HIGH-DETAIL CAST ALUMINUM INTAKE MANIFOLD (Ribbed Plenum + Port Flanges + Brace)
  // =========================================================================
  const intakeGroup = new THREE.Group();

  // Cast aluminum head flange with scalloped port ears & 10 mounting studs/nuts
  const intakeFlange = new THREE.Mesh(createBeveledBlock(3.84, 0.42, 0.11, 0.05, 0.014), mats.castAluminum);
  intakeFlange.position.set(0, 2.28, 0.86);
  shellMeshes.push(intakeFlange);
  intakeGroup.add(intakeFlange);

  for (let i = 0; i < 4; i++) {
    const cx = CYL_X[i];
    for (const [dx, dy] of [[-0.26, 0.15], [0.26, -0.15]]) {
      const nut = createHexBolt(0.028, 0.036, mats.stainlessSteel);
      nut.rotation.x = Math.PI / 2;
      nut.position.set(cx + dx, 2.28 + dy, 0.915);
      intakeGroup.add(nut);
    }
  }

  // Ribbed Cast Aluminum Surge Plenum Chamber
  const plenum = new THREE.Mesh(new THREE.CylinderGeometry(0.33, 0.33, 3.62, 36), mats.castAluminum);
  plenum.rotation.z = Math.PI / 2;
  plenum.position.set(0.06, 1.65, 1.68);
  shellMeshes.push(plenum);
  intakeGroup.add(plenum);

  // External cast reinforcement stiffening rings along the plenum tank
  for (const rx of [-1.52, -0.95, 0.0, 0.95, 1.56]) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.335, 0.026, 10, 32), mats.darkCastAluminum);
    ring.rotation.y = Math.PI / 2;
    ring.position.set(rx, 1.65, 1.68);
    intakeGroup.add(ring);
  }

  // Left closed domed endcap + brass brake-booster vacuum barb
  const plenumCapL = new THREE.Mesh(new THREE.SphereGeometry(0.33, 24, 16), mats.castAluminum);
  plenumCapL.scale.set(0.48, 1, 1);
  plenumCapL.position.set(-1.75, 1.65, 1.68);
  const vacBarb = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.04, 0.16, 14), mats.brass);
  vacBarb.rotation.z = Math.PI / 2;
  vacBarb.position.set(-1.95, 1.72, 1.68);
  intakeGroup.add(plenumCapL, vacBarb);

  // Structural aluminum plenum stay bracket bracing plenum down to engine block
  const stayBracket = new THREE.Mesh(createBeveledBlock(0.14, 1.05, 0.1, 0.02, 0.008), mats.darkCastAluminum);
  stayBracket.position.set(0.98, 1.08, 1.18);
  stayBracket.rotation.x = 0.62;
  intakeGroup.add(stayBracket);

  // Right Throttle Body Mounting Flange (x = 1.88)
  const throttleMountFlange = new THREE.Mesh(createBeveledBlock(0.11, 0.68, 0.68, 0.09, 0.015), mats.machinedSteel);
  throttleMountFlange.position.set(1.88, 1.65, 1.68);
  intakeGroup.add(throttleMountFlange);

  // 4 Swept Intake Runners + Cast Weld Collars + Machined Injector Seat Bosses
  for (let i = 0; i < 4; i++) {
    const cx = CYL_X[i];
    const runnerCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(cx, 2.28, 0.85),
      new THREE.Vector3(cx, 2.25, 1.26),
      new THREE.Vector3(cx, 1.98, 1.56),
      new THREE.Vector3(cx, 1.68, 1.68),
    ]);
    const runner = new THREE.Mesh(new THREE.TubeGeometry(runnerCurve, 32, 0.165, 20, false), mats.castAluminum);
    shellMeshes.push(runner);
    intakeGroup.add(runner);

    // Cast transition collar at plenum entry
    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.175, 0.024, 10, 22), mats.darkCastAluminum);
    collar.rotation.x = Math.PI * 0.42;
    collar.position.set(cx, 1.94, 1.58);
    intakeGroup.add(collar);

    // Machined injector seat boss + brass retention collar
    const injBoss = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.132, 0.19, 18), mats.machinedSteel);
    injBoss.position.set(cx, 2.38, 1.15);
    injBoss.rotation.x = 0.44;
    intakeGroup.add(injBoss);
  }

  root.add(intakeGroup);

  // =========================================================================
  // 8. CAST-IRON 4-INTO-1 EXHAUST MANIFOLD, 3-BOLT FLANGE & STAINLESS FLEX PIPE
  // =========================================================================
  const exhaustGroup = new THREE.Group();

  const exhaustFlange = new THREE.Mesh(createBeveledBlock(3.84, 0.38, 0.11, 0.05, 0.014), mats.castIronExhaust);
  exhaustFlange.position.set(0, 2.24, -0.86);
  exhaustGroup.add(exhaustFlange);

  // Copper exhaust flange studs & lock nuts (2 per exhaust port)
  for (let i = 0; i < 4; i++) {
    const cx = CYL_X[i];
    for (const [dx, dy] of [[-0.25, 0.13], [0.25, -0.13]]) {
      const stud = createHexBolt(0.028, 0.04, mats.copperSolid);
      stud.rotation.x = -Math.PI / 2;
      stud.position.set(cx + dx, 2.24 + dy, -0.915);
      exhaustGroup.add(stud);
    }

    const primaryCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(cx, 2.24, -0.88),
      new THREE.Vector3(cx, 2.15, -1.36),
      new THREE.Vector3(cx * 0.42, 1.68, -1.55),
      new THREE.Vector3(cx * 0.1, 1.24, -1.52),
    ]);
    const primary = new THREE.Mesh(new THREE.TubeGeometry(primaryCurve, 32, 0.142, 18, false), mats.castIronExhaust);
    exhaustGroup.add(primary);
  }

  // Central Exhaust Collector Cone + 3-Bolt Triangular Flange Joint
  const collector = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.21, 0.62, 24), mats.castIronExhaust);
  collector.position.set(0, 1.1, -1.52);
  exhaustGroup.add(collector);

  const triFlange = new THREE.Mesh(createTriangularFlange(0.36, 0.075, 0.17), mats.machinedSteel);
  triFlange.rotation.x = Math.PI / 2;
  triFlange.position.set(0, 0.81, -1.52);
  exhaustGroup.add(triFlange);

  for (let b = 0; b < 3; b++) {
    const ba = (b / 3) * Math.PI * 2 - Math.PI / 2;
    const fb = createHexBolt(0.032, 0.05, mats.copperSolid);
    fb.position.set(Math.cos(ba) * 0.27, 0.84, -1.52 + Math.sin(ba) * 0.27);
    exhaustGroup.add(fb);
  }

  // Stainless Downpipe + Braided Stainless Flex-Bellows Coupling
  const downpipeCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.78, -1.52),
    new THREE.Vector3(0, 0.05, -1.48),
    new THREE.Vector3(0.4, -0.65, -1.25),
    new THREE.Vector3(1.55, -0.85, -1.18),
  ]);
  const downpipe = new THREE.Mesh(new THREE.TubeGeometry(downpipeCurve, 36, 0.175, 20, false), mats.stainlessSteel);
  exhaustGroup.add(downpipe);

  // Corrugated Flex-Bellows Rings on lower horizontal exhaust section
  for (let r = 0; r < 8; r++) {
    const t = 0.68 + r * 0.032;
    const pt = downpipeCurve.getPointAt(t);
    const flexRing = new THREE.Mesh(new THREE.TorusGeometry(0.195, 0.02, 8, 20), mats.machinedSteel);
    flexRing.rotation.y = Math.PI / 2;
    flexRing.position.copy(pt);
    exhaustGroup.add(flexRing);
  }

  // Welded Stainless M18 Bung for O2 Sensor
  const o2Bung = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.135, 0.17, 18), mats.stainlessSteel);
  o2Bung.position.set(0, 1.24, -1.72);
  o2Bung.rotation.x = -Math.PI * 0.34;
  exhaustGroup.add(o2Bung);

  root.add(exhaustGroup);

  enableShadows(root, true, true);
  tagPartId(root, meta.id);

  const handle: LabPartHandle = {
    id: meta.id,
    meta,
    root,
    shellMeshes,
    labelAnchor: new THREE.Vector3(-1.3, 1.15, 0.72),
    assemblyBasePos: root.position.clone(),
    assemblyExplodeOffset: new THREE.Vector3(0, -0.35, 0),
    subExplodes: [],
    visible: true,
    xray: false,
    localExplode: 0,
  };

  return {
    handle,
    animated: {
      crankshaftGroup,
      intakeCamGroup,
      exhaustCamGroup,
      crankGear,
      intakeCamGear,
      exhaustCamGear,
      waterPumpPulley,
      pistons,
      conrods,
      valves,
    },
  };
}

/** Updates crankshaft, twin cams, sprockets, water pump, pistons, conrods & cutaway valves */
export function updateEngineKinematics(
  refs: EngineBenchAnimatedRefs,
  crankAngleRad: number
): void {
  refs.crankshaftGroup.rotation.x = crankAngleRad;
  refs.crankGear.rotation.x = crankAngleRad;
  refs.waterPumpPulley.rotation.x = -crankAngleRad * 1.15;

  const camAngleRad = crankAngleRad * 0.5;
  refs.intakeCamGroup.rotation.x = camAngleRad;
  refs.exhaustCamGroup.rotation.x = camAngleRad;
  refs.intakeCamGear.rotation.x = camAngleRad;
  refs.exhaustCamGear.rotation.x = camAngleRad;

  const throwOffsets = [0, Math.PI, Math.PI, 0];
  for (let i = 0; i < 4; i++) {
    const theta = crankAngleRad + throwOffsets[i];
    const pinY = Math.cos(theta) * CRANK_RADIUS;
    const pinZ = Math.sin(theta) * CRANK_RADIUS;

    const pistonWristY = pinY + Math.sqrt(Math.max(0.01, CONROD_LENGTH * CONROD_LENGTH - pinZ * pinZ));
    refs.pistons[i].position.y = pistonWristY + 0.04;

    const rod = refs.conrods[i];
    rod.position.set(CYL_X[i], pinY, pinZ);
    rod.rotation.x = Math.atan2(-pinZ, pistonWristY - pinY);
  }

  // Animate Cutaway Intake Valves opening smoothly during each cylinder's Intake stroke (0..180 deg)
  const crankDeg = ((THREE.MathUtils.radToDeg(crankAngleRad) % 720) + 720) % 720;
  for (const v of refs.valves) {
    const localDeg = (crankDeg - CYL_PHASE_DEG[v.cylIndex] + 720) % 720;
    let lift = 0;
    if (v.isIntake && localDeg >= 0 && localDeg <= 180) {
      lift = Math.sin((localDeg / 180) * Math.PI) * 0.11;
    }
    v.stemGroup.position.y = v.baseY - lift;
    // Compress helical valve spring cleanly as valve opens downward
    const springCompression = 1 - (lift / 0.34);
    v.springMesh.scale.y = springCompression;
    v.springMesh.position.y = 0.11 - lift * 0.5;
  }
}
