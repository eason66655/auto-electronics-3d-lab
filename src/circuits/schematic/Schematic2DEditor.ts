import { COMPONENT_CATALOG } from '../catalog/componentCatalog';
import { buildNetlist, endpointKey } from '../solver/NetlistBuilder';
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
  getActiveWireColor: () => string;
  onSelectComponent: (compId: string | null) => void;
  onSelectWire: (wireId: string | null) => void;
  onDocumentMutated: (recordUndo: boolean) => void;
  onConnectWire: (from: WireEndpoint, to: WireEndpoint) => void;
  onDeleteItems: (compIds: string[], wireIds: string[]) => void;
  onRotateSelected: (compIds: string[]) => void;
  onPasteComponents: (clones: PlacedComponent[]) => void;
  onInspectNode?: (nodeId: number) => void;
  onProbeAttach?: (ep: WireEndpoint) => boolean;
}

interface Pt {
  x: number;
  y: number;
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

const SCALE_WORLD_TO_PX = 86; // 1.0 bench unit -> 86 schematic px (0.25 grid = 21.5px)

/**
 * Interactive Standard 2D Circuit Schematic Editor (V3.1):
 * Shares the EXACT SAME CircuitDocument and live SimulationSnapshot as the 3D Workbench!
 * Features:
 * - Standard GB/IEC schematic symbols, reference designators, live parameter values & Net labels
 * - Grid snapping, orthogonal Manhattan routing, connected junction dots vs crossing bridge arcs
 * - Pan & zoom, pin magnification & magnetic preview wire, marquee box-select, multi-move,
 *   copy/paste (Ctrl+C/V), rotate (R), Delete, ESC cancel, and crisp PNG export for PDF reports.
 */
export class Schematic2DEditor {
  private readonly layerEl: HTMLElement;
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly cbs: Schematic2DCallbacks;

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

  constructor(hostContainer: HTMLElement, cbs: Schematic2DCallbacks) {
    this.cbs = cbs;
    this.layerEl = document.createElement('div');
    this.layerEl.className = 'schematic-2d-layer hidden';
    this.layerEl.id = 'cl-schematic-2d';
    this.layerEl.innerHTML = `
      <div class="sch2d-toolbar">
        <span>2D 原理图视图</span>
        <button type="button" class="seg-btn" id="sch2d-zoom-in" title="放大">+</button>
        <button type="button" class="seg-btn" id="sch2d-zoom-out" title="缩小">−</button>
        <button type="button" class="seg-btn" id="sch2d-fit" title="适配全图">适配</button>
        <button type="button" class="seg-btn" id="sch2d-copy" title="复制选中 (Ctrl+C)">复制</button>
        <button type="button" class="seg-btn" id="sch2d-paste" title="粘贴 (Ctrl+V)">粘贴</button>
        <span class="sch2d-hint" id="sch2d-status">拖框多选 · 点引脚正交连线 · 滚轮缩放 · 右键平移</span>
      </div>
      <canvas class="sch2d-canvas" id="cl-sch2d-canvas"></canvas>
    `;
    hostContainer.appendChild(this.layerEl);

    this.canvas = this.layerEl.querySelector<HTMLCanvasElement>('#cl-sch2d-canvas')!;
    const ctx = this.canvas.getContext('2d');
    if (!ctx) throw new Error('Failed to init Schematic2DEditor 2D context');
    this.ctx = ctx;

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
      this.fitToContent();
      this.lastTs = performance.now();
      this.startLoop();
    } else {
      cancelAnimationFrame(this.rafId);
      this.pendingWireStart = null;
    }
  }

