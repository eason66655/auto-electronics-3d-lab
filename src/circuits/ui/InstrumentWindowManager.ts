import { icon } from '../../ui/icons';

export interface InstrumentWindowSpec {
  id: string;
  title: string;
  subtitle?: string;
  defaultLeft: number;
  defaultTop: number;
  defaultWidth: number;
  align?: 'left' | 'right';
  supportsCompact?: boolean;
  onResize?: () => void;
  onClose?: () => void;
}

interface ManagedWindow {
  spec: InstrumentWindowSpec;
  winEl: HTMLElement;
  bodyEl: HTMLElement;
  compact: boolean;
  minimized: boolean;
  docked: boolean;
  maximized: boolean;
  preMaxRect?: { left: string; top: string; width: string; height: string };
}

/**
 * Professional Multi-Window Bench Instrument Manager (V3.2):
 * - Independent open/close/drag/resize/minimize/dock/maximize
 * - Edge-snapping during drag (to workspace edges, sidebars & sibling instruments)
 * - Double-click titlebar to maximize / restore
 * - Smart non-overlapping placement avoiding center circuit area
 * - Global onLayoutChange hook so 2D Schematic Auto-Fit immediately respects open windows!
 */
export class InstrumentWindowManager {
  private readonly hostEl: HTMLElement;
  private readonly windows = new Map<string, ManagedWindow>();
  private readonly onLayoutChange?: () => void;
  private topZ = 45;

  constructor(hostEl: HTMLElement, onLayoutChange?: () => void) {
    this.hostEl = hostEl;
    this.onLayoutChange = onLayoutChange;
    window.addEventListener('autolab:reset-layout', () => this.resetAllPositions());
  }

