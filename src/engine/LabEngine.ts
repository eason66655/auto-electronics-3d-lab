import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { CSS2DObject, CSS2DRenderer } from 'three/examples/jsm/renderers/CSS2DRenderer.js';
import { MaterialLibrary } from '../materials/materialLibrary';
import { setRestrainedContourOutline, StudioSceneController } from '../ui/StudioSceneHelper';
import { workspaceSettings } from '../ui/WorkspaceSettings';
import { createLabFloorTexture } from '../materials/textures';
import type { CameraPreset, ClipAxis, LabPartHandle } from '../types/lab';

export interface EngineCallbacks {
  onSelectPart: (partId: string | null) => void;
  onHoverPart: (partId: string | null, clientX: number, clientY: number) => void;
}

interface CameraFlight {
  active: boolean;
  elapsed: number;
  duration: number;
  startPos: THREE.Vector3;
  endPos: THREE.Vector3;
  startTarget: THREE.Vector3;
  endTarget: THREE.Vector3;
}

interface StoredMeshMaterials {
  original: THREE.Material | THREE.Material[];
  xray: THREE.Material | THREE.Material[];
  /** Per-part cloned material used to apply emissive highlight without affecting shared mats */
  highlightable: THREE.Material | THREE.Material[];
}

export class LabEngine {
  public readonly scene: THREE.Scene;
  public readonly camera: THREE.PerspectiveCamera;
  public readonly renderer: THREE.WebGLRenderer;
  public readonly labelRenderer: CSS2DRenderer;
  public readonly controls: OrbitControls;
  public readonly materials: MaterialLibrary;
  public readonly clippingPlane: THREE.Plane;
  public readonly systemRoot: THREE.Group;

  private readonly container: HTMLElement;
  private readonly callbacks: EngineCallbacks;

  private readonly parts = new Map<string, LabPartHandle>();
  private readonly labelObjects = new Map<string, CSS2DObject>();
  private readonly meshMaterialCache = new WeakMap<THREE.Mesh, StoredMeshMaterials>();

  private readonly raycaster = new THREE.Raycaster();
  private readonly pointerNDC = new THREE.Vector2();
  private pointerDownPos = { x: 0, y: 0 };

  private selectedPartId: string | null = null;
  private hoveredPartId: string | null = null;
  private isolatedPartId: string | null = null;
  private savedVisibilityBeforeIsolate = new Map<string, boolean>();
  private labelsVisible = true;

  // Explode animation state
  private targetGlobalExplode = 0;
  private currentGlobalExplode = 0;

  // Clipping plane visual laser frame
  private clipAxis: ClipAxis = 'off';
  private clipPosNormalized = 0; // -1..1
  private readonly clipFrameGroup: THREE.Group;
  private studioCtrl!: StudioSceneController;
  private keyLightRef?: THREE.DirectionalLight;
  private readonly clipBounds = { x: 4.0, y: 3.4, z: 3.2 };

  // Smooth camera flight
  private readonly flight: CameraFlight = {
    active: false,
    elapsed: 0,
    duration: 0.65,
    startPos: new THREE.Vector3(),
    endPos: new THREE.Vector3(),
    startTarget: new THREE.Vector3(),
    endTarget: new THREE.Vector3(),
  };

  private readonly defaultCamPos = new THREE.Vector3(6.85, 4.55, 8.25);
  private readonly defaultCamTarget = new THREE.Vector3(0.68, 1.55, 0.25);

  private animationFrameId = 0;
  private paused = false;
  private lastTime = performance.now();
  private frameHooks: ((dt: number, elapsed: number) => void)[] = [];
  private totalElapsed = 0;

  constructor(container: HTMLElement, labelLayer: HTMLElement, callbacks: EngineCallbacks) {
    this.container = container;
    this.callbacks = callbacks;

    // Scene setup - dark industrial studio
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x0b1018);
    this.scene.fog = new THREE.FogExp2(0x0b1018, 0.028);

