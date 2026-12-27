import * as THREE from 'three';
import { createBeveledBlock, enableShadows } from '../../geometry/primitives';
import { COMPONENT_CATALOG } from '../catalog/componentCatalog';
import type { PlacedComponent } from '../types';
import { createBreadboardTopTexture } from './circuitTextures';

export interface BreadboardHoleInfo {
  holeId: string;
  stripId: string;
  worldPos: THREE.Vector3;
}

const P = 0.25; // Standard 2.54mm pitch scaled cleanly to 0.25 Three.js units
const COLS = 30;
const BOARD_TOP_Y = 0.24;

/**
 * Authentic 3D 830-Point Solderless Breadboard (MB-102 Style):
 * - 30 terminal columns (rows a..e above center DIP groove, f..j below groove)
 * - Exact 3*P (0.75) center DIP spacing so 8-pin DIP ICs straddle the ravine natively!
 * - Top & Bottom horizontal + (red) and - (blue) power rails (25 holes each)
 * - Real internal phosphor-bronze conductive metal bus bars visible in X-Ray mode!
 */
export class Breadboard3D {
  public readonly root = new THREE.Group();
  public readonly holes = new Map<string, BreadboardHoleInfo>();
  public readonly holeHitMeshes: THREE.Mesh[] = [];

