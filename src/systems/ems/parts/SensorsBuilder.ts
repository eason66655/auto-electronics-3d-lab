import * as THREE from 'three';
import {
  createAutomotiveConnector,
  createBeveledBlock,
  createHelicalSpringGeometry,
  createHelicalThreadGeometry,
  createHexBolt,
  createTriggerWheelGeometry,
  enableShadows,
  tagPartId,
} from '../../../geometry/primitives';
import type { MaterialLibrary } from '../../../materials/materialLibrary';
import type { LabPartHandle, PartMetadata, SubExplodeBinding } from '../../../types/lab';

export interface SensorsBuildResult {
  handles: {
    ckp: LabPartHandle;
    cmp: LabPartHandle;
    maf: LabPartHandle;
    tps: LabPartHandle;
    o2: LabPartHandle;
  };
  animated: {
    ckpWheel: THREE.Mesh;
    cmpWheel: THREE.Group;
    throttleButterfly: THREE.Group;
    tpsSectorGear: THREE.Mesh;
    o2HeaterMat: THREE.MeshStandardMaterial;
  };
  anchors: {
    ckp: THREE.Vector3;
    cmp: THREE.Vector3;
    maf: THREE.Vector3;
    tps: THREE.Vector3;
    o2: THREE.Vector3;
  };
}

/**
 * Builds all 5 high-precision Engine Management System sensors with authentic
 * internal electronics/mechanics and staged internal sub-assembly explosions:
 * 1. CKP (60-2 Reluctor Wheel + Inductive Coil/Magnet Probe)
 * 2. CMP (Half-Moon/Uneven Phase Wheel + Hall-Effect IC Probe)
 * 3. MAF (Venturi Duct + Honeycomb Flow Straightener + Hot-Film Bridge PCB + NTC)
 * 4. TPS/ETC (Cast Bore + Rotating Brass Butterfly + DC Servo + Sector Gear + Dual-Track TPS)
 * 5. O2 (M18 Helical Threads + Slotted Louvre Shield + Zirconia Thimble + Ceramic Heater Rod)
 */
