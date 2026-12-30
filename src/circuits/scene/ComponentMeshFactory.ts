import * as THREE from 'three';
import { CSS2DObject } from 'three/examples/jsm/renderers/CSS2DRenderer.js';
import {
  createBeveledBlock,
  createHelicalSpringGeometry,
  createHexBolt,
  enableShadows,
} from '../../geometry/primitives';
import { COMPONENT_CATALOG } from '../catalog/componentCatalog';
import type { ComponentRuntimeState, PlacedComponent } from '../types';
import {
  createBatteryLabelTexture,
  createCapVentTopTexture,
  createElectrolyticSleeveTexture,
  createIcSilkscreenTexture,
  createMcuPcbTexture,
  createMicroCopperCoilTexture,
  createRelayTopCapTexture,
  createSourceFaceplateTexture,
  getOpticalGlowTexture,
} from './circuitTextures';

export interface BuiltComponentVisual {
  id: string;
  root: THREE.Group;
  pinMeshes: Map<string, THREE.Mesh>;
  labelObj: CSS2DObject;
  labelEl: HTMLDivElement;
  setPinOverlayVisible: (visible: boolean, activePinId?: string | null) => void;
  cleanupOverlays: () => void;
  updateDynamic: (comp: PlacedComponent, state: ComponentRuntimeState | undefined) => void;
}

/** Standard EIA 4-band resistor color table (0..9) */
const EIA_COLORS = [
  0x18181b, // 0 Black
  0x7c3f1d, // 1 Brown
  0xdc2626, // 2 Red
  0xf97316, // 3 Orange
  0xeab308, // 4 Yellow
  0x16a34a, // 5 Green
  0x2563eb, // 6 Blue
  0x7c3aed, // 7 Violet
  0x64748b, // 8 Gray
  0xf8fafc, // 9 White
];

function resistanceToBands(ohms: number): [number, number, number] {
  const safe = Math.max(1, Math.round(ohms));
  const digits = String(safe);
  if (digits.length === 1) return [0, Number(digits[0]), 0];
  const d1 = Number(digits[0]);
  const d2 = Number(digits[1]);
  const mult = Math.max(0, Math.min(7, digits.length - 2));
  return [EIA_COLORS[d1], EIA_COLORS[d2], EIA_COLORS[mult]];
}

const LED_COLORS: Record<string, { offBase: number; onBase: number; emissive: number; core: number }> = {
  red: { offBase: 0x6b1018, onBase: 0xff1e2d, emissive: 0xff1024, core: 0xffdede },
  yellow: { offBase: 0x6b4c05, onBase: 0xffd500, emissive: 0xffb800, core: 0xfffad6 },
  green: { offBase: 0x0b5225, onBase: 0x00e65b, emissive: 0x00ff66, core: 0xd8ffe8 },
  blue: { offBase: 0x0e2d6e, onBase: 0x228dff, emissive: 0x0084ff, core: 0xd9f0ff },
};

/** Smooth bent 3D tinned-copper wire lead from socket (x0,y0,z0) up into component body */
function createBentLeadMesh(
  pts: [number, number, number][],
  mat: THREE.Material,
  radius = 0.02
): THREE.Mesh {
  const curve = new THREE.CatmullRomCurve3(pts.map(([x, y, z]) => new THREE.Vector3(x, y, z)));
  return new THREE.Mesh(new THREE.TubeGeometry(curve, 16, radius, 8, false), mat);
}

/** Builds a precision toroidal copper-wound ferrite inductor */
function createToroidalWinding(
  majorR: number,
  minorR: number,
  turns: number,
  wireR: number,
  mat: THREE.Material
): THREE.Mesh {
  const pts: THREE.Vector3[] = [];
  const steps = turns * 14;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const phi = t * Math.PI * 1.82 - Math.PI * 0.91;
    const theta = t * turns * Math.PI * 2;
    const r = majorR + minorR * Math.cos(theta);
    pts.push(new THREE.Vector3(r * Math.cos(phi), minorR * Math.sin(theta), r * Math.sin(phi)));
  }
  const curve = new THREE.CatmullRomCurve3(pts);
  return new THREE.Mesh(new THREE.TubeGeometry(curve, steps, wireR, 6, false), mat);
}

/** Shared high-realism industrial PBR materials for the 3D circuit lab */
export class CircuitMaterials {
  public readonly tinnedLead = new THREE.MeshStandardMaterial({ color: 0xe2eaf2, metalness: 0.94, roughness: 0.14 });
  public readonly chrome = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, metalness: 0.96, roughness: 0.1 });
  public readonly copperCoil: THREE.MeshStandardMaterial;
  public readonly copperSolid = new THREE.MeshStandardMaterial({ color: 0xd9783b, metalness: 0.9, roughness: 0.22 });
  public readonly brass = new THREE.MeshStandardMaterial({ color: 0xe0b14d, metalness: 0.9, roughness: 0.2 });
  public readonly resistorBody = new THREE.MeshStandardMaterial({ color: 0xd8be94, metalness: 0.06, roughness: 0.42 });
  public readonly ceramicTan = new THREE.MeshStandardMaterial({ color: 0xd98732, metalness: 0.06, roughness: 0.28 });
  public readonly ecapSleeve: THREE.MeshStandardMaterial;
  public readonly ecapVentTop: THREE.MeshStandardMaterial;
  public readonly icBlack = new THREE.MeshStandardMaterial({ color: 0x171c24, metalness: 0.14, roughness: 0.46 });
  public readonly ferriteDark = new THREE.MeshStandardMaterial({ color: 0x2a313c, metalness: 0.52, roughness: 0.44 });
  public readonly pcbBlue: THREE.MeshStandardMaterial;
  public readonly aluminumTab = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, metalness: 0.88, roughness: 0.22 });
  public readonly brushedSteel = new THREE.MeshStandardMaterial({ color: 0xbac6d4, metalness: 0.9, roughness: 0.26 });
  public readonly housingRed = new THREE.MeshStandardMaterial({ color: 0xc22222, metalness: 0.12, roughness: 0.36 });
  public readonly housingBlack = new THREE.MeshStandardMaterial({ color: 0x1b212b, metalness: 0.1, roughness: 0.5 });
  public readonly housingBlue = new THREE.MeshStandardMaterial({ color: 0x1a56b0, metalness: 0.14, roughness: 0.36 });
  public readonly zenerGlass = new THREE.MeshPhysicalMaterial({ color: 0xea580c, roughness: 0.12, transmission: 0.55, transparent: true, opacity: 0.88 });
  public readonly clearGlass = new THREE.MeshPhysicalMaterial({ color: 0xe0f2fe, roughness: 0.08, transmission: 0.72, transparent: true, opacity: 0.36, depthWrite: false });
  public readonly clearRelayShell = new THREE.MeshPhysicalMaterial({ color: 0xd8ecff, roughness: 0.12, metalness: 0.04, transmission: 0.62, transparent: true, opacity: 0.28, depthWrite: false });
  public readonly pinGoldMat = new THREE.MeshStandardMaterial({ color: 0xf0c954, metalness: 0.92, roughness: 0.2 });
  public readonly batteryLabelMat: THREE.MeshStandardMaterial;
  public readonly relayCapMat: THREE.MeshBasicMaterial;

  // Cached laser-etched IC silkscreen materials
  private readonly icTopMats = new Map<string, THREE.MeshStandardMaterial>();
  private readonly sourceFaceMats = new Map<string, THREE.MeshStandardMaterial>();

  constructor() {
    this.copperCoil = new THREE.MeshStandardMaterial({
      map: createMicroCopperCoilTexture(),
      metalness: 0.88,
      roughness: 0.26,
    });
    this.ecapSleeve = new THREE.MeshStandardMaterial({
      map: createElectrolyticSleeveTexture('470μF 25V'),
      metalness: 0.32,
      roughness: 0.24,
    });
    this.ecapVentTop = new THREE.MeshStandardMaterial({
      map: createCapVentTopTexture(),
      metalness: 0.88,
      roughness: 0.24,
    });
    this.pcbBlue = new THREE.MeshStandardMaterial({
      map: createMcuPcbTexture(),
      metalness: 0.22,
      roughness: 0.38,
    });
    this.batteryLabelMat = new THREE.MeshStandardMaterial({
      map: createBatteryLabelTexture(),
      roughness: 0.35,
      metalness: 0.1,
    });
    this.relayCapMat = new THREE.MeshBasicMaterial({
      map: createRelayTopCapTexture(),
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
    });
  }

  public getIcTopMat(code: string, sub: string, accent: string): THREE.MeshStandardMaterial {
    const key = `${code}_${sub}`;
    let m = this.icTopMats.get(key);
    if (!m) {
      m = new THREE.MeshStandardMaterial({
        map: createIcSilkscreenTexture(code, sub, accent),
        roughness: 0.45,
        metalness: 0.12,
      });
      this.icTopMats.set(key, m);
    }
    return m;
  }

  public getSourceFaceMat(title: string, sub: string, accent: string): THREE.MeshStandardMaterial {
    const key = `${title}_${sub}`;
    let m = this.sourceFaceMats.get(key);
    if (!m) {
      m = new THREE.MeshStandardMaterial({
        map: createSourceFaceplateTexture(title, sub, accent),
        roughness: 0.34,
        metalness: 0.22,
      });
      this.sourceFaceMats.set(key, m);
    }
    return m;
  }

  public isSharedMaterial(mat: THREE.Material): boolean {
    if (
      mat === this.tinnedLead ||
      mat === this.chrome ||
      mat === this.copperCoil ||
      mat === this.copperSolid ||
      mat === this.brass ||
      mat === this.resistorBody ||
      mat === this.ceramicTan ||
      mat === this.ecapSleeve ||
      mat === this.ecapVentTop ||
      mat === this.icBlack ||
      mat === this.ferriteDark ||
      mat === this.pcbBlue ||
      mat === this.aluminumTab ||
      mat === this.brushedSteel ||
      mat === this.housingRed ||
      mat === this.housingBlack ||
      mat === this.housingBlue ||
      mat === this.zenerGlass ||
      mat === this.clearGlass ||
      mat === this.clearRelayShell ||
      mat === this.pinGoldMat ||
      mat === this.batteryLabelMat ||
      mat === this.relayCapMat
    ) {
      return true;
    }
    for (const m of this.icTopMats.values()) {
      if (m === mat) return true;
    }
    for (const m of this.sourceFaceMats.values()) {
      if (m === mat) return true;
    }
    return false;
  }
}

