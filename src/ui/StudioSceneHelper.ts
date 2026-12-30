import * as THREE from 'three';
import type { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { resolveLabelCollisions } from './LabelCollisionAvoidance';
import { ViewCubeGizmo } from './ViewCubeGizmo';
import { workspaceSettings, type WorkspacePreferences } from './WorkspaceSettings';

/**
 * Shared Industrial 3D Studio Helper applied across ALL 5 Three.js engines:
 * - Studio Background presets: Dark Studio / Light Studio / Engineering Grid
 * - Render Quality presets: Performance / Balanced / High
 * - Interactive 3D ViewCube & Coordinate Axis Triad
 * - Auto-collision-avoiding 2D callout labels
 * - Page-visibility battery/CPU saver when browser tab is unfocused
 */
export class StudioSceneController {
  private readonly scene: THREE.Scene;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly labelLayer: HTMLElement;
  public readonly viewCube: ViewCubeGizmo;
  private gridHelper: THREE.GridHelper | null = null;
  private shadowFloor: THREE.Mesh | null = null;
  private cycloramaDisc: THREE.Mesh | null = null;
  private axisGuide: THREE.AxesHelper | null = null;
  private readonly keyLight?: THREE.DirectionalLight;
  private labelAccum = 0;
  private readonly unsub: () => void;

  // Lightweight FPS tracker for optional footer performance display
  private fpsFrames = 0;
  private fpsAccum = 0;
  public currentFps = 60;
  public currentFrameMs = 16.6;

  constructor(opts: {
    container: HTMLElement;
    scene: THREE.Scene;
    renderer: THREE.WebGLRenderer;
    labelLayer: HTMLElement;
    camera: THREE.PerspectiveCamera;
    controls: OrbitControls;
    defaultPos: THREE.Vector3;
    defaultTarget: THREE.Vector3;
    gridY?: number;
    gridSize?: number;
    keyLight?: THREE.DirectionalLight;
  }) {
    this.scene = opts.scene;
    this.renderer = opts.renderer;
    this.labelLayer = opts.labelLayer;
    this.keyLight = opts.keyLight;

    const floorY = opts.gridY ?? -0.58;

    // Seamless infinite-blend studio shadow catcher (ZERO circular cliff seam!)
    const shadowMat = new THREE.ShadowMaterial({ opacity: 0.36 });
    this.shadowFloor = new THREE.Mesh(new THREE.PlaneGeometry(120, 120), shadowMat);
    this.shadowFloor.rotation.x = -Math.PI / 2;
    this.shadowFloor.position.y = floorY;
    this.shadowFloor.receiveShadow = true;
    this.scene.add(this.shadowFloor);

    // Subtle radial photography cyclorama vignette that fades smoothly to 0 alpha at outer edge
    const cycTex = this.createRadialCycloramaTexture();
    const cycMat = new THREE.MeshBasicMaterial({
      map: cycTex,
      transparent: true,
      opacity: 0.24,
      depthWrite: false,
    });
    this.cycloramaDisc = new THREE.Mesh(new THREE.PlaneGeometry(26, 26), cycMat);
    this.cycloramaDisc.rotation.x = -Math.PI / 2;
    this.cycloramaDisc.position.y = floorY - 0.004;
    this.scene.add(this.cycloramaDisc);

    this.gridHelper = new THREE.GridHelper(
      opts.gridSize ?? 24,
      opts.gridSize ?? 24,
      0x475569,
      0x272e38
    );
    this.gridHelper.position.y = floorY + 0.002;
    const gm = this.gridHelper.material as THREE.LineBasicMaterial | THREE.LineBasicMaterial[];
    const setGridTransparent = (m: THREE.Material) => {
      m.transparent = true;
      m.opacity = 0.55;
      m.depthWrite = false;
    };
    if (Array.isArray(gm)) gm.forEach(setGridTransparent);
    else setGridTransparent(gm);
    this.gridHelper.visible = false;
    this.scene.add(this.gridHelper);

    this.axisGuide = new THREE.AxesHelper(2.4);
    this.axisGuide.position.set(0, floorY + 0.006, 0);
    this.axisGuide.visible = false;
    this.scene.add(this.axisGuide);

    this.viewCube = new ViewCubeGizmo(
      opts.container,
      opts.camera,
      opts.controls,
      opts.defaultPos,
      opts.defaultTarget
    );

    this.applyPrefs(workspaceSettings.get());
    this.unsub = workspaceSettings.subscribe((p) => this.applyPrefs(p));
  }

  private createRadialCycloramaTexture(): THREE.CanvasTexture {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 256;
    const ctx = c.getContext('2d')!;
    const g = ctx.createRadialGradient(128, 128, 6, 128, 128, 124);
    g.addColorStop(0, 'rgba(255,255,255,0.9)');
    g.addColorStop(0.45, 'rgba(255,255,255,0.28)');
    g.addColorStop(0.82, 'rgba(255,255,255,0.04)');
    g.addColorStop(1, 'rgba(255,255,255,0.0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 256, 256);
    const tex = new THREE.CanvasTexture(c);
    tex.needsUpdate = true;
    return tex;
  }

  public applyPrefs(p: WorkspacePreferences): void {
    // 1. Studio Background (Seamless Dark Studio / Light Studio / Engineering Analysis Grid)
    const cycMat = this.cycloramaDisc?.material as THREE.MeshBasicMaterial | undefined;
    const shMat = this.shadowFloor?.material as THREE.ShadowMaterial | undefined;
    if (p.studioBg === 'light') {
      this.scene.background = new THREE.Color(0xe7ebf0);
      this.scene.fog = new THREE.FogExp2(0xe7ebf0, 0.011);
      this.renderer.toneMappingExposure = 1.05;
      if (cycMat) { cycMat.color.setHex(0xffffff); cycMat.opacity = 0.42; }
      if (shMat) shMat.opacity = 0.22;
      if (this.gridHelper) this.gridHelper.visible = false;
      if (this.axisGuide) this.axisGuide.visible = false;
    } else if (p.studioBg === 'grid') {
      const col = p.theme === 'light' ? 0xdde3ea : 0x14171c;
      this.scene.background = new THREE.Color(col);
      this.scene.fog = new THREE.FogExp2(col, 0.012);
      this.renderer.toneMappingExposure = 1.08;
      if (cycMat) { cycMat.color.setHex(p.theme === 'light' ? 0xffffff : 0x3b4858); cycMat.opacity = 0.16; }
      if (shMat) shMat.opacity = p.theme === 'light' ? 0.20 : 0.36;
      if (this.gridHelper) {
        this.gridHelper.visible = true;
        const gm = this.gridHelper.material as THREE.Material | THREE.Material[];
        const op = Math.max(0.1, Math.min(1, p.gridOpacity ?? 0.55));
        if (Array.isArray(gm)) gm.forEach((m) => { m.opacity = op; });
        else gm.opacity = op;
      }
      if (this.axisGuide) this.axisGuide.visible = true;
    } else {
      this.scene.background = new THREE.Color(0x14171c);
      this.scene.fog = new THREE.FogExp2(0x14171c, 0.014);
      this.renderer.toneMappingExposure = 1.1;
      if (cycMat) { cycMat.color.setHex(0x4b5869); cycMat.opacity = 0.20; }
      if (shMat) shMat.opacity = 0.42;
      if (this.gridHelper) this.gridHelper.visible = false;
      if (this.axisGuide) this.axisGuide.visible = false;
    }

    // 2. Render Quality (PixelRatio & Shadow Map Resolution)
    this.renderer.setPixelRatio(workspaceSettings.getPixelRatioCap());
    if (this.keyLight) {
      const sz = workspaceSettings.getShadowMapSize();
      if (this.keyLight.shadow.mapSize.x !== sz) {
        this.keyLight.shadow.mapSize.set(sz, sz);
        this.keyLight.shadow.map?.dispose();
        this.keyLight.shadow.map = null;
      }
      this.keyLight.castShadow = p.quality !== 'performance';
    }
  }

  public tick(dt: number, labelsVisible: boolean): void {
    this.viewCube.update(dt);

    // Track FPS smoothly at ~2Hz
    this.fpsFrames++;
    this.fpsAccum += dt;
    if (this.fpsAccum >= 0.5) {
      this.currentFps = Math.round(this.fpsFrames / this.fpsAccum);
      this.currentFrameMs = (this.fpsAccum / Math.max(1, this.fpsFrames)) * 1000;
      this.fpsFrames = 0;
      this.fpsAccum = 0;
      const perfEl = document.getElementById('global-perf-readout');
      if (perfEl) {
        const show = workspaceSettings.get().showPerf;
        perfEl.classList.toggle('hidden', !show);
        if (show) {
          perfEl.textContent = `${this.currentFps} FPS · ${this.currentFrameMs.toFixed(1)} ms`;
        }
      }
    }

    if (labelsVisible) {
      this.labelAccum += dt;
      if (this.labelAccum >= 0.22) {
        this.labelAccum = 0;
        resolveLabelCollisions(this.labelLayer, 20);
      }
    }
  }

  public dispose(): void {
    this.unsub();
    this.viewCube.dispose();
    if (this.gridHelper) {
      this.scene.remove(this.gridHelper);
      this.gridHelper.geometry.dispose();
      const gm = this.gridHelper.material;
      if (Array.isArray(gm)) gm.forEach((m) => m.dispose());
      else gm.dispose();
    }
    if (this.shadowFloor) {
      this.scene.remove(this.shadowFloor);
      this.shadowFloor.geometry.dispose();
      (this.shadowFloor.material as THREE.Material).dispose();
    }
    if (this.cycloramaDisc) {
      this.scene.remove(this.cycloramaDisc);
      this.cycloramaDisc.geometry.dispose();
      const m = this.cycloramaDisc.material as THREE.MeshBasicMaterial;
      m.map?.dispose();
      m.dispose();
    }
    if (this.axisGuide) {
      this.scene.remove(this.axisGuide);
      this.axisGuide.dispose();
    }
  }
}

/**
 * Restrained CAD Edge-Contour Highlight:
 * Adds crisp steel-blue (#56A8F5) architectural edge lines around selected/hovered
 * mechanical parts instead of tinting the whole solid mesh into a flat neon color.
 */
const EDGE_OUTLINE_TAG = '__v31_cad_outline';

export function setRestrainedContourOutline(
  root: THREE.Object3D,
  mode: 'none' | 'hover' | 'selected'
): void {
  // Remove previous outlines cleanly
  const toRemove: THREE.Object3D[] = [];
  root.traverse((obj) => {
    if (obj.userData[EDGE_OUTLINE_TAG]) toRemove.push(obj);
  });
  for (const old of toRemove) {
    old.parent?.remove(old);
    if (old instanceof THREE.LineSegments) {
      old.geometry.dispose();
      (old.material as THREE.Material).dispose();
    }
  }

  if (mode === 'none') return;

  const lineMat = new THREE.LineBasicMaterial({
    color: mode === 'selected' ? 0x56a8f5 : 0x8bbef5,
    transparent: true,
    opacity: mode === 'selected' ? 0.72 : 0.36,
    depthTest: true,
  });

  const meshes: THREE.Mesh[] = [];
  root.traverse((obj) => {
    if (obj instanceof THREE.Mesh && obj.geometry && obj.visible) {
      meshes.push(obj);
    }
  });

  for (const mesh of meshes.slice(0, 28)) {
    const edges = new THREE.EdgesGeometry(mesh.geometry, 24);
    const lines = new THREE.LineSegments(edges, lineMat.clone());
    lines.userData[EDGE_OUTLINE_TAG] = true;
    lines.raycast = () => {};
    lines.scale.setScalar(1.003);
    mesh.add(lines);
  }
  lineMat.dispose();
}