  public register(spec: InstrumentWindowSpec, contentEl: HTMLElement): HTMLElement {
    const winEl = document.createElement('section');
    winEl.className = 'inst-win hidden';
    winEl.dataset.winId = spec.id;
    winEl.style.left = `${spec.defaultLeft}px`;
    winEl.style.top = `${spec.defaultTop}px`;
    winEl.style.width = `${spec.defaultWidth}px`;

    winEl.innerHTML = `
      <div class="inst-win-titlebar" title="拖动窗口（靠近边缘自动吸附）· 双击标题栏放大/还原">
        <span class="inst-win-title">${spec.title}${spec.subtitle ? ` <small style="opacity:.68;font-family:var(--font-mono)">${spec.subtitle}</small>` : ''}</span>
        <div class="inst-win-controls">
          ${spec.supportsCompact ? `<button type="button" class="ind-icon-btn" data-act="compact" title="切换拟真外观 / 专业紧凑模式">${icon('sliders', 12)}</button>` : ''}
          <button type="button" class="ind-icon-btn" data-act="dock" title="停靠至底部 / 浮动窗口">${icon('dock', 12)}</button>
          <button type="button" class="ind-icon-btn" data-act="min" title="最小化 / 展开">${icon('minus', 12)}</button>
          <button type="button" class="ind-icon-btn" data-act="close" title="关闭窗口">${icon('x', 12)}</button>
        </div>
      </div>
      <div class="inst-win-body"></div>
    `;

    const bodyEl = winEl.querySelector<HTMLElement>('.inst-win-body')!;
    bodyEl.appendChild(contentEl);
    this.hostEl.appendChild(winEl);

    const managed: ManagedWindow = {
      spec,
      winEl,
      bodyEl,
      compact: false,
      minimized: false,
      docked: false,
      maximized: false,
    };
    this.windows.set(spec.id, managed);

    winEl.addEventListener('pointerdown', () => this.bringToFront(spec.id));

    const bar = winEl.querySelector<HTMLElement>('.inst-win-titlebar')!;
    let dragging = false;
    let dx = 0;
    let dy = 0;

    // Double-click titlebar -> toggle maximize / restore!
    bar.addEventListener('dblclick', (e) => {
      if ((e.target as HTMLElement).closest('button')) return;
      this.toggleMaximize(managed);
    });

    bar.addEventListener('pointerdown', (e) => {
      if ((e.target as HTMLElement).closest('button')) return;
      if (managed.docked || managed.maximized) return;
      e.preventDefault();
      this.bringToFront(spec.id);
      dragging = true;
      const r = winEl.getBoundingClientRect();
      const parentR = this.hostEl.getBoundingClientRect();
      dx = e.clientX - (r.left - parentR.left);
      dy = e.clientY - (r.top - parentR.top);
      bar.setPointerCapture(e.pointerId);
    });

    bar.addEventListener('pointermove', (e) => {
      if (!dragging) return;
      const parentR = this.hostEl.getBoundingClientRect();
      const winW = winEl.offsetWidth || spec.defaultWidth;
      const winH = winEl.offsetHeight || 220;
      const maxX = Math.max(8, parentR.width - Math.min(winW, 240) - 8);
      const maxY = Math.max(8, parentR.height - 64);
      let nx = Math.max(8, Math.min(maxX, e.clientX - dx));
      let ny = Math.max(42, Math.min(maxY, e.clientY - dy));

      // Gentle 14px magnetic snapping to workspace edges & sidebars
      const SNAP = 14;
      const leftPanelW = this.hostEl.querySelector('#cl-panel-left:not(.collapsed)')?.getBoundingClientRect().width ?? 0;
      const rightPanelW = this.hostEl.querySelector('#cl-inspector-right:not(.collapsed)')?.getBoundingClientRect().width ?? 0;
      const snapLeft = leftPanelW > 0 ? leftPanelW + 10 : 12;
      const snapRight = parentR.width - rightPanelW - winW - 10;
      const snapTop = 46;
      const snapBottom = parentR.height - winH - 54;

      if (Math.abs(nx - snapLeft) < SNAP) nx = snapLeft;
      else if (Math.abs(nx - snapRight) < SNAP) nx = snapRight;
      if (Math.abs(ny - snapTop) < SNAP) ny = snapTop;
      else if (Math.abs(ny - snapBottom) < SNAP) ny = snapBottom;

      // Snap alongside other open instrument windows
      for (const other of this.windows.values()) {
        if (other === managed || other.winEl.classList.contains('hidden')) continue;
        const or = other.winEl.getBoundingClientRect();
        const oL = or.left - parentR.left;
        const oR = or.right - parentR.left;
        const oT = or.top - parentR.top;
        const oB = or.bottom - parentR.top;
        if (Math.abs(nx - (oR + 8)) < SNAP) nx = oR + 8;
        else if (Math.abs(nx + winW - (oL - 8)) < SNAP) nx = oL - 8 - winW;
        if (Math.abs(ny - oT) < SNAP) ny = oT;
        else if (Math.abs(ny - (oB + 8)) < SNAP) ny = oB + 8;
      }

      winEl.style.left = `${Math.round(nx)}px`;
      winEl.style.top = `${Math.round(ny)}px`;
    });

    const stopDrag = () => {
      if (dragging) {
        dragging = false;
        this.onLayoutChange?.();
      }
    };
    bar.addEventListener('pointerup', stopDrag);
    bar.addEventListener('pointercancel', stopDrag);

    winEl.querySelector('[data-act="compact"]')?.addEventListener('click', () => {
      managed.compact = !managed.compact;
      winEl.classList.toggle('compact-mode', managed.compact);
      if (spec.id === 'scope' && !managed.maximized && !managed.docked) {
        winEl.style.width = managed.compact ? '368px' : `${spec.defaultWidth}px`;
      } else if (spec.id === 'dmm' && !managed.maximized && !managed.docked) {
        winEl.style.width = managed.compact ? '276px' : `${spec.defaultWidth}px`;
      }
      spec.onResize?.();
      this.onLayoutChange?.();
    });
    winEl.querySelector('[data-act="dock"]')?.addEventListener('click', () => {
      if (managed.maximized) this.toggleMaximize(managed);
      managed.docked = !managed.docked;
      winEl.classList.toggle('docked', managed.docked);
      spec.onResize?.();
      this.onLayoutChange?.();
    });
    winEl.querySelector('[data-act="min"]')?.addEventListener('click', () => {
      managed.minimized = !managed.minimized;
      winEl.classList.toggle('minimized', managed.minimized);
      this.onLayoutChange?.();
    });
    winEl.querySelector('[data-act="close"]')?.addEventListener('click', () => {
      this.close(spec.id);
    });

    if (typeof ResizeObserver !== 'undefined' && spec.onResize) {
      const ro = new ResizeObserver(() => {
        if (!winEl.classList.contains('hidden')) spec.onResize?.();
      });
      ro.observe(winEl);
    }

    return winEl;
  }

