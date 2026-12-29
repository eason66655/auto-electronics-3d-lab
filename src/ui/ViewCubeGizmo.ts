import * as THREE from 'three';
import type { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { workspaceSettings } from './WorkspaceSettings';

export type ViewPreset = 'iso' | 'front' | 'top' | 'right' | 'left';

/**
 * Interactive Industrial 3D Orientation Gizmo & ViewCube (Blender / Fusion style):
 * - Displays real-time XYZ coordinate triad projected from active Three.js camera
 * - Clickable orthographic/isometric camera snap buttons (ISO / 顶 / 正 / 右)
 * - Smooth animated transition (respects workspaceSettings.smoothCamera!)
 */
export class ViewCubeGizmo {
  private readonly el: HTMLElement;
  private readonly svgEl: SVGSVGElement;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly controls: OrbitControls;
  private readonly defaultPos: THREE.Vector3;
  private readonly defaultTarget: THREE.Vector3;

  private readonly tmpQuat = new THREE.Quaternion();
  private readonly axes = [
    { label: 'X', vec: new THREE.Vector3(1, 0, 0), color: '#E46767' },
    { label: 'Y', vec: new THREE.Vector3(0, 1, 0), color: '#58BE92' },
    { label: 'Z', vec: new THREE.Vector3(0, 0, 1), color: '#56A8F5' },
  ];

  private anim: {
    t: number;
    dur: number;
    p0: THREE.Vector3;
    p1: THREE.Vector3;
    t0: THREE.Vector3;
    t1: THREE.Vector3;
  } | null = null;

  constructor(
    container: HTMLElement,
    camera: THREE.PerspectiveCamera,
    controls: OrbitControls,
    defaultPos: THREE.Vector3,
    defaultTarget: THREE.Vector3
  ) {
    this.camera = camera;
    this.controls = controls;
    this.defaultPos = defaultPos.clone();
    this.defaultTarget = defaultTarget.clone();

    this.el = document.createElement('div');
    this.el.className = 'viewcube-widget';
    this.el.innerHTML = `
      <div class="viewcube-triad" title="坐标轴朝向 · 点击视角按钮切换视图">
        <svg class="viewcube-svg" viewBox="0 0 84 84" width="76" height="76" aria-label="3D坐标轴"></svg>
      </div>
      <div class="viewcube-btns">
        <button type="button" class="vc-btn" data-vc="iso" title="默认等轴测视角">等轴</button>
        <button type="button" class="vc-btn" data-vc="top" title="正俯视视角">顶</button>
        <button type="button" class="vc-btn" data-vc="front" title="正前视角">前</button>
        <button type="button" class="vc-btn" data-vc="right" title="右侧视角">右</button>
      </div>
    `;
    this.svgEl = this.el.querySelector('svg')!;
    container.appendChild(this.el);

    this.el.querySelectorAll<HTMLButtonElement>('[data-vc]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.snapTo(btn.dataset.vc as ViewPreset);
      });
    });

    // Cancel camera tween if user manually grabs OrbitControls
    controls.addEventListener('start', () => {
      this.anim = null;
    });
  }

  public snapTo(preset: ViewPreset): void {
    const dist = Math.max(2.5, this.camera.position.distanceTo(this.controls.target));
    const target = this.defaultTarget.clone();
    let endPos = this.defaultPos.clone();

    if (preset === 'top') {
      endPos = target.clone().add(new THREE.Vector3(0, dist, 0.01));
    } else if (preset === 'front') {
      endPos = target.clone().add(new THREE.Vector3(0, dist * 0.12, dist));
    } else if (preset === 'right') {
      endPos = target.clone().add(new THREE.Vector3(dist, dist * 0.12, 0));
    } else if (preset === 'left') {
      endPos = target.clone().add(new THREE.Vector3(-dist, dist * 0.12, 0));
    }

    if (!workspaceSettings.get().smoothCamera) {
      this.camera.position.copy(endPos);
      this.controls.target.copy(target);
      this.controls.update();
      this.anim = null;
      return;
    }

    this.anim = {
      t: 0,
      dur: 0.36,
      p0: this.camera.position.clone(),
      p1: endPos,
      t0: this.controls.target.clone(),
      t1: target,
    };
  }

  public update(dt: number): void {
    if (this.anim) {
      this.anim.t = Math.min(1, this.anim.t + dt / this.anim.dur);
      const s = 1 - Math.pow(1 - this.anim.t, 3);
      this.camera.position.lerpVectors(this.anim.p0, this.anim.p1, s);
      this.controls.target.lerpVectors(this.anim.t0, this.anim.t1, s);
      this.controls.update();
      if (this.anim.t >= 1) this.anim = null;
    }

    // Project camera-space XYZ unit vectors cleanly
    this.tmpQuat.copy(this.camera.quaternion).invert();
    const cx = 42;
    const cy = 42;
    const r = 27;

    const projected = this.axes.map((a) => {
      const v = a.vec.clone().applyQuaternion(this.tmpQuat);
      return {
        label: a.label,
        color: a.color,
        x: cx + v.x * r,
        y: cy - v.y * r,
        z: v.z,
      };
    });
    projected.sort((a, b) => a.z - b.z);

    let markup = `<circle cx="${cx}" cy="${cy}" r="34" class="vc-ring"/>`;
    for (const p of projected) {
      const op = p.z < -0.25 ? 0.48 : 0.96;
      markup += `
        <line x1="${cx}" y1="${cy}" x2="${p.x.toFixed(1)}" y2="${p.y.toFixed(1)}" stroke="${p.color}" stroke-width="1.8" stroke-opacity="${op}" stroke-linecap="round"/>
        <circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="7.5" fill="${p.color}" fill-opacity="${op}"/>
        <text x="${p.x.toFixed(1)}" y="${(p.y + 3).toFixed(1)}" text-anchor="middle" fill="#101214" font-size="8.5" font-weight="700" font-family="var(--font-mono)">${p.label}</text>
      `;
    }
    this.svgEl.innerHTML = markup;
  }

  public dispose(): void {
    this.el.remove();
  }
}
