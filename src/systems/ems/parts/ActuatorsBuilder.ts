import * as THREE from 'three';
import { getOpticalGlowTexture } from '../../../circuits/scene/circuitTextures';
import {
  createAutomotiveConnector,
  createBeveledBlock,
  createHelicalSpringGeometry,
  createHelicalThreadGeometry,
  createHexBolt,
  enableShadows,
  tagPartId,
} from '../../../geometry/primitives';
import type { MaterialLibrary } from '../../../materials/materialLibrary';
import type { LabPartHandle, PartMetadata, SubExplodeBinding } from '../../../types/lab';
import { CYL_X } from './EngineBenchBuilder';

export interface ActuatorsBuildResult {
  handles: {
    injectors: LabPartHandle;
    coils: LabPartHandle;
    sparkplugs: LabPartHandle;
  };
  animated: {
    fuelSprays: THREE.Mesh[];
    fuelSprayMats: THREE.MeshBasicMaterial[];
    sparkArcs: THREE.Group[];
    sparkArcMats: THREE.MeshBasicMaterial[];
    sparkLights: THREE.PointLight[];
  };
  anchors: {
    injectors: THREE.Vector3[];
    coils: THREE.Vector3[];
  };
}

/**
 * Builds the 3 high-precision 4-cylinder actuator assemblies:
 * 1. Electromagnetic Fuel Injectors ×4 + Machined Stainless Fuel Rail & Regulator
 *    (internal filter basket, copper solenoid, return spring, armature/needle, atomized spray cone)
 * 2. Coil-on-Plug (COP) Pencil Ignition Coils ×4
 *    (internal laminated E-I steel core, primary & secondary copper windings, HV spring, IGBT cap)
 * 3. Iridium Resistor Spark Plugs ×4
 *    (5-ribbed white ceramic with industrial print, M14 helical threads, copper center electrode,
 *     5kΩ resistor, bent J-ground electrode + real-time plasma arc firing in 1-3-4-2 order!)
 */