  private toggleMaximize(m: ManagedWindow): void {
    if (window.innerWidth <= 720) return;
    if (!m.maximized) {
      m.preMaxRect = {
        left: m.winEl.style.left,
        top: m.winEl.style.top,
        width: m.winEl.style.width,
        height: m.winEl.style.height,
      };
      m.docked = false;
      m.minimized = false;
      m.maximized = true;
      m.winEl.classList.remove('docked', 'minimized');
      m.winEl.classList.add('maximized');
      const leftW = this.hostEl.querySelector('#cl-panel-left:not(.collapsed)')?.getBoundingClientRect().width ?? 16;
      const rightW = this.hostEl.querySelector('#cl-inspector-right:not(.collapsed)')?.getBoundingClientRect().width ?? 16;
      const hostW = this.hostEl.clientWidth || window.innerWidth;
      const hostH = this.hostEl.clientHeight || window.innerHeight;
      m.winEl.style.left = `${Math.round(leftW + 12)}px`;
      m.winEl.style.top = '48px';
      m.winEl.style.width = `${Math.max(360, Math.round(hostW - leftW - rightW - 24))}px`;
      m.winEl.style.height = `${Math.max(280, Math.round(hostH - 110))}px`;
    } else {
      m.maximized = false;
      m.winEl.classList.remove('maximized');
      if (m.preMaxRect) {
        m.winEl.style.left = m.preMaxRect.left;
        m.winEl.style.top = m.preMaxRect.top;
        m.winEl.style.width = m.preMaxRect.width;
        m.winEl.style.height = m.preMaxRect.height;
      }
    }
    this.bringToFront(m.spec.id);
    m.spec.onResize?.();
    this.onLayoutChange?.();
  }

  public bringToFront(id: string): void {
    const m = this.windows.get(id);
    if (!m) return;
    m.winEl.style.zIndex = String(++this.topZ);
  }

  public getOpenCount(): number {
    let cnt = 0;
    for (const m of this.windows.values()) {
      if (!m.winEl.classList.contains('hidden')) cnt++;
    }
    return cnt;
  }