/** Shared Lathe geometry for authentic dog-bone axial resistor body */
let cachedResistorGeom: THREE.LatheGeometry | null = null;
function getResistorBodyGeom(): THREE.LatheGeometry {
  if (cachedResistorGeom) return cachedResistorGeom;
  const pts = [
    new THREE.Vector2(0.022, -0.31),
    new THREE.Vector2(0.088, -0.295),
    new THREE.Vector2(0.118, -0.26),
    new THREE.Vector2(0.118, -0.19),
    new THREE.Vector2(0.096, -0.15),
    new THREE.Vector2(0.096, 0.15),
    new THREE.Vector2(0.118, 0.19),
    new THREE.Vector2(0.118, 0.26),
    new THREE.Vector2(0.088, 0.295),
    new THREE.Vector2(0.022, 0.31),
  ];
  cachedResistorGeom = new THREE.LatheGeometry(pts, 28);
  cachedResistorGeom.rotateZ(Math.PI / 2);
  return cachedResistorGeom;
}

/**
 * Constructs photorealistic, CAD-grade 3D models for all 34 electronic components
 * with precision gold pin turrets, bent metallic leads, silkscreen markings, and live physical animation.
 */
export function buildComponentVisual(
  comp: PlacedComponent,
  mats: CircuitMaterials
): BuiltComponentVisual {
  const def = COMPONENT_CATALOG[comp.type];
  const root = new THREE.Group();
  root.name = `circuit_comp_${comp.id}`;
  root.position.set(comp.position[0], comp.position[1], comp.position[2]);
  root.rotation.y = comp.rotationY;
  root.userData.componentId = comp.id;

  const pinMeshes = new Map<string, THREE.Mesh>();
  const pinHalos = new Map<string, { ring: THREE.Mesh; mat: THREE.MeshBasicMaterial; badgeObj: CSS2DObject; badgeEl: HTMLDivElement }>();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  // Precision chamfered gold-plated PCB pin turrets + glowing wiring beacons & miniature pin labels!
  const turretOuterGeom = new THREE.CylinderGeometry(0.068, 0.08, 0.085, 18);
  const turretRimGeom = new THREE.TorusGeometry(0.062, 0.014, 8, 18);
  const turretHoleGeom = new THREE.CylinderGeometry(0.03, 0.03, 0.09, 12);
  const beaconRingGeom = new THREE.RingGeometry(0.085, 0.132, 20);

  for (const pin of def.pins) {
    const [px, py, pz] = pin.localPos;
    const pad = new THREE.Mesh(turretOuterGeom, mats.pinGoldMat.clone());
    pad.position.set(px, py, pz);
    pad.userData.isPin = true;
    pad.userData.componentId = comp.id;
    pad.userData.pinId = pin.id;
    pad.userData.pinLabel = pin.label;

    const rim = new THREE.Mesh(turretRimGeom, mats.brass);
    rim.rotation.x = Math.PI / 2;
    rim.position.y = 0.04;
    pad.add(rim);

    const hole = new THREE.Mesh(turretHoleGeom, mats.icBlack);
    hole.position.y = 0.004;
    pad.add(hole);

    // High-visibility magnetic target ring + crisp pin label badge (shown on hover / Wire Mode / active wiring!)
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.92,
      depthTest: false,
    });
    const ring = new THREE.Mesh(beaconRingGeom, ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(px, py + 0.06, pz);
    ring.renderOrder = 12;
    ring.visible = false;
    root.add(ring);

    const badgeEl = document.createElement('div');
    badgeEl.className = 'pin-badge';
    badgeEl.textContent = pin.label;
    badgeEl.style.display = 'none';
    const badgeObj = new CSS2DObject(badgeEl);
    badgeObj.position.set(px, py + 0.24, pz);
    badgeObj.visible = false;
    root.add(badgeObj);

    pinHalos.set(pin.id, { ring, mat: ringMat, badgeObj, badgeEl });

    root.add(pad);
    pinMeshes.set(pin.id, pad);
  }

  let updateDynamic: (c: PlacedComponent, st: ComponentRuntimeState | undefined) => void = () => {};

  const addStraightLegs = (height = 0.2) => {
    const g = new THREE.CylinderGeometry(0.019, 0.019, height, 10);
    for (const pin of def.pins) {
      const [px, py, pz] = pin.localPos;
      const leg = new THREE.Mesh(g, mats.tinnedLead);
      leg.position.set(px, py + height * 0.5, pz);
      bodyGroup.add(leg);
    }
  };

  switch (comp.type) {
    case 'resistor': {
      // Smoothly bent axial leads rising cleanly into dog-bone ceramic body
      bodyGroup.add(
        createBentLeadMesh([[-0.5, 0.04, 0], [-0.5, 0.22, 0], [-0.42, 0.26, 0], [-0.28, 0.26, 0]], mats.tinnedLead),
        createBentLeadMesh([[0.5, 0.04, 0], [0.5, 0.22, 0], [0.42, 0.26, 0], [0.28, 0.26, 0]], mats.tinnedLead)
      );

      const coreMat = mats.resistorBody.clone();
      const core = new THREE.Mesh(getResistorBodyGeom(), coreMat);
      core.position.y = 0.26;
      const heatGlowMat = new THREE.SpriteMaterial({
        map: getOpticalGlowTexture(),
        color: 0xff4500,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        toneMapped: false,
      });
      const heatGlow = new THREE.Sprite(heatGlowMat);
      heatGlow.position.y = 0.3;
      heatGlow.scale.set(1.1, 0.72, 1);
      bodyGroup.add(core, heatGlow);

      // 4 crisp glossy EIA color bands hugging the dog-bone contour
      const bandMats = [0, 1, 2].map(() => new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.28, metalness: 0.08 }));
      const bandSpecs: [number, number][] = [[-0.22, 0.121], [-0.09, 0.099], [0.02, 0.099]];
      bandSpecs.forEach(([bx, rad], idx) => {
        const band = new THREE.Mesh(new THREE.CylinderGeometry(rad, rad, 0.046, 24), bandMats[idx]);
        band.rotation.z = Math.PI / 2;
        band.position.set(bx, 0.26, 0);
        bodyGroup.add(band);
      });
      const tolBand = new THREE.Mesh(new THREE.CylinderGeometry(0.121, 0.121, 0.042, 24), mats.brass);
      tolBand.rotation.z = Math.PI / 2;
      tolBand.position.set(0.21, 0.26, 0);
      bodyGroup.add(tolBand);

      updateDynamic = (c, st) => {
        const [b0, b1, b2] = resistanceToBands(Number(c.params.resistance ?? 330));
        bandMats[0].color.setHex(b0);
        bandMats[1].color.setHex(b1);
        bandMats[2].color.setHex(b2);
        const pRating = Math.max(0.1, Number(c.params.powerRating ?? 0.5));
        const heat = THREE.MathUtils.clamp(((st?.power ?? 0) / pRating - 0.55) / 1.2, 0, 1);
        coreMat.emissive.setRGB(heat * 1.4, heat * 0.26, 0);
        coreMat.emissiveIntensity = heat * 2.2;
        heatGlowMat.opacity = heat * 0.72;
      };
      updateDynamic(comp, undefined);
      break;
    }

    case 'capacitor': {
      // Sculpted dipped-epoxy ceramic disc capacitor with meniscus shoulders & bent radial leads
      bodyGroup.add(
        createBentLeadMesh([[-0.25, 0.04, 0], [-0.25, 0.18, 0], [-0.14, 0.28, 0], [-0.12, 0.34, 0]], mats.tinnedLead),
        createBentLeadMesh([[0.25, 0.04, 0], [0.25, 0.18, 0], [0.14, 0.28, 0], [0.12, 0.34, 0]], mats.tinnedLead)
      );
      const disc = new THREE.Mesh(new THREE.SphereGeometry(0.24, 24, 18), mats.ceramicTan);
      disc.scale.set(1.0, 1.0, 0.42);
      disc.position.y = 0.5;
      bodyGroup.add(disc);

      // Vivid glowing charge ring + radial aura showing stored voltage level!
      const chargeMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.15, toneMapped: false });
      const chargeRing = new THREE.Mesh(new THREE.TorusGeometry(0.275, 0.024, 10, 28), chargeMat);
      chargeRing.position.y = 0.5;
      const capGlowMat = new THREE.SpriteMaterial({
        map: getOpticalGlowTexture(),
        color: 0x38bdf8,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        toneMapped: false,
      });
      const capGlow = new THREE.Sprite(capGlowMat);
      capGlow.position.y = 0.5;
      capGlow.scale.set(0.95, 0.95, 1);
      bodyGroup.add(chargeRing, capGlow);

      updateDynamic = (_c, st) => {
        const ratio = st?.capChargeRatio ?? 0;
        const colHex = (st?.capVoltage ?? 0) >= 0 ? 0x38bdf8 : 0xf59e0b;
        chargeMat.opacity = 0.12 + ratio * 0.88;
        chargeMat.color.setHex(colHex);
        capGlowMat.color.setHex(colHex);
        capGlowMat.opacity = ratio * 0.62;
      };
      break;
    }

    case 'electrolytic_cap': {
      addStraightLegs(0.24);
      // Black rubber base bung + chamfered metallic cobalt electrolytic can + stamped K-vent aluminum top!
      const rubberBase = new THREE.Mesh(new THREE.CylinderGeometry(0.23, 0.23, 0.06, 28), mats.housingBlack);
      rubberBase.position.y = 0.24;
      bodyGroup.add(rubberBase);

      const can = new THREE.Mesh(new THREE.CylinderGeometry(0.245, 0.245, 0.62, 32, 1, true), mats.ecapSleeve);
      can.position.y = 0.56;
      bodyGroup.add(can);

      // Chamfered metallic top lip + stamped cross-vent aluminum disc
      const topLip = new THREE.Mesh(new THREE.TorusGeometry(0.228, 0.02, 10, 32), mats.ecapSleeve);
      topLip.rotation.x = Math.PI / 2;
      topLip.position.y = 0.87;
      const topVent = new THREE.Mesh(new THREE.CylinderGeometry(0.225, 0.225, 0.025, 28), mats.ecapVentTop);
      topVent.position.y = 0.872;
      bodyGroup.add(topLip, topVent);

      // 360-degree wrap-around glowing cyan charge-level sleeve + rising meniscus ring (visible from every angle!)
      const fillMat = new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.52,
        side: THREE.DoubleSide,
        depthWrite: false,
        toneMapped: false,
      });
      const fillSleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.262, 0.262, 0.58, 28, 1, true), fillMat);
      fillSleeve.position.set(0, 0.56, 0);
      const levelRingMat = new THREE.MeshBasicMaterial({ color: 0x7dd3fc, toneMapped: false });
      const levelRing = new THREE.Mesh(new THREE.TorusGeometry(0.268, 0.02, 10, 28), levelRingMat);
      levelRing.rotation.x = Math.PI / 2;
      levelRing.position.set(0, 0.3, 0);
      bodyGroup.add(fillSleeve, levelRing);

      updateDynamic = (_c, st) => {
        const ratio = Math.max(0.02, st?.capChargeRatio ?? 0);
        const rev = (st?.capVoltage ?? 0) < -0.5;
        fillSleeve.scale.y = ratio;
        fillSleeve.position.y = 0.27 + ratio * 0.29;
        levelRing.position.y = 0.27 + ratio * 0.58;
        levelRing.visible = ratio > 0.04;
        fillMat.opacity = ratio > 0.04 ? 0.28 + ratio * 0.42 : 0.04;
        fillMat.color.setHex(rev ? 0xff2a2a : 0x22d3ee);
        levelRingMat.color.setHex(rev ? 0xff6666 : 0x7dd3fc);
      };
      break;
    }

    case 'inductor': {
      // Photorealistic Toroidal Ferrite Core wrapped in 22 enamelled copper wire turns!
      bodyGroup.add(
        createBentLeadMesh([[-0.5, 0.04, 0], [-0.5, 0.16, 0], [-0.28, 0.22, 0]], mats.copperSolid, 0.024),
        createBentLeadMesh([[0.5, 0.04, 0], [0.5, 0.16, 0], [0.28, 0.22, 0]], mats.copperSolid, 0.024)
      );

      const toroidGroup = new THREE.Group();
      toroidGroup.position.set(0, 0.42, 0);
      toroidGroup.rotation.x = Math.PI / 2;

      const core = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.105, 18, 36), mats.ferriteDark);
      const winding = createToroidalWinding(0.24, 0.125, 22, 0.022, mats.copperSolid);
      toroidGroup.add(core, winding);
      bodyGroup.add(toroidGroup);
      break;
    }

    case 'potentiometer': {
      addStraightLegs(0.22);
      const base = new THREE.Mesh(createBeveledBlock(0.76, 0.3, 0.72, 0.08, 0.016), mats.housingBlue);
      base.position.set(0, 0.29, -0.06);
      bodyGroup.add(base);

      // Threaded brass bushing + hexagonal mounting locknut
      const bushing = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.14, 20), mats.brass);
      bushing.position.set(0, 0.5, -0.06);
      const hexNut = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.21, 0.06, 6), mats.brushedSteel);
      hexNut.position.set(0, 0.47, -0.06);
      bodyGroup.add(bushing, hexNut);

      // Fluted CNC anodized rotary knob with glowing cyan pointer bar
      const knobGroup = new THREE.Group();
      knobGroup.position.set(0, 0.72, -0.06);
      const knobCore = new THREE.Mesh(new THREE.CylinderGeometry(0.185, 0.21, 0.3, 28), mats.housingBlack);
      const knobCap = new THREE.Mesh(new THREE.CylinderGeometry(0.155, 0.16, 0.025, 24), mats.aluminumTab);
      knobCap.position.y = 0.155;
      knobGroup.add(knobCore, knobCap);

      // Knurled vertical grip flutes around knob
      for (let f = 0; f < 12; f++) {
        const a = (f / 12) * Math.PI * 2;
        const flute = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.26, 0.024), mats.ferriteDark);
        flute.position.set(Math.cos(a) * 0.192, 0, Math.sin(a) * 0.192);
        flute.rotation.y = -a;
        knobGroup.add(flute);
      }

      const pointer = new THREE.Mesh(
        new THREE.BoxGeometry(0.036, 0.035, 0.16),
        new THREE.MeshBasicMaterial({ color: 0x38bdf8 })
      );
      pointer.position.set(0, 0.162, 0.065);
      knobGroup.add(pointer);
      bodyGroup.add(knobGroup);

      updateDynamic = (c) => {
        const pct = Number(c.params.positionPct ?? 50);
        knobGroup.rotation.y = ((pct - 50) / 50) * Math.PI * 0.75;
      };
      updateDynamic(comp, undefined);
      break;
    }

    case 'thermistor': {
      bodyGroup.add(
        createBentLeadMesh([[-0.25, 0.04, 0], [-0.25, 0.18, 0], [-0.08, 0.32, 0]], mats.tinnedLead),
        createBentLeadMesh([[0.25, 0.04, 0], [0.25, 0.18, 0], [0.08, 0.32, 0]], mats.tinnedLead)
      );
      const beadMat = new THREE.MeshPhysicalMaterial({ color: 0x15803d, roughness: 0.16, clearcoat: 0.8 });
      const bead = new THREE.Mesh(new THREE.SphereGeometry(0.165, 22, 18), beadMat);
      bead.scale.set(1.0, 1.28, 0.72);
      bead.position.y = 0.44;
      const ntcAuraMat = new THREE.SpriteMaterial({
        map: getOpticalGlowTexture(),
        color: 0x22c55e,
        transparent: true,
        opacity: 0.2,
        depthWrite: false,
        toneMapped: false,
      });
      const ntcAura = new THREE.Sprite(ntcAuraMat);
      ntcAura.position.y = 0.46;
      ntcAura.scale.set(0.9, 0.9, 1);
      bodyGroup.add(bead, ntcAura);

      updateDynamic = (c) => {
        const temp = Number(c.params.temperatureC ?? 25);
        if (temp <= 10) {
          beadMat.color.setHex(0x0ea5e9);
          beadMat.emissive.setHex(0x38bdf8);
          beadMat.emissiveIntensity = 0.85;
          ntcAuraMat.color.setHex(0x38bdf8);
          ntcAuraMat.opacity = 0.65;
        } else {
          const heat = THREE.MathUtils.clamp((temp - 25) / 80, 0, 1);
          beadMat.color.setRGB(0.08 + heat * 0.92, 0.52 - heat * 0.38, 0.22 - heat * 0.2);
          beadMat.emissive.setRGB(heat * 1.2, heat * 0.22, 0);
          beadMat.emissiveIntensity = heat * 2.2;
          ntcAuraMat.color.setHex(heat > 0.35 ? 0xff4500 : 0x22c55e);
          ntcAuraMat.opacity = heat > 0.25 ? 0.25 + heat * 0.62 : 0.12;
        }
      };
      updateDynamic(comp, undefined);
      break;
    }

    case 'ldr': {
      addStraightLegs(0.28);
      const body = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.11, 28), mats.ceramicTan);
      body.position.y = 0.34;
      const glassTop = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.04, 28), mats.clearGlass);
      glassTop.position.y = 0.415;
      bodyGroup.add(body, glassTop);
      // Serpentine CdS tracks
      for (let r = 0; r < 4; r++) {
        const track = new THREE.Mesh(new THREE.TorusGeometry(0.04 + r * 0.048, 0.012, 8, 24), mats.housingRed);
        track.rotation.x = Math.PI / 2;
        track.position.y = 0.398;
        bodyGroup.add(track);
      }
      break;
    }

    case 'switch': {
      addStraightLegs(0.18);
      const base = new THREE.Mesh(createBeveledBlock(0.7, 0.26, 0.44, 0.04, 0.014), mats.housingBlue);
      base.position.y = 0.23;
      const topPlate = new THREE.Mesh(createBeveledBlock(0.68, 0.04, 0.42, 0.03, 0.008), mats.brushedSteel);
      topPlate.position.y = 0.37;
      const bushing = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.095, 0.15, 18), mats.chrome);
      bushing.position.y = 0.45;
      const lockNut = new THREE.Mesh(new THREE.CylinderGeometry(0.145, 0.145, 0.055, 6), mats.brushedSteel);
      lockNut.position.y = 0.43;
      bodyGroup.add(base, topPlate, bushing, lockNut);

      // Conical machined chrome toggle bat lever
      const leverPivot = new THREE.Group();
      leverPivot.position.y = 0.48;
      const bat = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.028, 0.38, 18), mats.chrome);
      bat.position.y = 0.2;
      const tipBall = new THREE.Mesh(new THREE.SphereGeometry(0.056, 16, 12), mats.chrome);
      tipBall.position.y = 0.39;
      leverPivot.add(bat, tipBall);
      bodyGroup.add(leverPivot);

      const indMat = new THREE.MeshBasicMaterial({ color: 0x22c55e, toneMapped: false });
      const jewel = new THREE.Mesh(new THREE.SphereGeometry(0.056, 14, 12), indMat);
      jewel.position.set(0.24, 0.4, 0);
      const swGlowMat = new THREE.SpriteMaterial({
        map: getOpticalGlowTexture(),
        color: 0x22c55e,
        transparent: true,
        opacity: 0.7,
        depthWrite: false,
      });
      const swGlow = new THREE.Sprite(swGlowMat);
      swGlow.position.set(0.24, 0.42, 0);
      swGlow.scale.set(0.38, 0.38, 1);
      bodyGroup.add(jewel, swGlow);

      updateDynamic = (c) => {
        const closed = Boolean(c.params.closed);
        leverPivot.rotation.z = closed ? -0.48 : 0.48;
        indMat.color.setHex(closed ? 0x22ff66 : 0x7f1d1d);
        swGlowMat.color.setHex(closed ? 0x22ff66 : 0xef4444);
        swGlowMat.opacity = closed ? 0.82 : 0.2;
      };
      updateDynamic(comp, undefined);
      break;
    }

    case 'pushbutton': {
      addStraightLegs(0.18);
      const base = new THREE.Mesh(createBeveledBlock(0.58, 0.18, 0.48, 0.04, 0.012), mats.housingBlack);
      base.position.y = 0.19;
      const bezel = new THREE.Mesh(createBeveledBlock(0.56, 0.05, 0.46, 0.03, 0.008), mats.brushedSteel);
      bezel.position.y = 0.3;
      bodyGroup.add(base, bezel);

      for (const [rx, rz] of [[-0.2, -0.16], [0.2, -0.16], [-0.2, 0.16], [0.2, 0.16]]) {
        const rivet = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.03, 12), mats.housingBlack);
        rivet.position.set(rx, 0.33, rz);
        bodyGroup.add(rivet);
      }

      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.155, 0.165, 0.18, 24), mats.housingRed);
      cap.position.y = 0.4;
      bodyGroup.add(cap);

      updateDynamic = (c) => {
        cap.position.y = Boolean(c.params.pressed) ? 0.33 : 0.4;
      };
      updateDynamic(comp, undefined);
      break;
    }

    case 'fuse': {
      // Spring-clip ceramic fuse holder + crystal-clear glass cartridge + zig-zag copper filament!
      addStraightLegs(0.16);
      const base = new THREE.Mesh(createBeveledBlock(1.06, 0.07, 0.34, 0.04, 0.01), mats.housingBlack);
      base.position.y = 0.12;
      bodyGroup.add(base);

      for (const sx of [-0.36, 0.36]) {
        const clip = new THREE.Mesh(new THREE.TorusGeometry(0.138, 0.022, 8, 18, Math.PI * 1.4), mats.brass);
        clip.rotation.y = Math.PI / 2;
        clip.rotation.z = -Math.PI * 0.2;
        clip.position.set(sx, 0.29, 0);
        const endCap = new THREE.Mesh(new THREE.CylinderGeometry(0.132, 0.132, 0.17, 22), mats.chrome);
        endCap.rotation.z = Math.PI / 2;
        endCap.position.set(sx, 0.29, 0);
        bodyGroup.add(clip, endCap);
      }

      const glass = new THREE.Mesh(new THREE.CylinderGeometry(0.124, 0.124, 0.56, 24), mats.clearGlass);
      glass.rotation.z = Math.PI / 2;
      glass.position.y = 0.29;
      bodyGroup.add(glass);

      const filMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, emissive: 0x000000, metalness: 0.85, roughness: 0.2 });
      const filament = createBentLeadMesh(
        [[-0.28, 0.29, 0], [-0.14, 0.32, 0.02], [0, 0.26, -0.02], [0.14, 0.32, 0.02], [0.28, 0.29, 0]],
        filMat,
        0.018
      );
      const scorchMat = new THREE.MeshBasicMaterial({ color: 0x18181b, transparent: true, opacity: 0.82 });
      const scorchBand = new THREE.Mesh(new THREE.CylinderGeometry(0.128, 0.128, 0.24, 20), scorchMat);
      scorchBand.rotation.z = Math.PI / 2;
      scorchBand.position.y = 0.29;
      scorchBand.visible = false;
      const fuseGlowMat = new THREE.SpriteMaterial({
        map: getOpticalGlowTexture(),
        color: 0xff6b00,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      });
      const fuseGlow = new THREE.Sprite(fuseGlowMat);
      fuseGlow.position.y = 0.31;
      fuseGlow.scale.set(0.75, 0.55, 1);
      bodyGroup.add(filament, scorchBand, fuseGlow);

      updateDynamic = (c, st) => {
        const blown = Boolean(c.params.blown) || Boolean(st?.fuseBlown);
        filament.visible = !blown;
        scorchBand.visible = blown;
        const ratio = Math.min(1.2, Math.abs(st?.current ?? 0) / Math.max(0.05, Number(c.params.ratingA ?? 1)));
        filMat.emissive.setRGB(ratio * 1.4, ratio * 0.42, 0);
        filMat.emissiveIntensity = ratio > 0.35 ? ratio * 2.4 : 0;
        fuseGlowMat.opacity = !blown && ratio > 0.55 ? Math.min(0.8, (ratio - 0.5) * 1.1) : 0;
      };
      break;
    }

    case 'relay': {
      // HERO COMPONENT: Photorealistic Clear-Case Automotive DIN 5-Pin SPDT Relay!
      addStraightLegs(0.18);

      // Molded matte-black DIN socket base + snap latches
      const base = new THREE.Mesh(createBeveledBlock(1.28, 0.15, 0.88, 0.05, 0.014), mats.housingBlack);
      base.position.y = 0.18;
      bodyGroup.add(base);

      // Crystal-clear polycarbonate snap housing + etched pinout top cap
      const shell = new THREE.Mesh(createBeveledBlock(1.22, 0.8, 0.82, 0.06, 0.016), mats.clearRelayShell);
      shell.position.y = 0.65;
      const topPinout = new THREE.Mesh(new THREE.PlaneGeometry(1.06, 0.72), mats.relayCapMat);
      topPinout.rotation.x = -Math.PI / 2;
      topPinout.position.y = 1.056;
      bodyGroup.add(shell, topPinout);

      // Internal L-shaped soft-iron magnetic yoke frame
      const yokeVert = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.56, 0.36), mats.brushedSteel);
      yokeVert.position.set(-0.02, 0.54, 0);
      const yokeBot = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.07, 0.36), mats.brushedSteel);
      yokeBot.position.set(-0.26, 0.29, 0);
      bodyGroup.add(yokeVert, yokeBot);

      // Striated Enamelled Copper Electromagnetic Coil Bobbin + Iron Pole Cap
      const coil = new THREE.Mesh(new THREE.CylinderGeometry(0.205, 0.205, 0.44, 28), mats.copperCoil);
      coil.position.set(-0.3, 0.54, 0);
      for (const fy of [0.33, 0.75]) {
        const bobbinFlange = new THREE.Mesh(new THREE.CylinderGeometry(0.225, 0.225, 0.035, 24), mats.housingBlack);
        bobbinFlange.position.set(-0.3, fy, 0);
        bodyGroup.add(bobbinFlange);
      }
      const poleCap = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.07, 20), mats.chrome);
      poleCap.position.set(-0.3, 0.8, 0);
      bodyGroup.add(coil, poleCap);

      // Return tension spring behind armature
      const retSpring = new THREE.Mesh(createHelicalSpringGeometry(0.032, 0.24, 6, 0.008), mats.chrome);
      retSpring.position.set(0.08, 0.44, -0.2);
      bodyGroup.add(retSpring);

      // Stationary Brass NC (87a, -Z) & NO (87, +Z) Contact Posts with Silver Contact Buttons
      for (const [cz, colMat] of [[-0.21, mats.brass], [0.21, mats.brass]] as const) {
        const post = new THREE.Mesh(createBeveledBlock(0.09, 0.42, 0.06, 0.015, 0.006), colMat);
        post.position.set(0.4, 0.48, cz);
        const button = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.044, 0.032, 16), mats.chrome);
        button.rotation.x = Math.PI / 2;
        button.position.set(0.4, 0.56, cz > 0 ? cz - 0.036 : cz + 0.036);
        bodyGroup.add(post, button);
      }

      // Hinged Metallic Armature + Copper Contact Blade snapping between 87a (NC) & 87 (NO)!
      const armPivot = new THREE.Group();
      armPivot.position.set(0.03, 0.56, 0);
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.39, 0.14, 0.036), mats.brass);
      blade.position.x = 0.19;
      const moveSilverBtn = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.048, 0.068, 16), mats.chrome);
      moveSilverBtn.rotation.x = Math.PI / 2;
      moveSilverBtn.position.set(0.36, 0, 0);
      // Horizontal clapper plate sitting over the coil pole piece
      const clapper = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.045, 0.22), mats.brushedSteel);
      clapper.position.set(-0.2, 0.28, 0);
      armPivot.add(blade, moveSilverBtn, clapper);
      bodyGroup.add(armPivot);

      // Glowing electromagnetic coil flux ring + high-visibility energized NO(87) / NC(87a) status beacons!
      const fluxMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0, toneMapped: false });
      const fluxRing1 = new THREE.Mesh(new THREE.TorusGeometry(0.245, 0.022, 10, 28), fluxMat);
      fluxRing1.rotation.x = Math.PI / 2;
      fluxRing1.position.set(-0.3, 0.44, 0);
      const fluxRing2 = fluxRing1.clone();
      fluxRing2.position.y = 0.64;

      const ledMat = new THREE.MeshBasicMaterial({ color: 0xf59e0b, toneMapped: false });
      const statusDot = new THREE.Mesh(new THREE.SphereGeometry(0.068, 14, 14), ledMat);
      statusDot.position.set(-0.44, 1.07, 0.25);
      const relayGlowMat = new THREE.SpriteMaterial({
        map: getOpticalGlowTexture(),
        color: 0x22c55e,
        transparent: true,
        opacity: 0.2,
        depthWrite: false,
      });
      const relayGlow = new THREE.Sprite(relayGlowMat);
      relayGlow.position.set(-0.44, 1.1, 0.25);
      relayGlow.scale.set(0.55, 0.55, 1);

      const contactGlowMat = new THREE.SpriteMaterial({
        map: getOpticalGlowTexture(),
        color: 0x22ff66,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      });
      const contactGlow = new THREE.Sprite(contactGlowMat);
      contactGlow.position.set(0.38, 0.56, 0.18);
      contactGlow.scale.set(0.48, 0.48, 1);
      bodyGroup.add(fluxRing1, fluxRing2, statusDot, relayGlow, contactGlow);

      updateDynamic = (_c, st) => {
        const en = Boolean(st?.relayEnergized);
        armPivot.rotation.y = en ? -0.4 : 0.4;
        clapper.position.y = en ? 0.23 : 0.3;
        ledMat.color.setHex(en ? 0x22ff66 : 0xf59e0b);
        relayGlowMat.color.setHex(en ? 0x22ff66 : 0xf59e0b);
        relayGlowMat.opacity = en ? 0.9 : 0.3;
        const pulse = en ? 0.55 + 0.3 * Math.sin(performance.now() * 0.01) : 0;
        fluxMat.opacity = pulse;
        contactGlowMat.opacity = en ? 0.78 : 0;
      };
      break;
    }

    case 'dc_motor': {
      // HERO COMPONENT: Automotive Brushed DC Motor with Ventilation Slots, Mounting Clamp & 5-Blade Fan!
      addStraightLegs(0.2);

      // Anodized aluminum mounting cradle + stainless U-strap clamp + hex bolts
      const cradle = new THREE.Mesh(createBeveledBlock(0.94, 0.12, 0.86, 0.05, 0.012), mats.housingBlack);
      cradle.position.set(0.06, 0.14, 0);
      const strap = new THREE.Mesh(new THREE.TorusGeometry(0.405, 0.036, 10, 28, Math.PI * 1.15), mats.brushedSteel);
      strap.rotation.y = Math.PI / 2;
      strap.rotation.x = -Math.PI * 0.075;
      strap.position.set(0.06, 0.56, 0);
      bodyGroup.add(cradle, strap);

      for (const bz of [-0.34, 0.34]) {
        const bolt = createHexBolt(0.034, 0.04, mats.chrome);
        bolt.position.set(0.06, 0.2, bz);
        bodyGroup.add(bolt);
      }

      // Brushed steel cylindrical motor housing + dark cooling ventilation slots + front bearing boss
      const motorCan = new THREE.Mesh(new THREE.CylinderGeometry(0.39, 0.39, 0.94, 32), mats.brushedSteel);
      motorCan.rotation.z = Math.PI / 2;
      motorCan.position.set(0.08, 0.56, 0);
      const frontBell = new THREE.Mesh(new THREE.CylinderGeometry(0.37, 0.39, 0.1, 28), mats.aluminumTab);
      frontBell.rotation.z = Math.PI / 2;
      frontBell.position.set(0.58, 0.56, 0);
      const bearingBoss = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 0.1, 20), mats.brass);
      bearingBoss.rotation.z = Math.PI / 2;
      bearingBoss.position.set(0.65, 0.56, 0);
      const rearEndbell = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.35, 0.18, 28), mats.housingBlack);
      rearEndbell.rotation.z = Math.PI / 2;
      rearEndbell.position.set(-0.44, 0.56, 0);
      bodyGroup.add(motorCan, frontBell, bearingBoss, rearEndbell);

      // Cooling vent slots around motor body
      for (let v = 0; v < 6; v++) {
        const a = (v / 6) * Math.PI * 2;
        const slot = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.045, 0.04), mats.icBlack);
        slot.position.set(0.28, 0.56 + Math.cos(a) * 0.375, Math.sin(a) * 0.375);
        slot.rotation.x = a;
        bodyGroup.add(slot);
      }

      // Copper terminal lugs on rear endbell
      const lugP = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.1, 0.04), mats.housingRed);
      lugP.position.set(-0.54, 0.42, -0.22);
      const lugN = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.1, 0.04), mats.brass);
      lugN.position.set(-0.54, 0.42, 0.22);
      bodyGroup.add(lugP, lugN);

      // Spinning 5-Blade Automotive Fan Rotor + High-Contrast Index Blade!
      const rotorGroup = new THREE.Group();
      rotorGroup.position.set(0.84, 0.56, 0);

      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.34, 18), mats.chrome);
      shaft.rotation.z = Math.PI / 2;
      shaft.position.x = -0.09;
      const spinner = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.15, 0.12, 22), mats.housingBlack);
      spinner.rotation.z = -Math.PI / 2;
      rotorGroup.add(shaft, spinner);

      for (let b = 0; b < 5; b++) {
        const ang = (b / 5) * Math.PI * 2;
        const bladePivot = new THREE.Group();
        bladePivot.rotation.x = ang;
        const blade = new THREE.Mesh(
          createBeveledBlock(0.036, 0.32, 0.125, 0.04, 0.008),
          b === 0 ? mats.housingRed : mats.housingBlue
        );
        blade.position.set(0.01, 0.25, 0);
        blade.rotation.y = 0.38; // Aerodynamic blade pitch!
        bladePivot.add(blade);
        rotorGroup.add(bladePivot);
      }
      // Spinning high-speed motion-blur fan disc + animated directional airflow rings + FWD/REV LED!
      const blurDiscMat = new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const blurDisc = new THREE.Mesh(new THREE.RingGeometry(0.13, 0.43, 28), blurDiscMat);
      blurDisc.rotation.y = Math.PI / 2;
      blurDisc.position.x = 0.02;
      rotorGroup.add(blurDisc);
      bodyGroup.add(rotorGroup);

      const windMats: THREE.MeshBasicMaterial[] = [];
      const windRings: THREE.Mesh[] = [];
      for (let wi = 0; wi < 3; wi++) {
        const wm = new THREE.MeshBasicMaterial({
          color: 0x38bdf8,
          transparent: true,
          opacity: 0,
          side: THREE.DoubleSide,
          depthWrite: false,
        });
        const wr = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.016, 8, 24), wm);
        wr.rotation.y = Math.PI / 2;
        wr.position.set(0.95 + wi * 0.25, 0.56, 0);
        bodyGroup.add(wr);
        windMats.push(wm);
        windRings.push(wr);
      }

      const dirLedMat = new THREE.MeshBasicMaterial({ color: 0x334155, toneMapped: false });
      const dirLed = new THREE.Mesh(new THREE.SphereGeometry(0.06, 12, 12), dirLedMat);
      dirLed.position.set(0.08, 0.98, 0);
      const dirGlowMat = new THREE.SpriteMaterial({
        map: getOpticalGlowTexture(),
        color: 0x22ff66,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      });
      const dirGlow = new THREE.Sprite(dirGlowMat);
      dirGlow.position.set(0.08, 1.0, 0);
      dirGlow.scale.set(0.55, 0.55, 1);
      bodyGroup.add(dirLed, dirGlow);

      updateDynamic = (_c, st) => {
        const rpm = st?.motorRpm ?? 0;
        const absRpm = Math.abs(rpm);
        rotorGroup.rotation.x = (st?.motorAngle ?? 0) * 0.35;
        const speedNorm = Math.min(1, absRpm / 1600);
        blurDiscMat.opacity = speedNorm > 0.15 ? speedNorm * 0.34 : 0;
        blurDiscMat.color.setHex(rpm >= 0 ? 0x38bdf8 : 0xf59e0b);

        if (absRpm > 60) {
          const isFwd = rpm > 0;
          const colHex = isFwd ? 0x22ff88 : 0xf59e0b;
          dirLedMat.color.setHex(colHex);
          dirGlowMat.color.setHex(colHex);
          dirGlowMat.opacity = 0.45 + speedNorm * 0.5;
          const tNow = performance.now() * (0.0018 + speedNorm * 0.0032);
          for (let wi = 0; wi < 3; wi++) {
            const p = (tNow + wi / 3) % 1;
            const travel = isFwd ? p : 1 - p;
            windRings[wi].position.x = 0.88 + travel * 0.85;
            windRings[wi].scale.setScalar(0.85 + travel * 0.45);
            windMats[wi].color.setHex(isFwd ? 0x38bdf8 : 0xfb923c);
            windMats[wi].opacity = Math.sin(p * Math.PI) * 0.65 * speedNorm;
          }
        } else {
          dirLedMat.color.setHex(0x334155);
          dirGlowMat.opacity = 0;
          for (let wi = 0; wi < 3; wi++) windMats[wi].opacity = 0;
        }
      };
      break;
    }

    case 'diode':
    case 'zener': {
      bodyGroup.add(
        createBentLeadMesh([[-0.5, 0.04, 0], [-0.5, 0.22, 0], [-0.4, 0.26, 0], [-0.24, 0.26, 0]], mats.tinnedLead),
        createBentLeadMesh([[0.5, 0.04, 0], [0.5, 0.22, 0], [0.4, 0.26, 0], [0.24, 0.26, 0]], mats.tinnedLead)
      );

      const isZener = comp.type === 'zener';
      const body = new THREE.Mesh(
        new THREE.CylinderGeometry(0.112, 0.112, 0.5, 24),
        isZener ? mats.zenerGlass : mats.icBlack
      );
      body.rotation.z = Math.PI / 2;
      body.position.y = 0.26;
      bodyGroup.add(body);

      // Visible internal copper-silicon die inside amber glass Zener package!
      if (isZener) {
        const die = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.068, 0.18, 16), mats.copperSolid);
        die.rotation.z = Math.PI / 2;
        die.position.y = 0.26;
        bodyGroup.add(die);
      }

      // Crisp cathode polarity ring (+X side = pin 'k')
      const band = new THREE.Mesh(
        new THREE.CylinderGeometry(0.116, 0.116, 0.075, 24),
        isZener ? mats.icBlack : mats.chrome
      );
      band.rotation.z = Math.PI / 2;
      band.position.set(0.15, 0.26, 0);
      const diodeGlowMat = new THREE.SpriteMaterial({
        map: getOpticalGlowTexture(),
        color: 0x38bdf8,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        toneMapped: false,
      });
      const diodeGlow = new THREE.Sprite(diodeGlowMat);
      diodeGlow.position.y = 0.3;
      diodeGlow.scale.set(0.85, 0.65, 1);
      bodyGroup.add(band, diodeGlow);

      updateDynamic = (_c, st) => {
        const iA = st?.current ?? 0;
        if (iA > 0.0008) {
          diodeGlowMat.color.setHex(0x22d3ee);
          diodeGlowMat.opacity = Math.min(0.72, 0.25 + Math.abs(iA) * 18);
        } else if (isZener && iA < -0.0008) {
          diodeGlowMat.color.setHex(0xf59e0b);
          diodeGlowMat.opacity = Math.min(0.82, 0.35 + Math.abs(iA) * 20);
        } else {
          diodeGlowMat.opacity = 0;
        }
      };
      break;
    }

    case 'led': {
      // HERO COMPONENT: Photorealistic 5mm Epoxy LED with Internal Metallic Cup, Anode Post & Die!
      bodyGroup.add(
        createBentLeadMesh([[-0.25, 0.04, 0], [-0.25, 0.18, 0], [-0.09, 0.26, 0]], mats.tinnedLead),
        createBentLeadMesh([[0.25, 0.04, 0], [0.25, 0.18, 0], [0.09, 0.26, 0]], mats.tinnedLead)
      );

      // Internal cathode reflector cup (anvil) + thin anode lead post visible inside lens!
      const cathodeCup = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.14, 0.04), mats.chrome);
      cathodeCup.position.set(0.06, 0.42, 0);
      const anodePost = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.14, 0.036), mats.chrome);
      anodePost.position.set(-0.07, 0.42, 0);
      bodyGroup.add(cathodeCup, anodePost);

      const colorKey = String(comp.params.color ?? 'red');
      const col = LED_COLORS[colorKey] ?? LED_COLORS.red;

      // Blazing inner semiconductor die core (toneMapped: false preserves pure luminous color!)
      const dieMat = new THREE.MeshBasicMaterial({ color: col.offBase, toneMapped: false });
      const ledDie = new THREE.Mesh(new THREE.SphereGeometry(0.062, 16, 14), dieMat);
      ledDie.position.set(0.0, 0.48, 0);
      bodyGroup.add(ledDie);

      // High-contrast translucent epoxy dome with flat cathode bevel marker
      const lensMat = new THREE.MeshPhysicalMaterial({
        color: col.offBase,
        emissive: col.emissive,
        emissiveIntensity: 0,
        roughness: 0.12,
        metalness: 0.02,
        clearcoat: 1.0,
        clearcoatRoughness: 0.08,
        transparent: true,
        opacity: 0.78,
      });

      const flange = new THREE.Mesh(new THREE.CylinderGeometry(0.225, 0.225, 0.065, 28), lensMat);
      flange.position.y = 0.28;
      // Authentic cathode flat-bevel polarization marker on LED rim
      const cathodeFlat = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.068, 0.18), mats.icBlack);
      cathodeFlat.position.set(0.215, 0.28, 0);
      const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.195, 0.195, 0.26, 28), lensMat);
      barrel.position.y = 0.44;
      const dome = new THREE.Mesh(new THREE.SphereGeometry(0.195, 28, 18, 0, Math.PI * 2, 0, Math.PI / 2), lensMat);
      dome.position.y = 0.57;
      bodyGroup.add(flange, cathodeFlat, barrel, dome);

      // Layer 1: Normal-blended saturated color aura (pops dramatically EVEN over bright white breadboard!)
      const colorAuraMat = new THREE.SpriteMaterial({
        map: getOpticalGlowTexture(),
        color: col.emissive,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        toneMapped: false,
      });
      const colorAura = new THREE.Sprite(colorAuraMat);
      colorAura.position.y = 0.56;
      colorAura.scale.set(1.6, 1.6, 1);

      // Layer 2: Additive hot-white inner optical flare starburst
      const coreFlareMat = new THREE.SpriteMaterial({
        map: getOpticalGlowTexture(),
        color: col.core,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        toneMapped: false,
      });
      const coreFlare = new THREE.Sprite(coreFlareMat);
      coreFlare.position.y = 0.56;
      coreFlare.scale.set(0.95, 0.95, 1);

      // Layer 3: Colored light-spill pool cast directly onto breadboard / ESD mat underneath LED!
      const spillMat = new THREE.MeshBasicMaterial({
        map: getOpticalGlowTexture(),
        color: col.emissive,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        toneMapped: false,
      });
      const spillPool = new THREE.Mesh(new THREE.PlaneGeometry(1.35, 1.35), spillMat);
      spillPool.rotation.x = -Math.PI / 2;
      spillPool.position.y = 0.03;

      // Real 3D PointLight bathing adjacent components & white breadboard in vivid colored light!
      const ledLight = new THREE.PointLight(col.emissive, 0, 4.5, 1.5);
      ledLight.position.y = 0.68;
      bodyGroup.add(colorAura, coreFlare, spillPool, ledLight);

      updateDynamic = (c, st) => {
        const ck = String(c.params.color ?? 'red');
        const lc = LED_COLORS[ck] ?? LED_COLORS.red;
        const bright = st?.ledBrightness ?? 0;
        const isOn = bright > 0.04;
        const over = Boolean(st?.ledOvercurrent);

        lensMat.color.setHex(isOn ? (over ? 0xffaa88 : lc.onBase) : lc.offBase);
        lensMat.emissive.setHex(over ? 0xff4411 : lc.emissive);
        lensMat.emissiveIntensity = isOn ? 0.55 + Math.min(1.65, bright * 1.45) : 0;

        dieMat.color.setHex(isOn ? (over ? 0xffffff : lc.core) : lc.offBase);
        ledDie.scale.setScalar(isOn ? 1.08 + Math.min(0.45, bright * 0.38) : 0.78);

        colorAuraMat.color.setHex(over ? 0xff3b11 : lc.emissive);
        colorAuraMat.opacity = isOn ? Math.min(0.36, 0.12 + bright * 0.24) : 0;
        const sOuter = 0.68 + Math.min(0.42, bright * 0.35);
        colorAura.scale.set(sOuter, sOuter, 1);

        coreFlareMat.color.setHex(over ? 0xffffff : lc.core);
        coreFlareMat.opacity = isOn ? Math.min(0.48, 0.16 + bright * 0.32) : 0;
        const sInner = 0.38 + Math.min(0.28, bright * 0.24);
        coreFlare.scale.set(sInner, sInner, 1);

        spillMat.color.setHex(over ? 0xff3300 : lc.emissive);
        spillMat.opacity = isOn ? Math.min(0.28, 0.08 + bright * 0.20) : 0;

        ledLight.color.setHex(over ? 0xff5522 : lc.emissive);
        ledLight.intensity = isOn ? Math.min(2.6, 0.6 + bright * 1.8) : 0;
      };
      break;
    }

    case 'bulb': {
      // Automotive 12V Halogen / Incandescent Glass Bulb with Glowing Tungsten Filament & Warm PointLight!
      addStraightLegs(0.16);
      const socketBase = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.27, 0.24, 24), mats.brass);
      socketBase.position.y = 0.22;
      const ceramicRim = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.23, 0.08, 22), mats.housingBlack);
      ceramicRim.position.y = 0.36;
      bodyGroup.add(socketBase, ceramicRim);

      // Internal tungsten support posts + glowing coiled filament
      for (const sx of [-0.075, 0.075]) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.32, 8), mats.tinnedLead);
        post.position.set(sx, 0.54, 0);
        bodyGroup.add(post);
      }
      const filMat = new THREE.MeshStandardMaterial({
        color: 0x94a3b8,
        emissive: 0xffb338,
        emissiveIntensity: 0,
        roughness: 0.3,
      });
      const filament = new THREE.Mesh(createHelicalSpringGeometry(0.024, 0.16, 7, 0.008), filMat);
      filament.rotation.z = Math.PI / 2;
      filament.position.y = 0.68;
      bodyGroup.add(filament);

      const bulbGlassMat = new THREE.MeshPhysicalMaterial({
        color: 0xdbeafe,
        emissive: 0xffb830,
        emissiveIntensity: 0,
        roughness: 0.1,
        metalness: 0.02,
        clearcoat: 1.0,
        transparent: true,
        opacity: 0.42,
      });
      const glassDome = new THREE.Mesh(new THREE.SphereGeometry(0.28, 28, 22), bulbGlassMat);
      glassDome.position.y = 0.64;

      const warmAuraMat = new THREE.SpriteMaterial({
        map: getOpticalGlowTexture(),
        color: 0xffae1a,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        toneMapped: false,
      });
      const warmAura = new THREE.Sprite(warmAuraMat);
      warmAura.position.y = 0.66;
      warmAura.scale.set(1.6, 1.6, 1);

      const warmFlareMat = new THREE.SpriteMaterial({
        map: getOpticalGlowTexture(),
        color: 0xfff3c4,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        toneMapped: false,
      });
      const warmFlare = new THREE.Sprite(warmFlareMat);
      warmFlare.position.y = 0.66;
      warmFlare.scale.set(1.1, 1.1, 1);

      const bulbPoolMat = new THREE.MeshBasicMaterial({
        map: getOpticalGlowTexture(),
        color: 0xffc038,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        toneMapped: false,
      });
      const bulbPool = new THREE.Mesh(new THREE.PlaneGeometry(2.1, 2.1), bulbPoolMat);
      bulbPool.rotation.x = -Math.PI / 2;
      bulbPool.position.y = 0.03;

      const bulbLight = new THREE.PointLight(0xffcb55, 0, 5.6, 1.5);
      bulbLight.position.y = 0.78;
      bodyGroup.add(glassDome, warmAura, warmFlare, bulbPool, bulbLight);

      updateDynamic = (_c, st) => {
        const glow = st?.bulbGlow ?? 0;
        const isLit = glow > 0.03;
        // Shift from warm dim orange at low voltage (e.g. 4.2V voltage-drop fault!) to blazing golden-white at 12V!
        const warmTint = glow < 0.4 ? 0xff6a00 : 0xffc845;
        filMat.emissive.setHex(warmTint);
        filMat.emissiveIntensity = glow * 8.0;
        bulbGlassMat.emissive.setHex(warmTint);
        bulbGlassMat.emissiveIntensity = isLit ? glow * 3.4 : 0;
        bulbGlassMat.opacity = 0.4 + Math.min(0.48, glow * 0.46);

        warmAuraMat.color.setHex(warmTint);
        warmAuraMat.opacity = isLit ? Math.min(0.84, glow * 0.78) : 0;
        const sA = 1.15 + Math.min(1.65, glow * 1.4);
        warmAura.scale.set(sA, sA, 1);

        warmFlareMat.opacity = isLit ? Math.min(0.95, glow * 0.88) : 0;
        const sF = 0.85 + Math.min(1.1, glow * 0.9);
        warmFlare.scale.set(sF, sF, 1);

        bulbPoolMat.color.setHex(warmTint);
        bulbPoolMat.opacity = isLit ? Math.min(0.68, glow * 0.6) : 0;
        bulbLight.color.setHex(warmTint);
        bulbLight.intensity = isLit ? Math.min(9.0, glow * 7.2) : 0;
      };
      break;
    }

    case 'buzzer': {
      // Automotive Piezo Alarm Buzzer with Acoustic Aperture & Expanding Animated Soundwave Ring!
      addStraightLegs(0.18);
      const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.34, 0.36, 28), mats.housingBlack);
      drum.position.y = 0.34;
      const bevelRim = new THREE.Mesh(new THREE.TorusGeometry(0.305, 0.022, 10, 28), mats.ferriteDark);
      bevelRim.rotation.x = Math.PI / 2;
      bevelRim.position.y = 0.52;
      const soundHole = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.04, 18), mats.brass);
      soundHole.position.y = 0.51;
      const plusDot = new THREE.Mesh(new THREE.SphereGeometry(0.035, 10, 10), mats.housingRed);
      plusDot.position.set(-0.2, 0.525, 0);
      bodyGroup.add(drum, bevelRim, soundHole, plusDot);

      // 3 staggered expanding golden-amber acoustic shockwave rings + glowing piezo aperture!
      const waveMats: THREE.MeshBasicMaterial[] = [];
      const waveRings: THREE.Mesh[] = [];
      for (let wi = 0; wi < 3; wi++) {
        const wm = new THREE.MeshBasicMaterial({
          color: 0xfbbf24,
          transparent: true,
          opacity: 0,
          side: THREE.DoubleSide,
          toneMapped: false,
        });
        const wr = new THREE.Mesh(new THREE.RingGeometry(0.22, 0.3, 28), wm);
        wr.rotation.x = -Math.PI / 2;
        wr.position.y = 0.56;
        bodyGroup.add(wr);
        waveMats.push(wm);
        waveRings.push(wr);
      }
      const buzGlowMat = new THREE.SpriteMaterial({
        map: getOpticalGlowTexture(),
        color: 0xf59e0b,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        toneMapped: false,
      });
      const buzGlow = new THREE.Sprite(buzGlowMat);
      buzGlow.position.y = 0.58;
      buzGlow.scale.set(0.85, 0.85, 1);
      bodyGroup.add(buzGlow);

      updateDynamic = (_c, st) => {
        const vol = st?.buzzerVolume ?? 0;
        if (vol > 0.05) {
          const baseT = performance.now() * 0.0038;
          drum.position.y = 0.34 + Math.sin(performance.now() * 0.08) * 0.012 * vol;
          buzGlowMat.opacity = (0.55 + 0.35 * Math.sin(performance.now() * 0.03)) * vol;
          for (let wi = 0; wi < 3; wi++) {
            const pulse = (baseT + wi / 3) % 1;
            waveRings[wi].scale.setScalar(0.65 + pulse * 2.1);
            waveRings[wi].position.y = 0.56 + pulse * 0.55;
            waveMats[wi].opacity = (1 - pulse) * 0.92 * vol;
          }
        } else {
          drum.position.y = 0.34;
          buzGlowMat.opacity = 0;
          for (let wi = 0; wi < 3; wi++) waveMats[wi].opacity = 0;
        }
      };
      break;
    }

    case 'photodiode': {
      addStraightLegs(0.26);
      const body = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.21, 0.32, 24), mats.icBlack);
      body.position.y = 0.42;
      const lens = new THREE.Mesh(
        new THREE.SphereGeometry(0.165, 22, 14, 0, Math.PI * 2, 0, Math.PI / 2),
        new THREE.MeshPhysicalMaterial({ color: 0x1e1b4b, roughness: 0.08, clearcoat: 1.0 })
      );
      lens.position.y = 0.57;
      bodyGroup.add(body, lens);
      break;
    }

    case 'npn':
    case 'pnp': {
      // Authentic D-shaped TO-92 Transistor with bent splayed leads & etched front face!
      bodyGroup.add(
        createBentLeadMesh([[-0.25, 0.04, 0], [-0.25, 0.16, 0], [-0.12, 0.28, 0]], mats.tinnedLead),
        createBentLeadMesh([[0, 0.04, 0], [0, 0.28, 0]], mats.tinnedLead),
        createBentLeadMesh([[0.25, 0.04, 0], [0.25, 0.16, 0], [0.12, 0.28, 0]], mats.tinnedLead)
      );

      const dShape = new THREE.Shape();
      dShape.absarc(0, 0, 0.21, 0, Math.PI, false);
      dShape.lineTo(-0.21, -0.07);
      dShape.lineTo(0.21, -0.07);
      dShape.closePath();
      const to92Geom = new THREE.ExtrudeGeometry(dShape, {
        depth: 0.42,
        bevelEnabled: true,
        bevelThickness: 0.02,
        bevelSize: 0.015,
        bevelSegments: 2,
      });
      to92Geom.rotateX(-Math.PI / 2);
      const pkg = new THREE.Mesh(to92Geom, mats.icBlack);
      pkg.position.set(0, 0.27, 0.0);
      bodyGroup.add(pkg);

      const isNpn = comp.type === 'npn';
      const face = new THREE.Mesh(
        new THREE.PlaneGeometry(0.36, 0.32),
        mats.getIcTopMat(isNpn ? 'S8050' : 'S8550', isNpn ? 'NPN E·B·C' : 'PNP E·B·C', isNpn ? '#38bdf8' : '#f59e0b')
      );
      face.position.set(0, 0.48, 0.088);
      const qLedMat = new THREE.MeshBasicMaterial({ color: 0x334155, toneMapped: false });
      const qLed = new THREE.Mesh(new THREE.SphereGeometry(0.048, 12, 12), qLedMat);
      qLed.position.set(0, 0.72, 0.03);
      const qGlowMat = new THREE.SpriteMaterial({
        map: getOpticalGlowTexture(),
        color: isNpn ? 0x22ff66 : 0xf59e0b,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        toneMapped: false,
      });
      const qGlow = new THREE.Sprite(qGlowMat);
      qGlow.position.set(0, 0.74, 0.03);
      qGlow.scale.set(0.65, 0.65, 1);
      bodyGroup.add(face, qLed, qGlow);

      updateDynamic = (_c, st) => {
        const icMa = Math.abs(st?.current ?? 0) * 1000;
        const on = icMa > 0.8;
        const colHex = isNpn ? 0x22ff66 : 0xfbbf24;
        qLedMat.color.setHex(on ? colHex : 0x334155);
        qGlowMat.color.setHex(colHex);
        qGlowMat.opacity = on ? Math.min(0.88, 0.4 + icMa / 30) : 0;
      };
      break;
    }

    case 'nmos':
    case 'pmos':
    case 'regulator': {
      // Authentic TO-220 Power Semiconductor with stepped lead frames, etched face & brushed heatsink tab!
      for (const px of [-0.25, 0, 0.25]) {
        const lowerPin = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.24, 0.028), mats.tinnedLead);
        lowerPin.position.set(px, 0.16, 0);
        const upperShoulder = new THREE.Mesh(new THREE.BoxGeometry(0.082, 0.12, 0.032), mats.tinnedLead);
        upperShoulder.position.set(px, 0.28, 0);
        bodyGroup.add(lowerPin, upperShoulder);
      }

      const epoxy = new THREE.Mesh(createBeveledBlock(0.68, 0.5, 0.24, 0.03, 0.016), mats.icBlack);
      epoxy.position.set(0, 0.56, 0);
      bodyGroup.add(epoxy);

      // Brushed aluminum mounting tab with countersunk screw hole
      const tabShape = new THREE.Shape();
      tabShape.moveTo(-0.33, 0);
      tabShape.lineTo(0.33, 0);
      tabShape.lineTo(0.33, 0.34);
      tabShape.lineTo(0.24, 0.42);
      tabShape.lineTo(-0.24, 0.42);
      tabShape.lineTo(-0.33, 0.34);
      tabShape.closePath();
      const holePath = new THREE.Path();
      holePath.absarc(0, 0.22, 0.105, 0, Math.PI * 2, true);
      tabShape.holes.push(holePath);
      const tabGeom = new THREE.ExtrudeGeometry(tabShape, {
        depth: 0.065,
        bevelEnabled: true,
        bevelSize: 0.008,
        bevelThickness: 0.008,
        bevelSegments: 1,
      });
      const tab = new THREE.Mesh(tabGeom, mats.brushedSteel);
      tab.position.set(0, 0.76, -0.115);
      bodyGroup.add(tab);

      const code = comp.type === 'nmos' ? 'IRFZ44N' : comp.type === 'pmos' ? 'IRF9540' : 'LM7805';
      const sub = comp.type === 'regulator' ? 'REG I·G·O' : 'MOS G·D·S';
      const acc = comp.type === 'nmos' ? '#38bdf8' : comp.type === 'pmos' ? '#a855f7' : '#22c55e';
      const face = new THREE.Mesh(new THREE.PlaneGeometry(0.58, 0.4), mats.getIcTopMat(code, sub, acc));
      face.position.set(0, 0.56, 0.123);
      const mLedMat = new THREE.MeshBasicMaterial({ color: 0x334155, toneMapped: false });
      const mLed = new THREE.Mesh(new THREE.SphereGeometry(0.052, 12, 12), mLedMat);
      mLed.position.set(0.24, 0.84, 0.06);
      const mGlowMat = new THREE.SpriteMaterial({
        map: getOpticalGlowTexture(),
        color: 0x38bdf8,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        toneMapped: false,
      });
      const mGlow = new THREE.Sprite(mGlowMat);
      mGlow.position.set(0.24, 0.86, 0.06);
      mGlow.scale.set(0.7, 0.7, 1);
      bodyGroup.add(face, mLed, mGlow);

      updateDynamic = (_c, st) => {
        const idMa = Math.abs(st?.current ?? 0) * 1000;
        const on = idMa > 1.0;
        const colHex = comp.type === 'regulator' ? 0x22ff66 : comp.type === 'nmos' ? 0x38bdf8 : 0xc084fc;
        mLedMat.color.setHex(on ? colHex : 0x334155);
        mGlowMat.color.setHex(colHex);
        mGlowMat.opacity = on ? Math.min(0.9, 0.42 + idMa / 150) : 0;
      };
      break;
    }

    case 'bridge_rectifier': {
      addStraightLegs(0.22);
      const pkg = new THREE.Mesh(createBeveledBlock(0.76, 0.32, 0.72, 0.06, 0.018), mats.icBlack);
      pkg.position.y = 0.34;
      const top = new THREE.Mesh(
        new THREE.PlaneGeometry(0.64, 0.58),
        mats.getIcTopMat('KBP210', '~ ~  + -', '#f59e0b')
      );
      top.rotation.x = -Math.PI / 2;
      top.position.y = 0.503;
      bodyGroup.add(pkg, top);
      break;
    }

    case 'lm358':
    case 'ne555':
    case 'comparator':
    case 'logic_gate':
    case 'can_transceiver': {
      // Photorealistic 8-Pin DIP Integrated Circuit with laser-etched marking & bent gull-wing silver leads!
      const dipBody = new THREE.Mesh(createBeveledBlock(1.04, 0.24, 0.64, 0.025, 0.015), mats.icBlack);
      dipBody.position.y = 0.29;
      bodyGroup.add(dipBody);

      // Pin-1 recessed crescent notch on -X face
      const notch = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.04, 18), mats.ferriteDark);
      notch.position.set(-0.5, 0.4, 0);
      bodyGroup.add(notch);

      // 8 authentic stepped DIP legs emerging from package flanks down to exact breadboard pitch!
      for (const sx of [-0.375, -0.125, 0.125, 0.375]) {
        for (const side of [-1, 1]) {
          const shoulder = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.045, 0.1), mats.tinnedLead);
          shoulder.position.set(sx, 0.25, side * 0.34);
          const legDown = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.23, 0.026), mats.tinnedLead);
          legDown.position.set(sx, 0.14, side * 0.375);
          bodyGroup.add(shoulder, legDown);
        }
      }

      const icMeta: Record<string, [string, string, string]> = {
        lm358: ['LM358N', 'DUAL OP-AMP', '#38bdf8'],
        ne555: ['NE555P', 'TIMER IC', '#f59e0b'],
        comparator: ['LM393N', 'COMPARATOR', '#22c55e'],
        logic_gate: ['CD4081', 'CMOS LOGIC', '#94a3b8'],
        can_transceiver: ['TJA1050', 'HS-CAN BUS', '#a855f7'],
      };
      const [code, sub, acc] = icMeta[comp.type];
      const topLabel = new THREE.Mesh(new THREE.PlaneGeometry(0.88, 0.52), mats.getIcTopMat(code, sub, acc));
      topLabel.rotation.x = -Math.PI / 2;
      topLabel.position.y = 0.414;
      const icLedMat = new THREE.MeshBasicMaterial({ color: 0x334155, toneMapped: false });
      const icLed = new THREE.Mesh(new THREE.SphereGeometry(0.052, 12, 12), icLedMat);
      icLed.position.set(0.4, 0.44, -0.2);
      const icGlowMat = new THREE.SpriteMaterial({
        map: getOpticalGlowTexture(),
        color: 0x38bdf8,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        toneMapped: false,
      });
      const icGlow = new THREE.Sprite(icGlowMat);
      icGlow.position.set(0.4, 0.48, -0.2);
      icGlow.scale.set(0.68, 0.68, 1);
      bodyGroup.add(topLabel, icLed, icGlow);

      updateDynamic = (_c, st) => {
        const vOut = st?.pinVoltages.out ?? st?.pinVoltages.canh ?? 0;
        const hi = comp.type === 'ne555' ? Boolean(st?.ne555OutHigh) : vOut > 2.2;
        const colHex = comp.type === 'ne555' ? 0xfbbf24 : comp.type === 'comparator' ? 0xff4444 : 0x22ff66;
        icLedMat.color.setHex(hi ? colHex : 0x334155);
        icGlowMat.color.setHex(colHex);
        icGlowMat.opacity = hi ? 0.88 : 0;
      };
      break;
    }

    case 'mcu': {
      // Detailed Blue Automotive Controller Breakout PCB (QFP-44 MCU + Crystal + USB-C + SMD LEDs)
      addStraightLegs(0.18);
      const pcb = new THREE.Mesh(createBeveledBlock(1.18, 0.075, 1.0, 0.04, 0.012), mats.pcbBlue);
      pcb.position.y = 0.2;
      bodyGroup.add(pcb);

      // 45°-rotated QFP MCU with metallic leads along all 4 sides
      const mcuG = new THREE.Group();
      mcuG.position.set(0, 0.27, -0.08);
      mcuG.rotation.y = Math.PI / 4;
      const qfp = new THREE.Mesh(createBeveledBlock(0.36, 0.07, 0.36, 0.015, 0.008), mats.icBlack);
      mcuG.add(qfp);
      const leadG = new THREE.BoxGeometry(0.045, 0.012, 0.014);
      for (let k = -4; k <= 4; k++) {
        const l1 = new THREE.Mesh(leadG, mats.chrome);
        l1.position.set(-0.195, -0.02, k * 0.032);
        const l2 = l1.clone();
        l2.position.x = 0.195;
        mcuG.add(l1, l2);
      }
      bodyGroup.add(mcuG);

      // Metallic Quartz Crystal + Stainless USB-C Receptacle + Reset Button
      const xtal = new THREE.Mesh(createBeveledBlock(0.16, 0.055, 0.09, 0.02, 0.006), mats.chrome);
      xtal.position.set(-0.36, 0.26, -0.14);
      const usbC = new THREE.Mesh(createBeveledBlock(0.34, 0.14, 0.22, 0.03, 0.008), mats.brushedSteel);
      usbC.position.set(0, 0.3, -0.45);
      const rstBtn = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.06, 14), mats.housingRed);
      rstBtn.position.set(0.38, 0.26, -0.22);
      bodyGroup.add(xtal, usbC, rstBtn);

      const pwrLed = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.045, 0.055), new THREE.MeshBasicMaterial({ color: 0x22ff66, toneMapped: false }));
      pwrLed.position.set(-0.38, 0.258, 0.12);
      const pwmLedMat = new THREE.MeshBasicMaterial({ color: 0xc084fc, toneMapped: false });
      const pwmLed = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.052, 0.065), pwmLedMat);
      pwmLed.position.set(0.38, 0.26, 0.12);
      const pwmGlowMat = new THREE.SpriteMaterial({
        map: getOpticalGlowTexture(),
        color: 0xc084fc,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        toneMapped: false,
      });
      const pwmGlow = new THREE.Sprite(pwmGlowMat);
      pwmGlow.position.set(0.38, 0.3, 0.12);
      pwmGlow.scale.set(0.65, 0.65, 1);
      bodyGroup.add(pwrLed, pwmLed, pwmGlow);

      updateDynamic = (_c, st) => {
        const hi = (st?.pinVoltages.pwm ?? 0) > 2.5;
        pwmLedMat.color.setHex(hi ? 0xe879f9 : 0x3b0764);
        pwmGlowMat.opacity = hi ? 0.9 : 0.08;
      };
      break;
    }

    case 'battery': {
      // Sculpted 12V Automotive AGM Battery with Ribbed Case, Crimson Cover, Carry Handle & SAE Posts!
      addStraightLegs(0.18);
      const casing = new THREE.Mesh(createBeveledBlock(1.3, 0.72, 0.82, 0.06, 0.02), mats.housingBlack);
      casing.position.set(0, 0.42, -0.05);
      bodyGroup.add(casing);

      // Front industrial AGM specification badge
      const badge = new THREE.Mesh(new THREE.PlaneGeometry(1.12, 0.56), mats.batteryLabelMat);
      badge.position.set(0, 0.42, 0.365);
      bodyGroup.add(badge);

      const topLid = new THREE.Mesh(createBeveledBlock(1.34, 0.12, 0.86, 0.05, 0.016), mats.housingRed);
      topLid.position.set(0, 0.8, -0.05);
      bodyGroup.add(topLid);

      // 6 cell vent caps + molded carry handle bar
      for (let i = 0; i < 6; i++) {
        const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.065, 0.045, 16), mats.housingBlack);
        cap.position.set(-0.44 + i * 0.176, 0.87, -0.18);
        bodyGroup.add(cap);
      }

      // SAE Tapered Lead-Antimony Battery Posts + Red/Black Collar Rings
      const posCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.12, 0.06, 18), mats.housingRed);
      posCollar.position.set(-0.375, 0.88, 0.18);
      const posPost = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.082, 0.18, 18), mats.brushedSteel);
      posPost.position.set(-0.375, 0.96, 0.18);

      const negCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.12, 0.06, 18), mats.icBlack);
      negCollar.position.set(0.375, 0.88, 0.18);
      const negPost = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.082, 0.18, 18), mats.brushedSteel);
      negPost.position.set(0.375, 0.96, 0.18);
      bodyGroup.add(posCollar, posPost, negCollar, negPost);
      break;
    }

    case 'dc_source':
    case 'ac_source':
    case 'bench_psu':
    case 'sig_gen': {
      // Precision Mini Lab Supply Terminal Block with Slanted OLED Faceplate & 4mm Knurled Banana Posts!
      addStraightLegs(0.16);
      const specMap: Record<string, [string, string, string]> = {
        dc_source: ['DC 12.0V', 'FIXED SOURCE', '#f87171'],
        bench_psu: ['PSU CV/CC', 'BENCH SUPPLY', '#38bdf8'],
        ac_source: ['AC SINE ~', 'AC GENERATOR', '#fbbf24'],
        sig_gen: ['FUNC GEN', 'WAVE / PWM', '#c084fc'],
      };
      const [title, sub, acc] = specMap[comp.type];

      const chassis = new THREE.Mesh(createBeveledBlock(1.04, 0.56, 0.72, 0.06, 0.018), mats.housingBlack);
      chassis.position.set(0, 0.34, -0.06);
      const trim = new THREE.Mesh(createBeveledBlock(1.06, 0.05, 0.74, 0.05, 0.01), mats.brushedSteel);
      trim.position.set(0, 0.61, -0.06);
      const face = new THREE.Mesh(new THREE.PlaneGeometry(0.92, 0.48), mats.getSourceFaceMat(title, sub, acc));
      face.position.set(0, 0.35, 0.305);
      bodyGroup.add(chassis, trim, face);

      // Pair of realistic knurled 4mm Banana Binding Posts on top front
      for (const [bx, colMat] of [[-0.25, mats.housingRed], [0.25, mats.icBlack]] as const) {
        const baseRing = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.1, 0.08, 18), mats.chrome);
        baseRing.position.set(bx, 0.65, 0.12);
        const knob = new THREE.Mesh(new THREE.CylinderGeometry(0.082, 0.082, 0.15, 16), colMat);
        knob.position.set(bx, 0.74, 0.12);
        const socket = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.16, 12), mats.brass);
        socket.position.set(bx, 0.75, 0.12);
        bodyGroup.add(baseRing, knob, socket);
      }
      break;
    }

    case 'ground': {
      // Machined Brass Chassis Grounding Stud & Symbol
      const baseLug = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.22, 0.08, 22), mats.brass);
      baseLug.position.y = 0.11;
      const bolt = createHexBolt(0.065, 0.06, mats.chrome);
      bolt.position.y = 0.15;
      const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.24, 14), mats.brass);
      mast.position.y = 0.28;
      const b1 = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.036, 0.044), mats.brass);
      b1.position.y = 0.38;
      const b2 = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.036, 0.044), mats.brass);
      b2.position.y = 0.44;
      const b3 = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.036, 0.044), mats.brass);
      b3.position.y = 0.5;
      bodyGroup.add(baseLug, bolt, mast, b1, b2, b3);
      break;
    }
  }

  enableShadows(root, true, true);

  root.traverse((obj) => {
    obj.userData.componentId = comp.id;
  });

  // Minimalist sleek floating live telemetry chip
  const labelEl = document.createElement('div');
  labelEl.className = 'circuit-part-tag';
  labelEl.innerHTML = `<span class="cpt-name">${comp.label}</span><span class="cpt-val"></span>`;
  const labelObj = new CSS2DObject(labelEl);
  labelObj.position.set(0, 1.06, 0);
  root.add(labelObj);

  const wrappedUpdate = (c: PlacedComponent, st: ComponentRuntimeState | undefined) => {
    updateDynamic(c, st);
    const nameEl = labelEl.querySelector('.cpt-name');
    const valEl = labelEl.querySelector('.cpt-val');
    if (nameEl) nameEl.textContent = c.label;
    if (valEl) {
      if (!st) {
        valEl.textContent = '';
      } else if (c.type === 'dc_motor') {
        valEl.textContent = `${Math.round(st.motorRpm ?? 0)} RPM`;
      } else if (c.type === 'led') {
        valEl.textContent = `${(st.current * 1000).toFixed(1)} mA`;
      } else if (c.type === 'capacitor' || c.type === 'electrolytic_cap') {
        valEl.textContent = `${(st.capVoltage ?? 0).toFixed(1)} V`;
      } else if (c.type === 'relay') {
        valEl.textContent = st.relayEnergized ? '吸合' : '释放';
      } else if (c.type === 'ground') {
        valEl.textContent = '0V';
      } else if (Math.abs(st.current) >= 0.0005) {
        valEl.textContent =
          Math.abs(st.current) >= 1
            ? `${st.current.toFixed(2)} A`
            : `${(st.current * 1000).toFixed(1)} mA`;
      } else {
        valEl.textContent = `${st.voltageDrop.toFixed(1)} V`;
      }
    }
  };

  const setPinOverlayVisible = (visible: boolean, activePinId?: string | null) => {
    for (const [pid, h] of pinHalos) {
      const isHot = visible && activePinId === pid;
      h.ring.visible = visible;
      h.badgeObj.visible = visible;
      h.badgeEl.style.display = visible ? '' : 'none';
      h.badgeEl.classList.toggle('hot', isHot);
      h.mat.color.setHex(isHot ? 0x22c55e : 0x38bdf8);
      h.ring.scale.setScalar(isHot ? 1.55 : 1.08);
      // Pin hover magnification effect (Stage 5/7) on actual 3D metal pin mesh!
      const pm = pinMeshes.get(pid);
      if (pm) pm.scale.setScalar(isHot ? 1.42 : 1.0);
    }
  };

  const cleanupOverlays = () => {
    labelEl.remove();
    for (const h of pinHalos.values()) {
      h.badgeEl.remove();
      h.mat.dispose();
    }
    // Dispose component-owned GPU geometries and non-shared materials to prevent WebGL memory leaks!
    const disposedGeoms = new Set<THREE.BufferGeometry>();
    const disposedMats = new Set<THREE.Material>();
    root.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (mesh.geometry && mesh.geometry !== cachedResistorGeom && !disposedGeoms.has(mesh.geometry)) {
        disposedGeoms.add(mesh.geometry);
        mesh.geometry.dispose();
      }
      if (mesh.material) {
        const list = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        for (const m of list) {
          if (m && !mats.isSharedMaterial(m) && !disposedMats.has(m)) {
            disposedMats.add(m);
            m.dispose();
          }
        }
      }
    });
  };

  return {
    id: comp.id,
    root,
    pinMeshes,
    labelObj,
    labelEl,
    setPinOverlayVisible,
    cleanupOverlays,
    updateDynamic: wrappedUpdate,
  };
}