export function buildSensors(
  mats: MaterialLibrary,
  catalog: Record<string, PartMetadata>
): SensorsBuildResult {
  // =========================================================================
  // 1. CRANKSHAFT POSITION SENSOR (CKP + 60-2 TOOTH TRIGGER WHEEL)
  // =========================================================================
  const ckpRoot = new THREE.Group();
  ckpRoot.name = 'part_ckp';
  ckpRoot.position.set(-2.55, 0.0, 0.0);

  const ckpShells: THREE.Mesh[] = [];
  const ckpSubs: SubExplodeBinding[] = [];

  // Authentic 60-2 tooth reluctor wheel rotating on crankshaft nose
  const ckpWheel = new THREE.Mesh(
    createTriggerWheelGeometry(0.56, 0.48, 0.14, 0.08, 60, 2),
    mats.machinedSteel
  );
  ckpWheel.rotation.y = Math.PI / 2;
  ckpRoot.add(ckpWheel);

  // TDC Reference Marker painted dot near missing tooth gap for student clarity
  const tdcHub = new THREE.Mesh(
    new THREE.CylinderGeometry(0.18, 0.18, 0.12, 24),
    mats.anodizedDarkGray
  );
  tdcHub.rotation.z = Math.PI / 2;
  ckpWheel.add(tdcHub);

  // Inductive Sensor Assembly positioned radially at +Z facing the teeth with ~0.03 gap
  const ckpSensorG = new THREE.Group();
  ckpSensorG.position.set(0, 0, 0.61);

  // Outer mounting flange & protective nylon cylindrical jacket (shell -> X-Ray / explodes)
  const ckpOuterBody = new THREE.Group();
  const ckpSleeve = new THREE.Mesh(
    new THREE.CylinderGeometry(0.11, 0.11, 0.42, 24, 1, false),
    mats.nylonBlack
  );
  ckpSleeve.rotation.x = Math.PI / 2;
  ckpSleeve.position.z = 0.22;
  ckpShells.push(ckpSleeve);
  ckpOuterBody.add(ckpSleeve);

  const ckpFlange = new THREE.Mesh(
    createBeveledBlock(0.38, 0.24, 0.06, 0.09, 0.01),
    mats.darkCastAluminum
  );
  ckpFlange.position.set(0.08, 0, 0.12);
  ckpOuterBody.add(ckpFlange);

  const ckpBolt = createHexBolt(0.036, 0.04, mats.stainlessSteel);
  ckpBolt.rotation.x = Math.PI / 2;
  ckpBolt.position.set(0.2, 0, 0.15);
  ckpOuterBody.add(ckpBolt);

  // Orange Viton sealing O-ring
  const ckpOring = new THREE.Mesh(
    new THREE.TorusGeometry(0.112, 0.016, 10, 24),
    mats.vitonOringOrange
  );
  ckpOring.position.z = 0.08;
  ckpOuterBody.add(ckpOring);

  // 3-Pin sealed Deutsch/Bosch connector on rear of CKP sensor
  const ckpConn = createAutomotiveConnector(3, 0.18, 0.14, 0.18, mats.connectorGray, mats.vitonOringGreen, mats.goldContact);
  ckpConn.position.set(0, 0.06, 0.48);
  ckpConn.rotation.x = -0.35;
  ckpOuterBody.add(ckpConn);
  ckpSensorG.add(ckpOuterBody);

  // INTERNAL: Soft-iron magnetic pole piece + copper pickup winding + permanent magnet
  const ckpInternalG = new THREE.Group();
  const polePin = new THREE.Mesh(
    new THREE.CylinderGeometry(0.034, 0.038, 0.34, 16),
    mats.machinedSteel
  );
  polePin.rotation.x = Math.PI / 2;
  polePin.position.z = 0.17;
  ckpInternalG.add(polePin);

  const pickupCoil = new THREE.Mesh(
    new THREE.CylinderGeometry(0.082, 0.082, 0.2, 24),
    mats.copperSecondary
  );
  pickupCoil.rotation.x = Math.PI / 2;
  pickupCoil.position.z = 0.14;
  ckpInternalG.add(pickupCoil);

  const permMagnet = new THREE.Mesh(
    new THREE.CylinderGeometry(0.072, 0.072, 0.1, 20),
    mats.magnetDark
  );
  permMagnet.rotation.x = Math.PI / 2;
  permMagnet.position.z = 0.32;
  ckpInternalG.add(permMagnet);

  ckpSensorG.add(ckpInternalG);
  ckpRoot.add(ckpSensorG);

  ckpSubs.push(
    {
      object: ckpOuterBody,
      basePos: ckpOuterBody.position.clone(),
      offset: new THREE.Vector3(0, 0, 0.52),
      startT: 0,
      endT: 0.75,
    },
    {
      object: ckpInternalG,
      basePos: ckpInternalG.position.clone(),
      offset: new THREE.Vector3(0, 0, 0.22),
      startT: 0.25,
      endT: 1.0,
    }
  );

  enableShadows(ckpRoot, true, true);
  tagPartId(ckpRoot, 'ckp');

  const ckpHandle: LabPartHandle = {
    id: 'ckp',
    meta: catalog.ckp,
    root: ckpRoot,
    shellMeshes: ckpShells,
    labelAnchor: new THREE.Vector3(0, 0.55, 0.78),
    assemblyBasePos: ckpRoot.position.clone(),
    assemblyExplodeOffset: new THREE.Vector3(-0.78, -0.15, 0.25),
    subExplodes: ckpSubs,
    visible: true,
    xray: false,
    localExplode: 0,
  };

  // =========================================================================
  // 2. CAMSHAFT POSITION SENSOR (CMP — HALL-EFFECT + PHASE TARGET WHEEL)
  // =========================================================================
  const cmpRoot = new THREE.Group();
  cmpRoot.name = 'part_cmp';
  cmpRoot.position.set(2.14, 2.94, 0.34);

  const cmpShells: THREE.Mesh[] = [];
  const cmpSubs: SubExplodeBinding[] = [];

  // Rotating Half-Moon / Uneven Phase Reluctor Wheel on rear intake camshaft
  const cmpWheel = new THREE.Group();
  const cmpHub = new THREE.Mesh(
    new THREE.CylinderGeometry(0.11, 0.11, 0.12, 20),
    mats.machinedSteel
  );
  cmpHub.rotation.z = Math.PI / 2;
  cmpWheel.add(cmpHub);

  // Two uneven ferrous shutter arcs (180° + 45° window) for cylinder 1 phase ID
  const buildArcSector = (startA: number, endA: number, rIn: number, rOut: number) => {
    const s = new THREE.Shape();
    s.absarc(0, 0, rOut, startA, endA, false);
    s.absarc(0, 0, rIn, endA, startA, true);
    s.closePath();
    const g = new THREE.ExtrudeGeometry(s, {
      depth: 0.055,
      bevelEnabled: true,
      bevelSize: 0.005,
      bevelThickness: 0.005,
    });
    g.translate(0, 0, -0.0275);
    return g;
  };

  const arcBig = new THREE.Mesh(buildArcSector(0, Math.PI * 0.85, 0.12, 0.31), mats.machinedSteel);
  arcBig.rotation.y = Math.PI / 2;
  const arcSmall = new THREE.Mesh(buildArcSector(Math.PI * 1.15, Math.PI * 1.48, 0.12, 0.31), mats.machinedSteel);
  arcSmall.rotation.y = Math.PI / 2;
  cmpWheel.add(arcBig, arcSmall);
  cmpRoot.add(cmpWheel);

  // Hall-Effect Sensor Probe facing the phase wheel axially/radially
  const cmpProbeG = new THREE.Group();
  cmpProbeG.position.set(0.14, 0.18, 0.18);

  const cmpHousing = new THREE.Group();
  const cmpBarrel = new THREE.Mesh(
    new THREE.CylinderGeometry(0.095, 0.095, 0.34, 20),
    mats.nylonBlack
  );
  cmpBarrel.rotation.z = Math.PI / 2;
  cmpBarrel.position.x = 0.14;
  cmpShells.push(cmpBarrel);
  cmpHousing.add(cmpBarrel);

  const cmpFlange = new THREE.Mesh(
    createBeveledBlock(0.055, 0.28, 0.22, 0.07, 0.008),
    mats.darkCastAluminum
  );
  cmpFlange.position.set(0.06, 0.06, 0);
  cmpHousing.add(cmpFlange);

  const cmpBolt = createHexBolt(0.032, 0.036, mats.stainlessSteel);
  cmpBolt.rotation.z = -Math.PI / 2;
  cmpBolt.position.set(0.09, 0.14, 0);
  cmpHousing.add(cmpBolt);

  const cmpConn = createAutomotiveConnector(3, 0.17, 0.13, 0.16, mats.connectorBlue, mats.vitonOringOrange, mats.goldContact);
  cmpConn.rotation.y = Math.PI / 2;
  cmpConn.position.set(0.36, 0.03, 0);
  cmpHousing.add(cmpConn);
  cmpProbeG.add(cmpHousing);

  // INTERNAL: Hall IC chip + miniature PCB + bias permanent magnet
  const cmpInternalG = new THREE.Group();
  const hallPcb = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.08, 0.025), mats.ecuPcb);
  hallPcb.position.set(0.12, 0, 0);
  const hallChip = new THREE.Mesh(createBeveledBlock(0.05, 0.065, 0.045, 0.006, 0.003), mats.icPackage);
  hallChip.position.set(-0.01, 0, 0);
  const hallMag = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.065, 0.06), mats.magnetDark);
  hallMag.position.set(0.06, 0, 0);
  cmpInternalG.add(hallPcb, hallChip, hallMag);
  cmpProbeG.add(cmpInternalG);

  cmpRoot.add(cmpProbeG);

  cmpSubs.push(
    {
      object: cmpHousing,
      basePos: cmpHousing.position.clone(),
      offset: new THREE.Vector3(0.42, 0.12, 0),
      startT: 0,
      endT: 0.75,
    },
    {
      object: cmpInternalG,
      basePos: cmpInternalG.position.clone(),
      offset: new THREE.Vector3(0.18, 0.05, 0),
      startT: 0.25,
      endT: 1.0,
    }
  );

  enableShadows(cmpRoot, true, true);
  tagPartId(cmpRoot, 'cmp');

  const cmpHandle: LabPartHandle = {
    id: 'cmp',
    meta: catalog.cmp,
    root: cmpRoot,
    shellMeshes: cmpShells,
    labelAnchor: new THREE.Vector3(0.22, 0.46, 0.12),
    assemblyBasePos: cmpRoot.position.clone(),
    assemblyExplodeOffset: new THREE.Vector3(0.52, 0.28, 0.08),
    subExplodes: cmpSubs,
    visible: true,
    xray: false,
    localExplode: 0,
  };

  // =========================================================================
  // 3. MASS AIR FLOW SENSOR (MAF — HOT-FILM HFM5 WITH HONEYCOMB MESH)
  // =========================================================================
  const mafRoot = new THREE.Group();
  mafRoot.name = 'part_maf';
  mafRoot.position.set(2.96, 1.65, 1.68);

  const mafShells: THREE.Mesh[] = [];
  const mafSubs: SubExplodeBinding[] = [];

  // Venturi cylindrical intake duct housing (Lathe profile)
  const ductPts = [
    new THREE.Vector2(0.32, -0.34),
    new THREE.Vector2(0.32, -0.26),
    new THREE.Vector2(0.285, -0.22),
    new THREE.Vector2(0.285, 0.22),
    new THREE.Vector2(0.34, 0.28),
    new THREE.Vector2(0.34, 0.34),
    new THREE.Vector2(0.265, 0.34),
    new THREE.Vector2(0.25, 0.22),
    new THREE.Vector2(0.25, -0.22),
    new THREE.Vector2(0.27, -0.34),
    new THREE.Vector2(0.32, -0.34),
  ];
  const mafDuct = new THREE.Mesh(new THREE.LatheGeometry(ductPts, 36), mats.nylonBlack);
  mafDuct.rotation.z = -Math.PI / 2;
  mafShells.push(mafDuct);
  mafRoot.add(mafDuct);

  // Blue Silicone Coupler + Dual Stainless Hose Clamps linking MAF to Throttle Body
  const coupler = new THREE.Mesh(
    new THREE.CylinderGeometry(0.315, 0.315, 0.28, 32, 1, true),
    mats.siliconeCouplerBlue
  );
  coupler.rotation.z = Math.PI / 2;
  coupler.position.x = -0.44;
  mafRoot.add(coupler);

  for (const cx of [-0.52, -0.36]) {
    const clamp = new THREE.Mesh(
      new THREE.TorusGeometry(0.322, 0.015, 8, 32),
      mats.stainlessSteel
    );
    clamp.rotation.y = Math.PI / 2;
    clamp.position.x = cx;
    mafRoot.add(clamp);
  }

  // Inlet Flow-Straightener Honeycomb Mesh (real 3D crossed laminar vanes at +X inlet)
  const meshGroup = new THREE.Group();
  meshGroup.position.x = 0.29;
  const vaneMat = mats.stainlessSteel;
  for (let i = -3; i <= 3; i++) {
    const off = i * 0.068;
    const len = 2 * Math.sqrt(Math.max(0.005, 0.255 * 0.255 - off * off));
    const vH = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.01, len), vaneMat);
    vH.position.y = off;
    const vV = new THREE.Mesh(new THREE.BoxGeometry(0.045, len, 0.01), vaneMat);
    vV.position.z = off;
    meshGroup.add(vH, vV);
  }
  mafRoot.add(meshGroup);

  // Removable HFM5 Sensing Cartridge (Explodes UP out of top port!)
  const mafCartridge = new THREE.Group();
  mafCartridge.position.set(0, 0.34, 0);

  // Top flange cap + 5-Pin connector
  const mafCap = new THREE.Mesh(
    createBeveledBlock(0.34, 0.14, 0.26, 0.05, 0.01),
    mats.nylonBlack
  );
  mafCap.position.y = 0.07;
  mafCartridge.add(mafCap);

  const mafConn = createAutomotiveConnector(5, 0.24, 0.14, 0.18, mats.connectorGray, mats.vitonOringOrange, mats.goldContact);
  mafConn.rotation.y = Math.PI;
  mafConn.position.set(0, 0.08, -0.2);
  mafCartridge.add(mafConn);

  for (const bx of [-0.12, 0.12]) {
    const screw = createHexBolt(0.025, 0.026, mats.stainlessSteel);
    screw.position.set(bx, 0.14, 0.08);
    mafCartridge.add(screw);
  }

  // Bypass sensing stalk protruding down into airflow stream
  const stalkShell = new THREE.Mesh(
    createBeveledBlock(0.14, 0.42, 0.1, 0.02, 0.006),
    mats.anodizedDarkGray
  );
  stalkShell.position.y = -0.2;
  mafShells.push(stalkShell);
  mafCartridge.add(stalkShell);

  // INTERNAL: Silicon Hot-Film Wheatstone Bridge Sensor Chip + Gold Bond Wires + NTC Bead
  const hotFilmPcb = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.28, 0.025), mats.ecuPcb);
  hotFilmPcb.position.set(0, -0.18, 0.035);
  mafCartridge.add(hotFilmPcb);

  const platinumFilm = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.065, 0.012), mats.goldContact);
  platinumFilm.position.set(0, -0.24, 0.052);
  mafCartridge.add(platinumFilm);

  // NTC Intake Air Temp Thermistor glass bead on side struts
  const ntcBead = new THREE.Mesh(new THREE.SphereGeometry(0.024, 14, 14), mats.connectorRed);
  ntcBead.position.set(0.09, -0.22, 0.0);
  mafCartridge.add(ntcBead);

  mafRoot.add(mafCartridge);

  mafSubs.push(
    {
      object: mafCartridge,
      basePos: mafCartridge.position.clone(),
      offset: new THREE.Vector3(0, 0.62, 0),
      startT: 0,
      endT: 0.85,
    },
    {
      object: meshGroup,
      basePos: meshGroup.position.clone(),
      offset: new THREE.Vector3(0.32, 0, 0),
      startT: 0.2,
      endT: 1.0,
    }
  );

  enableShadows(mafRoot, true, true);
  tagPartId(mafRoot, 'maf');

  const mafHandle: LabPartHandle = {
    id: 'maf',
    meta: catalog.maf,
    root: mafRoot,
    shellMeshes: mafShells,
    labelAnchor: new THREE.Vector3(0.12, 0.78, -0.05),
    assemblyBasePos: mafRoot.position.clone(),
    assemblyExplodeOffset: new THREE.Vector3(0.76, 0.14, 0.55),
    subExplodes: mafSubs,
    visible: true,
    xray: false,
    localExplode: 0,
  };

  // =========================================================================
  // 4. ELECTRONIC THROTTLE BODY & DUAL-TRACK TPS (ETC / TPS)
  // =========================================================================
  const tpsRoot = new THREE.Group();
  tpsRoot.name = 'part_tps';
  tpsRoot.position.set(2.14, 1.65, 1.68);

  const tpsShells: THREE.Mesh[] = [];
  const tpsSubs: SubExplodeBinding[] = [];

  // Cast Aluminum Venturi Throttle Body Bore + Mounting Flange
  const tbBore = new THREE.Mesh(
    new THREE.CylinderGeometry(0.305, 0.305, 0.44, 36, 1, true),
    mats.castAluminum
  );
  tbBore.rotation.z = Math.PI / 2;
  tpsShells.push(tbBore);
  tpsRoot.add(tbBore);

  const tbInnerLiner = new THREE.Mesh(
    new THREE.CylinderGeometry(0.255, 0.255, 0.45, 36, 1, true),
    mats.machinedSteel
  );
  tbInnerLiner.rotation.z = Math.PI / 2;
  tpsRoot.add(tbInnerLiner);

  // 4-Bolt Cast Flange
  const tbFlange = new THREE.Mesh(
    createBeveledBlock(0.09, 0.66, 0.66, 0.08, 0.012),
    mats.castAluminum
  );
  tbFlange.position.x = -0.2;
  tpsRoot.add(tbFlange);

  for (const [fy, fz] of [[-0.24, -0.24], [-0.24, 0.24], [0.24, -0.24], [0.24, 0.24]]) {
    const b = createHexBolt(0.032, 0.036, mats.stainlessSteel);
    b.rotation.z = -Math.PI / 2;
    b.position.set(-0.15, fy, fz);
    tpsRoot.add(b);
  }

  // Lower DC Servo Motor Barrel Housing cast onto body
  const servoMotorCan = new THREE.Mesh(
    new THREE.CylinderGeometry(0.165, 0.165, 0.46, 24),
    mats.darkCastAluminum
  );
  servoMotorCan.rotation.z = Math.PI / 2;
  servoMotorCan.position.set(0.02, -0.34, 0.18);
  tpsRoot.add(servoMotorCan);

  // Copper DC servo armature hint inside motor housing
  const servoArmature = new THREE.Mesh(
    new THREE.CylinderGeometry(0.115, 0.115, 0.32, 20),
    mats.copperPrimary
  );
  servoArmature.rotation.z = Math.PI / 2;
  servoArmature.position.set(0.02, -0.34, 0.18);
  tpsRoot.add(servoArmature);

  // ROTATING BRASS BUTTERFLY THROTTLE PLATE & STEEL SHAFT
  const throttleButterfly = new THREE.Group();
  const shaft = new THREE.Mesh(
    new THREE.CylinderGeometry(0.032, 0.032, 0.72, 16),
    mats.stainlessSteel
  );
  shaft.rotation.x = Math.PI / 2;
  shaft.position.z = 0.08;
  throttleButterfly.add(shaft);

  const brassPlate = new THREE.Mesh(
    new THREE.CylinderGeometry(0.245, 0.245, 0.022, 32),
    mats.brass
  );
  brassPlate.rotation.z = Math.PI / 2;
  throttleButterfly.add(brassPlate);

  // 2 tiny brass plate mounting screws
  for (const py of [-0.075, 0.075]) {
    const sc = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.035, 12), mats.stainlessSteel);
    sc.rotation.z = Math.PI / 2;
    sc.position.y = py;
    throttleButterfly.add(sc);
  }
  tpsRoot.add(throttleButterfly);

  // INTERNAL GEARBOX + DUAL-TRACK TPS POTENTIOMETER BOARD (on +Z side)
  const gearBoxInternal = new THREE.Group();
  gearBoxInternal.position.set(0.0, -0.08, 0.38);

  // Aluminum gear cavity backing plate
  const gearBack = new THREE.Mesh(
    createBeveledBlock(0.46, 0.68, 0.05, 0.1, 0.008),
    mats.castAluminum
  );
  gearBoxInternal.add(gearBack);

  // Motor pinion gear (bottom)
  const pinion = new THREE.Mesh(
    new THREE.CylinderGeometry(0.07, 0.07, 0.07, 16),
    mats.brass
  );
  pinion.rotation.x = Math.PI / 2;
  pinion.position.set(0.02, -0.24, 0.055);
  gearBoxInternal.add(pinion);

  // Intermediate reduction gear
  const midGear = new THREE.Mesh(
    new THREE.CylinderGeometry(0.115, 0.115, 0.06, 22),
    mats.nylonBlack
  );
  midGear.rotation.x = Math.PI / 2;
  midGear.position.set(-0.08, -0.1, 0.055);
  gearBoxInternal.add(midGear);

  // Throttle shaft sector gear + dual-track gold resistive sensing wiper
  const tpsSectorGear = new THREE.Mesh(
    new THREE.CylinderGeometry(0.16, 0.16, 0.06, 24, 1, false, -0.5, Math.PI * 1.15),
    mats.connectorGray
  );
  tpsSectorGear.rotation.x = Math.PI / 2;
  tpsSectorGear.position.set(0, 0.08, 0.055);
  gearBoxInternal.add(tpsSectorGear);

  // Return torsion spring around throttle shaft
  const returnSpring = new THREE.Mesh(
    createHelicalSpringGeometry(0.095, 0.065, 3.5, 0.01),
    mats.chromePlated
  );
  returnSpring.rotation.x = Math.PI / 2;
  returnSpring.position.set(0, 0.08, 0.045);
  gearBoxInternal.add(returnSpring);

  // Dual-Track TPS Curved Sensing Board (2 concentric gold conductive tracks!)
  const tpsSensorBoard = new THREE.Mesh(
    new THREE.RingGeometry(0.11, 0.185, 24, 1, -0.4, Math.PI * 1.1),
    mats.ecuPcb
  );
  tpsSensorBoard.position.set(0, 0.08, 0.098);
  gearBoxInternal.add(tpsSensorBoard);

  for (const rTrack of [0.132, 0.164]) {
    const track = new THREE.Mesh(
      new THREE.RingGeometry(rTrack - 0.008, rTrack + 0.008, 24, 1, -0.35, Math.PI * 1.0),
      mats.goldContact
    );
    track.position.set(0, 0.08, 0.102);
    gearBoxInternal.add(track);
  }
  tpsRoot.add(gearBoxInternal);

  // Removable Black PPS Electronics/Gear Cover (+Z outer cap, explodes forward!)
  const tpsCoverG = new THREE.Group();
  tpsCoverG.position.set(0.0, -0.08, 0.49);

  const tpsCoverMesh = new THREE.Mesh(
    createBeveledBlock(0.48, 0.72, 0.12, 0.11, 0.015),
    mats.nylonBlack
  );
  tpsShells.push(tpsCoverMesh);
  tpsCoverG.add(tpsCoverMesh);

  // 6-Pin Sealed ETC Connector (Motor +/-, 5V, GND, TPS1, TPS2)
  const tpsConn = createAutomotiveConnector(6, 0.24, 0.16, 0.18, mats.connectorGray, mats.vitonOringGreen, mats.goldContact);
  tpsConn.rotation.y = Math.PI / 2;
  tpsConn.position.set(0.28, 0.14, 0.0);
  tpsCoverG.add(tpsConn);

  // 4 stainless spring clips holding TPS cover
  for (const [cx, cy] of [[-0.22, 0.25], [0.22, 0.25], [-0.22, -0.25], [0.22, -0.25]]) {
    const clip = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.06, 0.09), mats.stainlessSteel);
    clip.position.set(cx, cy, -0.02);
    tpsCoverG.add(clip);
  }
  tpsRoot.add(tpsCoverG);

  tpsSubs.push(
    {
      object: tpsCoverG,
      basePos: tpsCoverG.position.clone(),
      offset: new THREE.Vector3(0, 0, 0.56),
      startT: 0,
      endT: 0.75,
    },
    {
      object: gearBoxInternal,
      basePos: gearBoxInternal.position.clone(),
      offset: new THREE.Vector3(0, 0, 0.22),
      startT: 0.25,
      endT: 1.0,
    }
  );

  enableShadows(tpsRoot, true, true);
  tagPartId(tpsRoot, 'tps');

  const tpsHandle: LabPartHandle = {
    id: 'tps',
    meta: catalog.tps,
    root: tpsRoot,
    shellMeshes: tpsShells,
    labelAnchor: new THREE.Vector3(-0.08, -0.58, 0.45),
    assemblyBasePos: tpsRoot.position.clone(),
    assemblyExplodeOffset: new THREE.Vector3(0.32, 0.08, 0.55),
    subExplodes: tpsSubs,
    visible: true,
    xray: false,
    localExplode: 0,
  };

  // =========================================================================
  // 5. HEATED ZIRCONIA OXYGEN SENSOR (O2 / LAMBDA SENSOR)
  // =========================================================================
  const o2Root = new THREE.Group();
  o2Root.name = 'part_o2';
  // Screwed into exhaust collector bung at ~35° upward tilt on -Z exhaust side
  o2Root.position.set(0.0, 1.28, -1.78);
  o2Root.rotation.set(-Math.PI * 0.34, 0, 0);

  const o2Shells: THREE.Mesh[] = [];
  const o2Subs: SubExplodeBinding[] = [];

  // Machined 22mm Hex Stainless Body + Crush Washer + Real Helical M18×1.5 Threads
  const hexNut = new THREE.Mesh(
    new THREE.CylinderGeometry(0.135, 0.135, 0.11, 6),
    mats.stainlessSteel
  );
  hexNut.position.y = 0.06;
  o2Root.add(hexNut);

  const crushWasher = new THREE.Mesh(
    new THREE.TorusGeometry(0.105, 0.016, 10, 24),
    mats.machinedSteel
  );
  crushWasher.rotation.x = Math.PI / 2;
  crushWasher.position.y = -0.005;
  o2Root.add(crushWasher);

  const threadCore = new THREE.Mesh(
    new THREE.CylinderGeometry(0.088, 0.088, 0.17, 24),
    mats.machinedSteel
  );
  threadCore.position.y = -0.095;
  o2Root.add(threadCore);

  const o2Threads = new THREE.Mesh(
    createHelicalThreadGeometry(0.092, 0.16, 7, 0.011),
    mats.stainlessSteel
  );
  o2Threads.position.y = -0.095;
  o2Root.add(o2Threads);

  // INTERNAL SENSING CORE: Zirconia (ZrO2) Ceramic Thimble + Platinum Coating + Ceramic Heater Rod!
  const o2SensingCore = new THREE.Group();

  const zirconiaPts = [
    new THREE.Vector2(0.001, -0.44),
    new THREE.Vector2(0.036, -0.43),
    new THREE.Vector2(0.048, -0.38),
    new THREE.Vector2(0.056, -0.14),
    new THREE.Vector2(0.062, 0.15),
    new THREE.Vector2(0.042, 0.36),
    new THREE.Vector2(0.025, 0.36),
  ];
  const zirconiaThimble = new THREE.Mesh(
    new THREE.LatheGeometry(zirconiaPts, 28),
    mats.zirconiaCeramic
  );
  o2SensingCore.add(zirconiaThimble);

  // Porous platinum electrode tip band
  const platinumBand = new THREE.Mesh(
    new THREE.CylinderGeometry(0.052, 0.046, 0.12, 24),
    mats.solderSilver
  );
  platinumBand.position.y = -0.31;
  o2SensingCore.add(platinumBand);

  // Glowing Ceramic Heater Rod protruding down center of zirconia thimble
  const o2HeaterMat = new THREE.MeshStandardMaterial({
    color: 0xff6b35,
    emissive: 0xff4500,
    emissiveIntensity: 0.9,
    roughness: 0.35,
    clippingPlanes: mats.clippingPlanes,
  });
  const heaterRod = new THREE.Mesh(
    new THREE.CylinderGeometry(0.018, 0.016, 0.42, 16),
    o2HeaterMat
  );
  heaterRod.position.y = -0.16;
  o2SensingCore.add(heaterRod);

  o2Root.add(o2SensingCore);

  // LOWER SLOTTED DOUBLE-WALL LOUVRE PROTECTIVE SHIELD (Explodes down along -Y!)
  const louvreGroup = new THREE.Group();
  const louvreTube = new THREE.Mesh(
    new THREE.CylinderGeometry(0.074, 0.062, 0.28, 20),
    mats.stainlessSteel
  );
  louvreTube.position.y = -0.32;
  o2Shells.push(louvreTube);
  louvreGroup.add(louvreTube);

  const louvreTip = new THREE.Mesh(
    new THREE.SphereGeometry(0.062, 18, 12, 0, Math.PI * 2, Math.PI * 0.5, Math.PI * 0.5),
    mats.stainlessSteel
  );
  louvreTip.position.y = -0.46;
  o2Shells.push(louvreTip);
  louvreGroup.add(louvreTip);

  // Dark exhaust gas intake louvre slots cut visually around the protective shield
  for (let s = 0; s < 6; s++) {
    const ang = (s / 6) * Math.PI * 2;
    const slot = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.11, 0.025), mats.epoxyPotting);
    slot.position.set(Math.cos(ang) * 0.068, -0.32, Math.sin(ang) * 0.068);
    slot.rotation.y = -ang;
    louvreGroup.add(slot);
  }
  o2Root.add(louvreGroup);

  // UPPER CRIMPED STAINLESS SHIELD SLEEVE + 4-WIRE BRAIDED PIGTAIL (Explodes up along +Y!)
  const upperShieldG = new THREE.Group();
  const upperTube = new THREE.Mesh(
    new THREE.CylinderGeometry(0.095, 0.105, 0.44, 24),
    mats.stainlessSteel
  );
  upperTube.position.y = 0.32;
  o2Shells.push(upperTube);
  upperShieldG.add(upperTube);

  const crimpRing = new THREE.Mesh(
    new THREE.CylinderGeometry(0.086, 0.096, 0.07, 24),
    mats.machinedSteel
  );
  crimpRing.position.y = 0.56;
  upperShieldG.add(crimpRing);

  // 4-color individual high-temp PTFE leads exiting top (2x White Heater, 1x Black Signal, 1x Gray GND)
  const wireColors = [0xf1f5f9, 0xe2e8f0, 0x1e293b, 0x64748b];
  const wireOffsets: [number, number][] = [[-0.026, -0.026], [0.026, -0.026], [-0.026, 0.026], [0.026, 0.026]];
  for (let w = 0; w < 4; w++) {
    const [wx, wz] = wireOffsets[w];
    const wMat = new THREE.MeshStandardMaterial({
      color: wireColors[w],
      roughness: 0.55,
      clippingPlanes: mats.clippingPlanes,
    });
    const wire = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.24, 10), wMat);
    wire.position.set(wx, 0.71, wz);
    upperShieldG.add(wire);
  }

  const o2Conn = createAutomotiveConnector(4, 0.2, 0.15, 0.18, mats.nylonBlack, mats.connectorRed, mats.goldContact);
  o2Conn.rotation.x = -Math.PI / 2;
  o2Conn.position.y = 0.88;
  upperShieldG.add(o2Conn);
  o2Root.add(upperShieldG);

  o2Subs.push(
    {
      object: louvreGroup,
      basePos: louvreGroup.position.clone(),
      offset: new THREE.Vector3(0, -0.44, 0),
      startT: 0,
      endT: 0.8,
    },
    {
      object: upperShieldG,
      basePos: upperShieldG.position.clone(),
      offset: new THREE.Vector3(0, 0.48, 0),
      startT: 0.15,
      endT: 0.95,
    }
  );

  enableShadows(o2Root, true, true);
  tagPartId(o2Root, 'o2');

  const o2Handle: LabPartHandle = {
    id: 'o2',
    meta: catalog.o2,
    root: o2Root,
    shellMeshes: o2Shells,
    labelAnchor: new THREE.Vector3(0, 0.96, 0),
    assemblyBasePos: o2Root.position.clone(),
    assemblyExplodeOffset: new THREE.Vector3(0, 0.42, -0.92),
    subExplodes: o2Subs,
    visible: true,
    xray: false,
    localExplode: 0,
  };

  // Compute connector world anchors for harness routing
  ckpRoot.updateMatrixWorld(true);
  cmpRoot.updateMatrixWorld(true);
  mafRoot.updateMatrixWorld(true);
  tpsRoot.updateMatrixWorld(true);
  o2Root.updateMatrixWorld(true);

  return {
    handles: {
      ckp: ckpHandle,
      cmp: cmpHandle,
      maf: mafHandle,
      tps: tpsHandle,
      o2: o2Handle,
    },
    animated: {
      ckpWheel,
      cmpWheel,
      throttleButterfly,
      tpsSectorGear,
      o2HeaterMat,
    },
    anchors: {
      ckp: new THREE.Vector3(0, 0.06, 1.12).applyMatrix4(ckpRoot.matrixWorld),
      cmp: new THREE.Vector3(0.55, 0.2, 0.18).applyMatrix4(cmpRoot.matrixWorld),
      maf: new THREE.Vector3(0, 0.42, -0.25).applyMatrix4(mafRoot.matrixWorld),
      tps: new THREE.Vector3(0.32, 0.06, 0.49).applyMatrix4(tpsRoot.matrixWorld),
      o2: new THREE.Vector3(0, 0.92, 0).applyMatrix4(o2Root.matrixWorld),
    },
  };
}
