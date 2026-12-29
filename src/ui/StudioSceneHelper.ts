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

    this.gridHelper = new THREE.GridHelper(
      opts.gridSize ?? 22,
      opts.gridSize ?? 22,
      0x3b4856,
      0x222830
    );
    this.gridHelper.position.y = opts.gridY ?? -0.58;
    this.gridHelper.visible = false;
    this.scene.add(this.gridHelper);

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

  public applyPrefs(p: WorkspacePreferences): void {
    // 1. Studio Background (Dark Graphite / Light Cyclorama / Engineering Grid)
    if (p.studioBg === 'light') {
      this.scene.background = new THREE.Color(0xe6eaef);
      this.scene.fog = new THREE.FogExp2(0xe6eaef, 0.012);
      this.renderer.toneMappingExposure = 1.06;
      if (this.gridHelper) this.gridHelper.visible = false;
    } else if (p.studioBg === 'grid') {
      const col = p.theme === 'light' ? 0xdde3ea : 0x13161a;
      this.scene.background = new THREE.Color(col);
      this.scene.fog = new THREE.FogExp2(col, 0.011);
      this.renderer.toneMappingExposure = 1.1;
      if (this.gridHelper) this.gridHelper.visible = true;
    } else {
      this.scene.background = new THREE.Color(0x13161a);
      this.scene.fog = new THREE.FogExp2(0x13161a, 0.015);
      this.renderer.toneMappingExposure = 1.12;
      if (this.gridHelper) this.gridHelper.visible = false;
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
      (this.gridHelper.material as THREE.Material).dispose();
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
