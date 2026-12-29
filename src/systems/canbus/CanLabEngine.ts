import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { CSS2DRenderer } from 'three/examples/jsm/renderers/CSS2DRenderer.js';
import { StudioSceneController } from '../../ui/StudioSceneHelper';
import { MaterialLibrary } from '../../materials/materialLibrary';
import { CAN_PARTS_CATALOG, CAN_TEST_POINTS } from './canCatalog';
import { buildCanBusBench, type CanBuiltScene } from './CanPartsBuilder';
import type { CanNodeId, CanTelemetry } from './canTypes';

export type CanProbeSlot = 'red' | 'black' | null;

export interface CanEngineCallbacks {
  onSelectPart: (partId: CanNodeId | null) => void;
  onAttachProbe: (slot: 'red' | 'black', tpId: string) => void;
  onHoverInfo: (text: string | null, x: number, y: number) => void;
  onTick: (dt: number) => CanTelemetry;
}

/**
 * Dedicated Studio 3D Engine for Module 05 (Automotive High-Speed CAN Bus Diagnostics Lab).
 */
export class CanLabEngine {
  public readonly scene = new THREE.Scene();
  public readonly camera: THREE.PerspectiveCamera;
  public readonly renderer: THREE.WebGLRenderer;
  public readonly labelRenderer: CSS2DRenderer;
  public readonly controls: OrbitControls;
  public readonly bench: CanBuiltScene;
  private studioCtrl!: StudioSceneController;
  private keyLightRef?: THREE.DirectionalLight;

  private readonly container: HTMLElement;
  private readonly callbacks: CanEngineCallbacks;
  private readonly mats = new MaterialLibrary([]);
  private readonly raycaster = new THREE.Raycaster();
  private readonly pointerNDC = new THREE.Vector2();

  private active = false;
  private rafId = 0;
  private lastTime = performance.now();

  private selectedPartId: CanNodeId | null = null;
  private isolatedPartId: CanNodeId | null = null;
  private pendingProbeSlot: CanProbeSlot = null;
  private explodeFactor = 0;
  private labelsVisible = true;
  private tpBadgesVisible = true;
  private showFlow = true;
  private lastTelemetry: CanTelemetry | null = null;

  private camAnim: {
    sPos: THREE.Vector3;
    ePos: THREE.Vector3;
    sTgt: THREE.Vector3;
    eTgt: THREE.Vector3;
    t: number;
    dur: number;
  } | null = null;

  constructor(
    container: HTMLElement,
    labelLayer: HTMLElement,
    callbacks: CanEngineCallbacks
  ) {
    this.container = container;
    this.callbacks = callbacks;

    this.scene.background = new THREE.Color(0x0b1019);
    this.scene.fog = new THREE.FogExp2(0x0b1019, 0.022);

    const w = Math.max(container.clientWidth, 1);
    const h = Math.max(container.clientHeight, 1);
    this.camera = new THREE.PerspectiveCamera(42, w / h, 0.1, 100);
    this.camera.position.set(0.35, 7.6, 10.0);

    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    this.renderer.domElement.style.touchAction = 'none';
    this.renderer.setSize(w, h);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.18;
    container.insertBefore(this.renderer.domElement, labelLayer);

    this.labelRenderer = new CSS2DRenderer({ element: labelLayer });
    this.labelRenderer.setSize(w, h);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environmentIntensity = 0.78;
    pmrem.dispose();

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;
    this.controls.minDistance = 2.4;
    this.controls.maxDistance = 20;
    this.controls.maxPolarAngle = Math.PI * 0.48;
    this.controls.target.set(-0.2, 0.45, 0.15);
    this.controls.update();

    this.setupLightsAndFloor();
    this.studioCtrl = new StudioSceneController({
      container,
      scene: this.scene,
      renderer: this.renderer,
      labelLayer,
      camera: this.camera,
      controls: this.controls,
      defaultPos: new THREE.Vector3(0.35, 7.6, 10.0),
      defaultTarget: new THREE.Vector3(-0.2, 0.45, 0.15),
      gridY: -0.01,
      gridSize: 22,
      keyLight: this.keyLightRef,
    });
    this.bench = buildCanBusBench(this.mats);
    this.scene.add(this.bench.root);
    this.bindEvents();
  }

