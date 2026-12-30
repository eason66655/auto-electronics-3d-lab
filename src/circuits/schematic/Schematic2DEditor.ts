import { COMPONENT_CATALOG } from '../catalog/componentCatalog';
import { buildNetlist, endpointKey } from '../solver/NetlistBuilder';
import type { AnalysisViewMode } from '../analysis/CircuitAnalysisEngine';
import type {
  CircuitDocument,
  CurrentFlowMode,
  PlacedComponent,
  SimulationSnapshot,
  WireEndpoint,
  WireSegment,
} from '../types';

export interface Schematic2DCallbacks {
  getDocument: () => CircuitDocument;
  getSnapshot: () => SimulationSnapshot | null;
  getFlowMode: () => CurrentFlowMode;
  getAnalysisMode?: () => AnalysisViewMode;
  getActiveWireColor: () => string;
  onSelectComponent: (compId: string | null) => void;
  onSelectWire: (wireId: string | null) => void;
  onFocusIn3D?: (compId: string) => void;
  onDocumentMutated: (recordUndo: boolean) => void;
  onConnectWire: (from: WireEndpoint, to: WireEndpoint) => void;
  onDeleteItems: (compIds: string[], wireIds: string[]) => void;
  onRotateSelected: (compIds: string[]) => void;
  onPasteComponents: (clones: PlacedComponent[]) => void;
  onInspectNode?: (nodeId: number) => void;
  onProbeAttach?: (ep: WireEndpoint) => boolean;
}

export interface Schematic2DPrefs {
  gridStepWorld: 0.25 | 0.5;
  textSize: 10 | 12 | 14;
  wireWidth: 1.6 | 2.2 | 3.0;
  nodeRadius: 3.2 | 4.5 | 6.0;
  showParams: boolean;
  showNetNames: boolean;
  showViOverlay: boolean;
  neutralWires: boolean;
}

const SCH2D_PREFS_KEY = 'autolab_v32_sch2d_prefs';
const DEFAULT_PREFS: Schematic2DPrefs = {
  gridStepWorld: 0.25,
  textSize: 12,
  wireWidth: 2.2,
  nodeRadius: 4.5,
  showParams: true,
  showNetNames: true,
  showViOverlay: true,
  neutralWires: true,
};

interface Pt {
  x: number;
  y: number;
}

interface Box {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  compId?: string;
}

interface Seg {
  a: Pt;
  b: Pt;
  wireId: string;
  nodeId: number | undefined;
  color: string;
  current: number;
  horiz: boolean;
}

const SCALE_WORLD_TO_PX = 88; // 1.0 bench unit -> 88 schematic px

function loadSch2DPrefs(): Schematic2DPrefs {
  try {
    const raw = localStorage.getItem(SCH2D_PREFS_KEY);
    if (!raw) return { ...DEFAULT_PREFS };
    return { ...DEFAULT_PREFS, ...JSON.parse(raw) };
  } catch {
    return { ...DEFAULT_PREFS };
  }
}

function saveSch2DPrefs(p: Schematic2DPrefs): void {
  try {
    localStorage.setItem(SCH2D_PREFS_KEY, JSON.stringify(p));
  } catch {
    // ignore storage quota
  }
}

function segIntersectsBox(a: Pt, b: Pt, box: Box): boolean {
  const minX = Math.min(a.x, b.x);
  const maxX = Math.max(a.x, b.x);
  const minY = Math.min(a.y, b.y);
  const maxY = Math.max(a.y, b.y);
  if (maxX <= box.x1 || minX >= box.x2 || maxY <= box.y1 || minY >= box.y2) return false;
  return true;
}

function boxesOverlap(a: Box, b: Box): boolean {
  return !(a.x2 <= b.x1 || a.x1 >= b.x2 || a.y2 <= b.y1 || a.y1 >= b.y2);
}

/**
 * Interactive Standard 2D Circuit Schematic Editor (V3.2 Craft Overhaul):
 * - Viewport-aware Auto-Fit accounting for sidebars, toolbars, docks & open floating instruments
 * - Obstacle-avoiding orthogonal Manhattan routing with bridge hop arcs & junction dots
 * - High-contrast neutral default wires (no invisible dark GND strokes!) + analysis-mode coloring
 * - Non-overlapping Net / Voltage label placement
 * - User-triggered undoable Topological Auto-Layout (Power top, GND bottom, Signal left -> right)
 * - Configurable Display Settings (grid, font size, wire width, node dot size, parameter/net/V-I toggles)
 * - 2D <-> 3D selection & focus linkage sharing the exact same CircuitDocument & SimulationSnapshot
 */
export class Schematic2DEditor {
  private readonly layerEl: HTMLElement;
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly cbs: Schematic2DCallbacks;
  private prefs: Schematic2DPrefs = loadSch2DPrefs();

  private active = false;
  private zoom = 1.0;
  private panX = 0;
  private panY = 0;
  private viewW = 800;
  private viewH = 560;

  private selectedCompIds = new Set<string>();
  private selectedWireId: string | null = null;
  private clipboard: PlacedComponent[] = [];

  private hoveredPin: { compId: string; pinId: string; x: number; y: number; label: string } | null = null;
  private pendingWireStart: { ep: WireEndpoint; worldPt: Pt } | null = null;
  private pointerScreen: Pt = { x: 0, y: 0 };
  private pointerWorld: Pt = { x: 0, y: 0 };

  private draggingMode: 'none' | 'pan' | 'move' | 'marquee' = 'none';
  private dragStartScreen: Pt = { x: 0, y: 0 };
  private dragStartWorld: Pt = { x: 0, y: 0 };
  private dragInitPositions = new Map<string, [number, number]>();
  private marqueeEndWorld: Pt = { x: 0, y: 0 };
  private hasDraggedMove = false;
  private animPhase = 0;
  private rafId = 0;
  private lastTs = performance.now();
  private fitScheduled = false;

  constructor(hostContainer: HTMLElement, cbs: Schematic2DCallbacks) {
    this.cbs = cbs;
    this.layerEl = document.createElement('div');
    this.layerEl.className = 'schematic-2d-layer hidden';
    this.layerEl.id = 'cl-schematic-2d';
    this.layerEl.innerHTML = `
      <div class="sch2d-toolbar" id="sch2d-toolbar">
        <span class="sch2d-title">2D 原理图</span>
        <span class="sch2d-sep"></span>
        <button type="button" class="seg-btn" id="sch2d-zoom-in" title="放大视图">+</button>
        <button type="button" class="seg-btn" id="sch2d-zoom-out" title="缩小视图">−</button>
        <button type="button" class="seg-btn" id="sch2d-fit" title="自动适应当前可见视窗（避让面板与仪器）">适配全图</button>
        <button type="button" class="seg-btn" id="sch2d-auto-layout" title="按拓扑结构自动整理元件布局（电源在上、地在下、信号左至右，支持 Ctrl+Z 撤销）">自动整理</button>
        <span class="sch2d-sep"></span>
        <button type="button" class="seg-btn" id="sch2d-copy" title="复制选中元件 (Ctrl+C)">复制</button>
        <button type="button" class="seg-btn" id="sch2d-paste" title="粘贴元件 (Ctrl+V)">粘贴</button>
        <button type="button" class="seg-btn hidden" id="sch2d-locate-3d" title="在 3D 实验台中定位并聚焦当前选中元件">3D 定位</button>
        <span class="sch2d-sep"></span>
        <button type="button" class="seg-btn" id="sch2d-opts-btn" title="2D 原理图显示选项（网格、字体、线宽、标注）">显示设置</button>
        <span class="sch2d-hint" id="sch2d-status">双击元件在 3D 定位 · 点引脚连线 · 右键平移</span>
      </div>
      <div class="sch2d-opts-pop hidden" id="sch2d-opts-pop">
        <div class="sch2d-opt-row">
          <span>网格密度</span>
          <select id="sch2d-opt-grid">
            <option value="0.25">精细 (0.25)</option>
            <option value="0.5">标准 (0.50)</option>
          </select>
        </div>
        <div class="sch2d-opt-row">
          <span>标注字号</span>
          <select id="sch2d-opt-text">
            <option value="10">紧凑 10px</option>
            <option value="12">标准 12px</option>
            <option value="14">清晰 14px</option>
          </select>
        </div>
        <div class="sch2d-opt-row">
          <span>导线粗细</span>
          <select id="sch2d-opt-wire">
            <option value="1.6">细线 1.6px</option>
            <option value="2.2">标准 2.2px</option>
            <option value="3">加粗 3.0px</option>
          </select>
        </div>
        <div class="sch2d-opt-row">
          <span>节点大小</span>
          <select id="sch2d-opt-node">
            <option value="3.2">小 (3.2px)</option>
            <option value="4.5">中 (4.5px)</option>
            <option value="6">大 (6.0px)</option>
          </select>
        </div>
        <label class="sch2d-opt-chk"><input type="checkbox" id="sch2d-opt-params" /><span>显示元件参数</span></label>
        <label class="sch2d-opt-chk"><input type="checkbox" id="sch2d-opt-nets" /><span>显示网络名称</span></label>
        <label class="sch2d-opt-chk"><input type="checkbox" id="sch2d-opt-vi" /><span>显示节点电压与支路电流</span></label>
        <label class="sch2d-opt-chk"><input type="checkbox" id="sch2d-opt-neutral" /><span>中性高对比导线色（推荐）</span></label>
      </div>
      <canvas class="sch2d-canvas" id="cl-sch2d-canvas"></canvas>
    `;
    hostContainer.appendChild(this.layerEl);

    this.canvas = this.layerEl.querySelector<HTMLCanvasElement>('#cl-sch2d-canvas')!;
    const ctx = this.canvas.getContext('2d');
    if (!ctx) throw new Error('Failed to init Schematic2DEditor 2D context');
    this.ctx = ctx;

    this.syncOptionsUi();
    this.bindEvents();
  }