export function buildActuators(
  mats: MaterialLibrary,
  catalog: Record<string, PartMetadata>
): ActuatorsBuildResult {
  // =========================================================================
  // 1. FUEL RAIL & 4x ELECTROMAGNETIC SOLENOID FUEL INJECTORS (EV14 Style)
  // =========================================================================
  const injRoot = new THREE.Group();
  injRoot.name = 'part_injectors';

  const injShells: THREE.Mesh[] = [];
  const injSubs: SubExplodeBinding[] = [];
  const fuelSprays: THREE.Mesh[] = [];
  const fuelSprayMats: THREE.MeshBasicMaterial[] = [];
  const injectorAnchors: THREE.Vector3[] = [];

  // Brushed Stainless High-Pressure Fuel Rail spanning all 4 cylinders
  const railGroup = new THREE.Group();
  railGroup.position.set(0, 2.86, 1.32);

  const railBar = new THREE.Mesh(
    createBeveledBlock(3.68, 0.16, 0.16, 0.04, 0.012),
    mats.fuelRailAluminum
  );
  railGroup.add(railBar);

  // Fuel Pressure Regulator (FPR) vacuum-diaphragm drum at -X end of fuel rail
  const fprDrum = new THREE.Mesh(
    new THREE.CylinderGeometry(0.14, 0.15, 0.24, 24),
    mats.machinedSteel
  );
  fprDrum.position.set(-1.72, 0.12, 0);
  railGroup.add(fprDrum);

  const fprNipple = new THREE.Mesh(
    new THREE.CylinderGeometry(0.025, 0.025, 0.12, 12),
    mats.brass
  );
  fprNipple.position.set(-1.72, 0.28, 0);
  railGroup.add(fprNipple);

  // Braided stainless fuel feed inlet fitting at +X end
  const feedFitting = createHexBolt(0.075, 0.09, mats.brass);
  feedFitting.rotation.z = -Math.PI / 2;
  feedFitting.position.set(1.85, 0, 0);
  railGroup.add(feedFitting);

  // 4 Injector Rail Cups & Mounting Brackets
  for (let i = 0; i < 4; i++) {
    const cup = new THREE.Mesh(
      new THREE.CylinderGeometry(0.095, 0.095, 0.14, 20),
      mats.fuelRailAluminum
    );
    cup.position.set(CYL_X[i], -0.1, -0.04);
    cup.rotation.x = 0.44;
    railGroup.add(cup);
  }
  injRoot.add(railGroup);

  // Fuel rail lifts off top of injectors in internal explode
  injSubs.push({
    object: railGroup,
    basePos: railGroup.position.clone(),
    offset: new THREE.Vector3(0, 0.42, 0.2),
    startT: 0,
    endT: 0.55,
  });

  // Build 4 High-Detail Solenoid Fuel Injectors
  for (let i = 0; i < 4; i++) {
    const injUnit = new THREE.Group();
    injUnit.position.set(CYL_X[i], 2.54, 1.18);
    injUnit.rotation.x = 0.44; // Aimed right into the intake port runner!

    // Outer glass-filled nylon housing + angled 2-pin EV6 connector (Explodes up / X-Ray!)
    const outerShellG = new THREE.Group();
    const nylonBody = new THREE.Mesh(
      new THREE.CylinderGeometry(0.088, 0.076, 0.34, 22),
      mats.nylonBlack
    );
    nylonBody.position.y = 0.06;
    injShells.push(nylonBody);
    outerShellG.add(nylonBody);

    // Blue identification collar ring (EV14 flow-rate band)
    const idRing = new THREE.Mesh(
      new THREE.CylinderGeometry(0.091, 0.091, 0.045, 22),
      mats.connectorBlue
    );
    idRing.position.y = 0.16;
    injShells.push(idRing);
    outerShellG.add(idRing);

    // Angled 2-pin EV6 electrical plug
    const ev6Conn = createAutomotiveConnector(
      2,
      0.11,
      0.08,
      0.15,
      mats.connectorGray,
      mats.vitonOringOrange,
      mats.goldContact
    );
    ev6Conn.position.set(0, 0.15, 0.12);
    ev6Conn.rotation.x = -0.52;
    outerShellG.add(ev6Conn);
    injUnit.add(outerShellG);

    // INTERNAL SUB-ASSEMBLY: Micro-Filter Basket, Copper Solenoid Coil, Return Spring, Pintle Needle Valve!
    const internalG = new THREE.Group();

    // Upper stainless fuel inlet + orange Viton O-ring + mesh filter basket
    const upperPipe = new THREE.Mesh(
      new THREE.CylinderGeometry(0.056, 0.056, 0.14, 18),
      mats.stainlessSteel
    );
    upperPipe.position.y = 0.28;
    internalG.add(upperPipe);

    const filterBasket = new THREE.Mesh(
      new THREE.CylinderGeometry(0.042, 0.036, 0.08, 14),
      mats.brass
    );
    filterBasket.position.y = 0.33;
    internalG.add(filterBasket);

    const topOring = new THREE.Mesh(
      new THREE.TorusGeometry(0.06, 0.015, 10, 20),
      mats.vitonOringOrange
    );
    topOring.rotation.x = Math.PI / 2;
    topOring.position.y = 0.27;
    internalG.add(topOring);

    // Copper Electromagnetic Solenoid Coil Winding
    const solenoidCoil = new THREE.Mesh(
      new THREE.CylinderGeometry(0.068, 0.068, 0.22, 24),
      mats.copperPrimary
    );
    solenoidCoil.position.y = 0.07;
    internalG.add(solenoidCoil);

    // Precision Helical Calibration Return Spring
    const returnSpring = new THREE.Mesh(
      createHelicalSpringGeometry(0.025, 0.14, 7, 0.0055),
      mats.chromePlated
    );
    returnSpring.position.y = 0.14;
    internalG.add(returnSpring);

    // Magnetic Armature & Stainless Pintle Needle Valve
    const needleStem = new THREE.Mesh(
      new THREE.CylinderGeometry(0.018, 0.012, 0.34, 14),
      mats.chromePlated
    );
    needleStem.position.y = -0.09;
    internalG.add(needleStem);

    // Lower stainless nozzle barrel + Green Viton lower seal + laser-drilled orifice plate
    const nozzleBarrel = new THREE.Mesh(
      new THREE.CylinderGeometry(0.052, 0.046, 0.16, 18),
      mats.stainlessSteel
    );
    nozzleBarrel.position.y = -0.18;
    internalG.add(nozzleBarrel);

    const botOring = new THREE.Mesh(
      new THREE.TorusGeometry(0.054, 0.015, 10, 20),
      mats.vitonOringGreen
    );
    botOring.rotation.x = Math.PI / 2;
    botOring.position.y = -0.22;
    internalG.add(botOring);

    const orificeCap = new THREE.Mesh(
      new THREE.CylinderGeometry(0.04, 0.036, 0.03, 18),
      mats.connectorYellow
    );
    orificeCap.position.y = -0.275;
    internalG.add(orificeCap);

    injUnit.add(internalG);

    // Animated Conical Atomized Fuel Spray Plume below nozzle tip!
    const sprayMat = mats.fuelSprayMat.clone();
    const sprayCone = new THREE.Mesh(
      new THREE.ConeGeometry(0.14, 0.42, 18, 1, true),
      sprayMat
    );
    sprayCone.position.y = -0.49;
    injUnit.add(sprayCone);
    fuelSprays.push(sprayCone);
    fuelSprayMats.push(sprayMat);

    injRoot.add(injUnit);

    // Stage internal explosion: outer nylon housing pulls up cleanly along injector axis exposing copper solenoid & spring!
    injSubs.push({
      object: outerShellG,
      basePos: outerShellG.position.clone(),
      offset: new THREE.Vector3(0, 0.28, 0),
      startT: 0.25,
      endT: 1.0,
    });

    injUnit.updateMatrixWorld(true);
    injectorAnchors.push(new THREE.Vector3(0, 0.18, 0.2).applyMatrix4(injUnit.matrixWorld));
  }

  enableShadows(injRoot, true, true);
  tagPartId(injRoot, 'injectors');

  const injHandle: LabPartHandle = {
    id: 'injectors',
    meta: catalog.injectors,
    root: injRoot,
    shellMeshes: injShells,
    labelAnchor: new THREE.Vector3(-0.475, 3.16, 1.44),
    assemblyBasePos: injRoot.position.clone(),
    assemblyExplodeOffset: new THREE.Vector3(0, 0.72, 0.78),
    subExplodes: injSubs,
    visible: true,
    xray: false,
    localExplode: 0,
  };

  // =========================================================================
  // 2. INDEPENDENT COIL-ON-PLUG (COP) IGNITION COILS ×4
  // =========================================================================
  const coilsRoot = new THREE.Group();
  coilsRoot.name = 'part_coils';

  const coilShells: THREE.Mesh[] = [];
  const coilSubs: SubExplodeBinding[] = [];
  const coilAnchors: THREE.Vector3[] = [];

  for (let i = 0; i < 4; i++) {
    const coilUnit = new THREE.Group();
    coilUnit.position.set(CYL_X[i], 3.18, 0.0);

    // TOP EPOXY HEAD + IGBT IGNITER CAP + MOUNTING EAR + 3-PIN CONNECTOR
    const topHeadG = new THREE.Group();
    topHeadG.position.y = 0.22;

    const headBody = new THREE.Mesh(
      createBeveledBlock(0.32, 0.16, 0.34, 0.05, 0.012),
      mats.nylonBlack
    );
    coilShells.push(headBody);
    topHeadG.add(headBody);

    // Glossy red epoxy-potted top cap (performance coil styling + high visibility!)
    const epoxyTop = new THREE.Mesh(
      createBeveledBlock(0.24, 0.035, 0.24, 0.04, 0.008),
      mats.connectorRed
    );
    epoxyTop.position.y = 0.075;
    topHeadG.add(epoxyTop);

    // Mounting flange ear with M6 hex bolt
    const ear = new THREE.Mesh(
      createBeveledBlock(0.16, 0.06, 0.16, 0.05, 0.008),
      mats.darkCastAluminum
    );
    ear.position.set(0.16, -0.04, -0.14);
    topHeadG.add(ear);

    const bolt = createHexBolt(0.03, 0.032, mats.stainlessSteel);
    bolt.position.set(0.18, -0.01, -0.15);
    topHeadG.add(bolt);

    // 3-Pin IGT Connector facing +Z toward wiring rail
    const coilConn = createAutomotiveConnector(
      3,
      0.16,
      0.11,
      0.15,
      mats.connectorGray,
      mats.connectorRed,
      mats.goldContact
    );
    coilConn.position.set(0, 0.0, 0.22);
    topHeadG.add(coilConn);

    // Internal IGBT driver module visible under top head when exploded
    const igbtBlock = new THREE.Mesh(
      createBeveledBlock(0.16, 0.05, 0.16, 0.01, 0.004),
      mats.icPackage
    );
    igbtBlock.position.y = -0.09;
    topHeadG.add(igbtBlock);
    coilUnit.add(topHeadG);

    // OUTER DIELECTRIC SILICONE BOOT STALK (Shell -> X-Ray or slides down in explode!)
    const bootGroup = new THREE.Group();
    const stalkTube = new THREE.Mesh(
      new THREE.CylinderGeometry(0.115, 0.105, 0.68, 24),
      mats.siliconeBoot
    );
    stalkTube.position.y = -0.22;
    coilShells.push(stalkTube);
    bootGroup.add(stalkTube);

    // Upper moisture seal bellows flange
    const sealCollar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.19, 0.14, 0.09, 24),
      mats.siliconeBoot
    );
    sealCollar.position.y = 0.09;
    coilShells.push(sealCollar);
    bootGroup.add(sealCollar);

    // Lower ribbed boot engaging spark plug ceramic
    for (let r = 0; r < 3; r++) {
      const rib = new THREE.Mesh(
        new THREE.TorusGeometry(0.112, 0.015, 8, 22),
        mats.siliconeBoot
      );
      rib.rotation.x = Math.PI / 2;
      rib.position.y = -0.44 - r * 0.055;
      coilShells.push(rib);
      bootGroup.add(rib);
    }
    coilUnit.add(bootGroup);

    // INTERNAL TRANSFORMER ASSEMBLY: Laminated Silicon-Steel Core + Primary & Secondary Copper Windings + HV Spring!
    const transformerG = new THREE.Group();

    // Stacked laminated silicon-steel magnetic core plates
    for (let p = -2; p <= 2; p++) {
      const plate = new THREE.Mesh(
        new THREE.BoxGeometry(0.058, 0.52, 0.009),
        mats.laminatedSteel
      );
      plate.position.set(0, -0.14, p * 0.012);
      transformerG.add(plate);
    }

    // Thick-wire Copper Primary Winding (inner layer)
    const primaryCoil = new THREE.Mesh(
      new THREE.CylinderGeometry(0.056, 0.056, 0.34, 24),
      mats.copperPrimary
    );
    primaryCoil.position.y = -0.12;
    transformerG.add(primaryCoil);

    // Ultra-fine Copper Secondary Winding (outer HV step-up bobbin, 20,000 turns visual)
    const secondaryCoil = new THREE.Mesh(
      new THREE.CylinderGeometry(0.084, 0.084, 0.38, 26),
      mats.copperSecondary
    );
    secondaryCoil.position.y = -0.14;
    transformerG.add(secondaryCoil);

    // Bobbin flanges separating windings
    for (const fy of [0.06, -0.34]) {
      const flange = new THREE.Mesh(
        new THREE.CylinderGeometry(0.092, 0.092, 0.02, 24),
        mats.nylonBlack
      );
      flange.position.y = fy;
      transformerG.add(flange);
    }

    // Internal High-Voltage Brass Contact Spring coupling to spark plug terminal!
    const hvSpring = new THREE.Mesh(
      createHelicalSpringGeometry(0.028, 0.24, 9, 0.006),
      mats.brass
    );
    hvSpring.position.y = -0.48;
    transformerG.add(hvSpring);

    coilUnit.add(transformerG);
    coilsRoot.add(coilUnit);

    // Choreographed internal explosion: top head lifts UP, boot drops/reveals coils & core!
    coilSubs.push(
      {
        object: topHeadG,
        basePos: topHeadG.position.clone(),
        offset: new THREE.Vector3(0, 0.42, 0),
        startT: 0,
        endT: 0.75,
      },
      {
        object: bootGroup,
        basePos: bootGroup.position.clone(),
        offset: new THREE.Vector3(0, -0.34, 0.26),
        startT: 0.2,
        endT: 1.0,
      }
    );

    coilUnit.updateMatrixWorld(true);
    coilAnchors.push(new THREE.Vector3(0, 0.22, 0.28).applyMatrix4(coilUnit.matrixWorld));
  }

  enableShadows(coilsRoot, true, true);
  tagPartId(coilsRoot, 'coils');

  const coilsHandle: LabPartHandle = {
    id: 'coils',
    meta: catalog.coils,
    root: coilsRoot,
    shellMeshes: coilShells,
    labelAnchor: new THREE.Vector3(0.475, 3.68, 0.0),
    assemblyBasePos: coilsRoot.position.clone(),
    assemblyExplodeOffset: new THREE.Vector3(0, 1.02, 0),
    subExplodes: coilSubs,
    visible: true,
    xray: false,
    localExplode: 0,
  };

  // =========================================================================
  // 3. IRIDIUM RESISTOR SPARK PLUGS ×4 (WITH REAL PLASMA SPARK ARC!)
  // =========================================================================
  const spkRoot = new THREE.Group();
  spkRoot.name = 'part_sparkplugs';

  const spkShells: THREE.Mesh[] = [];
  const spkSubs: SubExplodeBinding[] = [];
  const sparkArcs: THREE.Group[] = [];
  const sparkArcMats: THREE.MeshBasicMaterial[] = [];
  const sparkLights: THREE.PointLight[] = [];

  // Shared high-precision Lathe profile for 5-rib alumina ceramic insulator
  const ceramicPts: THREE.Vector2[] = [
    new THREE.Vector2(0.015, 0.36),
    new THREE.Vector2(0.042, 0.35),
    new THREE.Vector2(0.052, 0.31),
  ];
  // 5 Corrugated flashover-prevention ceramic ribs
  for (let r = 0; r < 5; r++) {
    const ry = 0.28 - r * 0.036;
    ceramicPts.push(new THREE.Vector2(0.062, ry));
    ceramicPts.push(new THREE.Vector2(0.048, ry - 0.018));
  }
  ceramicPts.push(
    new THREE.Vector2(0.064, 0.08),
    new THREE.Vector2(0.064, -0.02),
    new THREE.Vector2(0.052, -0.06),
    new THREE.Vector2(0.034, -0.34),
    new THREE.Vector2(0.022, -0.34)
  );
  const ceramicGeom = new THREE.LatheGeometry(ceramicPts, 28);
  const spkThreadGeom = createHelicalThreadGeometry(0.072, 0.22, 9, 0.0095);

  for (let i = 0; i < 4; i++) {
    const spkUnit = new THREE.Group();
    // Sits directly beneath Ignition Coil with firing tip inside cylinder chamber (y ≈ 1.88)
    spkUnit.position.set(CYL_X[i], 2.26, 0.0);

    // UPPER CERAMIC INSULATOR & TERMINAL NUT (Slides upward in internal explode!)
    const ceramicGroup = new THREE.Group();

    const terminalNut = new THREE.Mesh(
      new THREE.CylinderGeometry(0.032, 0.026, 0.075, 16),
      mats.brass
    );
    terminalNut.position.y = 0.4;
    ceramicGroup.add(terminalNut);

    const insulator = new THREE.Mesh(ceramicGeom, mats.sparkCeramic);
    spkShells.push(insulator);
    ceramicGroup.add(insulator);
    spkUnit.add(ceramicGroup);

    // INTERNAL ELECTRODE CORE: Terminal Stud + 5kΩ Suppressor Resistor + Copper-Core Center Electrode!
    const electrodeCoreG = new THREE.Group();
    const upperStud = new THREE.Mesh(
      new THREE.CylinderGeometry(0.014, 0.014, 0.28, 12),
      mats.machinedSteel
    );
    upperStud.position.y = 0.22;
    electrodeCoreG.add(upperStud);

    // 5kΩ Glass-Sealed Carbon Suppressor Resistor
    const resistor = new THREE.Mesh(
      new THREE.CylinderGeometry(0.02, 0.02, 0.14, 14),
      mats.connectorRed
    );
    resistor.position.y = 0.02;
    electrodeCoreG.add(resistor);

    // Copper-cored high-thermal-conductivity center electrode
    const copperCore = new THREE.Mesh(
      new THREE.CylinderGeometry(0.017, 0.013, 0.31, 14),
      mats.copperSolid
    );
    copperCore.position.y = -0.2;
    electrodeCoreG.add(copperCore);

    // Fine iridium firing tip pin
    const iridiumTip = new THREE.Mesh(
      new THREE.CylinderGeometry(0.008, 0.006, 0.04, 10),
      mats.chromePlated
    );
    iridiumTip.position.y = -0.37;
    electrodeCoreG.add(iridiumTip);
    spkUnit.add(electrodeCoreG);

    // OUTER NICKEL-PLATED HEX STEEL SHELL + M14 HELICAL THREADS + J-SHAPED GROUND ELECTRODE
    const steelShellG = new THREE.Group();

    const hexBody = new THREE.Mesh(
      new THREE.CylinderGeometry(0.095, 0.095, 0.12, 6),
      mats.stainlessSteel
    );
    hexBody.position.y = -0.02;
    spkShells.push(hexBody);
    steelShellG.add(hexBody);

    const crushGasket = new THREE.Mesh(
      new THREE.TorusGeometry(0.086, 0.013, 8, 22),
      mats.machinedSteel
    );
    crushGasket.rotation.x = Math.PI / 2;
    crushGasket.position.y = -0.095;
    steelShellG.add(crushGasket);

    const threadBody = new THREE.Mesh(
      new THREE.CylinderGeometry(0.068, 0.068, 0.22, 20),
      mats.machinedSteel
    );
    threadBody.position.y = -0.21;
    spkShells.push(threadBody);
    steelShellG.add(threadBody);

    const threads = new THREE.Mesh(spkThreadGeom, mats.stainlessSteel);
    threads.position.y = -0.21;
    spkShells.push(threads);
    steelShellG.add(threads);

    // Authentic Bent J-Shaped Ground Strap Electrode (0.8mm gap to iridium tip!)
    const jCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.058, -0.32, 0),
      new THREE.Vector3(0.058, -0.385, 0),
      new THREE.Vector3(0.042, -0.415, 0),
      new THREE.Vector3(0.0, -0.415, 0),
    ]);
    const jElectrode = new THREE.Mesh(
      new THREE.TubeGeometry(jCurve, 16, 0.011, 8, false),
      mats.stainlessSteel
    );
    steelShellG.add(jElectrode);
    spkUnit.add(steelShellG);

    // REAL-TIME PLASMA SPARK ARC AT ELECTRODE GAP (y = -0.395) WITH PHOTOGRAPHIC RADIAL GLOW!
    const arcGroup = new THREE.Group();
    arcGroup.position.set(0, -0.395, 0);

    const arcMat = mats.sparkArcMat.clone();
    const arcCore = new THREE.Mesh(new THREE.SphereGeometry(0.028, 12, 12), arcMat);
    const sparkSprite = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: getOpticalGlowTexture(),
        color: 0x7dd3fc,
        transparent: true,
        opacity: 0.92,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    sparkSprite.scale.set(0.28, 0.28, 1);
    arcGroup.add(arcCore, sparkSprite);

    // Tiny jagged lightning bolt lines across the gap
    const boltPts = [
      new THREE.Vector3(0, 0.025, 0),
      new THREE.Vector3(0.014, 0.008, 0.008),
      new THREE.Vector3(-0.012, -0.008, -0.008),
      new THREE.Vector3(0, -0.022, 0),
    ];
    const arcBolt = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints(boltPts),
      new THREE.LineBasicMaterial({ color: 0xe0f2fe })
    );
    arcGroup.add(arcBolt);

    const sparkLight = new THREE.PointLight(0x7dd3fc, 0, 1.4, 2);
    arcGroup.add(sparkLight);

    spkUnit.add(arcGroup);
    sparkArcs.push(arcGroup);
    sparkArcMats.push(arcMat);
    sparkLights.push(sparkLight);

    spkRoot.add(spkUnit);

    // Internal explode lifts ceramic insulator UP and pulls steel shell slightly DOWN to expose 5kΩ resistor & copper center electrode!
    spkSubs.push(
      {
        object: ceramicGroup,
        basePos: ceramicGroup.position.clone(),
        offset: new THREE.Vector3(0, 0.34, 0),
        startT: 0,
        endT: 0.85,
      },
      {
        object: steelShellG,
        basePos: steelShellG.position.clone(),
        offset: new THREE.Vector3(0, -0.22, 0),
        startT: 0.15,
        endT: 1.0,
      }
    );
  }

  enableShadows(spkRoot, true, true);
  tagPartId(spkRoot, 'sparkplugs');

  const sparkHandle: LabPartHandle = {
    id: 'sparkplugs',
    meta: catalog.sparkplugs,
    root: spkRoot,
    shellMeshes: spkShells,
    labelAnchor: new THREE.Vector3(-1.425, 2.66, 0.25),
    assemblyBasePos: spkRoot.position.clone(),
    assemblyExplodeOffset: new THREE.Vector3(0, 0.55, 0),
    subExplodes: spkSubs,
    visible: true,
    xray: false,
    localExplode: 0,
  };

  return {
    handles: {
      injectors: injHandle,
      coils: coilsHandle,
      sparkplugs: sparkHandle,
    },
    animated: {
      fuelSprays,
      fuelSprayMats,
      sparkArcs,
      sparkArcMats,
      sparkLights,
    },
    anchors: {
      injectors: injectorAnchors,
      coils: coilAnchors,
    },
  };
}
