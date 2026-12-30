import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { COMPONENT_CATALOG, COMPONENT_LIST } from '../catalog/componentCatalog';
import { ALL_EXPERIMENTS } from '../catalog/allExperiments';
import {
  buildComponentVisual,
  CircuitMaterials,
  type BuiltComponentVisual,
} from '../scene/ComponentMeshFactory';
import { evalLdrResistance, evalNtcResistance } from '../solver/CircuitSolver';
import { icon } from '../../ui/icons';
import { renderFormulaHtml } from '../../ui/mathFormat';
import { workspaceSettings } from '../../ui/WorkspaceSettings';
import type { ComponentType, PlacedComponent } from '../types';
import {
  getComponentKnowledge,
  getInternalStructureSvg,
  getStandardSchematicSvg,
  type ComponentKnowledgeEntry,
  type DynamicDemoKind,
} from './componentKnowledge';

export interface KnowledgeModalCallbacks {
  onAddToBench?: (type: ComponentType) => void;
  onLaunchExperiment?: (expId: string) => void;
}

/**
 * Interactive 36-Component Engineering Knowledge Card Modal.
 * Features a live rotatable/zoomable Three.js 3D preview (reusing ComponentMeshFactory),
 * verified licensed Wikimedia Commons physical photos (or honest 待补充 notice),
 * IEC/GB circuit symbols, internal cutaway diagrams, and an interactive dynamic physics demo!
 */
export class ComponentKnowledgeModal {
  private readonly callbacks: KnowledgeModalCallbacks;
  private overlayEl: HTMLDivElement | null = null;
  private currentType: ComponentType = 'resistor';

  // Dedicated 3D Preview Renderer (cleanly created on open & disposed on close!)
  private renderer: THREE.WebGLRenderer | null = null;
  private scene: THREE.Scene | null = null;
  private camera: THREE.PerspectiveCamera | null = null;
  private controls: OrbitControls | null = null;
  private mats: CircuitMaterials | null = null;
  private activeVisual: BuiltComponentVisual | null = null;
  private rafId = 0;
  private autoRotate = true;
  private is3dExpanded = false;
  private hoveredPinId: string | null = null;

  // Dynamic working-process canvas demo state
  private demoPhase = 0;
  private demoParam1 = 50;
  private demoParam2 = 50;
  private demoToggleA = true;
  private demoToggleB = false;
  private demoSelect = 'AND';
  private demoCanvas: HTMLCanvasElement | null = null;
  private demoReadoutEl: HTMLElement | null = null;

  constructor(callbacks: KnowledgeModalCallbacks = {}) {
    this.callbacks = callbacks;
  }

  public open(type: ComponentType): void {
    this.currentType = type;
    if (!this.overlayEl) {
      this.createOverlay();
    }
    this.overlayEl!.classList.remove('hidden');
    this.renderCard(type);
  }

  public close(): void {
    this.stopAndDispose3D();
    if (this.overlayEl) {
      this.overlayEl.classList.add('hidden');
    }
  }