    // Camera
    const width = Math.max(container.clientWidth, 1);
    const height = Math.max(container.clientHeight, 1);
    this.camera = new THREE.PerspectiveCamera(40, width / height, 0.05, 120);
    this.camera.position.copy(this.defaultCamPos);

    // High-quality WebGLRenderer
    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    this.renderer.setSize(width, height);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.localClippingEnabled = false;
    this.renderer.domElement.style.touchAction = 'none';
    container.insertBefore(this.renderer.domElement, labelLayer);

    // CSS2D Label Renderer
    this.labelRenderer = new CSS2DRenderer({ element: labelLayer });
    this.labelRenderer.setSize(width, height);

    // Studio IBL Environment for crisp metallic reflections
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environment = envTex;
    this.scene.environmentIntensity = 0.72;
    pmrem.dispose();

    // Shared real-time clipping plane
    this.clippingPlane = new THREE.Plane(new THREE.Vector3(-1, 0, 0), 10);
    this.materials = new MaterialLibrary([this.clippingPlane]);

    // OrbitControls
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.065;
    this.controls.minDistance = 0.75;
    this.controls.maxDistance = 19;
    this.controls.maxPolarAngle = Math.PI * 0.495;
    this.controls.target.copy(this.defaultCamTarget);
    this.controls.update();

    this.controls.addEventListener('start', () => {
      this.flight.active = false;
    });

    // Studio 3-point lighting & industrial bench floor
    this.setupLighting();
    this.setupLabFloor();

    this.studioCtrl = new StudioSceneController({
      container,
      scene: this.scene,
      renderer: this.renderer,
      labelLayer,
      camera: this.camera,
      controls: this.controls,
      defaultPos: this.defaultCamPos,
      defaultTarget: this.defaultCamTarget,
      gridY: -1.16,
      gridSize: 22,
      keyLight: this.keyLightRef,
    });

    // Clipping laser cutting guide frame (not clipped by clippingPlane!)
    this.clipFrameGroup = this.createClippingGuideFrame();
    this.clipFrameGroup.visible = false;
    this.scene.add(this.clipFrameGroup);

    // Root container for active system
    this.systemRoot = new THREE.Group();
    this.scene.add(this.systemRoot);