  public isActive(): boolean {
    return this.active;
  }

  public setActive(active: boolean): void {
    this.active = active;
    this.layerEl.classList.toggle('hidden', !active);
    if (active) {
      this.resize();
      this.scheduleFitToContent();
      this.lastTs = performance.now();
      this.startLoop();
    } else {
      cancelAnimationFrame(this.rafId);
      this.pendingWireStart = null;
      this.layerEl.querySelector('#sch2d-opts-pop')?.classList.add('hidden');
    }
  }

  public scheduleFitToContent(): void {
    if (!this.active || this.fitScheduled) return;
    this.fitScheduled = true;
    requestAnimationFrame(() => {
      this.fitScheduled = false;
      if (!this.active) return;
      this.resize();
      this.fitToContent();
    });
  }

  public setSelectionFromExternal(compId: string | null, wireId: string | null): void {
    this.selectedCompIds.clear();
    if (compId) this.selectedCompIds.add(compId);
    this.selectedWireId = wireId;
    this.syncLocateButton();
  }

  private syncLocateButton(): void {
    const btn = this.layerEl.querySelector<HTMLButtonElement>('#sch2d-locate-3d');
    if (btn) btn.classList.toggle('hidden', this.selectedCompIds.size === 0);
  }

  private syncOptionsUi(): void {
    const gridSel = this.layerEl.querySelector<HTMLSelectElement>('#sch2d-opt-grid');
    const textSel = this.layerEl.querySelector<HTMLSelectElement>('#sch2d-opt-text');
    const wireSel = this.layerEl.querySelector<HTMLSelectElement>('#sch2d-opt-wire');
    const nodeSel = this.layerEl.querySelector<HTMLSelectElement>('#sch2d-opt-node');
    const pChk = this.layerEl.querySelector<HTMLInputElement>('#sch2d-opt-params');
    const nChk = this.layerEl.querySelector<HTMLInputElement>('#sch2d-opt-nets');
    const viChk = this.layerEl.querySelector<HTMLInputElement>('#sch2d-opt-vi');
    const neuChk = this.layerEl.querySelector<HTMLInputElement>('#sch2d-opt-neutral');

    if (gridSel) gridSel.value = String(this.prefs.gridStepWorld);
    if (textSel) textSel.value = String(this.prefs.textSize);
    if (wireSel) wireSel.value = String(this.prefs.wireWidth);
    if (nodeSel) nodeSel.value = String(this.prefs.nodeRadius);
    if (pChk) pChk.checked = this.prefs.showParams;
    if (nChk) nChk.checked = this.prefs.showNetNames;
    if (viChk) viChk.checked = this.prefs.showViOverlay;
    if (neuChk) neuChk.checked = this.prefs.neutralWires;
  }