  private createOverlay(): void {
    const el = document.createElement('div');
    el.id = 'kn-modal-overlay';
    el.className = 'kn-modal-overlay hidden';
    el.addEventListener('click', (e) => {
      if (e.target === el) this.close();
    });
    document.body.appendChild(el);
    this.overlayEl = el;

    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && this.overlayEl && !this.overlayEl.classList.contains('hidden')) {
        this.close();
      }
    });
  }

  private renderCard(type: ComponentType): void {
    if (!this.overlayEl) return;
    this.stopAndDispose3D();

    const kn = getComponentKnowledge(type);
    this.resetDemoDefaults(kn.demoKind);
    this.is3dExpanded = false;
    this.hoveredPinId = null;

    const def = COMPONENT_CATALOG[type];
    const isFav = workspaceSettings.get().favorites.includes(type);

    // Cross-jump related components (same category + closely paired devices)
    const relatedComps = COMPONENT_LIST.filter(
      (c) => c.type !== type && c.category === def.category
    ).slice(0, 6);

    // Related experiments using this component
    const relatedExps = ALL_EXPERIMENTS.filter((exp) =>
      exp.circuit.components.some((c) => c.type === type)
    ).slice(0, 8);

    const optionsHtml = COMPONENT_LIST.map(
      (c) =>
        `<option value="${c.type}" ${c.type === type ? 'selected' : ''}>[${c.categoryLabel}] ${c.name} (${c.shortCode})</option>`
    ).join('');

    const photoHtml = kn.realPhoto
      ? `
        <div class="kn-photo-frame kn-photo-zoomable" id="kn-photo-zoom-trigger" title="点击放大查看高清实物图">
          <img
            src="${kn.realPhoto.imageUrl}"
            alt="${kn.cnName} 实物照片"
            loading="lazy"
            referrerpolicy="no-referrer"
            onerror="this.style.display='none';this.nextElementSibling.classList.remove('hidden');"
          />
          <div class="kn-photo-fallback hidden">
            <strong>实物图加载受限（网络或跨域拦截）</strong>
            <p>请点击下方链接直达 Wikimedia Commons 查看原图，或拖拽右侧实时 3D 模型观察。</p>
          </div>
          <span class="kn-photo-zoom-badge">点击放大</span>
        </div>
        <div class="kn-photo-meta">
          <span class="kn-license-badge">${kn.realPhoto.license}</span>
          <span class="kn-photo-cap" title="${kn.realPhoto.caption}">${kn.realPhoto.caption}</span>
          <a href="${kn.realPhoto.pageUrl}" target="_blank" rel="noopener noreferrer" class="kn-source-link">
            来源: ${kn.realPhoto.attribution} ↗
          </a>
        </div>
      `
      : `
        <div class="kn-photo-pending">
          <span class="kn-pending-badge">实物照片 · 待补充</span>
          <p>${kn.photoPendingReason || '暂未收录可核验明确自由许可的实物照片（严格禁止使用 AI 生成图替代）。'}</p>
          <small>请拖拽旋转右侧可交互 3D 结构模型，或查阅下方原厂数据手册。</small>
        </div>
      `;

    const pinsHtml = kn.pinGuide
      .map((p, idx) => {
        const pinObj = def.pins[idx];
        const pinIdAttr = pinObj ? `data-pin-id="${pinObj.id}"` : '';
        return `
        <tr class="kn-pin-row" ${pinIdAttr} title="悬停联动高亮右侧 3D 元件对应引脚">
          <td class="kn-col-pin"><span class="kn-pin-chip">${p.name}</span></td>
          <td class="kn-col-role">${p.role}</td>
          <td class="kn-col-desc">${p.desc}</td>
        </tr>`;
      })
      .join('');

    const modelsHtml = kn.commonModels
      .map(
        (m) => `
        <div class="kn-model-row">
          <div>
            <strong>${m.model}</strong> <span class="kn-mfr">(${m.manufacturer})</span>
            <div class="kn-model-specs">${m.specs}</div>
          </div>
          ${
            m.datasheetUrl
              ? `<a href="${m.datasheetUrl}" target="_blank" rel="noopener noreferrer" class="kn-ds-link">官方手册 PDF ↗</a>`
              : `<span class="kn-ds-none">通用工业规格</span>`
          }
        </div>`
      )
      .join('');

    const appsHtml = kn.autoApplications.map((a) => `<li>${a}</li>`).join('');
    const dmmHtml = kn.dmmTestSteps.map((s) => `<li>${s}</li>`).join('');
    const failHtml = kn.failureModes
      .map(
        (f) => `
        <div class="kn-fail-item">
          <div class="kn-fail-cause"><strong>常见原因：</strong>${f.cause}</div>
          <div class="kn-fail-sym"><strong>故障表现：</strong>${f.symptom}</div>
        </div>`
      )
      .join('');

    const relatedCompsHtml = relatedComps
      .map(
        (rc) =>
          `<button type="button" class="kn-xref-chip" data-jump-comp="${rc.type}">${rc.name} <small>${rc.shortCode}</small></button>`
      )
      .join('');

    const relatedExpsHtml = relatedExps.length
      ? relatedExps
          .map(
            (ex) =>
              `<button type="button" class="kn-exp-chip" data-launch-exp="${ex.id}"><b>实验 ${String(ex.index).padStart(2, '0')}</b> ${ex.title} →</button>`
          )
          .join('')
      : `<span class="kn-xref-empty">该元件可用于自由实验台或排故工单自由搭建</span>`;

    this.overlayEl.innerHTML = `
      <div class="kn-modal-dialog" role="dialog" aria-modal="true" aria-label="${kn.cnName} 电子元件知识卡片">
        <header class="kn-modal-header">
          <div class="kn-title-wrap">
            <span class="kn-cat-pill">${kn.categoryLabel}</span>
            <div>
              <h2>${kn.cnName}</h2>
              <div class="kn-en-name">${kn.enName}</div>
            </div>
          </div>
          <div class="kn-header-controls">
            <button type="button" class="seg-btn ${isFav ? 'active' : ''}" id="kn-btn-fav" title="收藏/取消收藏该元件">${isFav ? '★ 已收藏' : '☆ 收藏'}</button>
            <select id="kn-comp-switcher" class="kn-switcher" title="切换查看 36 种电子元件">${optionsHtml}</select>
            ${
              this.callbacks.onAddToBench
                ? `<button class="action-btn primary" id="kn-btn-add">＋ 放到实验台</button>`
                : ''
            }
            <button class="kn-close-btn" id="kn-btn-close" title="关闭 (ESC)">✕</button>
          </div>
        </header>

        <div class="kn-modal-body">
          <!-- Row 1: Real Licensed Photo + Live 3D Rotatable Model -->
          <div class="kn-grid-2" id="kn-media-grid">
            <section class="kn-card" id="kn-photo-card">
              <div class="kn-card-head">
                <h3>${icon('camera', 13)} 真实实物照片 <small>(Wikimedia Commons 实拍/许可溯源)</small></h3>
              </div>
              ${photoHtml}
            </section>

            <section class="kn-card" id="kn-3d-card">
              <div class="kn-card-head">
                <h3>${icon('cube3d', 13)} 可交互 3D 结构模型 <small>(悬停下方引脚表可联动高亮)</small></h3>
                <div class="kn-3d-tools">
                  <button type="button" class="seg-btn active" id="kn-3d-spin">旋转</button>
                  <button type="button" class="seg-btn" id="kn-3d-expand" title="展开/还原独立大尺寸 3D 检视视图">放大视图</button>
                  <button type="button" class="seg-btn" id="kn-3d-reset">复位</button>
                </div>
              </div>
              <div class="kn-3d-viewport" id="kn-3d-viewport"></div>
            </section>
          </div>

          <!-- Row 2: Standard Circuit Symbol + Internal Structure Cutaway -->
          <div class="kn-grid-2">
            <section class="kn-card">
              <div class="kn-card-head"><h3>${icon('schematic2d', 13)} 标准电路符号 (GB/IEC)</h3></div>
              <div class="kn-diagram-box">${getStandardSchematicSvg(type)}</div>
            </section>

            <section class="kn-card">
              <div class="kn-card-head"><h3>${icon('layers', 13)} 内部结构示意图</h3></div>
              <div class="kn-diagram-box">${getInternalStructureSvg(type)}</div>
              <p class="kn-struct-note">${kn.internalStructureNote}</p>
            </section>
          </div>

          <!-- Row 3: Pin Table (Hover -> 3D Pin Highlight!) + Vocational 3-Tier Principle & KaTeX Formula -->
          <div class="kn-grid-2">
            <section class="kn-card">
              <div class="kn-card-head">
                <h3>${icon('pin', 13)} 引脚名称与功能定义 <small>(鼠标移至行上联动高亮 3D 引脚)</small></h3>
              </div>
              <div class="kn-table-scroll">
                <table class="kn-pin-table">
                  <thead><tr><th class="kn-col-pin">引脚</th><th class="kn-col-role">角色</th><th>电气功能说明</th></tr></thead>
                  <tbody>${pinsHtml}</tbody>
                </table>
              </div>
            </section>

            <section class="kn-card">
              <div class="kn-card-head"><h3>${icon('bookOpen', 13)} 直观工作原理与核心公式</h3></div>
              <div class="kn-tier-lbl">① 直观工作过程</div>
              <p class="kn-plain-text">${kn.plainPrinciple}</p>
              <div class="kn-tier-lbl">② 工程定义与数学公式</div>
              <div class="kn-formula-box kn-katex-box">${renderFormulaHtml(kn.keyFormula)}</div>
            </section>
          </div>

          <!-- Row 4: Live Interactive Dynamic Working-Process Demo -->
          <section class="kn-card kn-demo-card">
            <div class="kn-card-head">
              <h3>${icon('activity', 13)} 动态工作过程交互演示 <small>${kn.demoTitle}</small></h3>
              <span class="kn-demo-readout" id="kn-demo-readout">实时计算中...</span>
            </div>
            <div class="kn-demo-layout">
              <canvas id="kn-demo-canvas" width="520" height="170"></canvas>
              <div class="kn-demo-controls" id="kn-demo-controls">${this.buildDemoControlsHtml(kn)}</div>
            </div>
          </section>

          <!-- Row 5: Models & Datasheets + Automotive Applications -->
          <div class="kn-grid-2">
            <section class="kn-card">
              <div class="kn-card-head"><h3>${icon('fileText', 13)} 常见工业/车规型号与数据手册</h3></div>
              <div class="kn-model-list">${modelsHtml}</div>
            </section>

            <section class="kn-card">
              <div class="kn-card-head"><h3>${icon('chassis', 13)} ③ 实车汽车电子应用实例</h3></div>
              <ul class="kn-bullet-list">${appsHtml}</ul>
            </section>
          </div>

          <!-- Row 6: Multimeter Test Steps + Failure Modes -->
          <div class="kn-grid-2">
            <section class="kn-card">
              <div class="kn-card-head"><h3>${icon('dmm', 13)} 万用表实操检测方法</h3></div>
              <ol class="kn-step-list">${dmmHtml}</ol>
            </section>

            <section class="kn-card">
              <div class="kn-card-head"><h3>${icon('alertTriangle', 13)} 常见损坏原因与实车故障表现</h3></div>
              <div class="kn-fail-list">${failHtml}</div>
            </section>
          </div>

          <!-- Row 7: Cross-Jump Navigation & Related Experiments Quick Entry -->
          <div class="kn-grid-2">
            <section class="kn-card">
              <div class="kn-card-head"><h3>${icon('layers', 13)} 相关联知识点快速跳转</h3></div>
              <div class="kn-xref-cloud">${relatedCompsHtml}</div>
            </section>

            <section class="kn-card">
              <div class="kn-card-head"><h3>${icon('circuit', 13)} 关联实训实验快捷入口</h3></div>
              <div class="kn-xref-cloud">${relatedExpsHtml}</div>
            </section>
          </div>
        </div>

        <!-- Photo Zoom Lightbox -->
        <div class="kn-lightbox hidden" id="kn-photo-lightbox">
          <div class="kn-lightbox-inner">
            <button type="button" class="kn-close-btn kn-lb-close" id="kn-lb-close" title="关闭预览">✕</button>
            ${
              kn.realPhoto
                ? `<img src="${kn.realPhoto.imageUrl}" alt="${kn.cnName} 高清实物照片" referrerpolicy="no-referrer" />
                   <div class="kn-lb-cap">
                     <span class="kn-license-badge">${kn.realPhoto.license}</span>
                     <span>${kn.realPhoto.caption}</span>
                     <a href="${kn.realPhoto.pageUrl}" target="_blank" rel="noopener noreferrer" class="kn-source-link">Wikimedia 原页 ↗</a>
                   </div>`
                : ''
            }
          </div>
        </div>
      </div>
    `;

    // Wire events
    const photoImg = this.overlayEl.querySelector<HTMLImageElement>('.kn-photo-frame img');
    const photoFb = this.overlayEl.querySelector<HTMLElement>('.kn-photo-fallback');
    if (photoImg && photoFb) {
      const showFb = () => {
        photoImg.style.display = 'none';
        photoFb.classList.remove('hidden');
      };
      photoImg.addEventListener('error', showFb);
      if (photoImg.complete && photoImg.naturalWidth === 0) showFb();
    }

    // Photo Click-to-Zoom Lightbox
    const lightbox = this.overlayEl.querySelector<HTMLElement>('#kn-photo-lightbox');
    this.overlayEl.querySelector('#kn-photo-zoom-trigger')?.addEventListener('click', () => {
      if (photoImg && photoImg.style.display !== 'none') {
        lightbox?.classList.remove('hidden');
      }
    });
    this.overlayEl.querySelector('#kn-lb-close')?.addEventListener('click', () => lightbox?.classList.add('hidden'));
    lightbox?.addEventListener('click', (e) => {
      if (e.target === lightbox) lightbox.classList.add('hidden');
    });

    // Favorite Toggle
    const favBtn = this.overlayEl.querySelector<HTMLButtonElement>('#kn-btn-fav');
    favBtn?.addEventListener('click', () => {
      workspaceSettings.toggleFavorite(this.currentType);
      const nowFav = workspaceSettings.get().favorites.includes(this.currentType);
      favBtn.classList.toggle('active', nowFav);
      favBtn.textContent = nowFav ? '★ 已收藏' : '☆ 收藏';
    });

    // Cross-component Jump & Related Experiment Quick Launch
    this.overlayEl.querySelectorAll<HTMLButtonElement>('[data-jump-comp]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const next = btn.dataset.jumpComp as ComponentType;
        this.currentType = next;
        this.renderCard(next);
      });
    });
    this.overlayEl.querySelectorAll<HTMLButtonElement>('[data-launch-exp]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const expId = btn.dataset.launchExp!;
        this.close();
        this.callbacks.onLaunchExperiment?.(expId);
      });
    });

    // Pin Table Hover <-> 3D Pin Beacon Highlight
    this.overlayEl.querySelectorAll<HTMLTableRowElement>('.kn-pin-row[data-pin-id]').forEach((row) => {
      const pid = row.dataset.pinId!;
      row.addEventListener('mouseenter', () => {
        row.classList.add('active-pin');
        this.highlight3DPin(pid);
      });
      row.addEventListener('mouseleave', () => {
        row.classList.remove('active-pin');
        this.highlight3DPin(null);
      });
    });

    // Standalone Expanded 3D Inspection View Toggle
    const expandBtn = this.overlayEl.querySelector<HTMLButtonElement>('#kn-3d-expand');
    const mediaGrid = this.overlayEl.querySelector<HTMLElement>('#kn-media-grid');
    const vp = this.overlayEl.querySelector<HTMLElement>('#kn-3d-viewport');
    expandBtn?.addEventListener('click', () => {
      this.is3dExpanded = !this.is3dExpanded;
      mediaGrid?.classList.toggle('kn-3d-expanded', this.is3dExpanded);
      expandBtn.classList.toggle('active', this.is3dExpanded);
      expandBtn.textContent = this.is3dExpanded ? '还原双栏' : '放大视图';
      requestAnimationFrame(() => {
        if (vp && this.renderer && this.camera) {
          const nw = Math.max(280, vp.clientWidth);
          const nh = Math.max(200, vp.clientHeight);
          this.renderer.setSize(nw, nh);
          this.camera.aspect = nw / nh;
          this.camera.updateProjectionMatrix();
        }
      });
    });

    this.overlayEl.querySelector('#kn-btn-close')?.addEventListener('click', () => this.close());
    this.overlayEl.querySelector('#kn-btn-add')?.addEventListener('click', () => {
      this.callbacks.onAddToBench?.(this.currentType);
      this.close();
    });
    this.overlayEl.querySelector<HTMLSelectElement>('#kn-comp-switcher')?.addEventListener('change', (e) => {
      const next = (e.target as HTMLSelectElement).value as ComponentType;
      this.currentType = next;
      this.renderCard(next);
    });

    const spinBtn = this.overlayEl.querySelector<HTMLButtonElement>('#kn-3d-spin');
    spinBtn?.addEventListener('click', () => {
      this.autoRotate = !this.autoRotate;
      spinBtn.classList.toggle('active', this.autoRotate);
      if (this.controls) this.controls.autoRotate = this.autoRotate;
    });
    this.overlayEl.querySelector('#kn-3d-reset')?.addEventListener('click', () => {
      if (this.camera && this.controls) {
        this.camera.position.set(1.75, 1.35, 2.05);
        this.controls.target.set(0, 0.25, 0);
        this.controls.update();
      }
    });

    this.demoCanvas = this.overlayEl.querySelector<HTMLCanvasElement>('#kn-demo-canvas');
    this.demoReadoutEl = this.overlayEl.querySelector<HTMLElement>('#kn-demo-readout');
    this.bindDemoControls(kn);

    // Boot 3D rotatable model + live animation loop
    if (vp) this.mount3DPreview(vp, type);
  }

  private highlight3DPin(pinId: string | null): void {
    this.hoveredPinId = pinId;
    if (!this.activeVisual) return;
    this.activeVisual.setPinOverlayVisible(Boolean(pinId), pinId);
    for (const [id, mesh] of this.activeVisual.pinMeshes.entries()) {
      const isHot = pinId !== null && id === pinId;
      mesh.scale.setScalar(isHot ? 1.55 : 1.0);
      const mat = mesh.material as THREE.MeshStandardMaterial;
      if (mat && 'emissive' in mat) {
        mat.emissive.setHex(isHot ? 0x56a8f5 : 0x000000);
        mat.emissiveIntensity = isHot ? 0.9 : 0;
      }
    }
    void this.hoveredPinId;
  }

  private resetDemoDefaults(kind: DynamicDemoKind): void {
    this.demoPhase = 0;
    this.demoToggleA = true;
    this.demoToggleB = false;
    this.demoSelect = 'AND';
    switch (kind) {
      case 'ohms_law': this.demoParam1 = 510; this.demoParam2 = 12; break;
      case 'rc_charge': this.demoParam1 = 220; this.demoParam2 = 1000; break;
      case 'ecap_polarity': this.demoParam1 = 470; this.demoParam2 = 1; break; // 1 = forward, 0 = reverse!
      case 'rl_choke': this.demoParam1 = 100; this.demoParam2 = 500; break;
      case 'pot_divider': this.demoParam1 = 50; this.demoParam2 = 5; break;
      case 'ntc_curve': this.demoParam1 = 25; this.demoParam2 = 2500; break;
      case 'ldr_curve': this.demoParam1 = 50; this.demoParam2 = 10; break;
      case 'fuse_trip': this.demoParam1 = 2.0; this.demoParam2 = 5.0; break;
      case 'motor_pwm': this.demoParam1 = 65; this.demoParam2 = 1; break; // 1=FWD, -1=REV
      case 'bulb_glow': this.demoParam1 = 12.6; this.demoParam2 = 0.2; break;
      case 'buzzer_tone': this.demoParam1 = 12; this.demoParam2 = 2400; break;
      case 'diode_iv': this.demoParam1 = 0.72; this.demoParam2 = 100; break;
      case 'zener_reg': this.demoParam1 = 12.0; this.demoParam2 = 5.1; break;
      case 'led_limit': this.demoParam1 = 510; this.demoParam2 = 12; break;
      case 'photodiode_lux': this.demoParam1 = 60; this.demoParam2 = 5; break;
      case 'bjt_switch': this.demoParam1 = 80; this.demoParam2 = 120; break; // uA, beta
      case 'mosfet_vgs': this.demoParam1 = 5.0; this.demoParam2 = 2.2; break;
      case 'bridge_wave': this.demoParam1 = 12; this.demoParam2 = 100; break; // Vp, C uF
      case 'opamp_gain': this.demoParam1 = 1.5; this.demoParam2 = 3.0; break; // Vin, Av
      case 'ne555_astable': this.demoParam1 = 10; this.demoParam2 = 22; break; // R1 k, R2 k
      case 'comp_thresh': this.demoParam1 = 2.2; this.demoParam2 = 2.5; break; // Vin, Vref
      case 'reg_7805': this.demoParam1 = 12.6; this.demoParam2 = 0.5; break; // Vin, Iload A
      case 'mcu_pwm': this.demoParam1 = 50; this.demoParam2 = 25; break; // Duty %, Freq Hz
      case 'source_vi': this.demoParam1 = 12.6; this.demoParam2 = 10; break; // E, Rload
      case 'ground_ref': this.demoParam1 = 0.02; this.demoParam2 = 40; break; // R_rust, I_load
      default: this.demoParam1 = 50; this.demoParam2 = 50; break;
    }
  }

  private buildDemoControlsHtml(kn: ComponentKnowledgeEntry): string {
    const slider = (id: string, lbl: string, min: number, max: number, step: number, val: number, unit: string) => `
      <label class="kn-ctrl-row">
        <span>${lbl}: <strong id="${id}-v">${val} ${unit}</strong></span>
        <input type="range" id="${id}" min="${min}" max="${max}" step="${step}" value="${val}" />
      </label>`;

    switch (kn.demoKind) {
      case 'ohms_law':
        return slider('kn-p1', '电阻 R', 100, 5000, 10, this.demoParam1, 'Ω') +
               slider('kn-p2', '电源电压 U', 3, 24, 0.5, this.demoParam2, 'V');
      case 'rc_charge':
        return slider('kn-p1', '电容 C', 10, 1000, 10, this.demoParam1, 'μF') +
               slider('kn-p2', '串联电阻 R', 200, 5000, 100, this.demoParam2, 'Ω');
      case 'ecap_polarity':
        return slider('kn-p1', '滤波电容 C', 10, 1000, 10, this.demoParam1, 'μF') +
               `<button class="action-btn" id="kn-tog-a">当前极性：正向接入（点击切换反接告警）</button>`;
      case 'rl_choke':
        return slider('kn-p1', '电感 L', 10, 500, 10, this.demoParam1, 'mH') +
               slider('kn-p2', '交流频率 f', 50, 2000, 50, this.demoParam2, 'Hz');
      case 'pot_divider':
        return slider('kn-p1', '旋钮位置', 0, 100, 1, this.demoParam1, '%') +
               slider('kn-p2', '基准电压 Va', 3.3, 12, 0.1, this.demoParam2, 'V');
      case 'ntc_curve':
        return slider('kn-p1', '冷却液温度 T', 0, 110, 1, this.demoParam1, '℃') +
               slider('kn-p2', '上拉电阻 R1', 1000, 4700, 100, this.demoParam2, 'Ω');
      case 'ldr_curve':
        return slider('kn-p1', '环境光照度', 0, 100, 1, this.demoParam1, '%');
      case 'switch_loop':
        return `<button class="action-btn primary" id="kn-tog-a">开关状态：闭合 ON（点击切换）</button>`;
      case 'fuse_trip':
        return slider('kn-p1', '实际负载电流 I', 0.5, 10, 0.2, this.demoParam1, 'A') +
               slider('kn-p2', '保险丝额定值', 1, 10, 1, this.demoParam2, 'A');
      case 'relay_coil':
        return `<button class="action-btn primary" id="kn-tog-a">85/86 线圈供电：通电吸合（30→87）</button>`;
      case 'motor_pwm':
        return slider('kn-p1', 'PWM 占空比', 0, 100, 5, this.demoParam1, '%') +
               `<button class="action-btn" id="kn-tog-a">电枢极性：正转 FWD（点击切换反转）</button>`;
      case 'bulb_glow':
        return slider('kn-p1', '供电电压 U', 0, 15, 0.2, this.demoParam1, 'V') +
               slider('kn-p2', '线路氧化电阻', 0, 20, 0.5, this.demoParam2, 'Ω');
      case 'buzzer_tone':
        return slider('kn-p1', '驱动电压 U', 0, 14, 0.5, this.demoParam1, 'V') +
               slider('kn-p2', '谐振频率', 800, 3800, 100, this.demoParam2, 'Hz');
      case 'diode_iv':
        return slider('kn-p1', '外加偏置电压 Vd', -2.0, 1.0, 0.02, this.demoParam1, 'V');
      case 'zener_reg':
        return slider('kn-p1', '输入电源 Vin', 2, 16, 0.2, this.demoParam1, 'V') +
               slider('kn-p2', '标称稳压值 Vz', 3.3, 9.1, 0.3, this.demoParam2, 'V');
      case 'led_limit':
        return slider('kn-p1', '限流电阻 R', 50, 2200, 10, this.demoParam1, 'Ω') +
               slider('kn-p2', '电源电压 Vcc', 3.3, 15, 0.5, this.demoParam2, 'V');
      case 'photodiode_lux':
        return slider('kn-p1', '入射光强', 0, 100, 2, this.demoParam1, '%');
      case 'bjt_switch':
        return slider('kn-p1', '基极电流 Ib', 0, 200, 2, this.demoParam1, 'μA') +
               slider('kn-p2', '放大倍数 β', 50, 250, 10, this.demoParam2, '倍');
      case 'mosfet_vgs':
        return slider('kn-p1', '栅源电压 Vgs', 0, 12, 0.2, this.demoParam1, 'V') +
               slider('kn-p2', '开启阈值 Vth', 1.5, 4.5, 0.1, this.demoParam2, 'V');
      case 'bridge_wave':
        return slider('kn-p1', '交流峰值 Um', 4, 18, 0.5, this.demoParam1, 'V') +
               slider('kn-p2', '并联滤波电容 C', 0, 470, 10, this.demoParam2, 'μF');
      case 'opamp_gain':
        return slider('kn-p1', '输入幅值 Vin', 0.2, 5.0, 0.1, this.demoParam1, 'V') +
               slider('kn-p2', '闭环增益 Av', 1.0, 8.0, 0.5, this.demoParam2, '×');
      case 'ne555_astable':
        return slider('kn-p1', '上电阻 R1', 2, 50, 1, this.demoParam1, 'kΩ') +
               slider('kn-p2', '下电阻 R2', 2, 50, 1, this.demoParam2, 'kΩ');
      case 'comp_thresh':
        return slider('kn-p1', '信号电压 Vin', 0, 5, 0.05, this.demoParam1, 'V') +
               slider('kn-p2', '阈值基准 Vref', 0.5, 4.5, 0.1, this.demoParam2, 'V');
      case 'logic_truth':
        return `
          <div class="kn-logic-row">
            <select id="kn-sel-gate" class="kn-switcher">
              <option value="AND">AND 与门</option>
              <option value="OR">OR 或门</option>
              <option value="NAND">NAND 与非门</option>
              <option value="NOR">NOR 或非门</option>
              <option value="XOR">XOR 异或门</option>
              <option value="NOT">NOT 非门 (看A)</option>
            </select>
            <button class="action-btn primary" id="kn-tog-a">输入 A = 1 (5V)</button>
            <button class="action-btn" id="kn-tog-b">输入 B = 0 (0V)</button>
          </div>`;
      case 'reg_7805':
        return slider('kn-p1', '输入电压 Vin', 4, 16, 0.2, this.demoParam1, 'V') +
               slider('kn-p2', '负载电流 Iout', 0.05, 1.5, 0.05, this.demoParam2, 'A');
      case 'mcu_pwm':
        return slider('kn-p1', '占空比 Duty', 5, 95, 5, this.demoParam1, '%') +
               slider('kn-p2', '频率 Freq', 5, 100, 5, this.demoParam2, 'Hz');
      case 'can_diff':
        return `<button class="action-btn primary" id="kn-tog-a">TXD = 0 显性态 (CANH=3.5V / CANL=1.5V)</button>`;
      case 'source_vi':
        return slider('kn-p1', '电动势 E', 5, 24, 0.2, this.demoParam1, 'V') +
               slider('kn-p2', '外接负载 R', 0.5, 100, 0.5, this.demoParam2, 'Ω');
      case 'ground_ref':
        return slider('kn-p1', '搭铁锈蚀阻值', 0, 0.25, 0.01, this.demoParam1, 'Ω') +
               slider('kn-p2', '回流总电流 I', 1, 150, 5, this.demoParam2, 'A');
    }
  }

  private bindDemoControls(kn: ComponentKnowledgeEntry): void {
    const root = this.overlayEl;
    if (!root) return;
    const p1 = root.querySelector<HTMLInputElement>('#kn-p1');
    const p1v = root.querySelector<HTMLElement>('#kn-p1-v');
    const p2 = root.querySelector<HTMLInputElement>('#kn-p2');
    const p2v = root.querySelector<HTMLElement>('#kn-p2-v');

    p1?.addEventListener('input', () => {
      this.demoParam1 = Number(p1.value);
      if (p1v) {
        const unit = p1v.textContent?.split(' ').slice(1).join(' ') ?? '';
        p1v.textContent = `${this.demoParam1} ${unit}`;
      }
    });
    p2?.addEventListener('input', () => {
      this.demoParam2 = Number(p2.value);
      if (p2v) {
        const unit = p2v.textContent?.split(' ').slice(1).join(' ') ?? '';
        p2v.textContent = `${this.demoParam2} ${unit}`;
      }
    });

    const togA = root.querySelector<HTMLButtonElement>('#kn-tog-a');
    togA?.addEventListener('click', () => {
      this.demoToggleA = !this.demoToggleA;
      togA.classList.toggle('primary', this.demoToggleA);
      if (kn.demoKind === 'ecap_polarity') {
        togA.textContent = this.demoToggleA ? '当前极性：正向接入（正常滤波）' : '⚠️ 当前极性：反向接入（鼓包击穿危险!）';
      } else if (kn.demoKind === 'switch_loop') {
        togA.textContent = this.demoToggleA ? '开关状态：闭合 ON（点击切换）' : '开关状态：断开 OFF（点击切换）';
      } else if (kn.demoKind === 'relay_coil') {
        togA.textContent = this.demoToggleA ? '85/86 线圈供电：通电吸合（30→87）' : '85/86 线圈断电：释放复位（30→87a）';
      } else if (kn.demoKind === 'motor_pwm') {
        togA.textContent = this.demoToggleA ? '电枢极性：正转 FWD（点击切换反转）' : '电枢极性：反转 REV（点击切换正转）';
      } else if (kn.demoKind === 'logic_truth') {
        togA.textContent = this.demoToggleA ? '输入 A = 1 (5V)' : '输入 A = 0 (0V)';
      } else if (kn.demoKind === 'can_diff') {
        togA.textContent = this.demoToggleA ? 'TXD = 0 显性态 (CANH=3.5V / CANL=1.5V)' : 'TXD = 1 隐性态 (CANH=2.5V / CANL=2.5V)';
      }
    });

    const togB = root.querySelector<HTMLButtonElement>('#kn-tog-b');
    togB?.addEventListener('click', () => {
      this.demoToggleB = !this.demoToggleB;
      togB.classList.toggle('primary', this.demoToggleB);
      togB.textContent = this.demoToggleB ? '输入 B = 1 (5V)' : '输入 B = 0 (0V)';
    });

    const sel = root.querySelector<HTMLSelectElement>('#kn-sel-gate');
    sel?.addEventListener('change', () => {
      this.demoSelect = sel.value;
    });
  }

  private mount3DPreview(container: HTMLElement, type: ComponentType): void {
    const w = Math.max(260, container.clientWidth || 380);
    const h = Math.max(180, container.clientHeight || 220);

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(w, h);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x161a1e);

    const camera = new THREE.PerspectiveCamera(40, w / h, 0.1, 40);
    camera.position.set(1.75, 1.35, 2.05);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.minDistance = 0.9;
    controls.maxDistance = 6.5;
    controls.target.set(0, 0.25, 0);
    controls.autoRotate = this.autoRotate;
    controls.autoRotateSpeed = 1.6;

    // Neutral calibrated industrial product studio lighting (V3.2)
    scene.add(new THREE.HemisphereLight(0xf2f5f8, 0x262b31, 0.95));
    const key = new THREE.DirectionalLight(0xfffaf2, 2.0);
    key.position.set(3, 5, 4);
    scene.add(key);
    const rim = new THREE.DirectionalLight(0xe2e8f0, 0.72);
    rim.position.set(-4, 3, -3);
    scene.add(rim);

    // Subtle matte charcoal turntable pedestal
    const base = new THREE.Mesh(
      new THREE.CylinderGeometry(1.15, 1.25, 0.06, 48),
      new THREE.MeshStandardMaterial({ color: 0x22272e, metalness: 0.2, roughness: 0.72 })
    );
    base.position.y = -0.03;
    scene.add(base);
    const grid = new THREE.PolarGridHelper(1.1, 8, 4, 36, 0x353c45, 0x262b32);
    grid.position.y = 0.004;
    scene.add(grid);

    const mats = new CircuitMaterials();
    const def = COMPONENT_CATALOG[type];
    const sampleComp: PlacedComponent = {
      id: 'preview_comp',
      type,
      label: def.shortCode,
      position: [0, 0, 0],
      rotationY: 0,
      params: { ...def.defaultParams },
    };
    const vis = buildComponentVisual(sampleComp, mats);
    vis.labelObj.visible = false;
    vis.labelEl.style.display = 'none';
    // Auto-frame component nicely onto turntable
    const box = new THREE.Box3().setFromObject(vis.root);
    const size = box.getSize(new THREE.Vector3());
    const maxDim = Math.max(0.5, size.x, size.y, size.z);
    const scale = 1.35 / maxDim;
    vis.root.scale.setScalar(scale);
    const scaledBox = new THREE.Box3().setFromObject(vis.root);
    vis.root.position.y = -scaledBox.min.y + 0.01;
    scene.add(vis.root);

    this.renderer = renderer;
    this.scene = scene;
    this.camera = camera;
    this.controls = controls;
    this.mats = mats;
    this.activeVisual = vis;

    const kn = getComponentKnowledge(type);
    const loop = () => {
      this.rafId = requestAnimationFrame(loop);
      this.demoPhase += 0.035;
      controls.update();
      renderer.render(scene, camera);
      this.drawDynamicDemo(kn);
    };
    loop();
  }

  private drawDynamicDemo(kn: ComponentKnowledgeEntry): void {
    const canvas = this.demoCanvas;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const W = canvas.width;
    const H = canvas.height;

    ctx.fillStyle = '#070d18';
    ctx.fillRect(0, 0, W, H);
    // Subtle oscilloscope grid
    ctx.strokeStyle = 'rgba(56,189,248,0.12)';
    ctx.lineWidth = 1;
    for (let x = 0; x <= W; x += 52) {
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke();
    }
    for (let y = 0; y <= H; y += 34) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke();
    }

    const setReadout = (txt: string) => {
      if (this.demoReadoutEl) this.demoReadoutEl.textContent = txt;
    };

    const p1 = this.demoParam1;
    const p2 = this.demoParam2;

    switch (kn.demoKind) {
      case 'ohms_law': {
        const iMa = (p2 / Math.max(1, p1)) * 1000;
        const pW = (p2 * p2) / Math.max(1, p1);
        setReadout(`I = ${iMa.toFixed(1)} mA · P = ${pW.toFixed(3)} W ${pW > 0.5 ? '🔥 超 0.5W!' : '✅ 正常'}`);
        // Animated carrier dots moving proportionally to I
        ctx.strokeStyle = '#38bdf8'; ctx.lineWidth = 3;
        ctx.strokeRect(45, 42, W - 90, H - 84);
        ctx.fillStyle = pW > 0.5 ? '#ef4444' : '#f59e0b';
        ctx.fillRect(W / 2 - 55, 28, 110, 28);
        ctx.fillStyle = '#0f172a'; ctx.font = 'bold 12px monospace'; ctx.textAlign = 'center';
        ctx.fillText(`R = ${p1} Ω`, W / 2, 46);
        const speed = Math.min(8, Math.max(0.4, iMa * 0.08));
        ctx.fillStyle = '#22c55e';
        for (let k = 0; k < 12; k++) {
          const pos = ((this.demoPhase * speed * 14 + k * 78) % (W - 90)) + 45;
          ctx.beginPath(); ctx.arc(pos, H - 42, 4.5, 0, Math.PI * 2); ctx.fill();
        }
        ctx.fillStyle = '#94a3b8'; ctx.font = '11px sans-serif';
        ctx.fillText(`电流粒子流速 ∝ I = ${iMa.toFixed(1)} mA`, W / 2, H - 14);
        break;
      }

      case 'rc_charge': {
        const tau = (p2 * p1 * 1e-6);
        setReadout(`τ = R·C = ${(tau * 1000).toFixed(1)} ms · 1τ 充至 63.2% · 5τ 稳态 99.3%`);
        ctx.strokeStyle = '#f59e0b'; ctx.lineWidth = 1.6;
        ctx.beginPath(); ctx.moveTo(20, 140); ctx.lineTo(60, 140); ctx.lineTo(60, 28); ctx.lineTo(W - 20, 28); ctx.stroke();
        ctx.strokeStyle = '#38bdf8'; ctx.lineWidth = 2.6;
        ctx.beginPath();
        for (let x = 60; x <= W - 20; x++) {
          const tSec = ((x - 60) / (W - 80)) * 1.5;
          const vNorm = 1 - Math.exp(-tSec / Math.max(0.005, tau));
          const y = 140 - vNorm * 112;
          if (x === 60) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        }
        ctx.stroke();
        // Moving cursor along curve
        const prog = (this.demoPhase * 0.25) % 1;
        const cx = 60 + prog * (W - 80);
        const cy = 140 - (1 - Math.exp(-(prog * 1.5) / Math.max(0.005, tau))) * 112;
        ctx.fillStyle = '#22c55e'; ctx.beginPath(); ctx.arc(cx, cy, 5, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#cbd5e1'; ctx.font = '11px monospace'; ctx.textAlign = 'left';
        ctx.fillText('黄线: 阶跃输入  |  青线: 电容指数充电 Vc(t)=U(1-e^-t/τ)', 24, 160);
        break;
      }

      case 'ecap_polarity': {
        const ok = this.demoToggleA;
        const ripple = ok ? Math.max(0.15, 4.5 / (1 + p1 / 90)) : 5.5;
        setReadout(ok ? `正向滤波正常 · 纹波 ≈ ${ripple.toFixed(2)} Vpp (C=${p1}μF)` : '⚠️ 极性接反！电解液产气鼓包击穿风险！');
        ctx.strokeStyle = ok ? '#38bdf8' : '#ef4444'; ctx.lineWidth = 2.5;
        ctx.beginPath();
        for (let x = 20; x < W - 20; x++) {
          const th = ((x - 20) / 55 + this.demoPhase * 0.5) * Math.PI;
          const raw = Math.abs(Math.sin(th));
          const yVal = ok ? 0.92 - (1 - raw) * (ripple / 8) : 0.4 + Math.sin(th * 5) * 0.35;
          const y = 145 - yVal * 110;
          if (x === 20) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        }
        ctx.stroke();
        if (!ok) {
          ctx.fillStyle = '#ef4444'; ctx.font = 'bold 16px sans-serif'; ctx.textAlign = 'center';
          ctx.fillText('⚠️ 电解电容反接 → 氧化膜破坏击穿！', W / 2, 85);
        }
        break;
      }

      case 'rl_choke': {
        const xl = 2 * Math.PI * p2 * (p1 * 1e-3);
        const atten = 100 / Math.sqrt(100 * 100 + xl * xl);
        setReadout(`感抗 XL = 2πfL = ${xl.toFixed(1)} Ω · 交流通过率 ${(atten * 100).toFixed(1)}%`);
        ctx.strokeStyle = '#f59e0b'; ctx.lineWidth = 1.6;
        ctx.beginPath();
        for (let x = 20; x < W - 20; x++) {
          const y = 85 - Math.sin((x - 20) * 0.04 + this.demoPhase * 2) * 52;
          if (x === 20) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        }
        ctx.stroke();
        ctx.strokeStyle = '#38bdf8'; ctx.lineWidth = 2.6;
        ctx.beginPath();
        for (let x = 20; x < W - 20; x++) {
          const y = 85 - Math.sin((x - 20) * 0.04 + this.demoPhase * 2 - 0.7) * 52 * atten;
          if (x === 20) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        }
        ctx.stroke();
        ctx.fillStyle = '#cbd5e1'; ctx.font = '11px monospace'; ctx.textAlign = 'left';
        ctx.fillText('黄: 输入交流信号   青: 经电感扼流后的输出（频率越高衰减越强）', 20, 160);
        break;
      }

      case 'pot_divider': {
        const vw = p2 * (1 - p1 / 100);
        const raw = (10 * p1) / 100;
        const rwb = 10 - raw;
        setReadout(`Vw = ${vw.toFixed(2)} V · R_AW = ${raw.toFixed(1)}kΩ · R_WB = ${rwb.toFixed(1)}kΩ`);
        ctx.fillStyle = '#1e293b'; ctx.fillRect(40, 62, W - 80, 26);
        const splitX = 40 + ((W - 80) * p1) / 100;
        ctx.fillStyle = '#ef4444'; ctx.fillRect(40, 62, splitX - 40, 26);
        ctx.fillStyle = '#38bdf8'; ctx.fillRect(splitX, 62, W - 40 - splitX, 26);
        ctx.fillStyle = '#facc15';
        ctx.beginPath(); ctx.moveTo(splitX, 58); ctx.lineTo(splitX - 9, 36); ctx.lineTo(splitX + 9, 36); ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#f8fafc'; ctx.font = 'bold 13px monospace'; ctx.textAlign = 'center';
        ctx.fillText(`滑臂 W 输出 = ${vw.toFixed(2)} V`, splitX, 28);
        ctx.fillStyle = '#94a3b8'; ctx.font = '11px sans-serif';
        ctx.fillText(`左端 A (+${p2}V)  ← R_AW=${raw.toFixed(1)}kΩ | R_WB=${rwb.toFixed(1)}kΩ →  右端 B (0V)`, W / 2, 122);
        break;
      }

      case 'ntc_curve': {
        const rNtc = evalNtcResistance(2500, 3950, p1);
        const vEcu = 5 * (rNtc / (p2 + rNtc));
        setReadout(`T = ${p1}℃ → R_NTC = ${rNtc >= 1000 ? (rNtc / 1000).toFixed(2) + 'kΩ' : rNtc.toFixed(0) + 'Ω'} · ECU采样 = ${vEcu.toFixed(2)} V`);
        ctx.strokeStyle = '#22c55e'; ctx.lineWidth = 2.6;
        ctx.beginPath();
        for (let t = 0; t <= 110; t++) {
          const r = evalNtcResistance(2500, 3950, t);
          const v = 5 * (r / (p2 + r));
          const x = 35 + (t / 110) * (W - 70);
          const y = 148 - (v / 5) * 120;
          if (t === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        }
        ctx.stroke();
        const cx = 35 + (p1 / 110) * (W - 70);
        const cy = 148 - (vEcu / 5) * 120;
        ctx.fillStyle = p1 >= 81 ? '#ef4444' : '#38bdf8';
        ctx.beginPath(); ctx.arc(cx, cy, 6.5, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#e2e8f0'; ctx.font = '11px monospace'; ctx.textAlign = 'left';
        ctx.fillText(`0℃→110℃ ECU 采样电压曲线（当前 ${p1}℃: ${vEcu.toFixed(2)}V）`, 35, 22);
        break;
      }

      case 'ldr_curve': {
        const rLdr = evalLdrResistance(p1);
        const vOut = 5 * (rLdr / (10000 + rLdr));
        const headlight = vOut > 2.8;
        setReadout(`光照 ${p1}% → R_LDR = ${rLdr >= 1000 ? (rLdr / 1000).toFixed(1) + 'kΩ' : rLdr.toFixed(0) + 'Ω'} · ${headlight ? '🌙 自动大灯开启' : '☀️ 白天关闭'}`);
        ctx.fillStyle = `rgba(253,224,71,${0.08 + (p1 / 100) * 0.42})`;
        ctx.fillRect(0, 0, W, H);
        ctx.fillStyle = '#f8fafc'; ctx.font = 'bold 15px monospace'; ctx.textAlign = 'center';
        ctx.fillText(`R_LDR = ${rLdr >= 1000 ? (rLdr / 1000).toFixed(1) + ' kΩ' : rLdr.toFixed(0) + ' Ω'}   |   分压 V = ${vOut.toFixed(2)} V`, W / 2, 78);
        ctx.fillStyle = headlight ? '#38bdf8' : '#fde047';
        ctx.fillText(headlight ? '🌙 环境昏暗 → 触发自动大灯 ON' : '☀️ 光线充足 → 自动大灯 OFF', W / 2, 114);
        break;
      }

      case 'diode_iv': {
        const vd = p1;
        const idMa = vd > 0.55 ? Math.min(80, Math.exp((vd - 0.62) / 0.055) * 2.5) : 0;
        setReadout(vd >= 0.65 ? `正向导通 · Vd=${vd.toFixed(2)}V · Id≈${idMa.toFixed(1)}mA` : `截止区 · Vd=${vd.toFixed(2)}V · Id≈0mA`);
        const ox = W * 0.55, oy = 132;
        ctx.strokeStyle = '#64748b'; ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.moveTo(25, oy); ctx.lineTo(W - 25, oy); ctx.moveTo(ox, 16); ctx.lineTo(ox, H - 14); ctx.stroke();
        ctx.strokeStyle = '#38bdf8'; ctx.lineWidth = 2.6;
        ctx.beginPath();
        for (let v = -2.0; v <= 1.0; v += 0.02) {
          const i = v > 0.55 ? Math.min(80, Math.exp((v - 0.62) / 0.055) * 2.5) : 0;
          const x = ox + v * 120;
          const y = oy - i * 1.3;
          if (v <= -1.99) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        }
        ctx.stroke();
        const px = ox + vd * 120, py = oy - idMa * 1.3;
        ctx.fillStyle = '#22c55e'; ctx.beginPath(); ctx.arc(px, py, 6, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#cbd5e1'; ctx.font = '11px monospace'; ctx.textAlign = 'left';
        ctx.fillText('← 反偏截止区 | 0.7V 导通拐点 →', 28, 26);
        break;
      }

      case 'zener_reg': {
        const vin = p1, vz = p2;
        const vOut = vin <= vz ? vin * (1000 / 1220) : vz + Math.max(0, (vin - vz) * 0.02);
        const izMa = Math.max(0, ((vin - vOut) / 220 - vOut / 1000) * 1000);
        setReadout(`Vin=${vin.toFixed(1)}V → Vout=${vOut.toFixed(2)}V · 稳压管分流 Iz=${izMa.toFixed(1)}mA`);
        ctx.strokeStyle = '#f97316'; ctx.lineWidth = 2.6;
        ctx.beginPath();
        for (let v = 0; v <= 16; v += 0.2) {
          const vo = v <= vz ? v * (1000 / 1220) : vz + (v - vz) * 0.02;
          const x = 35 + (v / 16) * (W - 70);
          const y = 146 - (vo / 12) * 118;
          if (v === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        }
        ctx.stroke();
        const cx = 35 + (vin / 16) * (W - 70), cy = 146 - (vOut / 12) * 118;
        ctx.fillStyle = '#22c55e'; ctx.beginPath(); ctx.arc(cx, cy, 6, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#cbd5e1'; ctx.font = '11px monospace'; ctx.textAlign = 'left';
        ctx.fillText(`输入 0→16V 稳压钳位曲线 (达到 Vz=${vz.toFixed(1)}V 后进入稳压平台)`, 35, 22);
        break;
      }

      case 'led_limit': {
        const iMa = Math.max(0, ((p2 - 1.95) / Math.max(10, p1)) * 1000);
        const over = iMa > 30;
        setReadout(`I_LED = ${iMa.toFixed(1)} mA ${over ? '🔴 过流烧毁警告 (>30mA)!' : iMa > 3 ? '🟢 正常高亮' : '⚪ 偏暗'}`);
        const glow = Math.min(1.4, iMa / 18);
        const grad = ctx.createRadialGradient(W / 2, 82, 8, W / 2, 82, 68);
        grad.addColorStop(0, over ? 'rgba(255,60,40,0.95)' : `rgba(239,68,68,${Math.min(0.9, glow * 0.7)})`);
        grad.addColorStop(1, 'rgba(239,68,68,0)');
        ctx.fillStyle = grad; ctx.beginPath(); ctx.arc(W / 2, 82, 68, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = over ? '#fca5a5' : '#ef4444'; ctx.beginPath(); ctx.arc(W / 2, 82, 22, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#f8fafc'; ctx.font = 'bold 13px monospace'; ctx.textAlign = 'center';
        ctx.fillText(`I = (${p2}V − 1.95V) / ${p1}Ω = ${iMa.toFixed(1)} mA`, W / 2, 152);
        break;
      }

      case 'bjt_switch': {
        const ibUa = p1, beta = p2;
        const icMaxMa = 12 / 0.5; // Rc = 500 ohm -> 24 mA saturation limit
        const icIdeal = (ibUa * 1e-3) * beta;
        const icMa = Math.min(icMaxMa, icIdeal);
        const vce = Math.max(0.15, 12 - icMa * 0.5);
        const region = ibUa < 2 ? '截止区' : icIdeal >= icMaxMa ? '饱和区 (开关ON)' : '线性放大区';
        setReadout(`${region} · Ib=${ibUa}μA → Ic=${icMa.toFixed(1)}mA · Vce=${vce.toFixed(2)}V`);
        // Load line + Q-point
        ctx.strokeStyle = '#64748b'; ctx.lineWidth = 1.6;
        ctx.beginPath(); ctx.moveTo(45, 22); ctx.lineTo(45, 144); ctx.lineTo(W - 35, 144); ctx.stroke();
        ctx.strokeStyle = '#f59e0b'; ctx.lineWidth = 2.2;
        ctx.beginPath(); ctx.moveTo(45, 28); ctx.lineTo(W - 55, 144); ctx.stroke();
        const qx = 45 + (vce / 12) * (W - 100);
        const qy = 144 - (icMa / icMaxMa) * 116;
        ctx.fillStyle = region.includes('饱和') ? '#22c55e' : region.includes('截止') ? '#ef4444' : '#38bdf8';
        ctx.beginPath(); ctx.arc(qx, qy, 7, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#e2e8f0'; ctx.font = '11px monospace'; ctx.textAlign = 'left';
        ctx.fillText('直流负载线 Q 点轨迹 (左顶=饱和区, 中部=放大区, 右底=截止区)', 52, 24);
        break;
      }

      case 'mosfet_vgs': {
        const vgs = p1, vth = p2;
        const s = 1 / (1 + Math.exp(-(vgs - vth) / 0.22));
        const rds = s > 0.02 ? 0.15 / s : 1e6;
        const idA = s * 10;
        setReadout(vgs > vth ? `沟道开启! Vgs=${vgs.toFixed(1)}V > Vth=${vth.toFixed(1)}V · Id=${idA.toFixed(2)}A (Rds≈${rds < 10 ? rds.toFixed(2) + 'Ω' : '高阻'})` : `沟道夹断关断 · Vgs=${vgs.toFixed(1)}V < Vth=${vth.toFixed(1)}V`);
        ctx.strokeStyle = '#38bdf8'; ctx.lineWidth = 2.6;
        ctx.beginPath();
        for (let v = 0; v <= 12; v += 0.1) {
          const sv = 1 / (1 + Math.exp(-(v - vth) / 0.22));
          const x = 35 + (v / 12) * (W - 70);
          const y = 146 - sv * 116;
          if (v === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        }
        ctx.stroke();
        const px = 35 + (vgs / 12) * (W - 70), py = 146 - s * 116;
        ctx.fillStyle = vgs > vth ? '#22c55e' : '#ef4444';
        ctx.beginPath(); ctx.arc(px, py, 6.5, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#cbd5e1'; ctx.font = '11px monospace'; ctx.textAlign = 'left';
        ctx.fillText(`MOSFET 转移特性 Id(Vgs) · 超过阈值 Vth=${vth.toFixed(1)}V 迅速低阻导通`, 35, 22);
        break;
      }

      case 'bridge_wave': {
        const vp = p1, cUf = p2;
        const vPeakOut = Math.max(0, vp - 1.4);
        const ripple = cUf > 0 ? vPeakOut / (1 + cUf / 55) : vPeakOut;
        setReadout(`峰值输出 ${vPeakOut.toFixed(1)}V · 滤波电容 ${cUf}μF · 纹波 ≈ ${ripple.toFixed(2)} Vpp`);
        // Raw AC dashed
        ctx.strokeStyle = 'rgba(245,158,11,0.45)'; ctx.lineWidth = 1.5; ctx.setLineDash([4, 3]);
        ctx.beginPath();
        for (let x = 20; x < W - 20; x++) {
          const y = 88 - Math.sin((x - 20) * 0.045 + this.demoPhase) * (vp * 3.8);
          if (x === 20) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        }
        ctx.stroke(); ctx.setLineDash([]);
        // Full-wave + filtered output
        ctx.strokeStyle = '#38bdf8'; ctx.lineWidth = 2.6;
        ctx.beginPath();
        for (let x = 20; x < W - 20; x++) {
          const raw = Math.abs(Math.sin((x - 20) * 0.045 + this.demoPhase)) * vPeakOut;
          const v = cUf === 0 ? raw : Math.max(raw, vPeakOut - ripple * (1 - raw / Math.max(0.1, vPeakOut)));
          const y = 144 - v * 6.4;
          if (x === 20) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        }
        ctx.stroke();
        ctx.fillStyle = '#cbd5e1'; ctx.font = '11px monospace'; ctx.textAlign = 'left';
        ctx.fillText('虚线: 交流输入   青线: 桥式全波整流 + 电容滤波平滑输出', 20, 18);
        break;
      }

      case 'opamp_gain': {
        const vinAmp = p1, av = p2;
        const vMax = 10.8;
        const clipped = vinAmp * av > vMax;
        setReadout(`Av=${av.toFixed(1)}× · 理论峰值 ${(vinAmp * av).toFixed(1)}V ${clipped ? '🟠 已触发电源轨削顶饱和 (±10.8V)!' : '🟢 线性无失真'}`);
        ctx.strokeStyle = '#f59e0b'; ctx.lineWidth = 1.6;
        ctx.beginPath();
        for (let x = 20; x < W - 20; x++) {
          const v = Math.sin((x - 20) * 0.04 + this.demoPhase * 1.4) * vinAmp;
          const y = 85 - v * 5.2;
          if (x === 20) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        }
        ctx.stroke();
        ctx.strokeStyle = clipped ? '#f97316' : '#38bdf8'; ctx.lineWidth = 2.6;
        ctx.beginPath();
        for (let x = 20; x < W - 20; x++) {
          const raw = Math.sin((x - 20) * 0.04 + this.demoPhase * 1.4) * vinAmp * av;
          const v = Math.max(-vMax, Math.min(vMax, raw));
          const y = 85 - v * 5.2;
          if (x === 20) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        }
        ctx.stroke();
        ctx.fillStyle = '#cbd5e1'; ctx.font = '11px monospace'; ctx.textAlign = 'left';
        ctx.fillText('黄线: Vin 输入   青/橙线: 运放放大输出 (±10.8V 电源轨限幅)', 20, 160);
        break;
      }

      case 'ne555_astable': {
        const fHz = 1.44 / ((p1 * 1000 + 2 * p2 * 1000) * 10e-6);
        const duty = ((p1 + p2) / (p1 + 2 * p2)) * 100;
        setReadout(`f ≈ ${fHz.toFixed(2)} Hz · 占空比 D = ${duty.toFixed(1)}% · 电容 1/3↔2/3 Vcc 锯齿振荡`);
        const periodPx = Math.max(40, Math.min(200, 180 / Math.max(0.5, fHz)));
        ctx.strokeStyle = '#f59e0b'; ctx.lineWidth = 2.4;
        ctx.beginPath();
        for (let x = 20; x < W - 20; x++) {
          const ph = (((x - 20) / periodPx) + this.demoPhase * 0.25) % 1;
          const hi = ph < duty / 100;
          const y = hi ? 30 : 140;
          if (x === 20) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        }
        ctx.stroke();
        ctx.strokeStyle = '#38bdf8'; ctx.lineWidth = 2.4;
        ctx.beginPath();
        for (let x = 20; x < W - 20; x++) {
          const ph = (((x - 20) / periodPx) + this.demoPhase * 0.25) % 1;
          const d = duty / 100;
          const vNorm = ph < d ? 0.33 + (ph / d) * 0.34 : 0.67 - ((ph - d) / (1 - d)) * 0.34;
          const y = 148 - vNorm * 120;
          if (x === 20) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        }
        ctx.stroke();
        ctx.fillStyle = '#cbd5e1'; ctx.font = '11px monospace'; ctx.textAlign = 'left';
        ctx.fillText('黄: Pin3 方波输出   青: Pin6/2 电容 1/3↔2/3 Vcc 锯齿波', 20, 162);
        break;
      }

      case 'comp_thresh': {
        const hi = p1 > p2;
        setReadout(`Vin=${p1.toFixed(2)}V ${hi ? '>' : '≤'} Vref=${p2.toFixed(2)}V → OUT = ${hi ? '高电平 (5.0V)' : '低电平 (0.1V)'}`);
        const refY = 146 - (p2 / 5) * 116;
        ctx.strokeStyle = '#f59e0b'; ctx.setLineDash([5, 4]); ctx.lineWidth = 1.8;
        ctx.beginPath(); ctx.moveTo(20, refY); ctx.lineTo(W - 20, refY); ctx.stroke(); ctx.setLineDash([]);
        const inY = 146 - (p1 / 5) * 116;
        ctx.fillStyle = '#38bdf8'; ctx.fillRect(90, inY, 90, 146 - inY);
        ctx.fillStyle = hi ? '#22c55e' : '#475569'; ctx.fillRect(300, hi ? 30 : 126, 120, hi ? 116 : 20);
        ctx.fillStyle = '#f8fafc'; ctx.font = 'bold 12px monospace'; ctx.textAlign = 'center';
        ctx.fillText(`Vin=${p1.toFixed(2)}V`, 135, Math.max(24, inY - 6));
        ctx.fillText(hi ? 'OUT = HIGH' : 'OUT = LOW', 360, hi ? 24 : 118);
        break;
      }

      case 'logic_truth': {
        const a = this.demoToggleA, b = this.demoToggleB, g = this.demoSelect;
        const y = g === 'AND' ? a && b : g === 'OR' ? a || b : g === 'NAND' ? !(a && b) : g === 'NOR' ? !(a || b) : g === 'XOR' ? a !== b : !a;
        setReadout(`${g} 门: A=${a ? 1 : 0}, B=${b ? 1 : 0} → Y = ${y ? '1 (5.0V 高)' : '0 (0.0V 低)'}`);
        ctx.fillStyle = a ? '#22c55e' : '#334155'; ctx.fillRect(40, 34, 80, 36);
        ctx.fillStyle = b ? '#22c55e' : '#334155'; ctx.fillRect(40, 96, 80, 36);
        ctx.fillStyle = '#1e293b'; ctx.strokeStyle = '#38bdf8'; ctx.lineWidth = 2.5;
        ctx.fillRect(195, 42, 120, 82); ctx.strokeRect(195, 42, 120, 82);
        ctx.fillStyle = y ? '#22c55e' : '#ef4444'; ctx.fillRect(390, 62, 95, 44);
        ctx.fillStyle = '#fff'; ctx.font = 'bold 14px monospace'; ctx.textAlign = 'center';
        ctx.fillText(`A = ${a ? 1 : 0}`, 80, 57); ctx.fillText(`B = ${b ? 1 : 0}`, 80, 119);
        ctx.fillText(g, 255, 88); ctx.fillText(`Y = ${y ? 1 : 0}`, 437, 89);
        break;
      }

      case 'reg_7805': {
        const vOut = p1 <= 0.6 ? 0 : Math.min(5.0, Math.max(0, p1 - 1.8));
        const pHeat = Math.max(0, (p1 - vOut) * p2);
        setReadout(`Vin=${p1.toFixed(1)}V → Vout=${vOut.toFixed(2)}V · 发热功耗 P=${pHeat.toFixed(2)}W ${pHeat > 3 ? '🔥 需装散热片!' : ''}`);
        ctx.fillStyle = '#ef4444'; ctx.fillRect(60, 146 - p1 * 7, 70, p1 * 7);
        ctx.fillStyle = '#22c55e'; ctx.fillRect(220, 146 - vOut * 7, 70, vOut * 7);
        ctx.fillStyle = pHeat > 3 ? '#f97316' : '#38bdf8'; ctx.fillRect(380, 146 - Math.min(115, pHeat * 14), 70, Math.min(115, pHeat * 14));
        ctx.fillStyle = '#f8fafc'; ctx.font = 'bold 12px monospace'; ctx.textAlign = 'center';
        ctx.fillText(`Vin ${p1.toFixed(1)}V`, 95, 24); ctx.fillText(`Vout ${vOut.toFixed(2)}V`, 255, 24); ctx.fillText(`发热 ${pHeat.toFixed(2)}W`, 415, 24);
        break;
      }

      case 'mcu_pwm': {
        const duty = p1, freq = p2;
        const vAvg = 5 * (duty / 100);
        setReadout(`PWM ${duty}% @ ${freq}Hz · 等效平均电压 U_avg = ${vAvg.toFixed(2)} V`);
        const periodPx = Math.max(36, 220 - freq * 1.7);
        ctx.strokeStyle = '#c084fc'; ctx.lineWidth = 2.6;
        ctx.beginPath();
        for (let x = 20; x < W - 20; x++) {
          const ph = (((x - 20) / periodPx) + this.demoPhase * 0.35) % 1;
          const y = ph < duty / 100 ? 32 : 138;
          if (x === 20) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        }
        ctx.stroke();
        const avgY = 138 - (duty / 100) * 106;
        ctx.strokeStyle = '#22c55e'; ctx.setLineDash([5, 4]); ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(20, avgY); ctx.lineTo(W - 20, avgY); ctx.stroke(); ctx.setLineDash([]);
        ctx.fillStyle = '#86efac'; ctx.font = '11px monospace'; ctx.textAlign = 'left';
        ctx.fillText(`绿虚线: 等效平均电压 ${vAvg.toFixed(2)}V (决定风扇转速/LED亮度)`, 22, 160);
        break;
      }

      case 'can_diff': {
        const dom = this.demoToggleA;
        setReadout(dom ? '显性态 (0): CANH=3.5V, CANL=1.5V, 差分 ΔV=2.0V' : '隐性态 (1): CANH=2.5V, CANL=2.5V, 差分 ΔV=0.0V');
        ctx.strokeStyle = '#f59e0b'; ctx.lineWidth = 2.6;
        ctx.beginPath();
        for (let x = 20; x < W - 20; x++) {
          const bit = Math.floor(((x - 20) / 56 + this.demoPhase * 0.4)) % 2 === 0 ? dom : !dom;
          const y = bit ? 42 : 85;
          if (x === 20) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        }
        ctx.stroke();
        ctx.strokeStyle = '#22c55e'; ctx.lineWidth = 2.6;
        ctx.beginPath();
        for (let x = 20; x < W - 20; x++) {
          const bit = Math.floor(((x - 20) / 56 + this.demoPhase * 0.4)) % 2 === 0 ? dom : !dom;
          const y = bit ? 128 : 85;
          if (x === 20) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        }
        ctx.stroke();
        ctx.fillStyle = '#cbd5e1'; ctx.font = '11px monospace'; ctx.textAlign = 'left';
        ctx.fillText('黄线: CANH (2.5V↔3.5V)   绿线: CANL (2.5V↔1.5V) — 完美上下对称抗干扰！', 20, 160);
        break;
      }

      case 'ground_ref': {
        const drop = p1 * p2;
        setReadout(`搭铁锈蚀压降 ΔU = I·R = ${drop.toFixed(2)} V ${drop > 0.3 ? '🔴 搭铁不良！传感器与模块地电位严重飘高！' : '✅ 搭铁可靠 (<0.3V)'}`);
        ctx.fillStyle = drop > 0.3 ? '#ef4444' : '#22c55e';
        const barH = Math.min(110, drop * 28);
        ctx.fillRect(W / 2 - 60, 144 - barH, 120, barH);
        ctx.fillStyle = '#f8fafc'; ctx.font = 'bold 14px monospace'; ctx.textAlign = 'center';
        ctx.fillText(`模块地对蓄电池负极压降 = +${drop.toFixed(2)} V`, W / 2, 28);
        break;
      }

      default: {
        // switch_loop, fuse_trip, relay_coil, motor_pwm, bulb_glow, buzzer_tone, photodiode_lux, source_vi
        if (kn.demoKind === 'fuse_trip') {
          const blown = p1 > p2 * 1.15;
          setReadout(blown ? `🔴 过流 ${p1.toFixed(1)}A > 额定 ${p2}A → 熔体瞬间烧断切断电源！` : `🟢 正常通流 ${p1.toFixed(1)}A / ${p2}A (发热 ${(p1 / p2 * 100).toFixed(0)}%)`);
          ctx.strokeStyle = blown ? '#475569' : '#f59e0b'; ctx.lineWidth = 4;
          ctx.beginPath(); ctx.moveTo(40, 85); ctx.lineTo(blown ? 215 : W - 40, 85); ctx.stroke();
          if (blown) {
            ctx.beginPath(); ctx.moveTo(305, 85); ctx.lineTo(W - 40, 85); ctx.stroke();
            ctx.fillStyle = '#ef4444'; ctx.font = 'bold 16px sans-serif'; ctx.textAlign = 'center';
            ctx.fillText('⚡ 保险丝已熔断保护', W / 2, 60);
          }
        } else if (kn.demoKind === 'relay_coil') {
          const en = this.demoToggleA;
          setReadout(en ? '85/86 通电产生电磁吸力 → 30 吸合至 87 (大功率负载启动)' : '85/86 失电复位 → 30 回弹接通 87a 常闭触点');
          ctx.fillStyle = en ? '#f59e0b' : '#475569'; ctx.fillRect(60, 42, 90, 76);
          ctx.strokeStyle = '#38bdf8'; ctx.lineWidth = 5;
          ctx.beginPath(); ctx.moveTo(220, 124); ctx.lineTo(en ? 360 : 340, en ? 105 : 44); ctx.stroke();
          ctx.fillStyle = '#22c55e'; ctx.beginPath(); ctx.arc(348, 42, 8, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = '#ef4444'; ctx.beginPath(); ctx.arc(368, 108, 8, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = '#fff'; ctx.font = 'bold 12px monospace'; ctx.textAlign = 'center';
          ctx.fillText('线圈 85/86', 105, 84); ctx.fillText('87a', 392, 46); ctx.fillText('87', 398, 112);
        } else if (kn.demoKind === 'motor_pwm') {
          const dir = this.demoToggleA ? 1 : -1;
          const rpm = Math.round((p1 / 100) * 1850) * dir;
          setReadout(`${rpm === 0 ? '静止' : rpm > 0 ? '正转' : '反转'} ${Math.abs(rpm)} RPM · 等效电压 ${(12.6 * p1 / 100).toFixed(1)}V`);
          const ang = this.demoPhase * (rpm / 380);
          ctx.strokeStyle = '#38bdf8'; ctx.lineWidth = 3;
          ctx.beginPath(); ctx.arc(W / 2, 85, 48, 0, Math.PI * 2); ctx.stroke();
          ctx.strokeStyle = dir > 0 ? '#22c55e' : '#f97316'; ctx.lineWidth = 5;
          ctx.beginPath(); ctx.moveTo(W / 2 - Math.cos(ang) * 40, 85 - Math.sin(ang) * 40);
          ctx.lineTo(W / 2 + Math.cos(ang) * 40, 85 + Math.sin(ang) * 40); ctx.stroke();
        } else if (kn.demoKind === 'bulb_glow') {
          const vBulb = p1 * (6.9 / (6.9 + p2));
          const pW = (vBulb * vBulb) / 6.9;
          setReadout(`灯泡实得电压 ${vBulb.toFixed(2)}V · 功率 ${pW.toFixed(1)}W (线路压降 ${(p1 - vBulb).toFixed(2)}V)`);
          const g = Math.min(1, pW / 22);
          ctx.fillStyle = `rgba(254,240,138,${0.12 + g * 0.88})`;
          ctx.beginPath(); ctx.arc(W / 2, 82, 42, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = '#0f172a'; ctx.font = 'bold 13px monospace'; ctx.textAlign = 'center';
          ctx.fillText(`${pW.toFixed(1)} W`, W / 2, 87);
        } else if (kn.demoKind === 'buzzer_tone') {
          const on = p1 > 2.2;
          setReadout(on ? `🔊 压电片振动鸣响 (${p2} Hz · ${p1.toFixed(1)}V)` : '🔇 低于起振阈值 (<2.2V 静音)');
          ctx.strokeStyle = on ? '#f59e0b' : '#475569'; ctx.lineWidth = 2.5;
          ctx.beginPath();
          for (let x = 20; x < W - 20; x++) {
            const amp = on ? Math.min(52, (p1 - 2) * 5) : 0;
            const y = 85 - Math.sin((x - 20) * (p2 / 14000) + this.demoPhase * 3.5) * amp;
            if (x === 20) ctx.moveTo(x, y); else ctx.lineTo(x, y);
          }
          ctx.stroke();
        } else if (kn.demoKind === 'photodiode_lux') {
          const iMa = (p1 / 100) * 5.0;
          setReadout(`光强 ${p1}% → 线性反向光电流 I_photo = ${iMa.toFixed(2)} mA`);
          ctx.fillStyle = '#818cf8'; ctx.fillRect(45, 140 - iMa * 20, W - 90, iMa * 20);
          ctx.fillStyle = '#f8fafc'; ctx.font = 'bold 14px monospace'; ctx.textAlign = 'center';
          ctx.fillText(`I_photo = ${iMa.toFixed(2)} mA (高速线性响应)`, W / 2, 32);
        } else if (kn.demoKind === 'source_vi') {
          const rInt = 0.15;
          const iA = p1 / (p2 + rInt);
          const vTerm = p1 - iA * rInt;
          setReadout(`电动势 E=${p1.toFixed(1)}V · 端电压 U=${vTerm.toFixed(2)}V · 电流 I=${iA.toFixed(2)}A · 功率 ${(vTerm * iA).toFixed(1)}W`);
          ctx.fillStyle = '#38bdf8'; ctx.fillRect(50, 62, Math.min(W - 100, (vTerm / 24) * (W - 100)), 34);
          ctx.fillStyle = '#f8fafc'; ctx.font = 'bold 13px monospace'; ctx.textAlign = 'center';
          ctx.fillText(`端电压 U = ${vTerm.toFixed(2)}V (内阻压降 ${(iA * rInt).toFixed(2)}V)`, W / 2, 126);
        } else {
          // switch_loop
          const on = this.demoToggleA;
          setReadout(on ? '开关闭合：压降 ≈ 0.00V · 回路电流畅通' : '开关断开：承受全电源电压 12.0V · 电流 = 0mA');
          ctx.strokeStyle = on ? '#22c55e' : '#ef4444'; ctx.lineWidth = 4;
          ctx.beginPath(); ctx.moveTo(80, 90); ctx.lineTo(200, 90);
          ctx.moveTo(200, 90); ctx.lineTo(310, on ? 90 : 48);
          ctx.moveTo(310, 90); ctx.lineTo(440, 90); ctx.stroke();
        }
        break;
      }
    }
  }

  private stopAndDispose3D(): void {
    if (this.rafId) {
      cancelAnimationFrame(this.rafId);
      this.rafId = 0;
    }
    if (this.activeVisual) {
      this.activeVisual.cleanupOverlays();
      this.activeVisual = null;
    }
    if (this.scene) {
      this.scene.traverse((obj) => {
        const mesh = obj as THREE.Mesh;
        if (mesh.geometry) mesh.geometry.dispose();
        if (mesh.material) {
          const arr = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
          for (const m of arr) m?.dispose();
        }
      });
      this.scene.clear();
      this.scene = null;
    }
    if (this.mats) {
      this.mats.tinnedLead.dispose();
      this.mats.chrome.dispose();
      this.mats.copperCoil.dispose();
      this.mats.copperSolid.dispose();
      this.mats = null;
    }
    if (this.controls) {
      this.controls.dispose();
      this.controls = null;
    }
    if (this.renderer) {
      this.renderer.dispose();
      this.renderer = null;
    }
    this.camera = null;
  }
}
