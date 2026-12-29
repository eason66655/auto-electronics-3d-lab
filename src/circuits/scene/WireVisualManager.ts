import * as THREE from 'three';
import type { AnalysisViewMode } from '../analysis/CircuitAnalysisEngine';
import type {
  CurrentFlowMode,
  SimulationSnapshot,
  WireEndpoint,
  WireSegment,
} from '../types';
import { getOpticalGlowTexture } from './circuitTextures';

interface RenderedWire {
  wire: WireSegment;
  curve: THREE.CatmullRomCurve3;
  group: THREE.Group;
  tubeMesh: THREE.Mesh;
  hitMesh: THREE.Mesh;
  tubeMat: THREE.MeshStandardMaterial;
  convBeads: THREE.Mesh[];
  elecBeads: THREE.Mesh[];
  phaseConv: number;
  phaseElec: number;
}

export type EndpointResolver = (ep: WireEndpoint) => THREE.Vector3 | null;

/**
 * Renders 3D arched insulated jumper wires, live wire-drawing preview,
 * 3D Multimeter/Oscilloscope instrument probes, AND explicit dual-mode
 * Conventional Current (+ -> -) vs Electron Drift (- -> +) particle animations!
 */
export class WireVisualManager {
  public readonly wireGroup = new THREE.Group();
  public readonly flowGroup = new THREE.Group();
  public readonly probeGroup = new THREE.Group();