  public setSelectionFromExternal(compId: string | null, wireId: string | null): void {
    this.selectedCompIds.clear();
    if (compId) this.selectedCompIds.add(compId);
    this.selectedWireId = wireId;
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

  public fitToContent(): void {
    const doc = this.cbs.getDocument();
    if (doc.components.length === 0) {
      this.zoom = 1.0;
      this.panX = this.viewW * 0.5;
      this.panY = this.viewH * 0.5;
      return;
    }
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    for (const c of doc.components) {
      const px = c.position[0] * SCALE_WORLD_TO_PX;
      const py = c.position[2] * SCALE_WORLD_TO_PX;
      minX = Math.min(minX, px - 68);
      maxX = Math.max(maxX, px + 68);
      minY = Math.min(minY, py - 56);
      maxY = Math.max(maxY, py + 56);
    }
    const spanW = Math.max(260, maxX - minX);
    const spanH = Math.max(200, maxY - minY);
    this.zoom = Math.max(0.45, Math.min(1.45, Math.min((this.viewW - 120) / spanW, (this.viewH - 130) / spanH)));
    const cx = (minX + maxX) * 0.5;
    const cy = (minY + maxY) * 0.5;
    this.panX = this.viewW * 0.5 - cx * this.zoom;
    this.panY = this.viewH * 0.5 - cy * this.zoom + 16;
  }

  /** Renders a clean light-background schematic snapshot PNG for PDF reports */
  public exportPngDataUrl(): string {
    const off = document.createElement('canvas');
    off.width = 920;
    off.height = 520;
    const ctx = off.getContext('2d')!;
    const prevW = this.viewW, prevH = this.viewH, prevZ = this.zoom, prevPX = this.panX, prevPY = this.panY;
    this.viewW = off.width;
    this.viewH = off.height;
    this.fitToContent();
    this.renderToContext(ctx, off.width, off.height, true);
    const url = off.toDataURL('image/png');
    this.viewW = prevW; this.viewH = prevH; this.zoom = prevZ; this.panX = prevPX; this.panY = prevPY;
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
        if (d <= radius / Math.max(0.6, this.zoom) && (!best || d < best.d)) {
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

  private buildOrthogonalSegments(doc: CircuitDocument, snap: SimulationSnapshot | null): Seg[] {
    const segs: Seg[] = [];
    const wireIndexOffset = new Map<string, number>();
    doc.wires.forEach((w: WireSegment, idx: number) => {
      const a = this.resolveEndpointWorld(doc, w.from);
      const b = this.resolveEndpointWorld(doc, w.to);
      if (!a || !b) return;
      const ws = snap?.wires.get(w.id);
      const nId = snap?.endpointToNode.get(endpointKey(w.from));
      const cur = ws?.current ?? 0;

      const laneShift = ((idx % 5) - 2) * 8;
      wireIndexOffset.set(w.id, laneShift);

      if (Math.abs(a.x - b.x) < 4 || Math.abs(a.y - b.y) < 4) {
        segs.push({ a, b, wireId: w.id, nodeId: nId, color: w.color, current: cur, horiz: Math.abs(a.y - b.y) < 4 });
      } else {
        // Orthogonal 3-segment Manhattan bus avoiding direct body center overlap
        const midX = (a.x + b.x) * 0.5 + laneShift;
        const p1 = { x: midX, y: a.y };
        const p2 = { x: midX, y: b.y };
        segs.push({ a, b: p1, wireId: w.id, nodeId: nId, color: w.color, current: cur, horiz: true });
        segs.push({ a: p1, b: p2, wireId: w.id, nodeId: nId, color: w.color, current: cur, horiz: false });
        segs.push({ a: p2, b, wireId: w.id, nodeId: nId, color: w.color, current: cur, horiz: true });
      }
    });
    return segs;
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
    this.layerEl.querySelector('#sch2d-copy')?.addEventListener('click', () => this.copySelected());
    this.layerEl.querySelector('#sch2d-paste')?.addEventListener('click', () => this.pasteClipboard());

    this.canvas.addEventListener('contextmenu', (e) => e.preventDefault());

    this.canvas.addEventListener('wheel', (e) => {
      e.preventDefault();
      const rect = this.canvas.getBoundingClientRect();
      const sx = e.clientX - rect.left;
      const sy = e.clientY - rect.top;
      const before = this.screenToWorld(sx, sy);
      const factor = e.deltaY < 0 ? 1.12 : 0.89;
      this.zoom = Math.max(0.35, Math.min(2.8, this.zoom * factor));
      this.panX = sx - before.x * this.zoom;
      this.panY = sy - before.y * this.zoom;
    }, { passive: false });

    this.canvas.addEventListener('pointerdown', (e) => {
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

      // 1. Pin hit -> probe attach OR orthogonal wiring!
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

      // 2. Component hit -> select / multi-select & drag move!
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

      // 3. Wire hit -> select wire (double-click or inspect)
      const wireHit = this.findWireAt(wp);
      if (wireHit) {
        this.selectedCompIds.clear();
        this.selectedWireId = wireHit;
        this.cbs.onSelectWire(wireHit);
        return;
      }

      // 4. Empty grid -> start marquee box-selection!
      if (!e.shiftKey) this.selectedCompIds.clear();
      this.selectedWireId = null;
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
        if (Math.hypot(dxW, dzW) > 0.05) {
          if (!this.hasDraggedMove) {
            this.hasDraggedMove = true;
            this.cbs.onDocumentMutated(true);
          }
          const doc = this.cbs.getDocument();
          for (const [id, [ix, iz]] of this.dragInitPositions) {
            const c = doc.components.find((x) => x.id === id);
            if (!c) continue;
            c.position[0] = Math.max(-5.6, Math.min(5.6, Math.round((ix + dxW) / 0.25) * 0.25));
            c.position[2] = Math.max(-2.9, Math.min(2.9, Math.round((iz + dzW) / 0.25) * 0.25));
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
          const first = Array.from(this.selectedCompIds)[0] ?? null;
          this.cbs.onSelectComponent(first);
        }
      }
      this.draggingMode = 'none';
    };

    this.canvas.addEventListener('pointerup', endPointer);
    this.canvas.addEventListener('pointercancel', endPointer);

    window.addEventListener('resize', () => {
      if (this.active) this.resize();
    });

    window.addEventListener('keydown', (e) => {
      if (!this.active) return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.key === 'Escape') {
        this.pendingWireStart = null;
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
      this.animPhase = (this.animPhase + dt * 0.9) % 1;
      const isLight = document.documentElement.dataset.theme === 'light';
      this.renderToContext(this.ctx, this.viewW, this.viewH, isLight);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  private renderToContext(ctx: CanvasRenderingContext2D, W: number, H: number, isLight: boolean): void {
    const bg = isLight ? '#F6F8FA' : '#101214';
    const gridCol = isLight ? 'rgba(15, 23, 42, 0.06)' : 'rgba(255, 255, 255, 0.045)';
    const gridMajor = isLight ? 'rgba(15, 23, 42, 0.11)' : 'rgba(255, 255, 255, 0.09)';
    const fg = isLight ? '#15191F' : '#E8EAED';
    const muted = isLight ? '#5A6572' : '#929BA5';
    const accent = isLight ? '#1C6ED5' : '#56A8F5';
    const okCol = isLight ? '#1D8A5C' : '#58BE92';

    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    // 1. Crisp CAD Schematic Grid
    const step = 0.25 * SCALE_WORLD_TO_PX * this.zoom;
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

    // 2. Orthogonal Manhattan Wires + Non-Connected Crossing Bridge Arcs + Junction Dots
    const segs = this.buildOrthogonalSegments(doc, snap);

    // Detect non-connected orthogonal crossings (different nodeIds -> draw small hop bridge!)
    const crossings: { x: number; y: number; segIdx: number }[] = [];
    for (let i = 0; i < segs.length; i++) {
      const h = segs[i];
      if (!h.horiz) continue;
      const hx1 = Math.min(h.a.x, h.b.x), hx2 = Math.max(h.a.x, h.b.x), hy = h.a.y;
      for (let j = 0; j < segs.length; j++) {
        const v = segs[j];
        if (v.horiz || v.wireId === h.wireId) continue;
        if (v.nodeId !== undefined && v.nodeId === h.nodeId) continue; // Same net -> junction, not hop
        const vx = v.a.x, vy1 = Math.min(v.a.y, v.b.y), vy2 = Math.max(v.a.y, v.b.y);
        if (vx > hx1 + 8 && vx < hx2 - 8 && hy > vy1 + 8 && hy < vy2 - 8) {
          crossings.push({ x: vx, y: hy, segIdx: i });
        }
      }
    }

    for (let i = 0; i < segs.length; i++) {
      const s = segs[i];
      const isSel = s.wireId === this.selectedWireId;
      ctx.strokeStyle = isSel ? accent : (isLight && s.color === '#1e293b' ? '#2c3540' : s.color);
      ctx.lineWidth = isSel ? 3.2 : 2.1;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(s.a.x, s.a.y);
      ctx.lineTo(s.b.x, s.b.y);
      ctx.stroke();

      // Current / Electron flow arrows on active branches
      if (Math.abs(s.current) > 0.0005) {
        const len = Math.hypot(s.b.x - s.a.x, s.b.y - s.a.y);
        if (len > 24) {
          const dir = s.current >= 0 ? 1 : -1;
          const drawDot = (tNorm: number, col: string) => {
            const px = s.a.x + (s.b.x - s.a.x) * tNorm;
            const py = s.a.y + (s.b.y - s.a.y) * tNorm;
            ctx.fillStyle = col;
            ctx.beginPath(); ctx.arc(px, py, 3.1, 0, Math.PI * 2); ctx.fill();
          };
          const tConv = dir > 0 ? this.animPhase : 1 - this.animPhase;
          if (flowMode === 'conventional' || flowMode === 'both') drawDot(tConv, '#E5A54B');
          if (flowMode === 'electron' || flowMode === 'both') drawDot(1 - tConv, accent);
        }
      }
    }

    // Draw bridge hop arcs at non-connected wire crossings
    for (const cr of crossings) {
      ctx.fillStyle = bg;
      ctx.beginPath(); ctx.arc(cr.x, cr.y, 5.5, 0, Math.PI * 2); ctx.fill();
      const s = segs[cr.segIdx];
      ctx.strokeStyle = s.wireId === this.selectedWireId ? accent : s.color;
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.arc(cr.x, cr.y, 5.5, Math.PI, 0, false);
      ctx.stroke();
    }

    // Draw electrical junction dots where >=3 wire endpoints meet on the same pin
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
    const labeledNodes = new Set<number>();
    for (const { pt, count, nodeId } of epCounts.values()) {
      if (count >= 2) {
        ctx.fillStyle = okCol;
        ctx.beginPath(); ctx.arc(pt.x, pt.y, 4.2, 0, Math.PI * 2); ctx.fill();
      }
      if (nodeId !== undefined && !labeledNodes.has(nodeId)) {
        labeledNodes.add(nodeId);
        const vVal = snap?.nodeVoltages.get(nodeId);
        const tag = nodeId === 0 ? 'GND' : vVal !== undefined ? `N${nodeId} ${vVal.toFixed(1)}V` : `N${nodeId}`;
        ctx.font = '600 9.5px var(--font-mono), monospace';
        ctx.fillStyle = nodeId === 0 ? muted : accent;
        ctx.fillText(tag, pt.x + 7, pt.y - 7);
      }
    }

    // 3. Draw All Standard Schematic Symbols + Reference Designators + Parameters + Pins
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
        ctx.fillStyle = isLight ? 'rgba(28, 110, 213, 0.08)' : 'rgba(86, 168, 245, 0.11)';
        ctx.strokeStyle = accent;
        ctx.lineWidth = 1.4;
        ctx.setLineDash([4, 3]);
        ctx.strokeRect(-38, -28, 76, 56);
        ctx.fillRect(-38, -28, 76, 56);
        ctx.setLineDash([]);
      }

      // Draw rotated schematic symbol body
      ctx.save();
      ctx.rotate(-comp.rotationY);
      this.drawSymbolBody(ctx, comp, fg, accent, okCol, isLight);
      ctx.restore();

      // Reference designator & live parameter value (unrotated for readability!)
      ctx.font = '600 10.5px var(--font-sans), sans-serif';
      ctx.fillStyle = fg;
      ctx.textAlign = 'center';
      ctx.fillText(comp.label, 0, -32);

      const paramTag = this.formatParamTag(comp, rt?.current);
      if (paramTag) {
        ctx.font = '500 9.5px var(--font-mono), monospace';
        ctx.fillStyle = muted;
        ctx.fillText(paramTag, 0, 38);
      }
      ctx.restore();

      // Draw interactive pins (enlarge on hover!)
      for (const p of def.pins) {
        const pt = this.getPinWorldPt(comp, p.id);
        if (!pt) continue;
        const isHot = this.hoveredPin?.compId === comp.id && this.hoveredPin?.pinId === p.id;
        ctx.fillStyle = isHot ? accent : okCol;
        ctx.strokeStyle = bg;
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, isHot ? 6.5 : 3.8, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        if (isHot || isSel) {
          ctx.font = '600 9px var(--font-mono), monospace';
          ctx.fillStyle = isHot ? accent : muted;
          ctx.textAlign = 'left';
          ctx.fillText(p.label, pt.x + 8, pt.y + 3);
        }
      }
    }

    // 4. Live Orthogonal Wire Preview when drawing
    if (this.pendingWireStart) {
      const a = this.pendingWireStart.worldPt;
      const b = this.hoveredPin ? { x: this.hoveredPin.x, y: this.hoveredPin.y } : this.pointerWorld;
      ctx.strokeStyle = this.cbs.getActiveWireColor();
      ctx.lineWidth = 2.2;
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
    if (comp.type === 'resistor') {
      const r = Number(p.resistance ?? 330);
      return r >= 1000 ? `${(r / 1000).toFixed(r % 1000 === 0 ? 0 : 1)}kΩ` : `${r}Ω`;
    }
    if (comp.type === 'capacitor' || comp.type === 'electrolytic_cap') return `${p.capacitanceUf ?? 100}μF`;
    if (comp.type === 'inductor') return `${p.inductanceMh ?? 10}mH`;
    if (comp.type === 'dc_source' || comp.type === 'battery') return `${p.voltage ?? 12}V DC`;
    if (comp.type === 'potentiometer') return `${p.positionPct ?? 50}%`;
    if (comp.type === 'thermistor') return `${p.temperatureC ?? 25}℃`;
    if (comp.type === 'zener') return `Vz=${p.vz ?? 5.1}V`;
    if (comp.type === 'logic_gate') return String(p.gateType ?? 'AND');
    if (currentA !== undefined && Math.abs(currentA) > 1e-4) return `${(currentA * 1000).toFixed(1)}mA`;
    return '';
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
    ctx.fillStyle = isLight ? '#FFFFFF' : '#171A1D';
    ctx.lineWidth = 1.8;

    switch (comp.type) {
      case 'resistor':
      case 'thermistor':
      case 'ldr':
        ctx.beginPath(); ctx.moveTo(-34, 0); ctx.lineTo(-18, 0); ctx.moveTo(18, 0); ctx.lineTo(34, 0); ctx.stroke();
        ctx.fillRect(-18, -8, 36, 16);
        ctx.strokeRect(-18, -8, 36, 16);
        if (comp.type === 'thermistor') {
          ctx.beginPath(); ctx.moveTo(-14, 14); ctx.lineTo(14, -14); ctx.moveTo(-18, 14); ctx.lineTo(-14, 14); ctx.stroke();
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
          ctx.font = '700 11px monospace'; ctx.fillStyle = fg; ctx.fillText('+', -14, -8);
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
          ctx.beginPath(); ctx.moveTo(2, -13); ctx.lineTo(9, -20); ctx.moveTo(9, -11); ctx.lineTo(16, -18); ctx.stroke();
        }
        break;

      case 'npn':
      case 'pnp':
      case 'nmos':
      case 'pmos':
        ctx.beginPath(); ctx.arc(0, 0, 19, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(-32, 0); ctx.lineTo(-7, 0); ctx.moveTo(-7, -11); ctx.lineTo(-7, 11); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(-7, -6); ctx.lineTo(12, -18); ctx.moveTo(-7, 6); ctx.lineTo(12, 18); ctx.stroke();
        break;

      case 'lm358':
      case 'comparator':
        ctx.beginPath(); ctx.moveTo(-22, -20); ctx.lineTo(-22, 20); ctx.lineTo(24, 0); ctx.closePath(); ctx.fill(); ctx.stroke();
        ctx.font = '700 11px monospace'; ctx.fillStyle = fg; ctx.textAlign = 'left';
        ctx.fillText('+', -18, -6); ctx.fillText('−', -18, 12);
        break;

      case 'ground':
        ctx.beginPath();
        ctx.moveTo(0, -12); ctx.lineTo(0, 4);
        ctx.moveTo(-14, 4); ctx.lineTo(14, 4);
        ctx.moveTo(-9, 10); ctx.lineTo(9, 10);
        ctx.moveTo(-4, 16); ctx.lineTo(4, 16);
        ctx.stroke();
        break;

      case 'dc_source':
      case 'battery':
      case 'ac_source':
      case 'bench_psu':
      case 'sig_gen':
        ctx.beginPath(); ctx.arc(0, 0, 18, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.font = '700 10px monospace'; ctx.fillStyle = accent; ctx.textAlign = 'center';
        ctx.fillText(comp.type === 'ac_source' || comp.type === 'sig_gen' ? '~' : '±V', 0, 4);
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
        ctx.font = '600 9.5px monospace'; ctx.fillStyle = fg; ctx.textAlign = 'center';
        ctx.fillText(COMPONENT_CATALOG[comp.type]?.shortCode ?? comp.type.slice(0, 4).toUpperCase(), 0, 4);
        break;
    }
  }
}
