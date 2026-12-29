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
}

/**
 * Professional Multi-Window Bench Instrument Manager (V3.1):
 * Turns virtual bench instruments (DMM, 2CH DSO, DC PSU, Signal Gen, Analysis, Manual, Exam)
 * into independently openable, draggable, resizable, minimizable, dockable, bring-to-front
 * floating CAD windows with Realistic ⇄ Compact mode switching!
 */
export class InstrumentWindowManager {
  private readonly hostEl: HTMLElement;
  private readonly windows = new Map<string, ManagedWindow>();
  private topZ = 45;

  constructor(hostEl: HTMLElement) {
    this.hostEl = hostEl;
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
      <div class="inst-win-titlebar">
        <span class="inst-win-title">${spec.title}${spec.subtitle ? ` <small style="opacity:.65;font-family:var(--font-mono)">${spec.subtitle}</small>` : ''}</span>
        <div class="inst-win-controls">
          ${spec.supportsCompact ? `<button type="button" class="ind-icon-btn" data-act="compact" title="切换拟真 / 精简模式">${icon('sliders', 12)}</button>` : ''}
          <button type="button" class="ind-icon-btn" data-act="dock" title="停靠 / 浮动窗口">${icon('dock', 12)}</button>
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
    };
    this.windows.set(spec.id, managed);

    // Bring to front on any click
    winEl.addEventListener('pointerdown', () => this.bringToFront(spec.id));

    // Titlebar smooth drag (clamped inside viewport)
    const bar = winEl.querySelector<HTMLElement>('.inst-win-titlebar')!;
    let dragging = false;
    let dx = 0;
    let dy = 0;

    bar.addEventListener('pointerdown', (e) => {
      if ((e.target as HTMLElement).closest('button')) return;
      if (managed.docked) return;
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
      const maxX = Math.max(8, parentR.width - Math.min(winEl.offsetWidth, 240) - 8);
      const maxY = Math.max(8, parentR.height - 64);
      const nx = Math.max(8, Math.min(maxX, e.clientX - dx));
      const ny = Math.max(8, Math.min(maxY, e.clientY - dy));
      winEl.style.left = `${Math.round(nx)}px`;
      winEl.style.top = `${Math.round(ny)}px`;
    });

    const stopDrag = () => {
      dragging = false;
    };
    bar.addEventListener('pointerup', stopDrag);
    bar.addEventListener('pointercancel', stopDrag);

    // Window control buttons
    winEl.querySelector('[data-act="compact"]')?.addEventListener('click', () => {
      managed.compact = !managed.compact;
      winEl.classList.toggle('compact-mode', managed.compact);
      spec.onResize?.();
    });
    winEl.querySelector('[data-act="dock"]')?.addEventListener('click', () => {
      managed.docked = !managed.docked;
      winEl.classList.toggle('docked', managed.docked);
      spec.onResize?.();
    });
    winEl.querySelector('[data-act="min"]')?.addEventListener('click', () => {
      managed.minimized = !managed.minimized;
      winEl.classList.toggle('minimized', managed.minimized);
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

  public bringToFront(id: string): void {
    const m = this.windows.get(id);
    if (!m) return;
    m.winEl.style.zIndex = String(++this.topZ);
  }

  private positionSmart(m: ManagedWindow): void {
    if (m.docked || window.innerWidth <= 720) return;
    const hostW = this.hostEl.clientWidth || window.innerWidth;
    const leftW = this.hostEl.querySelector('#cl-panel-left:not(.collapsed)')?.getBoundingClientRect().width ?? 48;
    const rightW = this.hostEl.querySelector('#cl-inspector-right:not(.collapsed)')?.getBoundingClientRect().width ?? 16;
    const w = m.spec.defaultWidth;
    const minX = Math.round(leftW + 10);
    const maxX = Math.max(minX, Math.round(hostW - rightW - w - 10));
    const targetX = m.spec.align === 'right' ? maxX : Math.min(maxX, Math.max(minX, m.spec.defaultLeft));
    m.winEl.style.left = `${targetX}px`;
    m.winEl.style.top = `${m.spec.defaultTop}px`;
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
  }

  public close(id: string): void {
    const m = this.windows.get(id);
    if (!m) return;
    m.winEl.classList.add('hidden');
    m.spec.onClose?.();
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
      m.winEl.classList.remove('docked', 'minimized');
      m.winEl.style.left = `${m.spec.defaultLeft}px`;
      m.winEl.style.top = `${m.spec.defaultTop}px`;
      m.winEl.style.width = `${m.spec.defaultWidth}px`;
      m.winEl.style.height = '';
    }
  }
}