  private readonly rendered = new Map<string, RenderedWire>();
  private readonly convGeom = new THREE.ConeGeometry(0.066, 0.165, 10);
  private readonly elecGeom = new THREE.SphereGeometry(0.056, 10, 10);
  private readonly dupontBootGeom = new THREE.BoxGeometry(0.086, 0.2, 0.086);
  private readonly dupontPinGeom = new THREE.CylinderGeometry(0.022, 0.022, 0.08, 8);
  private readonly convMat = new THREE.MeshBasicMaterial({ color: 0xffe600, toneMapped: false });
  private readonly elecMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8, toneMapped: false });
  private readonly dupontBootMat = new THREE.MeshStandardMaterial({ color: 0x161b22, roughness: 0.48, metalness: 0.1 });
  private readonly ferruleMat = new THREE.MeshStandardMaterial({ color: 0xe6be54, metalness: 0.92, roughness: 0.18 });
  private readonly wireHitMat = new THREE.MeshBasicMaterial({
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });
  private readonly convGlowMat = new THREE.SpriteMaterial({
    map: getOpticalGlowTexture(),
    color: 0xffae00,
    transparent: true,
    opacity: 0.9,
    depthWrite: false,
    toneMapped: false,
  });
  private readonly elecGlowMat = new THREE.SpriteMaterial({
    map: getOpticalGlowTexture(),
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.9,
    depthWrite: false,
    toneMapped: false,
  });

  // Live rubber-band preview wire & magnetic endpoint beacons while connecting pins
  private previewGroup: THREE.Group | null = null;

  // 4 Interactive 3D Lab Instrument Probes (DMM Red/Black + Scope CH1/CH2)
  private readonly probeMeshes: Record<'dmmRed' | 'dmmBlack' | 'scopeCh1' | 'scopeCh2', THREE.Group>;

  private flowMode: CurrentFlowMode = 'conventional';
  private voltageHeatmap = false;
  private analysisMode: AnalysisViewMode = 'normal';
  private acNodeMags: Map<number, number> | null = null;
  private selectedWireId: string | null = null;

  constructor() {
    this.wireGroup.name = 'circuit_wires';
    this.flowGroup.name = 'circuit_current_flow';
    this.probeGroup.name = 'circuit_instrument_probes';
    // Orient cone so tip points along +Z (matches lookAt tangent!)
    this.convGeom.rotateX(Math.PI / 2);

    this.probeMeshes = {
      dmmRed: this.createProbeMesh(0xef4444, 'DMM+'),
      dmmBlack: this.createProbeMesh(0x1e293b, 'DMM-'),
      scopeCh1: this.createProbeMesh(0xfacc15, 'CH1'),
      scopeCh2: this.createProbeMesh(0x22d3ee, 'CH2'),
    };
    for (const p of Object.values(this.probeMeshes)) {
      p.visible = false;
      this.probeGroup.add(p);
    }
  }

  private createProbeMesh(colorHex: number, _tag: string): THREE.Group {
    const g = new THREE.Group();
    const tip = new THREE.Mesh(
      new THREE.ConeGeometry(0.025, 0.26, 12),
      new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.95, roughness: 0.15 })
    );
    tip.rotation.x = Math.PI;
    tip.position.y = 0.13;
    g.add(tip);

    const handle = new THREE.Mesh(
      new THREE.CylinderGeometry(0.055, 0.068, 0.68, 16),
      new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.42, metalness: 0.12 })
    );
    handle.position.y = 0.58;
    g.add(handle);

    const collar = new THREE.Mesh(
      new THREE.TorusGeometry(0.072, 0.018, 8, 16),
      new THREE.MeshBasicMaterial({ color: colorHex })
    );
    collar.rotation.x = Math.PI / 2;
    collar.position.y = 0.26;
    g.add(collar);

    // Tilt probe at an ergonomic 22° angle so it reads cleanly above pins
    g.rotation.z = -0.35;
    return g;
  }

  public setFlowMode(mode: CurrentFlowMode): void {
    this.flowMode = mode;
  }

  public getFlowMode(): CurrentFlowMode {
    return this.flowMode;
  }

  public setVoltageHeatmap(enabled: boolean): void {
    this.voltageHeatmap = enabled;
    if (!enabled && this.analysisMode !== 'node_voltage' && this.analysisMode !== 'ac_small_signal') {
      for (const rw of this.rendered.values()) {
        rw.tubeMat.color.set(rw.wire.color);
      }
    }
  }

  public setAnalysisMode(mode: AnalysisViewMode, acNodeMags?: Map<number, number> | null): void {
    this.analysisMode = mode;
    this.acNodeMags = acNodeMags ?? null;
    if (mode === 'normal' || mode === 'power_heat' || mode === 'current_flow' || mode === 'dc_path') {
      if (!this.voltageHeatmap) {
        for (const rw of this.rendered.values()) {
          rw.tubeMat.color.set(rw.wire.color);
        }
      }
    }
    const beadScale = mode === 'current_flow' ? 1.38 : 1.0;
    for (const rw of this.rendered.values()) {
      for (const b of rw.convBeads) b.scale.setScalar(beadScale);
      for (const b of rw.elecBeads) b.scale.setScalar(beadScale);
    }
  }

  private voltageToColor(v: number, out: THREE.Color): void {
    // Bipolar potential color map:
    // -12V: Deep Violet | 0V: Cool Slate-Blue | +5V: Emerald | +9V: Amber | >=+12V: Vivid Coral-Red
    if (v < -0.15) {
      const tn = THREE.MathUtils.clamp(-v / 12, 0, 1);
      out.setRGB(0.22 + tn * 0.56, 0.25 - tn * 0.12, 0.88 + tn * 0.1);
      return;
    }
    const t = THREE.MathUtils.clamp(v / 12, 0, 1);
    if (t < 0.25) out.setRGB(0.18, 0.36 + t * 1.4, 0.85);
    else if (t < 0.5) out.setRGB(0.15, 0.72 + (t - 0.25) * 0.6, 0.85 - (t - 0.25) * 1.8);
    else if (t < 0.75) out.setRGB(0.2 + (t - 0.5) * 3.0, 0.84 - (t - 0.5) * 0.8, 0.35 - (t - 0.5) * 1.1);
    else out.setRGB(0.95, 0.64 - (t - 0.75) * 1.7, 0.14);
  }

  public setSelectedWire(wireId: string | null): void {
    this.selectedWireId = wireId;
    for (const [id, rw] of this.rendered) {
      const sel = id === wireId;
      rw.tubeMat.emissive.setHex(sel ? 0x38bdf8 : 0x000000);
      rw.tubeMat.emissiveIntensity = sel ? 0.55 : 0;
    }
  }

  /** Collision-aware multi-tier 3D DuPont jumper routing that clears tall bodies & separates crossing wires! */
  private makeWireCurve(a: THREE.Vector3, b: THREE.Vector3, indexJitter = 0): THREE.CatmullRomCurve3 {
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const distXZ = Math.hypot(dx, dz);
    // Longer wires arch higher over shorter jumpers & tall electrolytic caps/DIP ICs (5 vertical lanes)
    const laneLift = 0.42 + (indexJitter % 5) * 0.082 + Math.min(0.28, distXZ * 0.032);
    const topY = Math.max(a.y, b.y) + laneLift;
    const latOffset = (((indexJitter % 3) - 1) * 0.065);

    const pRiseA = new THREE.Vector3(a.x, topY, a.z);
    const pRiseB = new THREE.Vector3(b.x, topY, b.z);

    if (Math.abs(dx) < 0.22 || Math.abs(dz) < 0.22) {
      const midX = (a.x + b.x) * 0.5 + (Math.abs(dx) < 0.22 ? latOffset : 0);
      const midZ = (a.z + b.z) * 0.5 + (Math.abs(dz) < 0.22 ? latOffset : 0);
      const mid = new THREE.Vector3(midX, topY + 0.1, midZ);
      return new THREE.CatmullRomCurve3([a.clone(), pRiseA, mid, pRiseB, b.clone()], false, 'catmullrom', 0.25);
    }

    // Clean L-bend corner following breadboard X/Z grid lanes with slight lateral spread to avoid overlapping wires
    const elbowX = (indexJitter % 2 === 0 ? b.x : a.x) + latOffset;
    const elbowZ = (indexJitter % 2 === 0 ? a.z : b.z) - latOffset;
    const corner = new THREE.Vector3(elbowX, topY, elbowZ);
    const preCorner = pRiseA.clone().lerp(corner, 0.8);
    const postCorner = corner.clone().lerp(pRiseB, 0.2);

    return new THREE.CatmullRomCurve3(
      [a.clone(), pRiseA, preCorner, corner, postCorner, pRiseB, b.clone()],
      false,
      'catmullrom',
      0.22
    );
  }

  /** Rebuilds all 3D wire meshes to match current wires & component pin coordinates */
  public syncWires(wires: WireSegment[], resolve: EndpointResolver): void {
    // Dispose old meshes cleanly
    for (const rw of this.rendered.values()) {
      this.wireGroup.remove(rw.group);
      rw.tubeMesh.geometry.dispose();
      rw.hitMesh.geometry.dispose();
      rw.tubeMat.dispose();
      for (const b of rw.convBeads) this.flowGroup.remove(b);
      for (const b of rw.elecBeads) this.flowGroup.remove(b);
    }
    this.rendered.clear();

    wires.forEach((wire, idx) => {
      const pA = resolve(wire.from);
      const pB = resolve(wire.to);
      if (!pA || !pB) return;

      const curve = this.makeWireCurve(pA, pB, idx);
      const group = new THREE.Group();

      const tubeMat = new THREE.MeshStandardMaterial({
        color: new THREE.Color(wire.color),
        roughness: 0.45,
        metalness: 0.12,
      });
      if (wire.id === this.selectedWireId) {
        tubeMat.emissive.setHex(0x38bdf8);
        tubeMat.emissiveIntensity = 0.55;
      }

      const tubeGeom = new THREE.TubeGeometry(curve, 32, 0.036, 10, false);
      const tubeMesh = new THREE.Mesh(tubeGeom, tubeMat);
      tubeMesh.castShadow = true;
      tubeMesh.userData.isWire = true;
      tubeMesh.userData.wireId = wire.id;
      group.add(tubeMesh);

      // 3x wider invisible hit-target tube so selecting & snipping wires never requires pixel-hunting!
      const hitGeom = new THREE.TubeGeometry(curve, 20, 0.11, 6, false);
      const hitMesh = new THREE.Mesh(hitGeom, this.wireHitMat);
      hitMesh.userData.isWire = true;
      hitMesh.userData.wireId = wire.id;
      group.add(hitMesh);

      // Shared DuPont square jumper housings + gold insertion pins (zero geometry leak on wire edits!)
      for (const pt of [pA, pB]) {
        const pinTip = new THREE.Mesh(this.dupontPinGeom, this.ferruleMat);
        pinTip.position.copy(pt).add(new THREE.Vector3(0, 0.04, 0));
        const boot = new THREE.Mesh(this.dupontBootGeom, this.dupontBootMat);
        boot.position.copy(pt).add(new THREE.Vector3(0, 0.16, 0));
        group.add(pinTip, boot);
      }

      this.wireGroup.add(group);

      // Spawn glowing directional current chevrons & slower electron spheres with optical outer halos
      const convBeads: THREE.Mesh[] = [];
      const elecBeads: THREE.Mesh[] = [];
      for (let k = 0; k < 3; k++) {
        const cm = new THREE.Mesh(this.convGeom, this.convMat);
        const cGlow = new THREE.Sprite(this.convGlowMat);
        cGlow.scale.set(0.28, 0.28, 1);
        cm.add(cGlow);
        cm.visible = false;
        this.flowGroup.add(cm);
        convBeads.push(cm);

        const em = new THREE.Mesh(this.elecGeom, this.elecMat);
        const eGlow = new THREE.Sprite(this.elecGlowMat);
        eGlow.scale.set(0.26, 0.26, 1);
        em.add(eGlow);
        em.visible = false;
        this.flowGroup.add(em);
        elecBeads.push(em);
      }

      this.rendered.set(wire.id, {
        wire,
        curve,
        group,
        tubeMesh,
        hitMesh,
        tubeMat,
        convBeads,
        elecBeads,
        phaseConv: (idx * 0.19) % 1,
        phaseElec: (idx * 0.27) % 1,
      });
    });
  }

  /** Renders bright glowing rubber-band preview wire & magnetic lock beacons while connecting pins */
  public updatePreviewWire(
    startPos: THREE.Vector3 | null,
    cursorPos: THREE.Vector3 | null,
    colorHex: string,
    lockedTarget = false
  ): void {
    if (this.previewGroup) {
      this.wireGroup.remove(this.previewGroup);
      this.previewGroup.traverse((o) => {
        if ((o as THREE.Mesh).geometry) (o as THREE.Mesh).geometry.dispose();
        const m = (o as THREE.Mesh).material;
        if (m && !Array.isArray(m)) m.dispose();
      });
      this.previewGroup = null;
    }
    if (!startPos) return;

    const grp = new THREE.Group();
    const startDot = new THREE.Mesh(
      new THREE.SphereGeometry(0.085, 14, 14),
      new THREE.MeshBasicMaterial({ color: 0xfacc15 })
    );
    startDot.position.copy(startPos).add(new THREE.Vector3(0, 0.08, 0));
    grp.add(startDot);

    if (cursorPos && startPos.distanceTo(cursorPos) >= 0.05) {
      const curve = this.makeWireCurve(startPos, cursorPos, 0);
      const geom = new THREE.TubeGeometry(curve, 28, lockedTarget ? 0.046 : 0.038, 8, false);
      const mat = new THREE.MeshBasicMaterial({
        color: lockedTarget ? new THREE.Color(0x34d399) : new THREE.Color(colorHex),
        transparent: true,
        opacity: lockedTarget ? 0.94 : 0.78,
      });
      grp.add(new THREE.Mesh(geom, mat));

      const endDot = new THREE.Mesh(
        new THREE.SphereGeometry(lockedTarget ? 0.11 : 0.065, 14, 14),
        new THREE.MeshBasicMaterial({ color: lockedTarget ? 0x22c55e : 0x38bdf8 })
      );
      endDot.position.copy(cursorPos).add(new THREE.Vector3(0, 0.08, 0));
      grp.add(endDot);
    }

    this.previewGroup = grp;
    this.wireGroup.add(grp);
  }

  /** Positions the 4 3D instrument probes onto their attached endpoints */
  public updateProbes(
    endpoints: {
      dmmRed: WireEndpoint | null;
      dmmBlack: WireEndpoint | null;
      scopeCh1: WireEndpoint | null;
      scopeCh2: WireEndpoint | null;
    },
    resolve: EndpointResolver
  ): void {
    const keys = ['dmmRed', 'dmmBlack', 'scopeCh1', 'scopeCh2'] as const;
    for (const key of keys) {
      const mesh = this.probeMeshes[key];
      const ep = endpoints[key];
      const pos = ep ? resolve(ep) : null;
      if (pos) {
        mesh.visible = true;
        mesh.position.copy(pos).add(new THREE.Vector3(0, 0.06, 0));
      } else {
        mesh.visible = false;
      }
    }
  }

  /** Animates conventional current (+ -> -) and slower opposite electron drift (- -> +) along every wire */
  public updateCurrentAnimation(dt: number, snap: SimulationSnapshot | null, running: boolean): void {
    if (!snap || !running) {
      for (const rw of this.rendered.values()) {
        for (const b of rw.convBeads) b.visible = false;
        for (const b of rw.elecBeads) b.visible = false;
      }
      return;
    }

    const showConv = this.flowMode === 'conventional' || this.flowMode === 'both';
    const showElec = this.flowMode === 'electron' || this.flowMode === 'both';
    const posTmp = new THREE.Vector3();
    const tanTmp = new THREE.Vector3();
    const lookTmp = new THREE.Vector3();
    const heatColor = new THREE.Color();

    for (const rw of this.rendered.values()) {
      const ws = snap.wires.get(rw.wire.id);
      if (this.analysisMode === 'ac_small_signal' && this.acNodeMags) {
        const epKey = rw.wire.from.kind === 'hole' ? `hole:${rw.wire.from.holeId}` : `pin:${rw.wire.from.componentId}:${rw.wire.from.pinId}`;
        const nId = snap.endpointToNode.get(epKey) ?? 0;
        const mag = this.acNodeMags.get(nId) ?? 0;
        if (mag < 0.002) {
          rw.tubeMat.color.setHex(0x10b981); // AC Ground / DC-shorted rail
        } else {
          const tn = THREE.MathUtils.clamp(Math.log10(mag * 50 + 1) / 2.2, 0, 1);
          heatColor.setRGB(0.12 + tn * 0.86, 0.72 + tn * 0.18, 0.96 - tn * 0.72);
          rw.tubeMat.color.copy(heatColor);
        }
      } else if ((this.voltageHeatmap || this.analysisMode === 'node_voltage') && ws) {
        this.voltageToColor(ws.nodeVoltage, heatColor);
        rw.tubeMat.color.copy(heatColor);
      }
      const current = ws?.current ?? 0;
      const absI = Math.abs(current);

      if (absI < 0.00015) {
        for (const b of rw.convBeads) b.visible = false;
        for (const b of rw.elecBeads) b.visible = false;
        continue;
      }

      // Logarithmic perceptual speed mapping so 1mA..2A currents are all clearly legible!
      const dir = current > 0 ? 1 : -1;
      const speedConv = THREE.MathUtils.clamp(0.18 + Math.log10(absI * 1000 + 1) * 0.34, 0.18, 1.35);
      // Physical teaching distinction: electron drift velocity is visibly slower & strictly OPPOSITE direction!
      const speedElec = speedConv * 0.42;

      rw.phaseConv = ((rw.phaseConv + dir * speedConv * dt) % 1 + 1) % 1;
      rw.phaseElec = ((rw.phaseElec - dir * speedElec * dt) % 1 + 1) % 1;

      rw.convBeads.forEach((bead, k) => {
        bead.visible = showConv;
        if (!showConv) return;
        const u = (rw.phaseConv + k / rw.convBeads.length) % 1;
        rw.curve.getPointAt(u, posTmp);
        rw.curve.getTangentAt(u, tanTmp);
        bead.position.copy(posTmp);
        if (dir < 0) tanTmp.negate();
        lookTmp.copy(posTmp).add(tanTmp);
        bead.lookAt(lookTmp);
      });

      rw.elecBeads.forEach((bead, k) => {
        bead.visible = showElec;
        if (!showElec) return;
        const u = (rw.phaseElec + k / rw.elecBeads.length) % 1;
        rw.curve.getPointAt(u, posTmp);
        // Offset slightly above wire when 'both' mode is active so both streams read cleanly side-by-side
        if (this.flowMode === 'both') posTmp.y += 0.065;
        bead.position.copy(posTmp);
      });
    }
  }
}