  public resize(): void {
    const rect = this.layerEl.getBoundingClientRect();
    this.viewW = Math.max(300, Math.round(rect.width));
    this.viewH = Math.max(240, Math.round(rect.height));
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = Math.round(this.viewW * dpr);
    this.canvas.height = Math.round(this.viewH * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  /**
   * Computes the unobstructed safe viewport rectangle inside this.layerEl,
   * respecting expanded left/right sidebars, top launcher/toolbar, bottom dock,
   * AND any visible docked/floating instrument windows!
   */
  private getSafeViewportRect(ignoreObstacles = false): { left: number; top: number; right: number; bottom: number } {
    if (ignoreObstacles) {
      return { left: 28, top: 28, right: this.viewW - 28, bottom: this.viewH - 28 };
    }
    const base = this.layerEl.getBoundingClientRect();
    if (base.width <= 0 || base.height <= 0) {
      return { left: 28, top: 82, right: this.viewW - 28, bottom: this.viewH - 64 };
    }

    let left = 24;
    let right = this.viewW - 24;
    let top = 84;
    let bottom = this.viewH - 58;

    const root = this.layerEl.closest('#circuit-lab-root') ?? document;

    const leftPanel = root.querySelector<HTMLElement>('#cl-panel-left:not(.collapsed)');
    if (leftPanel) {
      const r = leftPanel.getBoundingClientRect();
      if (r.width > 10 && r.right > base.left) {
        left = Math.max(left, Math.round(r.right - base.left) + 22);
      }
    }

    const rightPanel = root.querySelector<HTMLElement>('#cl-inspector-right:not(.collapsed)');
    if (rightPanel) {
      const r = rightPanel.getBoundingClientRect();
      if (r.width > 10 && r.left < base.right) {
        right = Math.min(right, Math.round(r.left - base.left) - 22);
      }
    }

    const toolbar = this.layerEl.querySelector<HTMLElement>('#sch2d-toolbar');
    if (toolbar) {
      const r = toolbar.getBoundingClientRect();
      if (r.height > 10) {
        top = Math.max(top, Math.round(r.bottom - base.top) + 18);
      }
    }

    const dock = root.querySelector<HTMLElement>('.cl-dock');
    if (dock) {
      const r = dock.getBoundingClientRect();
      if (r.height > 10 && r.top < base.bottom) {
        bottom = Math.min(bottom, Math.round(r.top - base.top) - 18);
      }
    }

    // Account for open visible floating/docked instrument windows without collapsing the viewport
    const openWins = root.querySelectorAll<HTMLElement>('.inst-win:not(.hidden)');
    openWins.forEach((win) => {
      const r = win.getBoundingClientRect();
      if (r.width < 40 || r.height < 40) return;
      const wL = r.left - base.left;
      const wR = r.right - base.left;
      const wT = r.top - base.top;
      const wB = r.bottom - base.top;
      const wCx = (wL + wR) * 0.5;
      const wCy = (wT + wB) * 0.5;
      const safeMidX = (left + right) * 0.5;
      const safeMidY = (top + bottom) * 0.5;

      // Carve from the edge that preserves the largest remaining area
      const areaIfCarveRight = Math.max(0, (Math.min(right, wL - 16) - left)) * Math.max(0, bottom - top);
      const areaIfCarveBottom = Math.max(0, right - left) * Math.max(0, (Math.min(bottom, wT - 16) - top));
      const areaIfCarveLeft = Math.max(0, (right - Math.max(left, wR + 16))) * Math.max(0, bottom - top);

      if (wCx >= safeMidX && areaIfCarveRight >= areaIfCarveBottom && Math.min(right, wL - 16) - left >= 300) {
        right = Math.min(right, Math.round(wL - 16));
      } else if (wCy >= safeMidY && Math.min(bottom, wT - 16) - top >= 210) {
        bottom = Math.min(bottom, Math.round(wT - 16));
      } else if (wCx < safeMidX && areaIfCarveLeft >= areaIfCarveBottom && right - Math.max(left, wR + 16) >= 300) {
        left = Math.max(left, Math.round(wR + 16));
      }
    });

    if (right - left < 240) {
      left = 24;
      right = this.viewW - 24;
    }
    if (bottom - top < 180) {
      top = 80;
      bottom = this.viewH - 56;
    }

    return { left, top, right, bottom };
  }

  public fitToContent(ignoreObstacles = false): void {
    const doc = this.cbs.getDocument();
    const safe = this.getSafeViewportRect(ignoreObstacles);
    const safeW = Math.max(200, safe.right - safe.left);
    const safeH = Math.max(160, safe.bottom - safe.top);
    const safeCx = (safe.left + safe.right) * 0.5;
    const safeCy = (safe.top + safe.bottom) * 0.5;

    if (doc.components.length === 0) {
      this.zoom = 1.0;
      this.panX = safeCx;
      this.panY = safeCy;
      return;
    }

    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;

    for (const c of doc.components) {
      const px = c.position[0] * SCALE_WORLD_TO_PX;
      const py = c.position[2] * SCALE_WORLD_TO_PX;
      minX = Math.min(minX, px - 68);
      maxX = Math.max(maxX, px + 68);
      minY = Math.min(minY, py - 56);
      maxY = Math.max(maxY, py + 58);

      const def = COMPONENT_CATALOG[c.type];
      if (def) {
        for (const p of def.pins) {
          const pt = this.getPinWorldPt(c, p.id);
          if (!pt) continue;
          minX = Math.min(minX, pt.x - 28);
          maxX = Math.max(maxX, pt.x + 48);
          minY = Math.min(minY, pt.y - 24);
          maxY = Math.max(maxY, pt.y + 24);
        }
      }
    }

    // Include routed orthogonal wire extents so outer rails are never clipped
    const segs = this.buildOrthogonalSegments(doc, this.cbs.getSnapshot());
    for (const s of segs) {
      minX = Math.min(minX, s.a.x - 16, s.b.x - 16);
      maxX = Math.max(maxX, s.a.x + 16, s.b.x + 16);
      minY = Math.min(minY, s.a.y - 16, s.b.y - 16);
      maxY = Math.max(maxY, s.a.y + 16, s.b.y + 16);
    }

    const spanW = Math.max(220, maxX - minX);
    const spanH = Math.max(170, maxY - minY);
    const padX = 28;
    const padY = 24;
    const fitZoom = Math.min((safeW - padX * 2) / spanW, (safeH - padY * 2) / spanH);
    this.zoom = Math.max(0.38, Math.min(1.38, fitZoom));

    const cx = (minX + maxX) * 0.5;
    const cy = (minY + maxY) * 0.5;
    this.panX = safeCx - cx * this.zoom;
    this.panY = safeCy - cy * this.zoom;
  }

  /**
   * User-triggered Undoable Topological Auto-Layout (V3.2):
   * - Power sources along top rail
   * - Ground along bottom rail
   * - Signal flow left -> right (Inputs -> Bias/Input Network -> Active Stage -> Load/Output)
   * Always records an Undo snapshot first so the user can Ctrl+Z cleanly.
   */
  public autoLayoutCircuit(): void {
    const doc = this.cbs.getDocument();
    if (doc.components.length === 0) return;

    this.cbs.onDocumentMutated(true); // Record undo BEFORE mutating!

    const topRail: PlacedComponent[] = [];
    const bottomRail: PlacedComponent[] = [];
    const colInputs: PlacedComponent[] = [];
    const colPre: PlacedComponent[] = [];
    const colActive: PlacedComponent[] = [];
    const colPost: PlacedComponent[] = [];
    const colOutputs: PlacedComponent[] = [];

    const powerTypes = new Set(['dc_source', 'battery', 'bench_psu', 'regulator']);
    const inputTypes = new Set(['ac_source', 'sig_gen', 'switch', 'pushbutton', 'potentiometer', 'thermistor', 'ldr', 'photodiode']);
    const activeTypes = new Set(['lm358', 'comparator', 'npn', 'pnp', 'nmos', 'pmos', 'ne555', 'logic_gate', 'mcu', 'can_transceiver', 'bridge_rectifier', 'relay']);
    const outputTypes = new Set(['led', 'dc_motor', 'zener']);

    // Build adjacency map to classify passive resistors/caps relative to active stages
    const adj = new Map<string, Set<string>>();
    const compById = new Map<string, PlacedComponent>();
    for (const c of doc.components) {
      compById.set(c.id, c);
      adj.set(c.id, new Set());
    }
    for (const w of doc.wires) {
      if (w.from.kind === 'pin' && w.to.kind === 'pin' && w.from.componentId && w.to.componentId) {
        adj.get(w.from.componentId)?.add(w.to.componentId);
        adj.get(w.to.componentId)?.add(w.from.componentId);
      }
    }

    const activeIds = new Set(doc.components.filter((c) => activeTypes.has(c.type)).map((c) => c.id));
    const outputIds = new Set(doc.components.filter((c) => outputTypes.has(c.type)).map((c) => c.id));

    for (const c of doc.components) {
      if (c.type === 'ground') {
        bottomRail.push(c);
      } else if (powerTypes.has(c.type)) {
        topRail.push(c);
      } else if (inputTypes.has(c.type)) {
        colInputs.push(c);
      } else if (activeTypes.has(c.type)) {
        colActive.push(c);
      } else if (outputTypes.has(c.type)) {
        colOutputs.push(c);
      } else {
        // Passive components: decide left-of-active vs right-of-active by neighbors & current X
        const nbrs = adj.get(c.id) ?? new Set<string>();
        const touchesOutput = Array.from(nbrs).some((id) => outputIds.has(id));
        const touchesInput = Array.from(nbrs).some((id) => {
          const nc = compById.get(id);
          return nc ? inputTypes.has(nc.type) : false;
        });
        if (touchesOutput && !touchesInput) {
          colPost.push(c);
        } else if (touchesInput || activeIds.size > 0 && c.position[0] <= 0.25) {
          colPre.push(c);
        } else if (activeIds.size === 0) {
          colPre.push(c);
        } else {
          colPost.push(c);
        }
      }
    }

    const snap = (v: number) => Math.round(v / 0.5) * 0.5;
    const placeRow = (arr: PlacedComponent[], z: number, spacing = 2.0) => {
      const startX = -((arr.length - 1) * spacing) * 0.5;
      arr.forEach((c, i) => {
        c.position[0] = Math.max(-4.5, Math.min(4.5, snap(startX + i * spacing)));
        c.position[2] = snap(z);
        c.rotationY = 0;
      });
    };

    const nonEmptyCols = [colInputs, colPre, colActive, colPost, colOutputs].filter((col) => col.length > 0);
    const colSpacing = nonEmptyCols.length > 1 ? Math.min(2.1, 7.6 / (nonEmptyCols.length - 1)) : 0;
    const colStartX = -((nonEmptyCols.length - 1) * colSpacing) * 0.5;

    nonEmptyCols.forEach((col, cIdx) => {
      const x = Math.max(-4.5, Math.min(4.5, snap(colStartX + cIdx * colSpacing)));
      const rowSpacing = col.length > 2 ? 1.15 : 1.35;
      const startZ = -((col.length - 1) * rowSpacing) * 0.5;
      col.forEach((c, rIdx) => {
        c.position[0] = x;
        c.position[2] = Math.max(-1.25, Math.min(1.25, snap(startZ + rIdx * rowSpacing)));
        c.rotationY = 0;
      });
    });

    placeRow(topRail, -2.0, 2.2);
    placeRow(bottomRail, 2.0, 2.0);

    this.cbs.onDocumentMutated(false);
    this.fitToContent();
    const st = this.layerEl.querySelector('#sch2d-status');
    if (st) st.textContent = '已按拓扑流向自动整理（可按 Ctrl+Z 撤销恢复原布局）';
  }

  /** Renders a clean light-background schematic snapshot PNG for PDF reports */
  public exportPngDataUrl(): string {
    const off = document.createElement('canvas');
    off.width = 960;
    off.height = 540;
    const ctx = off.getContext('2d')!;
    const prevW = this.viewW;
    const prevH = this.viewH;
    const prevZ = this.zoom;
    const prevPX = this.panX;
    const prevPY = this.panY;
    this.viewW = off.width;
    this.viewH = off.height;
    this.fitToContent(true);
    this.renderToContext(ctx, off.width, off.height, true);
    const url = off.toDataURL('image/png');
    this.viewW = prevW;
    this.viewH = prevH;
    this.zoom = prevZ;
    this.panX = prevPX;
    this.panY = prevPY;
    return url;
  }

  private screenToWorld(sx: number, sy: number): Pt {
    return { x: (sx - this.panX) / this.zoom, y: (sy - this.panY) / this.zoom };
  }

  private getPinWorldPt(comp: PlacedComponent, pinId: string): Pt | null {
    const def = COMPONENT_CATALOG[comp.type];
    const pDef = def?.pins.find((p) => p.id === pinId);
    if (!pDef) return null;
    const cos = Math.cos(comp.rotationY);
    const sin = Math.sin(comp.rotationY);
    const lx = pDef.localPos[0];
    const lz = pDef.localPos[2];
    const rx = lx * cos + lz * sin;
    const rz = -lx * sin + lz * cos;
    return {
      x: (comp.position[0] + rx) * SCALE_WORLD_TO_PX,
      y: (comp.position[2] + rz) * SCALE_WORLD_TO_PX,
    };
  }

  private resolveEndpointWorld(doc: CircuitDocument, ep: WireEndpoint): Pt | null {
    if (ep.kind === 'pin' && ep.componentId && ep.pinId) {
      const comp = doc.components.find((c) => c.id === ep.componentId);
      return comp ? this.getPinWorldPt(comp, ep.pinId) : null;
    }
    return null;
  }

  private findPinAt(worldPt: Pt, radius = 16): { compId: string; pinId: string; x: number; y: number; label: string } | null {
    const doc = this.cbs.getDocument();
    let best: { compId: string; pinId: string; x: number; y: number; label: string; d: number } | null = null;
    for (const comp of doc.components) {
      const def = COMPONENT_CATALOG[comp.type];
      if (!def) continue;
      for (const p of def.pins) {
        const pt = this.getPinWorldPt(comp, p.id);
        if (!pt) continue;
        const d = Math.hypot(pt.x - worldPt.x, pt.y - worldPt.y);
        if (d <= radius / Math.max(0.55, this.zoom) && (!best || d < best.d)) {
          best = { compId: comp.id, pinId: p.id, x: pt.x, y: pt.y, label: `${comp.label}.${p.label}`, d };
        }
      }
    }
    return best;
  }

  private findCompAt(worldPt: Pt): PlacedComponent | null {
    const doc = this.cbs.getDocument();
    for (let i = doc.components.length - 1; i >= 0; i--) {
      const c = doc.components[i];
      const cx = c.position[0] * SCALE_WORLD_TO_PX;
      const cy = c.position[2] * SCALE_WORLD_TO_PX;
      if (Math.abs(worldPt.x - cx) <= 34 && Math.abs(worldPt.y - cy) <= 28) {
        return c;
      }
    }
    return null;
  }

  /**
   * Builds obstacle-avoiding orthogonal Manhattan wire segments so wires never slash through
   * unrelated component symbol bodies!
   */
  private buildOrthogonalSegments(doc: CircuitDocument, snap: SimulationSnapshot | null): Seg[] {
    const segs: Seg[] = [];
    const compBoxes: Box[] = doc.components.map((c) => {
      const cx = c.position[0] * SCALE_WORLD_TO_PX;
      const cy = c.position[2] * SCALE_WORLD_TO_PX;
      return { x1: cx - 28, y1: cy - 20, x2: cx + 28, y2: cy + 20, compId: c.id };
    });

    const countHits = (pts: Pt[], ignoreA?: string, ignoreB?: string): number => {
      let hits = 0;
      for (let i = 0; i < pts.length - 1; i++) {
        for (const box of compBoxes) {
          if (box.compId === ignoreA || box.compId === ignoreB) continue;
          if (segIntersectsBox(pts[i], pts[i + 1], box)) hits++;
        }
      }
      return hits;
    };

    const pathLen = (pts: Pt[]): number => {
      let len = 0;
      for (let i = 0; i < pts.length - 1; i++) {
        len += Math.hypot(pts[i + 1].x - pts[i].x, pts[i + 1].y - pts[i].y);
      }
      return len;
    };

    doc.wires.forEach((w: WireSegment, idx: number) => {
      const a = this.resolveEndpointWorld(doc, w.from);
      const b = this.resolveEndpointWorld(doc, w.to);
      if (!a || !b) return;

      const ws = snap?.wires.get(w.id);
      const nId = snap?.endpointToNode.get(endpointKey(w.from));
      const cur = ws?.current ?? 0;
      const laneShift = ((idx % 5) - 2) * 9;
      const ignoreA = w.from.componentId;
      const ignoreB = w.to.componentId;

      const candidates: Pt[][] = [];

      if (Math.abs(a.x - b.x) < 4 || Math.abs(a.y - b.y) < 4) {
        candidates.push([a, b]);
        // Detour candidates if a straight horizontal/vertical wire cuts through a middle component
        const offset = 36 + Math.abs(laneShift);
        if (Math.abs(a.y - b.y) < 4) {
          candidates.push([a, { x: a.x, y: a.y - offset }, { x: b.x, y: a.y - offset }, b]);
          candidates.push([a, { x: a.x, y: a.y + offset }, { x: b.x, y: a.y + offset }, b]);
        } else {
          candidates.push([a, { x: a.x - offset, y: a.y }, { x: a.x - offset, y: b.y }, b]);
          candidates.push([a, { x: a.x + offset, y: a.y }, { x: a.x + offset, y: b.y }, b]);
        }
      } else {
        const midX = (a.x + b.x) * 0.5 + laneShift;
        const midY = (a.y + b.y) * 0.5 + laneShift;
        candidates.push([a, { x: midX, y: a.y }, { x: midX, y: b.y }, b]);
        candidates.push([a, { x: a.x, y: midY }, { x: b.x, y: midY }, b]);
        candidates.push([a, { x: b.x, y: a.y }, b]);
        candidates.push([a, { x: a.x, y: b.y }, b]);
        const highY = Math.min(a.y, b.y) - 38 - (idx % 3) * 10;
        const lowY = Math.max(a.y, b.y) + 38 + (idx % 3) * 10;
        candidates.push([a, { x: a.x, y: highY }, { x: b.x, y: highY }, b]);
        candidates.push([a, { x: a.x, y: lowY }, { x: b.x, y: lowY }, b]);
      }

      let bestPts = candidates[0];
      let bestScore = Infinity;
      for (const pts of candidates) {
        const hits = countHits(pts, ignoreA, ignoreB);
        const bends = Math.max(0, pts.length - 2);
        const score = hits * 1200 + bends * 14 + pathLen(pts) * 0.08;
        if (score < bestScore) {
          bestScore = score;
          bestPts = pts;
        }
      }

      for (let k = 0; k < bestPts.length - 1; k++) {
        const p1 = bestPts[k];
        const p2 = bestPts[k + 1];
        if (Math.hypot(p2.x - p1.x, p2.y - p1.y) < 0.5) continue;
        segs.push({
          a: p1,
          b: p2,
          wireId: w.id,
          nodeId: nId,
          color: w.color,
          current: cur,
          horiz: Math.abs(p1.y - p2.y) <= Math.abs(p1.x - p2.x),
        });
      }
    });
    return segs;
  }

  private resolveWireStrokeColor(
    seg: Seg,
    isSel: boolean,
    isLight: boolean,
    accent: string,
    snap: SimulationSnapshot | null
  ): string {
    if (isSel) return accent;
    const mode = this.cbs.getAnalysisMode?.() ?? 'normal';

    if (mode === 'node_voltage' && seg.nodeId !== undefined) {
      const v = snap?.nodeVoltages.get(seg.nodeId) ?? 0;
      if (seg.nodeId === 0 || Math.abs(v) < 0.05) return isLight ? '#475569' : '#64748B';
      if (v > 6) return '#E46767';
      if (v > 2.5) return '#E5A54B';
      if (v > 0) return '#58BE92';
      return '#56A8F5';
    }
    if (mode === 'current_flow') {
      const absI = Math.abs(seg.current);
      if (absI < 0.0001) return isLight ? '#94A3B8' : '#4B5563';
      if (absI > 0.05) return '#E46767';
      if (absI > 0.005) return '#E5A54B';
      return '#58BE92';
    }

    if (this.prefs.neutralWires) {
      // High-contrast neutral industrial CAD wire color (WCAG AA compliant in both themes!)
      return isLight ? '#334155' : '#9AA8B8';
    }

    // Even if user disables neutral wires, lift near-black wires so they are never invisible on dark bg
    if (!isLight && (seg.color === '#1e293b' || seg.color === '#0f172a' || seg.color === '#000000')) {
      return '#7F8E9F';
    }
    if (isLight && (seg.color === '#f8fafc' || seg.color === '#ffffff')) {
      return '#475569';
    }
    return seg.color;
  }

  private findWireAt(worldPt: Pt): string | null {
    const doc = this.cbs.getDocument();
    const segs = this.buildOrthogonalSegments(doc, this.cbs.getSnapshot());
    const tol = 9 / Math.max(0.5, this.zoom);
    for (const s of segs) {
      const dx = s.b.x - s.a.x;
      const dy = s.b.y - s.a.y;
      const lenSq = dx * dx + dy * dy;
      if (lenSq < 1e-4) continue;
      const t = Math.max(0, Math.min(1, ((worldPt.x - s.a.x) * dx + (worldPt.y - s.a.y) * dy) / lenSq));
      const px = s.a.x + t * dx;
      const py = s.a.y + t * dy;
      if (Math.hypot(worldPt.x - px, worldPt.y - py) <= tol) return s.wireId;
    }
    return null;
  }

  private copySelected(): void {
    const doc = this.cbs.getDocument();
    const picked = doc.components.filter((c) => this.selectedCompIds.has(c.id));
    if (picked.length > 0) {
      this.clipboard = JSON.parse(JSON.stringify(picked));
      const st = this.layerEl.querySelector('#sch2d-status');
      if (st) st.textContent = `已复制 ${picked.length} 个元件（Ctrl+V 粘贴）`;
    }
  }

  private pasteClipboard(): void {
    if (this.clipboard.length === 0) return;
    const clones: PlacedComponent[] = this.clipboard.map((c, idx) => {
      const copy = JSON.parse(JSON.stringify(c)) as PlacedComponent;
      copy.id = `${c.type}_${Date.now().toString(36)}_${idx}`;
      copy.label = `${c.label}*`;
      copy.position = [c.position[0] + 0.5, c.position[1], c.position[2] + 0.5];
      delete copy.breadboardHoles;
      return copy;
    });
    this.cbs.onPasteComponents(clones);
    this.selectedCompIds = new Set(clones.map((c) => c.id));
    this.syncLocateButton();
    if (clones[0]) this.cbs.onSelectComponent(clones[0].id);
  }

  private bindEvents(): void {
    this.layerEl.querySelector('#sch2d-zoom-in')?.addEventListener('click', () => {
      this.zoom = Math.min(2.6, this.zoom * 1.18);
    });
    this.layerEl.querySelector('#sch2d-zoom-out')?.addEventListener('click', () => {
      this.zoom = Math.max(0.35, this.zoom / 1.18);
    });
    this.layerEl.querySelector('#sch2d-fit')?.addEventListener('click', () => this.fitToContent());
    this.layerEl.querySelector('#sch2d-auto-layout')?.addEventListener('click', () => this.autoLayoutCircuit());
    this.layerEl.querySelector('#sch2d-copy')?.addEventListener('click', () => this.copySelected());
    this.layerEl.querySelector('#sch2d-paste')?.addEventListener('click', () => this.pasteClipboard());
    this.layerEl.querySelector('#sch2d-locate-3d')?.addEventListener('click', () => {
      const first = Array.from(this.selectedCompIds)[0];
      if (first) this.cbs.onFocusIn3D?.(first);
    });

    const optsPop = this.layerEl.querySelector<HTMLElement>('#sch2d-opts-pop');
    this.layerEl.querySelector('#sch2d-opts-btn')?.addEventListener('click', (e) => {
      e.stopPropagation();
      optsPop?.classList.toggle('hidden');
    });

    const updatePrefs = () => {
      const gridSel = this.layerEl.querySelector<HTMLSelectElement>('#sch2d-opt-grid');
      const textSel = this.layerEl.querySelector<HTMLSelectElement>('#sch2d-opt-text');
      const wireSel = this.layerEl.querySelector<HTMLSelectElement>('#sch2d-opt-wire');
      const nodeSel = this.layerEl.querySelector<HTMLSelectElement>('#sch2d-opt-node');
      this.prefs = {
        gridStepWorld: (Number(gridSel?.value) === 0.5 ? 0.5 : 0.25) as 0.25 | 0.5,
        textSize: (Number(textSel?.value) === 10 ? 10 : Number(textSel?.value) === 14 ? 14 : 12) as 10 | 12 | 14,
        wireWidth: (Number(wireSel?.value) === 1.6 ? 1.6 : Number(wireSel?.value) === 3 ? 3.0 : 2.2) as 1.6 | 2.2 | 3.0,
        nodeRadius: (Number(nodeSel?.value) === 3.2 ? 3.2 : Number(nodeSel?.value) === 6 ? 6.0 : 4.5) as 3.2 | 4.5 | 6.0,
        showParams: Boolean(this.layerEl.querySelector<HTMLInputElement>('#sch2d-opt-params')?.checked),
        showNetNames: Boolean(this.layerEl.querySelector<HTMLInputElement>('#sch2d-opt-nets')?.checked),
        showViOverlay: Boolean(this.layerEl.querySelector<HTMLInputElement>('#sch2d-opt-vi')?.checked),
        neutralWires: Boolean(this.layerEl.querySelector<HTMLInputElement>('#sch2d-opt-neutral')?.checked),
      };
      saveSch2DPrefs(this.prefs);
    };
    optsPop?.addEventListener('change', updatePrefs);

    this.canvas.addEventListener('contextmenu', (e) => e.preventDefault());

    this.canvas.addEventListener('dblclick', (e) => {
      const rect = this.canvas.getBoundingClientRect();
      const wp = this.screenToWorld(e.clientX - rect.left, e.clientY - rect.top);
      const compHit = this.findCompAt(wp);
      if (compHit) {
        this.cbs.onSelectComponent(compHit.id);
        this.cbs.onFocusIn3D?.(compHit.id);
      } else {
        this.fitToContent();
      }
    });

    this.canvas.addEventListener('wheel', (e) => {
      e.preventDefault();
      const rect = this.canvas.getBoundingClientRect();
      const sx = e.clientX - rect.left;
      const sy = e.clientY - rect.top;
      const before = this.screenToWorld(sx, sy);
      const factor = e.deltaY < 0 ? 1.12 : 0.89;
      this.zoom = Math.max(0.32, Math.min(2.8, this.zoom * factor));
      this.panX = sx - before.x * this.zoom;
      this.panY = sy - before.y * this.zoom;
    }, { passive: false });

    this.canvas.addEventListener('pointerdown', (e) => {
      optsPop?.classList.add('hidden');
      const rect = this.canvas.getBoundingClientRect();
      const sx = e.clientX - rect.left;
      const sy = e.clientY - rect.top;
      const wp = this.screenToWorld(sx, sy);
      this.pointerScreen = { x: sx, y: sy };
      this.pointerWorld = wp;

      if (e.button === 1 || e.button === 2) {
        this.draggingMode = 'pan';
        this.dragStartScreen = { x: sx, y: sy };
        this.canvas.setPointerCapture(e.pointerId);
        return;
      }
      if (e.button !== 0) return;

      const pinHit = this.findPinAt(wp, 18);
      if (pinHit) {
        const ep: WireEndpoint = { kind: 'pin', componentId: pinHit.compId, pinId: pinHit.pinId };
        if (this.cbs.onProbeAttach?.(ep)) return;
        if (this.pendingWireStart) {
          this.cbs.onConnectWire(this.pendingWireStart.ep, ep);
          this.pendingWireStart = null;
        } else {
          this.pendingWireStart = { ep, worldPt: { x: pinHit.x, y: pinHit.y } };
        }
        return;
      }

      if (this.pendingWireStart) {
        this.pendingWireStart = null;
        return;
      }

      const compHit = this.findCompAt(wp);
      if (compHit) {
        if (e.shiftKey) {
          if (this.selectedCompIds.has(compHit.id)) this.selectedCompIds.delete(compHit.id);
          else this.selectedCompIds.add(compHit.id);
        } else if (!this.selectedCompIds.has(compHit.id)) {
          this.selectedCompIds.clear();
          this.selectedCompIds.add(compHit.id);
        }
        this.selectedWireId = null;
        this.syncLocateButton();
        this.cbs.onSelectComponent(compHit.id);
        this.draggingMode = 'move';
        this.hasDraggedMove = false;
        this.dragStartWorld = wp;
        this.dragInitPositions.clear();
        const doc = this.cbs.getDocument();
        for (const id of this.selectedCompIds) {
          const c = doc.components.find((x) => x.id === id);
          if (c) this.dragInitPositions.set(id, [c.position[0], c.position[2]]);
        }
        this.canvas.setPointerCapture(e.pointerId);
        return;
      }

      const wireHit = this.findWireAt(wp);
      if (wireHit) {
        this.selectedCompIds.clear();
        this.selectedWireId = wireHit;
        this.syncLocateButton();
        this.cbs.onSelectWire(wireHit);
        return;
      }

      if (!e.shiftKey) this.selectedCompIds.clear();
      this.selectedWireId = null;
      this.syncLocateButton();
      this.cbs.onSelectComponent(null);
      this.draggingMode = 'marquee';
      this.dragStartWorld = wp;
      this.marqueeEndWorld = wp;
      this.canvas.setPointerCapture(e.pointerId);
    });

    this.canvas.addEventListener('pointermove', (e) => {
      const rect = this.canvas.getBoundingClientRect();
      const sx = e.clientX - rect.left;
      const sy = e.clientY - rect.top;
      const wp = this.screenToWorld(sx, sy);
      this.pointerScreen = { x: sx, y: sy };
      this.pointerWorld = wp;

      if (this.draggingMode === 'pan') {
        this.panX += sx - this.dragStartScreen.x;
        this.panY += sy - this.dragStartScreen.y;
        this.dragStartScreen = { x: sx, y: sy };
        return;
      }
      if (this.draggingMode === 'move') {
        const dxW = (wp.x - this.dragStartWorld.x) / SCALE_WORLD_TO_PX;
        const dzW = (wp.y - this.dragStartWorld.y) / SCALE_WORLD_TO_PX;
        const step = this.prefs.gridStepWorld;
        if (Math.hypot(dxW, dzW) > 0.05) {
          if (!this.hasDraggedMove) {
            this.hasDraggedMove = true;
            this.cbs.onDocumentMutated(true);
          }
          const doc = this.cbs.getDocument();
          for (const [id, [ix, iz]] of this.dragInitPositions) {
            const c = doc.components.find((x) => x.id === id);
            if (!c) continue;
            c.position[0] = Math.max(-5.6, Math.min(5.6, Math.round((ix + dxW) / step) * step));
            c.position[2] = Math.max(-2.9, Math.min(2.9, Math.round((iz + dzW) / step) * step));
          }
          this.cbs.onDocumentMutated(false);
        }
        return;
      }
      if (this.draggingMode === 'marquee') {
        this.marqueeEndWorld = wp;
        return;
      }

      this.hoveredPin = this.findPinAt(wp, 18);
      this.canvas.style.cursor = this.hoveredPin || this.pendingWireStart ? 'crosshair' : 'default';
    });

    const endPointer = () => {
      if (this.draggingMode === 'marquee') {
        const x1 = Math.min(this.dragStartWorld.x, this.marqueeEndWorld.x);
        const x2 = Math.max(this.dragStartWorld.x, this.marqueeEndWorld.x);
        const y1 = Math.min(this.dragStartWorld.y, this.marqueeEndWorld.y);
        const y2 = Math.max(this.dragStartWorld.y, this.marqueeEndWorld.y);
        if (x2 - x1 > 8 && y2 - y1 > 8) {
          const doc = this.cbs.getDocument();
          for (const c of doc.components) {
            const cx = c.position[0] * SCALE_WORLD_TO_PX;
            const cy = c.position[2] * SCALE_WORLD_TO_PX;
            if (cx >= x1 && cx <= x2 && cy >= y1 && cy <= y2) {
              this.selectedCompIds.add(c.id);
            }
          }
          this.syncLocateButton();
          const first = Array.from(this.selectedCompIds)[0] ?? null;
          this.cbs.onSelectComponent(first);
        }
      }
      this.draggingMode = 'none';
    };

    this.canvas.addEventListener('pointerup', endPointer);
    this.canvas.addEventListener('pointercancel', endPointer);

    window.addEventListener('resize', () => {
      if (this.active) this.scheduleFitToContent();
    });

    window.addEventListener('keydown', (e) => {
      if (!this.active) return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.key === 'Escape') {
        this.pendingWireStart = null;
        optsPop?.classList.add('hidden');
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'c') {
        e.preventDefault();
        this.copySelected();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'v') {
        e.preventDefault();
        this.pasteClipboard();
      } else if (e.key === 'r' || e.key === 'R') {
        if (this.selectedCompIds.size > 0) {
          e.preventDefault();
          this.cbs.onRotateSelected(Array.from(this.selectedCompIds));
        }
      } else if (e.key === 'Delete' || e.key === 'Backspace') {
        if (this.selectedCompIds.size > 0 || this.selectedWireId) {
          e.preventDefault();
          this.cbs.onDeleteItems(
            Array.from(this.selectedCompIds),
            this.selectedWireId ? [this.selectedWireId] : []
          );
          this.selectedCompIds.clear();
          this.selectedWireId = null;
          this.syncLocateButton();
        }
      }
    });
  }

  private startLoop(): void {
    const tick = (now: number) => {
      if (!this.active) return;
      this.rafId = requestAnimationFrame(tick);
      const dt = Math.min((now - this.lastTs) / 1000, 0.05);
      this.lastTs = now;
      this.animPhase = (this.animPhase + dt * 0.85) % 1;
      const isLight = document.documentElement.dataset.theme === 'light';
      this.renderToContext(this.ctx, this.viewW, this.viewH, isLight);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  private renderToContext(ctx: CanvasRenderingContext2D, W: number, H: number, isLight: boolean): void {
    const bg = isLight ? '#F7F9FB' : '#111417';
    const gridCol = isLight ? 'rgba(15, 23, 42, 0.055)' : 'rgba(255, 255, 255, 0.04)';
    const gridMajor = isLight ? 'rgba(15, 23, 42, 0.11)' : 'rgba(255, 255, 255, 0.085)';
    const fg = isLight ? '#15191F' : '#ECEFF3';
    const muted = isLight ? '#52606D' : '#9AA5B1';
    const accent = isLight ? '#1C6ED5' : '#56A8F5';
    const okCol = isLight ? '#1D8A5C' : '#58BE92';

    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    // 1. Crisp CAD Schematic Grid
    const step = this.prefs.gridStepWorld * SCALE_WORLD_TO_PX * this.zoom;
    if (step >= 7) {
      const startX = ((this.panX % step) + step) % step;
      const startY = ((this.panY % step) + step) % step;
      ctx.lineWidth = 1;
      for (let x = startX; x < W; x += step) {
        const major = Math.abs(Math.round((x - this.panX) / step)) % 4 === 0;
        ctx.strokeStyle = major ? gridMajor : gridCol;
        ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke();
      }
      for (let y = startY; y < H; y += step) {
        const major = Math.abs(Math.round((y - this.panY) / step)) % 4 === 0;
        ctx.strokeStyle = major ? gridMajor : gridCol;
        ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke();
      }
    }

    const doc = this.cbs.getDocument();
    const snap = this.cbs.getSnapshot();
    const net = buildNetlist(doc);
    const flowMode = this.cbs.getFlowMode();

    ctx.save();
    ctx.translate(this.panX, this.panY);
    ctx.scale(this.zoom, this.zoom);

    // Seed collision boxes with component bodies + designators so net labels never overlap them
    const occupiedBoxes: Box[] = doc.components.map((c) => {
      const cx = c.position[0] * SCALE_WORLD_TO_PX;
      const cy = c.position[2] * SCALE_WORLD_TO_PX;
      return { x1: cx - 42, y1: cy - 46, x2: cx + 42, y2: cy + 48 };
    });

    // 2. Obstacle-Avoiding Orthogonal Wires + Bridge Hop Arcs + Junction Dots
    const segs = this.buildOrthogonalSegments(doc, snap);

    const crossings: { x: number; y: number; segIdx: number }[] = [];
    for (let i = 0; i < segs.length; i++) {
      const h = segs[i];
      if (!h.horiz) continue;
      const hx1 = Math.min(h.a.x, h.b.x);
      const hx2 = Math.max(h.a.x, h.b.x);
      const hy = h.a.y;
      for (let j = 0; j < segs.length; j++) {
        const v = segs[j];
        if (v.horiz || v.wireId === h.wireId) continue;
        if (v.nodeId !== undefined && v.nodeId === h.nodeId) continue;
        const vx = v.a.x;
        const vy1 = Math.min(v.a.y, v.b.y);
        const vy2 = Math.max(v.a.y, v.b.y);
        if (vx > hx1 + 8 && vx < hx2 - 8 && hy > vy1 + 8 && hy < vy2 - 8) {
          crossings.push({ x: vx, y: hy, segIdx: i });
        }
      }
    }

    for (let i = 0; i < segs.length; i++) {
      const s = segs[i];
      const isSel = s.wireId === this.selectedWireId;
      const stroke = this.resolveWireStrokeColor(s, isSel, isLight, accent, snap);
      ctx.strokeStyle = stroke;
      ctx.lineWidth = isSel ? this.prefs.wireWidth + 1.2 : this.prefs.wireWidth;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(s.a.x, s.a.y);
      ctx.lineTo(s.b.x, s.b.y);
      ctx.stroke();

      // Current / Electron flow dots (cleanly scaled to current magnitude, stops when I ≈ 0)
      if (Math.abs(s.current) > 0.00025) {
        const len = Math.hypot(s.b.x - s.a.x, s.b.y - s.a.y);
        if (len > 26) {
          const dir = s.current >= 0 ? 1 : -1;
          const speedBoost = Math.min(1.8, 0.65 + Math.log10(1 + Math.abs(s.current) * 600) * 0.45);
          const phase = (this.animPhase * speedBoost) % 1;
          const drawDot = (tNorm: number, col: string) => {
            const px = s.a.x + (s.b.x - s.a.x) * tNorm;
            const py = s.a.y + (s.b.y - s.a.y) * tNorm;
            ctx.fillStyle = col;
            ctx.beginPath();
            ctx.arc(px, py, 3.0, 0, Math.PI * 2);
            ctx.fill();
          };
          const tConv = dir > 0 ? phase : 1 - phase;
          if (flowMode === 'conventional' || flowMode === 'both') drawDot(tConv, '#E5A54B');
          if (flowMode === 'electron' || flowMode === 'both') drawDot(1 - tConv, accent);
        }
      }
    }

    // Bridge hop arcs matching resolved wire stroke color!
    for (const cr of crossings) {
      ctx.fillStyle = bg;
      ctx.beginPath();
      ctx.arc(cr.x, cr.y, 5.8, 0, Math.PI * 2);
      ctx.fill();
      const s = segs[cr.segIdx];
      const isSel = s.wireId === this.selectedWireId;
      ctx.strokeStyle = this.resolveWireStrokeColor(s, isSel, isLight, accent, snap);
      ctx.lineWidth = isSel ? this.prefs.wireWidth + 1.0 : this.prefs.wireWidth;
      ctx.beginPath();
      ctx.arc(cr.x, cr.y, 5.5, Math.PI, 0, false);
      ctx.stroke();
    }

    // Electrical junction dots & collision-avoided Net / Voltage labels
    const epCounts = new Map<string, { pt: Pt; count: number; nodeId: number | undefined }>();
    for (const w of doc.wires) {
      for (const ep of [w.from, w.to]) {
        const k = endpointKey(ep);
        const pt = this.resolveEndpointWorld(doc, ep);
        if (!pt) continue;
        const prev = epCounts.get(k);
        const nId = net.endpointToNode.get(k);
        epCounts.set(k, { pt, count: (prev?.count ?? 0) + 1, nodeId: nId });
      }
    }

    const labelFontSize = Math.max(9.5, this.prefs.textSize - 1.5);
    const labeledNodes = new Set<number>();
    for (const { pt, count, nodeId } of epCounts.values()) {
      if (count >= 2) {
        ctx.fillStyle = okCol;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, this.prefs.nodeRadius, 0, Math.PI * 2);
        ctx.fill();
      }
      if ((this.prefs.showNetNames || this.prefs.showViOverlay) && nodeId !== undefined && !labeledNodes.has(nodeId)) {
        labeledNodes.add(nodeId);
        const vVal = snap?.nodeVoltages.get(nodeId);
        let tag = '';
        if (nodeId === 0) {
          tag = this.prefs.showNetNames ? 'GND' : '';
        } else {
          const parts: string[] = [];
          if (this.prefs.showNetNames) parts.push(`N${nodeId}`);
          if (this.prefs.showViOverlay && vVal !== undefined) parts.push(`${vVal.toFixed(2)}V`);
          tag = parts.join(' ');
        }
        if (tag) {
          ctx.font = `600 ${labelFontSize}px var(--font-mono), monospace`;
          const tw = ctx.measureText(tag).width + 8;
          const th = labelFontSize + 5;
          const offsets: [number, number][] = [
            [8, -th - 5],
            [-tw - 8, -th - 5],
            [8, 6],
            [-tw - 8, 6],
            [10, -th * 0.5],
            [-tw - 10, -th * 0.5],
          ];
          let chosenX = pt.x + 8;
          let chosenY = pt.y - th - 5;
          for (const [ox, oy] of offsets) {
            const box: Box = { x1: pt.x + ox, y1: pt.y + oy, x2: pt.x + ox + tw, y2: pt.y + oy + th };
            if (!occupiedBoxes.some((b) => boxesOverlap(b, box))) {
              chosenX = box.x1;
              chosenY = box.y1;
              occupiedBoxes.push(box);
              break;
            }
          }
          // Subtle pill backdrop for crisp legibility over grid/wires
          ctx.fillStyle = isLight ? 'rgba(247, 249, 251, 0.9)' : 'rgba(17, 20, 23, 0.88)';
          ctx.fillRect(chosenX, chosenY, tw, th);
          ctx.strokeStyle = isLight ? 'rgba(15, 23, 42, 0.12)' : 'rgba(255, 255, 255, 0.1)';
          ctx.lineWidth = 0.8;
          ctx.strokeRect(chosenX, chosenY, tw, th);
          ctx.fillStyle = nodeId === 0 ? muted : accent;
          ctx.textAlign = 'left';
          ctx.textBaseline = 'middle';
          ctx.fillText(tag, chosenX + 4, chosenY + th * 0.5 + 0.5);
          ctx.textBaseline = 'alphabetic';
        }
      }
    }

    // 3. Draw Standard IEC Schematic Symbols + Designators + Live Values + Pins
    const titleSize = this.prefs.textSize;
    const paramSize = Math.max(9.5, this.prefs.textSize - 1.5);

    for (const comp of doc.components) {
      const def = COMPONENT_CATALOG[comp.type];
      if (!def) continue;
      const cx = comp.position[0] * SCALE_WORLD_TO_PX;
      const cy = comp.position[2] * SCALE_WORLD_TO_PX;
      const isSel = this.selectedCompIds.has(comp.id);
      const rt = snap?.components.get(comp.id);

      ctx.save();
      ctx.translate(cx, cy);
      if (isSel) {
        ctx.fillStyle = isLight ? 'rgba(28, 110, 213, 0.08)' : 'rgba(86, 168, 245, 0.12)';
        ctx.strokeStyle = accent;
        ctx.lineWidth = 1.5;
        ctx.setLineDash([4, 3]);
        ctx.strokeRect(-40, -30, 80, 60);
        ctx.fillRect(-40, -30, 80, 60);
        ctx.setLineDash([]);
      }

      // Draw rotated symbol body
      ctx.save();
      ctx.rotate(-comp.rotationY);
      this.drawSymbolBody(ctx, comp, fg, accent, okCol, isLight);
      ctx.restore();

      // Reference designator (always horizontal above symbol)
      ctx.font = `600 ${titleSize}px var(--font-sans), sans-serif`;
      ctx.fillStyle = fg;
      ctx.textAlign = 'center';
      ctx.fillText(comp.label, 0, -31);

      // Parameter / current tag below symbol
      if (this.prefs.showParams || this.prefs.showViOverlay) {
        const paramTag = this.formatParamTag(comp, this.prefs.showViOverlay ? rt?.current : undefined);
        if (paramTag) {
          ctx.font = `500 ${paramSize}px var(--font-mono), monospace`;
          ctx.fillStyle = muted;
          ctx.fillText(paramTag, 0, 39);
        }
      }
      ctx.restore();

      // Interactive pins (enlarge cleanly on hover)
      for (const p of def.pins) {
        const pt = this.getPinWorldPt(comp, p.id);
        if (!pt) continue;
        const isHot = this.hoveredPin?.compId === comp.id && this.hoveredPin?.pinId === p.id;
        ctx.fillStyle = isHot ? accent : okCol;
        ctx.strokeStyle = bg;
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, isHot ? this.prefs.nodeRadius + 2.5 : Math.max(3.2, this.prefs.nodeRadius - 0.6), 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        if (isHot || isSel) {
          ctx.font = `600 ${Math.max(9.5, titleSize - 2)}px var(--font-mono), monospace`;
          ctx.fillStyle = isHot ? accent : muted;
          ctx.textAlign = 'left';
          ctx.fillText(p.label, pt.x + 8, pt.y + 3);
        }
      }
    }

    // 4. Live Orthogonal Wire Preview
    if (this.pendingWireStart) {
      const a = this.pendingWireStart.worldPt;
      const b = this.hoveredPin ? { x: this.hoveredPin.x, y: this.hoveredPin.y } : this.pointerWorld;
      ctx.strokeStyle = accent;
      ctx.lineWidth = this.prefs.wireWidth + 0.4;
      ctx.setLineDash([5, 4]);
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // 5. Marquee Selection Box
    if (this.draggingMode === 'marquee') {
      const x = Math.min(this.dragStartWorld.x, this.marqueeEndWorld.x);
      const y = Math.min(this.dragStartWorld.y, this.marqueeEndWorld.y);
      const w = Math.abs(this.marqueeEndWorld.x - this.dragStartWorld.x);
      const h = Math.abs(this.marqueeEndWorld.y - this.dragStartWorld.y);
      ctx.fillStyle = 'rgba(86, 168, 245, 0.12)';
      ctx.strokeStyle = accent;
      ctx.lineWidth = 1.2;
      ctx.fillRect(x, y, w, h);
      ctx.strokeRect(x, y, w, h);
    }

    ctx.restore();
    void this.pointerScreen;
  }

  private formatParamTag(comp: PlacedComponent, currentA?: number): string {
    const p = comp.params;
    const parts: string[] = [];
    if (this.prefs.showParams) {
      if (comp.type === 'resistor') {
        const r = Number(p.resistance ?? 330);
        parts.push(r >= 1000 ? `${(r / 1000).toFixed(r % 1000 === 0 ? 0 : 1)}kΩ` : `${r}Ω`);
      } else if (comp.type === 'capacitor' || comp.type === 'electrolytic_cap') {
        parts.push(`${p.capacitanceUf ?? 100}μF`);
      } else if (comp.type === 'inductor') {
        parts.push(`${p.inductanceMh ?? 10}mH`);
      } else if (comp.type === 'dc_source' || comp.type === 'battery' || comp.type === 'bench_psu') {
        parts.push(`${p.voltage ?? 12}V`);
      } else if (comp.type === 'sig_gen' || comp.type === 'ac_source') {
        parts.push(`${p.amplitude ?? 2}Vp ${p.frequency ?? 2}Hz`);
      } else if (comp.type === 'potentiometer') {
        parts.push(`${p.positionPct ?? 50}%`);
      } else if (comp.type === 'thermistor') {
        parts.push(`${p.temperatureC ?? 25}℃`);
      } else if (comp.type === 'zener') {
        parts.push(`Vz=${p.vz ?? 5.1}V`);
      } else if (comp.type === 'logic_gate') {
        parts.push(String(p.gateType ?? 'AND'));
      }
    }
    if (currentA !== undefined && Math.abs(currentA) > 1e-4 && parts.length === 0) {
      parts.push(`${(currentA * 1000).toFixed(1)}mA`);
    }
    return parts.join(' ');
  }

  private drawSymbolBody(
    ctx: CanvasRenderingContext2D,
    comp: PlacedComponent,
    fg: string,
    accent: string,
    okCol: string,
    isLight: boolean
  ): void {
    ctx.strokeStyle = fg;
    ctx.fillStyle = isLight ? '#FFFFFF' : '#181C20';
    ctx.lineWidth = 1.9;

    switch (comp.type) {
      case 'resistor':
      case 'thermistor':
      case 'ldr':
        ctx.beginPath(); ctx.moveTo(-34, 0); ctx.lineTo(-18, 0); ctx.moveTo(18, 0); ctx.lineTo(34, 0); ctx.stroke();
        ctx.fillRect(-18, -8, 36, 16);
        ctx.strokeRect(-18, -8, 36, 16);
        if (comp.type === 'thermistor') {
          ctx.beginPath(); ctx.moveTo(-14, 14); ctx.lineTo(14, -14); ctx.moveTo(-19, 14); ctx.lineTo(-14, 14); ctx.stroke();
        } else if (comp.type === 'ldr') {
          ctx.strokeStyle = accent;
          ctx.beginPath(); ctx.moveTo(-12, -20); ctx.lineTo(-4, -12); ctx.moveTo(-3, -20); ctx.lineTo(5, -12); ctx.stroke();
        }
        break;

      case 'potentiometer':
        ctx.beginPath(); ctx.moveTo(-34, 0); ctx.lineTo(-18, 0); ctx.moveTo(18, 0); ctx.lineTo(34, 0); ctx.stroke();
        ctx.fillRect(-18, -8, 36, 16); ctx.strokeRect(-18, -8, 36, 16);
        ctx.strokeStyle = accent;
        ctx.beginPath(); ctx.moveTo(0, -24); ctx.lineTo(0, -9); ctx.lineTo(-4, -14); ctx.moveTo(0, -9); ctx.lineTo(4, -14); ctx.stroke();
        break;

      case 'capacitor':
      case 'electrolytic_cap':
        ctx.beginPath();
        ctx.moveTo(-34, 0); ctx.lineTo(-5, 0);
        ctx.moveTo(5, 0); ctx.lineTo(34, 0);
        ctx.moveTo(-5, -14); ctx.lineTo(-5, 14);
        ctx.moveTo(5, -14); ctx.lineTo(5, 14);
        ctx.stroke();
        if (comp.type === 'electrolytic_cap') {
          ctx.font = '700 11px monospace'; ctx.fillStyle = fg; ctx.textAlign = 'center'; ctx.fillText('+', -13, -7);
        }
        break;

      case 'inductor':
        ctx.beginPath(); ctx.moveTo(-34, 0); ctx.lineTo(-20, 0); ctx.moveTo(20, 0); ctx.lineTo(34, 0); ctx.stroke();
        for (let k = 0; k < 4; k++) {
          ctx.beginPath(); ctx.arc(-15 + k * 10, 0, 5, Math.PI, 0, false); ctx.stroke();
        }
        break;

      case 'diode':
      case 'zener':
      case 'led':
      case 'photodiode':
        ctx.beginPath(); ctx.moveTo(-34, 0); ctx.lineTo(-10, 0); ctx.moveTo(10, 0); ctx.lineTo(34, 0); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(-10, -11); ctx.lineTo(-10, 11); ctx.lineTo(10, 0); ctx.closePath(); ctx.fill(); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(10, -11); ctx.lineTo(10, 11); ctx.stroke();
        if (comp.type === 'zener') {
          ctx.beginPath(); ctx.moveTo(10, -11); ctx.lineTo(14, -14); ctx.moveTo(10, 11); ctx.lineTo(6, 14); ctx.stroke();
        } else if (comp.type === 'led') {
          ctx.strokeStyle = okCol;
          ctx.beginPath(); ctx.moveTo(2, -13); ctx.lineTo(10, -21); ctx.moveTo(10, -11); ctx.lineTo(18, -19); ctx.stroke();
        } else if (comp.type === 'photodiode') {
          ctx.strokeStyle = accent;
          ctx.beginPath(); ctx.moveTo(10, -21); ctx.lineTo(2, -13); ctx.moveTo(18, -19); ctx.lineTo(10, -11); ctx.stroke();
        }
        break;

      case 'npn':
      case 'pnp':
        ctx.beginPath(); ctx.arc(0, 0, 19, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(-32, 0); ctx.lineTo(-7, 0); ctx.moveTo(-7, -11); ctx.lineTo(-7, 11); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(-7, -6); ctx.lineTo(12, -18); ctx.moveTo(-7, 6); ctx.lineTo(12, 18); ctx.stroke();
        // Emitter arrow distinguishes NPN vs PNP
        ctx.fillStyle = fg;
        ctx.beginPath();
        if (comp.type === 'npn') {
          ctx.moveTo(10, 16); ctx.lineTo(2, 15); ctx.lineTo(6, 9);
        } else {
          ctx.moveTo(-4, 8); ctx.lineTo(4, 9); ctx.lineTo(0, 15);
        }
        ctx.closePath(); ctx.fill();
        break;

      case 'nmos':
      case 'pmos':
        ctx.beginPath(); ctx.arc(0, 0, 19, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(-32, 0); ctx.lineTo(-10, 0);
        ctx.moveTo(-10, -11); ctx.lineTo(-10, 11); // Insulated gate plate
        ctx.moveTo(-5, -12); ctx.lineTo(-5, -5);
        ctx.moveTo(-5, -3); ctx.lineTo(-5, 3);
        ctx.moveTo(-5, 5); ctx.lineTo(-5, 12);
        ctx.moveTo(-5, -9); ctx.lineTo(12, -9); ctx.lineTo(12, -18);
        ctx.moveTo(-5, 9); ctx.lineTo(12, 9); ctx.lineTo(12, 18);
        ctx.stroke();
        break;

      case 'lm358':
      case 'comparator':
        ctx.beginPath(); ctx.moveTo(-22, -21); ctx.lineTo(-22, 21); ctx.lineTo(25, 0); ctx.closePath(); ctx.fill(); ctx.stroke();
        ctx.font = '700 12px monospace'; ctx.fillStyle = fg; ctx.textAlign = 'left';
        ctx.fillText('+', -18, -5); ctx.fillText('−', -18, 12);
        break;

      case 'ground':
        ctx.beginPath();
        ctx.moveTo(0, -14); ctx.lineTo(0, 4);
        ctx.moveTo(-15, 4); ctx.lineTo(15, 4);
        ctx.moveTo(-10, 10); ctx.lineTo(10, 10);
        ctx.moveTo(-4, 16); ctx.lineTo(4, 16);
        ctx.stroke();
        break;

      case 'dc_source':
      case 'battery':
      case 'ac_source':
      case 'bench_psu':
      case 'sig_gen':
        ctx.beginPath(); ctx.arc(0, 0, 19, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.font = '700 12px monospace'; ctx.fillStyle = accent; ctx.textAlign = 'center';
        ctx.fillText(comp.type === 'ac_source' || comp.type === 'sig_gen' ? '~' : '±V', 0, 4);
        break;

      case 'dc_motor':
        ctx.beginPath(); ctx.arc(0, 0, 19, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.font = '700 13px monospace'; ctx.fillStyle = okCol; ctx.textAlign = 'center';
        ctx.fillText('M', 0, 5);
        break;

      case 'fuse':
        ctx.beginPath(); ctx.moveTo(-34, 0); ctx.lineTo(34, 0); ctx.stroke();
        ctx.strokeRect(-18, -7, 36, 14);
        break;

      case 'switch':
      case 'pushbutton':
        ctx.beginPath(); ctx.moveTo(-34, 0); ctx.lineTo(-14, 0); ctx.moveTo(14, 0); ctx.lineTo(34, 0); ctx.stroke();
        ctx.strokeStyle = comp.params.closed ? okCol : fg;
        ctx.beginPath(); ctx.moveTo(-14, 0); ctx.lineTo(14, comp.params.closed ? 0 : -11); ctx.stroke();
        break;

      default:
        ctx.fillRect(-26, -18, 52, 36);
        ctx.strokeRect(-26, -18, 52, 36);
        ctx.font = '600 10px monospace'; ctx.fillStyle = fg; ctx.textAlign = 'center';
        ctx.fillText(COMPONENT_CATALOG[comp.type]?.shortCode ?? comp.type.slice(0, 4).toUpperCase(), 0, 4);
        break;
    }
  }
}