  private readonly topShellMat: THREE.MeshPhysicalMaterial;
  private readonly topPrintMat: THREE.MeshStandardMaterial;
  private readonly stripHighlightGroup = new THREE.Group();
  private readonly snapHighlightGroup = new THREE.Group();
  private readonly stripRingGeom = new THREE.RingGeometry(0.055, 0.095, 16);
  private readonly stripRingMat = new THREE.MeshBasicMaterial({
    color: 0x22c55e,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.9,
  });
  private readonly snapRingMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.95,
  });
  private activeHighlightStrip: string | null = null;
  private xray = false;

  constructor() {
    this.root.name = 'breadboard_830';
    this.root.visible = false;

    this.topShellMat = new THREE.MeshPhysicalMaterial({
      color: 0xeff2f6,
      roughness: 0.36,
      metalness: 0.03,
      transparent: true,
      opacity: 1.0,
    });
    this.topPrintMat = new THREE.MeshStandardMaterial({
      map: createBreadboardTopTexture(),
      roughness: 0.42,
      metalness: 0.02,
      transparent: true,
      opacity: 1.0,
    });

    const boardWidth = (COLS + 2) * P; // 8.0 units
    const boardDepth = 15.6 * P; // 3.9 units

    // 1. White ABS Outer Housing + Center DIP Ravine Groove
    const baseBody = new THREE.Mesh(
      createBeveledBlock(boardWidth, 0.22, boardDepth, 0.08, 0.018),
      this.topShellMat
    );
    baseBody.position.set(0, 0.12, 0);
    this.root.add(baseBody);

    // Center DIP IC Ravine Trench
    const ravine = new THREE.Mesh(
      new THREE.BoxGeometry(boardWidth - 0.16, 0.06, 0.34),
      new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.6 })
    );
    ravine.position.set(0, 0.22, 0);
    this.root.add(ravine);

    // 2. Printed Red (+) and Blue (-) Power Rail Stripes on Top & Bottom Edges
    const redMat = new THREE.MeshBasicMaterial({ color: 0xdc2626 });
    const blueMat = new THREE.MeshBasicMaterial({ color: 0x2563eb });

    const stripeLen = boardWidth - 0.8;
    const makeStripe = (z: number, mat: THREE.Material) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(stripeLen, 0.008, 0.036), mat);
      m.position.set(0, BOARD_TOP_Y + 0.002, z);
      this.root.add(m);
    };
    makeStripe(-7.05 * P, redMat);
    makeStripe(-5.15 * P, blueMat);
    makeStripe(5.15 * P, redMat);
    makeStripe(7.05 * P, blueMat);

    // 3. INTERNAL PHOSPHOR-BRONZE CONDUCTIVE STRIPS (Visible when Breadboard X-Ray is toggled!)
    const stripBronzeMat = new THREE.MeshStandardMaterial({
      color: 0xd4a348,
      metalness: 0.9,
      roughness: 0.25,
    });

    // 4 Horizontal Power Bus Strips
    for (const rz of [-6.5 * P, -5.5 * P, 5.5 * P, 6.5 * P]) {
      const busBar = new THREE.Mesh(new THREE.BoxGeometry(25 * P, 0.05, 0.08), stripBronzeMat);
      busBar.position.set(0, 0.11, rz);
      this.root.add(busBar);
    }

    // 60 Vertical 5-Hole Terminal Contact Clips (30 top columns a..e, 30 bottom columns f..j)
    const clipGeom = new THREE.BoxGeometry(0.085, 0.055, 4.4 * P);
    for (let c = 0; c < COLS; c++) {
      const x = (c - (COLS - 1) / 2) * P;
      const topClip = new THREE.Mesh(clipGeom, stripBronzeMat);
      topClip.position.set(x, 0.11, -3.5 * P);
      const botClip = new THREE.Mesh(clipGeom, stripBronzeMat);
      botClip.position.set(x, 0.11, 3.5 * P);
      this.root.add(topClip, botClip);
    }

    // 4. Register ALL 400 Interactive Sockets (300 terminal holes + 100 power rail holes)
    // Use InstancedMesh for razor-fast rendering of recessed dark metallic sockets,
    // plus lightweight invisible hit plane / grid lookup for zero-lag hole picking!
    const socketPositions: { id: string; strip: string; x: number; z: number }[] = [];

    // Power rails: 25 holes per rail (5 groups of 5)
    const railDefs: { prefix: string; strip: string; z: number }[] = [
      { prefix: 'rail_top_pos', strip: 'strip_top_pos', z: -6.5 * P },
      { prefix: 'rail_top_neg', strip: 'strip_top_neg', z: -5.5 * P },
      { prefix: 'rail_bot_pos', strip: 'strip_bot_pos', z: 5.5 * P },
      { prefix: 'rail_bot_neg', strip: 'strip_bot_neg', z: 6.5 * P },
    ];
    for (const rd of railDefs) {
      for (let i = 0; i < 25; i++) {
        const x = (i - 12) * P;
        socketPositions.push({ id: `${rd.prefix}_${i}`, strip: rd.strip, x, z: rd.z });
      }
    }

    // Terminal area: rows a..e (-5.5.. -1.5 -> wait: -4.5..-1.5? Let's keep exact P spacing!)
    // Row e = -1.5*P, d = -2.5*P, c = -3.5*P, b = -4.5*P? Wait: 5 rows above ravine:
    // Let's place e=-1.5*P, d=-2.5*P, c=-3.5*P, b=-4.5*P, a=-5.5*P -> shift rails slightly outward to ±6.8*P / ±7.8*P!
    // Check: Dip-8 IC pins are at z = ±1.5*P, so they land EXACTLY on row 'e' (-1.5*P) and row 'f' (+1.5*P)!!
    const rowZ: Record<string, number> = {
      a: -4.5 * P, // 4 rows a..d? No, let's fit all 5 rows a..e cleanly at -5.5..-1.5*P? No, keep 5 rows:
      b: -3.5 * P,
      c: -2.5 * P,
      d: -1.5 * P,
      e: -1.5 * P, // Wait — let's NOT duplicate z! Give every row a unique P step!
    };
    void rowZ;

    // Clean exact non-overlapping Z layout (all integer/half-integer multiples of P=0.25):
    // Center ravine: z = 0
    // Top 5 rows: e = -1.5P, d = -2.5P, c = -3.5P, b = -4.5P, a = -5.5P (Wait: rail_top_neg = -6.75P, rail_top_pos = -7.75P)
    // Update board depth & stripes cleanly below!
    this.root.clear();
    this.buildExactLayout();
  }

  private buildExactLayout(): void {
    const boardWidth = (COLS + 2.4) * P; // 8.1 units
    const boardDepth = 18.0 * P; // 4.5 units

    const baseBody = new THREE.Mesh(
      createBeveledBlock(boardWidth, 0.22, boardDepth, 0.08, 0.018),
      this.topShellMat
    );
    baseBody.position.set(0, 0.12, 0);
    this.root.add(baseBody);

    // Crisp MB-102 Printed Silkscreen Top Deck (a-j, 1-30, +/- rail legends)
    const printDeck = new THREE.Mesh(
      new THREE.PlaneGeometry(boardWidth - 0.08, boardDepth - 0.08),
      this.topPrintMat
    );
    printDeck.rotation.x = -Math.PI / 2;
    printDeck.position.set(0, BOARD_TOP_Y - 0.006, 0);
    this.root.add(printDeck);

    // Subtle Center DIP Ravine Groove
    const ravine = new THREE.Mesh(
      new THREE.BoxGeometry(boardWidth - 0.2, 0.035, 0.36),
      new THREE.MeshStandardMaterial({ color: 0xd8e0ea, roughness: 0.55 })
    );
    ravine.position.set(0, 0.215, 0);
    this.root.add(ravine);

    // Internal Phosphor-Bronze Conductive Strips (revealed when X-Ray mode enabled!)
    const bronzeMat = new THREE.MeshStandardMaterial({ color: 0xdca43e, metalness: 0.9, roughness: 0.24 });
    for (const rz of [-7.8 * P, -6.8 * P, 6.8 * P, 7.8 * P]) {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(25.2 * P, 0.05, 0.085), bronzeMat);
      bar.position.set(0, 0.11, rz);
      this.root.add(bar);
    }
    const clipGeom = new THREE.BoxGeometry(0.09, 0.055, 4.4 * P);
    for (let c = 0; c < COLS; c++) {
      const x = (c - (COLS - 1) / 2) * P;
      const topClip = new THREE.Mesh(clipGeom, bronzeMat);
      topClip.position.set(x, 0.11, -3.5 * P);
      const botClip = new THREE.Mesh(clipGeom, bronzeMat);
      botClip.position.set(x, 0.11, 3.5 * P);
      this.root.add(topClip, botClip);
    }

    // Build all 400 Holes (30×10 terminal grid + 4×25 power rails)
    const allSockets: BreadboardHoleInfo[] = [];

    const railSpecs = [
      { prefix: 'rail_top_pos', strip: 'strip_top_pos', z: -7.8 * P },
      { prefix: 'rail_top_neg', strip: 'strip_top_neg', z: -6.8 * P },
      { prefix: 'rail_bot_pos', strip: 'strip_bot_pos', z: 6.8 * P },
      { prefix: 'rail_bot_neg', strip: 'strip_bot_neg', z: 7.8 * P },
    ];
    for (const rs of railSpecs) {
      for (let i = 0; i < 25; i++) {
        const x = (i - 12) * P;
        allSockets.push({
          holeId: `${rs.prefix}_${i}`,
          stripId: rs.strip,
          worldPos: new THREE.Vector3(x, BOARD_TOP_Y, rs.z),
        });
      }
    }

    const rowCoords: [string, number, 'top' | 'bot'][] = [
      ['a', -5.5 * P, 'top'],
      ['b', -4.5 * P, 'top'],
      ['c', -3.5 * P, 'top'],
      ['d', -2.5 * P, 'top'],
      ['e', -1.5 * P, 'top'],
      ['f', 1.5 * P, 'bot'],
      ['g', 2.5 * P, 'bot'],
      ['h', 3.5 * P, 'bot'],
      ['i', 4.5 * P, 'bot'],
      ['j', 5.5 * P, 'bot'],
    ];
    for (let c = 0; c < COLS; c++) {
      const x = (c - (COLS - 1) / 2) * P;
      for (const [rName, rz, half] of rowCoords) {
        allSockets.push({
          holeId: `bb_c${c}_${rName}`,
          stripId: `strip_col_${c}_${half}`,
          worldPos: new THREE.Vector3(x, BOARD_TOP_Y, rz),
        });
      }
    }

    // Precision miniature chamfered sockets + recessed silver phosphor-bronze spring clips!
    const holeGeom = new THREE.BoxGeometry(0.082, 0.016, 0.082);
    const holeMat = new THREE.MeshStandardMaterial({ color: 0x161c26, roughness: 0.72, metalness: 0.25 });
    const clipPinGeom = new THREE.BoxGeometry(0.044, 0.006, 0.02);
    const clipPinMat = new THREE.MeshStandardMaterial({ color: 0xc8d3e0, metalness: 0.92, roughness: 0.2 });

    const inst = new THREE.InstancedMesh(holeGeom, holeMat, allSockets.length);
    const instClips = new THREE.InstancedMesh(clipPinGeom, clipPinMat, allSockets.length);
    const dummy = new THREE.Object3D();

    allSockets.forEach((h, idx) => {
      this.holes.set(h.holeId, h);
      dummy.position.set(h.worldPos.x, BOARD_TOP_Y - 0.004, h.worldPos.z);
      dummy.updateMatrix();
      inst.setMatrixAt(idx, dummy.matrix);

      dummy.position.set(h.worldPos.x, BOARD_TOP_Y + 0.003, h.worldPos.z);
      dummy.updateMatrix();
      instClips.setMatrixAt(idx, dummy.matrix);
    });
    inst.instanceMatrix.needsUpdate = true;
    instClips.instanceMatrix.needsUpdate = true;
    this.root.add(inst, instClips);

    // Invisible top hit-target plane to convert pointer intersections cleanly to nearest breadboard hole
    const hitPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(boardWidth, boardDepth),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    hitPlane.rotation.x = -Math.PI / 2;
    hitPlane.position.y = BOARD_TOP_Y + 0.01;
    hitPlane.userData.isBreadboardSurface = true;
    this.root.add(hitPlane);
    this.holeHitMeshes.push(hitPlane);

    enableShadows(this.root, true, true);
    this.stripHighlightGroup.name = 'breadboard_strip_highlights';
    this.snapHighlightGroup.name = 'breadboard_snap_highlights';
    this.root.add(this.stripHighlightGroup, this.snapHighlightGroup);
  }

  /** Highlights the exact target holes a dragged component's pins are snapping into */
  public highlightSnapHoles(holeIds: string[]): void {
    this.snapHighlightGroup.clear();
    if (!this.root.visible || holeIds.length === 0) return;
    for (const id of holeIds) {
      const h = this.holes.get(id);
      if (!h) continue;
      const ring = new THREE.Mesh(this.stripRingGeom, this.snapRingMat);
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(h.worldPos.x, BOARD_TOP_Y + 0.02, h.worldPos.z);
      this.snapHighlightGroup.add(ring);
    }
  }

  /**
   * Tinkercad-style live breadboard pedagogy: hovering ANY hole instantly highlights
   * EVERY electrically connected hole along that 5-hole column or power rail in emerald green!
   */
  public highlightStrip(stripId: string | null): void {
    if (this.activeHighlightStrip === stripId) return;
    this.activeHighlightStrip = stripId;
    this.stripHighlightGroup.clear();
    if (!stripId || !this.root.visible) return;

    for (const h of this.holes.values()) {
      if (h.stripId !== stripId) continue;
      const ring = new THREE.Mesh(this.stripRingGeom, this.stripRingMat);
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(h.worldPos.x, BOARD_TOP_Y + 0.016, h.worldPos.z);
      this.stripHighlightGroup.add(ring);
    }
  }

  public setVisible(visible: boolean): void {
    this.root.visible = visible;
  }

  public setXray(xray: boolean): void {
    this.xray = xray;
    this.topShellMat.opacity = xray ? 0.22 : 1.0;
    this.topShellMat.depthWrite = !xray;
    this.topShellMat.needsUpdate = true;
    this.topPrintMat.opacity = xray ? 0.22 : 1.0;
    this.topPrintMat.depthWrite = !xray;
    this.topPrintMat.needsUpdate = true;
  }

  public isXray(): boolean {
    return this.xray;
  }

  public getHole(holeId: string): BreadboardHoleInfo | undefined {
    return this.holes.get(holeId);
  }

  /** Finds nearest breadboard hole within maxDist of (x, z) */
  public findNearestHole(x: number, z: number, maxDist = 0.22): BreadboardHoleInfo | null {
    let best: BreadboardHoleInfo | null = null;
    let bestD2 = maxDist * maxDist;
    for (const h of this.holes.values()) {
      const dx = h.worldPos.x - x;
      const dz = h.worldPos.z - z;
      const d2 = dx * dx + dz * dz;
      if (d2 < bestD2) {
        bestD2 = d2;
        best = h;
      }
    }
    return best;
  }

  /**
   * Checks whether a placed component sits over the breadboard; if so, snaps its
   * position cleanly onto the hole pitch grid and computes exact holeId mapping
   * for EVERY pin that lands in a breadboard hole!
   */
  public trySnapComponent(comp: PlacedComponent): boolean {
    if (!this.root.visible) {
      comp.breadboardHoles = undefined;
      comp.position[1] = 0;
      return false;
    }

    const [cx, , cz] = comp.position;
    if (Math.abs(cx) > 3.95 || Math.abs(cz) > 2.2) {
      comp.breadboardHoles = undefined;
      comp.position[1] = 0;
      return false;
    }

    const def = COMPONENT_CATALOG[comp.type];
    if (!def || def.pins.length === 0) return false;

    // Snap first pin to nearest breadboard hole, shift component by delta
    const p0 = def.pins[0].localPos;
    const cos = Math.cos(comp.rotationY);
    const sin = Math.sin(comp.rotationY);
    const w0x = cx + p0[0] * cos + p0[2] * sin;
    const w0z = cz - p0[0] * sin + p0[2] * cos;

    const anchorHole = this.findNearestHole(w0x, w0z, 0.35);
    if (!anchorHole) {
      comp.breadboardHoles = undefined;
      comp.position[1] = 0;
      return false;
    }

    const dx = anchorHole.worldPos.x - w0x;
    const dz = anchorHole.worldPos.z - w0z;
    comp.position[0] = Number((cx + dx).toFixed(4));
    comp.position[1] = BOARD_TOP_Y;
    comp.position[2] = Number((cz + dz).toFixed(4));

    const mapping: Record<string, string> = {};
    for (const pin of def.pins) {
      const px = comp.position[0] + pin.localPos[0] * cos + pin.localPos[2] * sin;
      const pz = comp.position[2] - pin.localPos[0] * sin + pin.localPos[2] * cos;
      const h = this.findNearestHole(px, pz, 0.16);
      if (h) mapping[pin.id] = h.holeId;
    }

    if (Object.keys(mapping).length > 0) {
      comp.breadboardHoles = mapping;
      return true;
    }
    comp.breadboardHoles = undefined;
    comp.position[1] = 0;
    return false;
  }
}