  private positionSmart(m: ManagedWindow): void {
    if (m.docked || m.maximized || window.innerWidth <= 720) return;
    const hostR = this.hostEl.getBoundingClientRect();
    const hostW = this.hostEl.clientWidth || window.innerWidth;
    const hostH = this.hostEl.clientHeight || window.innerHeight;
    const leftW = this.hostEl.querySelector('#cl-panel-left:not(.collapsed)')?.getBoundingClientRect().width ?? 14;
    const rightW = this.hostEl.querySelector('#cl-inspector-right:not(.collapsed)')?.getBoundingClientRect().width ?? 14;
    const w = m.compact
      ? (m.spec.id === 'scope' ? 368 : m.spec.id === 'dmm' ? 284 : m.spec.defaultWidth)
      : m.spec.defaultWidth;
    const minX = Math.round(leftW + 12);
    const maxX = Math.max(minX, Math.round(hostW - rightW - w - 12));

    // Collect open sibling rects so multi-instruments cascade/tile side-by-side without hiding each other!
    const openRects: { l: number; t: number; r: number; b: number; align?: string }[] = [];
    for (const other of this.windows.values()) {
      if (other !== m && !other.winEl.classList.contains('hidden')) {
        const or = other.winEl.getBoundingClientRect();
        openRects.push({
          l: or.left - hostR.left,
          t: or.top - hostR.top,
          r: or.right - hostR.left,
          b: or.bottom - hostR.top,
          align: other.spec.align,
        });
      }
    }

    const baseTargetX = m.spec.align === 'right' ? maxX : Math.min(maxX, Math.max(minX, m.spec.defaultLeft));
    let targetX = baseTargetX;
    let targetY = Math.min(Math.max(48, hostH - 360), m.spec.defaultTop);

    const collides = (x: number, y: number) =>
      openRects.some((o) => x < o.r - 12 && x + w > o.l + 12 && y < o.b - 12 && y + 260 > o.t + 12);

    if (collides(targetX, targetY)) {
      // Try side-by-side slots across the unobstructed middle zone first!
      const sameSide = openRects.filter((o) => o.align === m.spec.align);
      const candidates: [number, number][] = [];
      for (const o of sameSide) {
        candidates.push([Math.round(o.r + 12), 48]);
        candidates.push([Math.round(o.l - w - 12), 48]);
        candidates.push([Math.round(o.r + 12), Math.min(Math.max(48, hostH - 320), Math.round(o.t + 40))]);
      }
      candidates.push([Math.round((minX + maxX) * 0.5), 48]);
      candidates.push([Math.round((minX + maxX) * 0.5), Math.max(48, hostH - 360)]);

      let placed = false;
      for (const [cx, cy] of candidates) {
        if (cx >= minX && cx <= maxX && !collides(cx, cy)) {
          targetX = cx;
          targetY = cy;
          placed = true;
          break;
        }
      }
      if (!placed) {
        // Fallback: clean diagonal cascade step that keeps titlebar & readout unobstructed
        const k = openRects.length;
        targetX = Math.max(minX, Math.min(maxX, baseTargetX + (m.spec.align === 'right' ? -k * 36 : k * 36)));
        targetY = Math.min(Math.max(48, hostH - 340), 48 + k * 42);
      }
    }

    m.winEl.style.left = `${targetX}px`;
    m.winEl.style.top = `${targetY}px`;
  }

  public open(id: string): void {
    const m = this.windows.get(id);
    if (!m) return;
    m.minimized = false;
    const wasHidden = m.winEl.classList.contains('hidden');
    m.winEl.classList.remove('hidden', 'minimized');
    if (wasHidden) this.positionSmart(m);
    this.bringToFront(id);
    m.spec.onResize?.();
    this.onLayoutChange?.();
  }

  public close(id: string): void {
    const m = this.windows.get(id);
    if (!m) return;
    if (!m.winEl.classList.contains('hidden')) {
      m.winEl.classList.add('hidden');
      m.spec.onClose?.();
      this.onLayoutChange?.();
    }
  }

  public toggle(id: string): boolean {
    const m = this.windows.get(id);
    if (!m) return false;
    if (m.winEl.classList.contains('hidden')) {
      this.open(id);
      return true;
    }
    this.close(id);
    return false;
  }

  public isOpen(id: string): boolean {
    const m = this.windows.get(id);
    return Boolean(m && !m.winEl.classList.contains('hidden'));
  }

  public closeAll(): void {
    for (const id of this.windows.keys()) this.close(id);
  }

  public resetAllPositions(): void {
    for (const m of this.windows.values()) {
      m.docked = false;
      m.minimized = false;
      m.maximized = false;
      m.winEl.classList.remove('docked', 'minimized', 'maximized');
      m.winEl.style.left = `${m.spec.defaultLeft}px`;
      m.winEl.style.top = `${m.spec.defaultTop}px`;
      m.winEl.style.width = `${m.spec.defaultWidth}px`;
      m.winEl.style.height = '';
    }
    this.onLayoutChange?.();
  }
}
