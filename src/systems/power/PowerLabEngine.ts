import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { CSS2DRenderer } from 'three/examples/jsm/renderers/CSS2DRenderer.js';
import { StudioSceneController } from '../../ui/StudioSceneHelper';
import { MaterialLibrary } from '../../materials/materialLibrary';
import type { ClipAxis } from '../../types/lab';
import { POWER_PARTS_CATALOG, POWER_TEST_POINTS } from './powerCatalog';
import { buildPowerSystemBench, type PowerBuiltScene } from './PowerPartsBuilder';
import type { PowerPartId, PowerTelemetry } from './powerTypes';

export type PowerProbeSlot = 'red' | 'black' | null;

export interface PowerEngineCallbacks {
  onSelectPart: (partId: PowerPartId | null) => void;
  onAttachProbe: (slot: 'red' | 'black', tpId: string) => void;
  onHoverInfo: (text: string | null, x: number, y: number) => void;
  onTick: (dt: number) => PowerTelemetry;
}

/**
 * Dedicated Studio 3D Engine for Module 02 (Automotive Power & Starting System):
 * - High-contrast industrial PBR lighting, shadows & studio floor grid
 * - Exploded view, single-part isolation + shell X-Ray, and real-time 3-axis clipping plane
 * - Smooth animated camera focus presets
 * - 36px screen-space magnetic picking on all 8 3D Multimeter Test Points!
 */
export class PowerLabEngine {
  public readonly scene = new THREE.Scene();
  public readonly camera: THREE.PerspectiveCamera;
  public readonly renderer: THREE.WebGLRenderer;
  public readonly labelRenderer: CSS2DRenderer;
  public readonly controls: OrbitControls;
  public readonly bench: PowerBuiltScene;
  private studioCtrl!: StudioSceneController;
  private keyLightRef?: THREE.DirectionalLight;

  private readonly container: HTMLElement;
  private readonly callbacks: PowerEngineCallbacks;
  private readonly mats = new MaterialLibrary([]);
  private readonly raycaster = new THREE.Raycaster();
  private readonly pointerNDC = new THREE.Vector2();
  private readonly clipPlane = new THREE.Plane(new THREE.Vector3(-1, 0, 0), 10);
  private readonly clipVisual: THREE.Mesh;

  private active = false;
  private rafId = 0;
  private lastTime = performance.now();