  private setupLightsAndFloor(): void {
    this.scene.add(new THREE.HemisphereLight(0xe2f1ff, 0x1e293b, 0.9));

    const key = new THREE.DirectionalLight(0xfff8ed, 2.2);
    key.position.set(5, 11, 7);
    key.castShadow = true;
    this.keyLightRef = key;
    key.shadow.mapSize.set(1536, 1536);
    key.shadow.camera.left = -7;
    key.shadow.camera.right = 7;
    key.shadow.camera.top = 7;
    key.shadow.camera.bottom = -7;
    key.shadow.bias = -0.0004;
    this.scene.add(key);

    const rim = new THREE.DirectionalLight(0xd4e2f0, 0.85);
    rim.position.set(-7, 5, -6);
    this.scene.add(rim);

    const floor = new THREE.Mesh(
      new THREE.CircleGeometry(22, 64),
      new THREE.MeshStandardMaterial({ color: 0x16191d, roughness: 0.88, metalness: 0.08 })
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -0.02;
    floor.receiveShadow = true;
    this.scene.add(floor);

    const grid = new THREE.GridHelper(24, 32, 0x1e3a5f, 0x132036);
    grid.position.y = -0.01;
    this.scene.add(grid);
  }

  public setActive(active: boolean): void {
    if (this.active === active) return;
    this.active = active;
    if (active) {
      this.onResize();
      this.lastTime = performance.now();
      this.loop();
    } else if (this.rafId) {
      cancelAnimationFrame(this.rafId);
      this.rafId = 0;
    }
  }

  public setExplode(factor: number): void {
    this.explodeFactor = THREE.MathUtils.clamp(factor, 0, 1);
    for (const entry of this.bench.parts.values()) {
      entry.root.position.copy(entry.homePos).addScaledVector(entry.explodeDir, this.explodeFactor);
    }
  }

  public setLabelsVisible(visible: boolean): void {
    this.labelsVisible = visible;
    for (const entry of this.bench.parts.values()) {
      const show = visible && (!this.isolatedPartId || this.isolatedPartId === entry.id);
      entry.labelObj.visible = show;
      entry.labelEl.style.display = show ? '' : 'none';
    }
  }

  private lastRedTpId: string | null = null;
  private lastBlackTpId: string | null = null;

  public setTestPointsVisible(visible: boolean): void {
    this.tpBadgesVisible = visible;
    for (const [id, m] of this.bench.testPointMeshes) {
      m.visible = visible;
      const b = this.bench.testPointBadges.get(id);
      if (b) {
        b.obj.visible = visible;
        b.el.style.display = visible ? '' : 'none';
      }
    }
    this.syncProbes(this.lastRedTpId, this.lastBlackTpId);
  }

  public setShowFlow(show: boolean): void {
    this.showFlow = show;
  }

  public setPendingProbeSlot(slot: CanProbeSlot): void {
    this.pendingProbeSlot = slot;
    this.renderer.domElement.style.cursor = slot ? 'crosshair' : 'default';
    if (slot) this.setTestPointsVisible(true);
  }

  public syncProbes(redTpId: string | null, blackTpId: string | null): void {
    this.lastRedTpId = redTpId;
    this.lastBlackTpId = blackTpId;
    const place = (grp: THREE.Group, tpId: string | null) => {
      const m = this.tpBadgesVisible && tpId ? this.bench.testPointMeshes.get(tpId) : undefined;
      if (m) {
        grp.visible = true;
        grp.position.copy(m.position).add(new THREE.Vector3(0, 0.08, 0));
      } else {
        grp.visible = false;
      }
    };
    place(this.bench.probeRed, redTpId);
    place(this.bench.probeBlack, blackTpId);
  }

  public selectPart(partId: CanNodeId | null, focus = false): void {
    this.selectedPartId = partId;
    this.callbacks.onSelectPart(partId);
    if (partId && focus) this.focusPart(partId);
  }

  public focusPart(partId: CanNodeId): void {
    const entry = this.bench.parts.get(partId);
    const spec = CAN_PARTS_CATALOG[partId];
    if (!entry || !spec) return;
    const tgt = entry.root.position.clone().add(new THREE.Vector3(0, 0.25, 0));
    const endPos = tgt.clone().add(new THREE.Vector3(...spec.focusOffset));
    this.animateCamera(endPos, tgt);
  }

  public isolatePart(partId: CanNodeId | null): void {
    this.isolatedPartId = partId;
    for (const entry of this.bench.parts.values()) {
      const show = !partId || entry.id === partId;
      entry.root.visible = show;
      const showLbl = show && this.labelsVisible;
      entry.labelObj.visible = showLbl;
      entry.labelEl.style.display = showLbl ? '' : 'none';
    }
    if (partId) this.focusPart(partId);
    else this.resetCamera();
  }

  public resetCamera(): void {
    this.animateCamera(new THREE.Vector3(0.35, 7.6, 10.0), new THREE.Vector3(-0.2, 0.45, 0.15));
  }

  public setCameraPreset(preset: 'iso' | 'obd' | 'term' | 'top'): void {
    if (preset === 'obd') this.focusPart('obd_dlc');
    else if (preset === 'term') this.focusPart('term_r');
    else if (preset === 'top') this.animateCamera(new THREE.Vector3(0.1, 9.2, 0.35), new THREE.Vector3(0.1, 0.4, 0.1));
    else this.resetCamera();
  }

  private animateCamera(endPos: THREE.Vector3, endTgt: THREE.Vector3): void {
    this.camAnim = {
      sPos: this.camera.position.clone(),
      ePos: endPos,
      sTgt: this.controls.target.clone(),
      eTgt: endTgt,
      t: 0,
      dur: 0.36,
    };
  }

  private pickMagneticTestPoint(clientX: number, clientY: number, maxPx = 36): string | null {
    if (!this.tpBadgesVisible && !this.pendingProbeSlot) return null;
    const rect = this.renderer.domElement.getBoundingClientRect();
    const mx = clientX - rect.left;
    const my = clientY - rect.top;
    const tmp = new THREE.Vector3();
    let bestId: string | null = null;
    let bestD = maxPx;
    this.camera.updateMatrixWorld();

    for (const [tpId, m] of this.bench.testPointMeshes) {
      tmp.copy(m.position).project(this.camera);
      if (tmp.z > 1) continue;
      const sx = (tmp.x * 0.5 + 0.5) * rect.width;
      const sy = (-tmp.y * 0.5 + 0.5) * rect.height;
      const d = Math.hypot(sx - mx, sy - my);
      if (d < bestD) {
        bestD = d;
        bestId = tpId;
      }
    }
    return bestId;
  }

  private bindEvents(): void {
    const dom = this.renderer.domElement;
    let downPos = { x: 0, y: 0 };

    dom.addEventListener('pointerdown', (e) => {
      this.camAnim = null;
      downPos = { x: e.clientX, y: e.clientY };
    });

    dom.addEventListener('pointerup', (e) => {
      if (e.button !== 0) return;
      if (Math.hypot(e.clientX - downPos.x, e.clientY - downPos.y) > 6) return;

      if (this.pendingProbeSlot) {
        const tpId = this.pickMagneticTestPoint(e.clientX, e.clientY, 44);
        if (tpId) {
          const slot = this.pendingProbeSlot;
          this.setPendingProbeSlot(null);
          this.callbacks.onAttachProbe(slot, tpId);
          return;
        }
      }

      const quickTp = this.pickMagneticTestPoint(e.clientX, e.clientY, 22);
      if (quickTp) {
        this.callbacks.onAttachProbe('red', quickTp);
        return;
      }

      const rect = dom.getBoundingClientRect();
      this.pointerNDC.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      this.pointerNDC.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      this.raycaster.setFromCamera(this.pointerNDC, this.camera);
      const hits = this.raycaster.intersectObjects(this.bench.root.children, true);
      for (const h of hits) {
        const pid = h.object.userData.partId as CanNodeId | undefined;
        if (pid && this.bench.parts.has(pid)) {
          this.selectPart(pid, false);
          return;
        }
      }
      this.selectPart(null, false);
    });

    dom.addEventListener('pointermove', (e) => {
      const tpId = this.pickMagneticTestPoint(e.clientX, e.clientY, this.pendingProbeSlot ? 44 : 22);
      for (const [id, b] of this.bench.testPointBadges) {
        b.el.classList.toggle('hot', id === tpId);
      }
      if (tpId) {
        const def = CAN_TEST_POINTS.find((x) => x.id === tpId);
        const dc = this.lastTelemetry?.nodeDcV[tpId];
        const vStr = dc !== undefined ? ` · DC ${dc.toFixed(2)}V` : '';
        this.callbacks.onHoverInfo(
          `${def?.label ?? tpId}${vStr} · ${this.pendingProbeSlot ? '点击接入表笔' : '点击直扎红表笔'}`,
          e.clientX,
          e.clientY
        );
        dom.style.cursor = 'crosshair';
        return;
      }

      const rect = dom.getBoundingClientRect();
      this.pointerNDC.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      this.pointerNDC.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      this.raycaster.setFromCamera(this.pointerNDC, this.camera);
      const hits = this.raycaster.intersectObjects(this.bench.root.children, true);
      for (const h of hits) {
        const pid = h.object.userData.partId as CanNodeId | undefined;
        if (pid && CAN_PARTS_CATALOG[pid]) {
          const spec = CAN_PARTS_CATALOG[pid];
          this.callbacks.onHoverInfo(`${spec.code} · ${spec.name}（点击查看协议原理/检修）`, e.clientX, e.clientY);
          dom.style.cursor = 'pointer';
          return;
        }
      }
      this.callbacks.onHoverInfo(null, 0, 0);
      dom.style.cursor = this.pendingProbeSlot ? 'crosshair' : 'default';
    });

    dom.addEventListener('pointerleave', () => {
      this.callbacks.onHoverInfo(null, 0, 0);
    });

    window.addEventListener('resize', this.onResize);
  }

  private readonly onResize = (): void => {
    if (!this.active) return;
    const w = Math.max(this.container.clientWidth, 1);
    const h = Math.max(this.container.clientHeight, 1);
    const aspect = w / h;
    this.camera.aspect = aspect;
    this.camera.fov = aspect < 1 ? Math.min(68, 42 / Math.max(0.6, aspect)) : 42;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    this.labelRenderer.setSize(w, h);
  };

  private readonly loop = (): void => {
    if (!this.active) return;
    this.rafId = requestAnimationFrame(this.loop);

    const now = performance.now();
    const dt = Math.min((now - this.lastTime) / 1000, 0.05);
    this.lastTime = now;

    if (this.camAnim) {
      this.camAnim.t += dt;
      const u = Math.min(1, this.camAnim.t / this.camAnim.dur);
      const ease = 1 - Math.pow(1 - u, 3);
      this.camera.position.lerpVectors(this.camAnim.sPos, this.camAnim.ePos, ease);
      this.controls.target.lerpVectors(this.camAnim.sTgt, this.camAnim.eTgt, ease);
      if (u >= 1) this.camAnim = null;
    }

    this.controls.update();
    const t = this.callbacks.onTick(dt);
    this.lastTelemetry = t;
    this.bench.updateVisuals(t, dt, this.showFlow);

    this.renderer.render(this.scene, this.camera);
    this.labelRenderer.render(this.scene, this.camera);
    this.studioCtrl.tick(dt, this.labelsVisible);
  };

  public getSelectedPartId(): CanNodeId | null {
    return this.selectedPartId;
  }
}