    // Events
    window.addEventListener('resize', this.onResize);
    this.renderer.domElement.addEventListener('pointerdown', this.onPointerDown);
    this.renderer.domElement.addEventListener('pointerup', this.onPointerUp);
    this.renderer.domElement.addEventListener('pointermove', this.onPointerMove);
    this.renderer.domElement.addEventListener('pointerleave', this.onPointerLeave);
  }

  private setupLighting(): void {
    const hemi = new THREE.HemisphereLight(0xdce8ff, 0x162030, 0.65);
    this.scene.add(hemi);

    // Main Key Light (neutral studio softbox)
    const keyLight = new THREE.DirectionalLight(0xfffaf2, 2.25);
    keyLight.position.set(6.5, 11.5, 7.5);
    keyLight.castShadow = true;
    this.keyLightRef = keyLight;
    keyLight.shadow.mapSize.set(2048, 2048);
    keyLight.shadow.camera.near = 1;
    keyLight.shadow.camera.far = 28;
    keyLight.shadow.camera.left = -7.5;
    keyLight.shadow.camera.right = 7.5;
    keyLight.shadow.camera.top = 7.5;
    keyLight.shadow.camera.bottom = -7.5;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.025;
    this.scene.add(keyLight);

    // Warm Industrial Rim Light (rear-left edge pop)
    const rimLight = new THREE.DirectionalLight(0xffd7a8, 1.15);
    rimLight.position.set(-7.5, 5.5, -6.5);
    this.scene.add(rimLight);

    // Cool Cyan Technical Fill Light (front-low detail reveal)
    const fillLight = new THREE.DirectionalLight(0x7dd3fc, 0.7);
    fillLight.position.set(4.5, 1.8, -5.5);
    this.scene.add(fillLight);

    // Subtle workbench under-fill point light
    const benchAccent = new THREE.PointLight(0x38bdf8, 0.8, 12, 2);
    benchAccent.position.set(0.5, 3.6, 2.8);
    this.scene.add(benchAccent);
  }

  private setupLabFloor(): void {
    const floorTex = createLabFloorTexture();
    const floorGeom = new THREE.CircleGeometry(18, 72);
    const floorMat = new THREE.MeshStandardMaterial({
      map: floorTex,
      roughness: 0.72,
      metalness: 0.25,
    });
    const floor = new THREE.Mesh(floorGeom, floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -1.62;
    floor.receiveShadow = true;
    this.scene.add(floor);

    // Subtle calibration ring on the lab floor under the test bench
    const ringGeom = new THREE.RingGeometry(4.15, 4.21, 96);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.22,
      side: THREE.DoubleSide,
    });
    const ring = new THREE.Mesh(ringGeom, ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(0.35, -1.61, 0.2);
    this.scene.add(ring);
  }

  private createClippingGuideFrame(): THREE.Group {
    const g = new THREE.Group();
    const size = 7.4;

    const planeFill = new THREE.Mesh(
      new THREE.PlaneGeometry(size, size),
      new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.055,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    g.add(planeFill);

    const edges = new THREE.LineSegments(
      new THREE.EdgesGeometry(new THREE.PlaneGeometry(size, size)),
      new THREE.LineBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.65,
      })
    );
    g.add(edges);

    // Inner technical crosshairs on cutting plane
    const pts = [
      new THREE.Vector3(-size / 2, 0, 0), new THREE.Vector3(size / 2, 0, 0),
      new THREE.Vector3(0, -size / 2, 0), new THREE.Vector3(0, size / 2, 0),
    ];
    const cross = new THREE.LineSegments(
      new THREE.BufferGeometry().setFromPoints(pts),
      new THREE.LineBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.22 })
    );
    g.add(cross);

    return g;
  }

  public addFrameHook(fn: (dt: number, elapsed: number) => void): void {
    this.frameHooks.push(fn);
  }

  public registerPart(part: LabPartHandle): void {
    this.parts.set(part.id, part);

    // Prepare per-mesh cached material slots for safe per-part X-Ray & Highlight
    part.root.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        const orig = obj.material;
        const cloneMat = (m: THREE.Material) => m.clone();
        const highlightable = Array.isArray(orig) ? orig.map(cloneMat) : cloneMat(orig);
        const xray = Array.isArray(orig)
          ? orig.map((m) => this.materials.makeXrayVariant(m))
          : this.materials.makeXrayVariant(orig);

        this.meshMaterialCache.set(obj, { original: orig, xray, highlightable });
        obj.material = highlightable;
      }
    });

    // Create compact 3D CSS2D callout pins for the 9 core electronic parts
    if (part.meta.category !== 'harness' && part.meta.category !== 'mechanical') {
      const el = document.createElement('button');
      el.type = 'button';
      el.className = `label-pin cat-${part.meta.category}`;
      const displayName = part.meta.shortLabel ?? part.meta.name;
      el.innerHTML = `<span class="pin-dot"></span><span class="pin-code">${part.meta.code}</span><span class="pin-name">${displayName}</span>`;
      el.addEventListener('pointerdown', (e) => e.stopPropagation());
      el.addEventListener('click', (e) => {
        e.stopPropagation();
        this.selectPart(part.id);
      });

      const cssObj = new CSS2DObject(el);
      cssObj.position.copy(part.labelAnchor);
      part.root.add(cssObj);
      this.labelObjects.set(part.id, cssObj);
    }
  }

  public getPart(id: string): LabPartHandle | undefined {
    return this.parts.get(id);
  }

  public getAllParts(): LabPartHandle[] {
    return Array.from(this.parts.values());
  }

  public getSelectedPartId(): string | null {
    return this.selectedPartId;
  }

  public getIsolatedPartId(): string | null {
    return this.isolatedPartId;
  }

  public selectPart(partId: string | null): void {
    if (this.selectedPartId === partId) {
      this.callbacks.onSelectPart(partId);
      return;
    }
    const prev = this.selectedPartId;
    this.selectedPartId = partId;

    if (prev) this.refreshPartHighlight(prev);
    if (partId) this.refreshPartHighlight(partId);

    // Update active CSS class on 3D annotation pins
    for (const [id, labelObj] of this.labelObjects) {
      labelObj.element.classList.toggle('selected', id === partId);
    }

    this.callbacks.onSelectPart(partId);
  }

  public focusPart(partId: string): void {
    const part = this.parts.get(partId);
    if (!part) return;
    const box = new THREE.Box3().setFromObject(part.root);
    if (box.isEmpty()) return;
    const center = box.getCenter(new THREE.Vector3());
    const [ox, oy, oz] = part.meta.inspectOffset;
    const endPos = center.clone().add(new THREE.Vector3(ox, oy, oz));
    this.flyTo(endPos, center, 0.65);
  }

  public setPartVisibility(partId: string, visible: boolean): void {
    const part = this.parts.get(partId);
    if (!part) return;
    part.visible = visible;
    part.root.visible = visible;
    this.updateLabelVisibility(partId);
  }

  public setPartXray(partId: string, xray: boolean): void {
    const part = this.parts.get(partId);
    if (!part) return;
    part.xray = xray;

    const targetMeshes = part.shellMeshes.length > 0 ? part.shellMeshes : this.collectAllMeshes(part.root);
    for (const mesh of targetMeshes) {
      const entry = this.meshMaterialCache.get(mesh);
      if (!entry) continue;
      mesh.material = xray ? entry.xray : entry.highlightable;
      mesh.castShadow = !xray;
    }
    this.refreshPartHighlight(partId);
  }

  public setPartLocalExplode(partId: string, amount: number): void {
    const part = this.parts.get(partId);
    if (!part) return;
    part.localExplode = THREE.MathUtils.clamp(amount, 0, 1);
    this.applyPartExplodeTransform(part);
  }

  public setGlobalExplode(amount: number): void {
    this.targetGlobalExplode = THREE.MathUtils.clamp(amount, 0, 1);
  }

  public isolatePart(partId: string | null): void {
    if (partId === null) {
      if (this.isolatedPartId === null) return;
      const exiting = this.parts.get(this.isolatedPartId);
      if (exiting) {
        exiting.localExplode = 0;
        this.applyPartExplodeTransform(exiting);
      }
      this.isolatedPartId = null;
      for (const [id, vis] of this.savedVisibilityBeforeIsolate) {
        this.setPartVisibility(id, vis);
      }
      this.savedVisibilityBeforeIsolate.clear();
      this.setCameraPreset('iso');
      return;
    }

    const targetPart = this.parts.get(partId);
    if (!targetPart) return;

    if (this.isolatedPartId === null) {
      this.savedVisibilityBeforeIsolate.clear();
      for (const p of this.parts.values()) {
        this.savedVisibilityBeforeIsolate.set(p.id, p.visible);
      }
    }

    this.isolatedPartId = partId;
    for (const p of this.parts.values()) {
      this.setPartVisibility(p.id, p.id === partId);
    }

    // Reset global explode for clean isolated inspection, open internal structure slightly
    this.selectPart(partId);
    this.focusPart(partId);
  }

  public setLabelsVisible(visible: boolean): void {
    this.labelsVisible = visible;
    for (const id of this.labelObjects.keys()) {
      this.updateLabelVisibility(id);
    }
  }

  private updateLabelVisibility(partId: string): void {
    const labelObj = this.labelObjects.get(partId);
    const part = this.parts.get(partId);
    if (!labelObj || !part) return;
    const shouldShow = this.labelsVisible && part.visible && (this.isolatedPartId === null || this.isolatedPartId === partId);
    labelObj.visible = shouldShow;
    labelObj.element.style.display = shouldShow ? '' : 'none';
  }

  public setClipping(axis: ClipAxis, normalizedPos: number, flipped: boolean): void {
    this.clipAxis = axis;
    this.clipPosNormalized = THREE.MathUtils.clamp(normalizedPos, -1, 1);

    if (axis === 'off') {
      this.renderer.localClippingEnabled = false;
      this.clipFrameGroup.visible = false;
      return;
    }

    this.renderer.localClippingEnabled = true;
    this.clipFrameGroup.visible = true;

    const sign = flipped ? 1 : -1;
    let worldCoord = 0;

    if (axis === 'x') {
      worldCoord = 0.25 + this.clipPosNormalized * this.clipBounds.x;
      this.clippingPlane.normal.set(sign, 0, 0);
      this.clippingPlane.constant = -sign * worldCoord;
      this.clipFrameGroup.position.set(worldCoord, 1.4, 0.2);
      this.clipFrameGroup.rotation.set(0, Math.PI / 2, 0);
    } else if (axis === 'y') {
      worldCoord = 1.45 + this.clipPosNormalized * this.clipBounds.y;
      this.clippingPlane.normal.set(0, sign, 0);
      this.clippingPlane.constant = -sign * worldCoord;
      this.clipFrameGroup.position.set(0.3, worldCoord, 0.2);
      this.clipFrameGroup.rotation.set(Math.PI / 2, 0, 0);
    } else {
      worldCoord = 0.2 + this.clipPosNormalized * this.clipBounds.z;
      this.clippingPlane.normal.set(0, 0, sign);
      this.clippingPlane.constant = -sign * worldCoord;
      this.clipFrameGroup.position.set(0.3, 1.4, worldCoord);
      this.clipFrameGroup.rotation.set(0, 0, 0);
    }
  }

  public setCameraPreset(preset: CameraPreset): void {
    const t = this.defaultCamTarget.clone();
    switch (preset) {
      case 'iso':
        this.flyTo(this.defaultCamPos, t);
        break;
      case 'intake':
        this.flyTo(new THREE.Vector3(0.4, 2.1, 7.6), t);
        break;
      case 'exhaust':
        this.flyTo(new THREE.Vector3(0.2, 2.3, -6.8), t);
        break;
      case 'top':
        this.flyTo(new THREE.Vector3(0.35, 9.2, 1.3), t);
        break;
      case 'timing':
        this.flyTo(new THREE.Vector3(-7.4, 2.0, 1.8), new THREE.Vector3(-0.6, 1.45, 0.1));
        break;
    }
  }

  public flyTo(endPos: THREE.Vector3, endTarget: THREE.Vector3, duration = 0.65): void {
    this.flight.active = true;
    this.flight.elapsed = 0;
    this.flight.duration = duration;
    this.flight.startPos.copy(this.camera.position);
    this.flight.endPos.copy(endPos);
    this.flight.startTarget.copy(this.controls.target);
    this.flight.endTarget.copy(endTarget);
  }

  private collectAllMeshes(root: THREE.Object3D): THREE.Mesh[] {
    const list: THREE.Mesh[] = [];
    root.traverse((obj) => {
      if (obj instanceof THREE.Mesh) list.push(obj);
    });
    return list;
  }

  private refreshPartHighlight(partId: string): void {
    const part = this.parts.get(partId);
    if (!part) return;
    const isSelected = this.selectedPartId === partId;
    const isHovered = this.hoveredPartId === partId && !isSelected;

    // Restrained CAD contour edge highlight + ultra-subtle accent tint (never dyes entire model flat!)
    setRestrainedContourOutline(part.root, isSelected ? 'selected' : isHovered ? 'hover' : 'none');

    const emissiveHex = isSelected ? 0x56a8f5 : isHovered ? 0x7cb9f2 : 0x000000;
    const emissiveIntensity = isSelected ? 0.11 : isHovered ? 0.05 : 0.0;

    part.root.traverse((obj) => {
      if (!(obj instanceof THREE.Mesh)) return;
      const entry = this.meshMaterialCache.get(obj);
      if (!entry) return;

      const applyEmissive = (mat: THREE.Material) => {
        if (mat instanceof THREE.MeshStandardMaterial || mat instanceof THREE.MeshPhysicalMaterial) {
          mat.emissive.setHex(emissiveHex);
          mat.emissiveIntensity = emissiveIntensity;
        }
      };

      if (Array.isArray(entry.highlightable)) {
        entry.highlightable.forEach(applyEmissive);
      } else {
        applyEmissive(entry.highlightable);
      }
    });
  }

  private applyPartExplodeTransform(part: LabPartHandle): void {
    const gT = this.currentGlobalExplode;
    // Assembly separates mostly during 0..0.58 of global explode (unless isolated)
    const assemblyFactor = this.isolatedPartId ? 0 : Math.min(1, gT / 0.58);
    const easedAssembly = 1 - Math.pow(1 - assemblyFactor, 3);

    part.root.position
      .copy(part.assemblyBasePos)
      .addScaledVector(part.assemblyExplodeOffset, easedAssembly);

    // Internal sub-assembly explode responds to BOTH global explode (stage 2: 0.35..1.0) AND local slider
    const globalInternalT = THREE.MathUtils.clamp((gT - 0.35) / 0.65, 0, 1);
    const combinedInternalT = Math.max(globalInternalT, part.localExplode);

    for (const sub of part.subExplodes) {
      const start = sub.startT ?? 0;
      const end = sub.endT ?? 1;
      const localT = THREE.MathUtils.clamp((combinedInternalT - start) / Math.max(0.001, end - start), 0, 1);
      const smooth = localT * localT * (3 - 2 * localT);
      sub.object.position.copy(sub.basePos).addScaledVector(sub.offset, smooth);
      if (sub.rotOffset && sub.baseRot) {
        sub.object.rotation.set(
          sub.baseRot.x + sub.rotOffset.x * smooth,
          sub.baseRot.y + sub.rotOffset.y * smooth,
          sub.baseRot.z + sub.rotOffset.z * smooth
        );
      }
    }
  }

  public setPaused(paused: boolean): void {
    this.paused = paused;
    if (!paused) {
      this.lastTime = performance.now();
    }
  }

  public start(): void {
    this.onResize();
    this.lastTime = performance.now();
    const tick = (now: number) => {
      this.animationFrameId = requestAnimationFrame(tick);
      if (this.paused) return;
      const dt = Math.min((now - this.lastTime) / 1000, 0.05);
      this.lastTime = now;
      this.totalElapsed += dt;

      // Smooth explode interpolation
      if (Math.abs(this.targetGlobalExplode - this.currentGlobalExplode) > 0.0005) {
        this.currentGlobalExplode = THREE.MathUtils.lerp(
          this.currentGlobalExplode,
          this.targetGlobalExplode,
          Math.min(1, dt * 8.5)
        );
        for (const p of this.parts.values()) {
          this.applyPartExplodeTransform(p);
        }
      }

      // Smooth camera flight (instant snap when smoothCamera is disabled)
      if (this.flight.active) {
        if (!workspaceSettings.get().smoothCamera) {
          this.camera.position.copy(this.flight.endPos);
          this.controls.target.copy(this.flight.endTarget);
          this.flight.active = false;
        } else {
          this.flight.elapsed += dt;
          const u = Math.min(1, this.flight.elapsed / this.flight.duration);
          const ease = 1 - Math.pow(1 - u, 3);
          this.camera.position.lerpVectors(this.flight.startPos, this.flight.endPos, ease);
          this.controls.target.lerpVectors(this.flight.startTarget, this.flight.endTarget, ease);
          if (u >= 1) this.flight.active = false;
        }
      }

      this.controls.update();

      // Run subsystem simulation hooks
      for (const hook of this.frameHooks) {
        hook(dt, this.totalElapsed);
      }

      this.renderer.render(this.scene, this.camera);
      this.labelRenderer.render(this.scene, this.camera);
      this.studioCtrl.tick(dt, this.labelsVisible);
    };
    this.animationFrameId = requestAnimationFrame(tick);
  }

  private raycastPartAt(clientX: number, clientY: number): string | null {
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointerNDC.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this.pointerNDC.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(this.pointerNDC, this.camera);

    const hits = this.raycaster.intersectObjects(this.systemRoot.children, true);
    for (const hit of hits) {
      if (!hit.object.visible) continue;
      // Ignore clipped-away surface points when clipping plane is active
      if (this.clipAxis !== 'off' && this.clippingPlane.distanceToPoint(hit.point) < 0) {
        continue;
      }
      let cur: THREE.Object3D | null = hit.object;
      while (cur) {
        if (typeof cur.userData.partId === 'string') {
          const p = this.parts.get(cur.userData.partId);
          if (p && p.visible) return p.id;
        }
        cur = cur.parent;
      }
    }
    return null;
  }

  private readonly onPointerDown = (e: PointerEvent): void => {
    this.pointerDownPos = { x: e.clientX, y: e.clientY };
  };

  private readonly onPointerUp = (e: PointerEvent): void => {
    const dx = e.clientX - this.pointerDownPos.x;
    const dy = e.clientY - this.pointerDownPos.y;
    if (dx * dx + dy * dy > 25) return; // Dragged camera, not a click
    const hitId = this.raycastPartAt(e.clientX, e.clientY);
    this.selectPart(hitId);
  };

  private readonly onPointerMove = (e: PointerEvent): void => {
    const hitId = this.raycastPartAt(e.clientX, e.clientY);
    if (hitId !== this.hoveredPartId) {
      const prev = this.hoveredPartId;
      this.hoveredPartId = hitId;
      if (prev) this.refreshPartHighlight(prev);
      if (hitId) this.refreshPartHighlight(hitId);
      this.renderer.domElement.style.cursor = hitId ? 'pointer' : 'grab';
    }
    this.callbacks.onHoverPart(hitId, e.clientX, e.clientY);
  };

  private readonly onPointerLeave = (): void => {
    if (this.hoveredPartId) {
      const prev = this.hoveredPartId;
      this.hoveredPartId = null;
      this.refreshPartHighlight(prev);
    }
    this.callbacks.onHoverPart(null, 0, 0);
  };

  private readonly onResize = (): void => {
    const width = Math.max(this.container.clientWidth, 1);
    const height = Math.max(this.container.clientHeight, 1);
    const aspect = width / height;
    this.camera.aspect = aspect;
    this.camera.fov = aspect < 1 ? Math.min(66, 42 / Math.max(0.62, aspect)) : 42;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
    this.labelRenderer.setSize(width, height);
  };

  public dispose(): void {
    cancelAnimationFrame(this.animationFrameId);
    window.removeEventListener('resize', this.onResize);
    this.renderer.domElement.removeEventListener('pointerdown', this.onPointerDown);
    this.renderer.domElement.removeEventListener('pointerup', this.onPointerUp);
    this.renderer.domElement.removeEventListener('pointermove', this.onPointerMove);
    this.renderer.domElement.removeEventListener('pointerleave', this.onPointerLeave);
    this.materials.dispose();
    this.renderer.dispose();
  }
}