  private selectedPartId: PowerPartId | null = null;
  private isolatedPartId: PowerPartId | null = null;
  private pendingProbeSlot: PowerProbeSlot = null;
  private explodeFactor = 0;
  private labelsVisible = true;
  private tpBadgesVisible = true;
  private showFlow = true;
  private clipAxis: ClipAxis = 'off';
  private lastTelemetry: PowerTelemetry | null = null;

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
    callbacks: PowerEngineCallbacks
  ) {
    this.container = container;
    this.callbacks = callbacks;

    this.scene.background = new THREE.Color(0x0b1019);
    this.scene.fog = new THREE.FogExp2(0x0b1019, 0.022);

    const w = Math.max(container.clientWidth, 1);
    const h = Math.max(container.clientHeight, 1);
    this.camera = new THREE.PerspectiveCamera(42, w / h, 0.1, 100);
    this.camera.position.set(0.6, 7.6, 9.6);

    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    this.renderer.domElement.style.touchAction = 'none';
    this.renderer.setSize(w, h);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.18;
    this.renderer.localClippingEnabled = true;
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
    this.controls.minDistance = 2.6;
    this.controls.maxDistance = 22;
    this.controls.maxPolarAngle = Math.PI * 0.48;
    this.controls.target.set(-0.3, 0.75, -0.35);
    this.controls.update();

    this.setupLightsAndFloor();
    this.studioCtrl = new StudioSceneController({
      container,
      scene: this.scene,
      renderer: this.renderer,
      labelLayer,
      camera: this.camera,
      controls: this.controls,
      defaultPos: new THREE.Vector3(0.6, 7.6, 9.6),
      defaultTarget: new THREE.Vector3(-0.3, 0.75, -0.35),
      gridY: -0.02,
      gridSize: 22,
      keyLight: this.keyLightRef,
    });

    this.bench = buildPowerSystemBench(this.mats);
    this.scene.add(this.bench.root);

    // Subtle holographic clipping plane preview frame
    this.clipVisual = new THREE.Mesh(
      new THREE.PlaneGeometry(11, 5),
      new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.12,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    this.clipVisual.visible = false;
    this.scene.add(this.clipVisual);

    this.bindEvents();
  }

  private setupLightsAndFloor(): void {
    this.scene.add(new THREE.HemisphereLight(0xe2f1ff, 0x1e293b, 0.85));

    const key = new THREE.DirectionalLight(0xfff8ed, 2.25);
    key.position.set(6, 11, 7);
    key.castShadow = true;
    this.keyLightRef = key;
    key.shadow.mapSize.set(2048, 2048);
    key.shadow.camera.near = 2;
    key.shadow.camera.far = 30;
    key.shadow.camera.left = -7;
    key.shadow.camera.right = 7;
    key.shadow.camera.top = 7;
    key.shadow.camera.bottom = -7;
    key.shadow.bias = -0.0004;
    this.scene.add(key);

    const rim = new THREE.DirectionalLight(0x38bdf8, 1.05);
    rim.position.set(-7, 5, -6);
    this.scene.add(rim);

    const floor = new THREE.Mesh(
      new THREE.CircleGeometry(22, 64),
      new THREE.MeshStandardMaterial({ color: 0x0d1421, roughness: 0.82, metalness: 0.18 })
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -0.45;
    floor.receiveShadow = true;
    this.scene.add(floor);

    const grid = new THREE.GridHelper(24, 32, 0x1e3a5f, 0x132036);
    grid.position.y = -0.44;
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

  public setPendingProbeSlot(slot: PowerProbeSlot): void {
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

  public selectPart(partId: PowerPartId | null, focus = false): void {
    this.selectedPartId = partId;
    this.callbacks.onSelectPart(partId);
    if (partId && focus) {
      this.focusPart(partId);
    }
  }

  public focusPart(partId: PowerPartId): void {
    const entry = this.bench.parts.get(partId);
    const spec = POWER_PARTS_CATALOG[partId];
    if (!entry || !spec) return;
    const tgt = entry.root.position.clone().add(new THREE.Vector3(0, 0.85, 0));
    const endPos = tgt.clone().add(new THREE.Vector3(...spec.focusOffset));
    this.animateCamera(endPos, tgt);
  }

  public isolatePart(partId: PowerPartId | null): void {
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

  public togglePartXray(partId: PowerPartId): boolean {
    const entry = this.bench.parts.get(partId);
    if (!entry) return false;
    entry.xray = !entry.xray;
    for (const m of entry.shellMeshes) {
      const mat = m.material as THREE.MeshStandardMaterial;
      if (!m.userData.origMat) m.userData.origMat = mat;
      if (entry.xray) {
        const xm = mat.clone();
        xm.transparent = true;
        xm.opacity = 0.22;
        xm.depthWrite = false;
        m.material = xm;
      } else {
        m.material = m.userData.origMat;
      }
    }
    return entry.xray;
  }

  public setClipPlane(axis: ClipAxis, normalizedPos: number): void {
    this.clipAxis = axis;
    const active = axis !== 'off';
    const planes = active ? [this.clipPlane] : [];
    this.bench.root.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (mesh.isMesh && mesh.material && !Array.isArray(mesh.material)) {
        (mesh.material as THREE.Material).clippingPlanes = planes;
      }
    });
    this.clipVisual.visible = active;
    if (!active) return;

    const val = (normalizedPos - 0.5) * 9.0;
    if (axis === 'x') {
      this.clipPlane.set(new THREE.Vector3(-1, 0, 0), val);
      this.clipVisual.rotation.set(0, Math.PI / 2, 0);
      this.clipVisual.position.set(val, 1.2, -0.3);
    } else if (axis === 'y') {
      const yv = 0.1 + normalizedPos * 2.5;
      this.clipPlane.set(new THREE.Vector3(0, -1, 0), yv);
      this.clipVisual.rotation.set(Math.PI / 2, 0, 0);
      this.clipVisual.position.set(0, yv, -0.3);
    } else {
      const zv = -2.6 + normalizedPos * 5.0;
      this.clipPlane.set(new THREE.Vector3(0, 0, -1), zv);
      this.clipVisual.rotation.set(0, 0, 0);
      this.clipVisual.position.set(0, 1.2, zv);
    }
  }

  public resetCamera(): void {
    this.animateCamera(new THREE.Vector3(0.6, 7.6, 9.6), new THREE.Vector3(-0.3, 0.75, -0.35));
  }

  public setCameraPreset(preset: 'iso' | 'starter' | 'alternator' | 'top'): void {
    if (preset === 'starter') this.focusPart('starter');
    else if (preset === 'alternator') this.focusPart('alternator');
    else if (preset === 'top') this.animateCamera(new THREE.Vector3(0, 10.6, 0.35), new THREE.Vector3(0, 0.5, -0.3));
    else this.resetCamera();
  }

  private animateCamera(endPos: THREE.Vector3, endTgt: THREE.Vector3): void {
    this.camAnim = {
      sPos: this.camera.position.clone(),
      ePos: endPos,
      sTgt: this.controls.target.clone(),
      eTgt: endTgt,
      t: 0,
      dur: 0.38,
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

      // 1. If attaching a DMM probe, magnetic test-point hit wins!
      if (this.pendingProbeSlot) {
        const tpId = this.pickMagneticTestPoint(e.clientX, e.clientY, 44);
        if (tpId) {
          const slot = this.pendingProbeSlot;
          this.setPendingProbeSlot(null);
          this.callbacks.onAttachProbe(slot, tpId);
          return;
        }
      }

      // 2. Quick-click on any test point while hovering attaches Red probe directly (Electude convenience!)
      const quickTp = this.pickMagneticTestPoint(e.clientX, e.clientY, 22);
      if (quickTp) {
        this.callbacks.onAttachProbe('red', quickTp);
        return;
      }

      // 3. Otherwise raycast 3D assemblies to inspect/repair
      const rect = dom.getBoundingClientRect();
      this.pointerNDC.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      this.pointerNDC.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      this.raycaster.setFromCamera(this.pointerNDC, this.camera);
      const hits = this.raycaster.intersectObjects(this.bench.root.children, true);
      for (const h of hits) {
        const pid = h.object.userData.partId as PowerPartId | undefined;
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
        const def = POWER_TEST_POINTS.find((x) => x.id === tpId);
        const dc = this.lastTelemetry?.nodeDcV[tpId];
        const ac = this.lastTelemetry?.nodeAcV[tpId];
        const vStr = dc !== undefined ? ` · DC ${dc.toFixed(2)}V / AC ${(ac ?? 0).toFixed(2)}V` : '';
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
        const pid = h.object.userData.partId as PowerPartId | undefined;
        if (pid && POWER_PARTS_CATALOG[pid]) {
          const spec = POWER_PARTS_CATALOG[pid];
          this.callbacks.onHoverInfo(`${spec.code} · ${spec.name}（点击查看剖切原理/检修）`, e.clientX, e.clientY);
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

  public getSelectedPartId(): PowerPartId | null {
    return this.selectedPartId;
  }

  public getClipAxis(): ClipAxis {
    return this.clipAxis;
  }
}
