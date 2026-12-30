export interface RotaryKnobStepOption<T = number | string> {
  value: T;
  label: string;
}

export interface RotaryKnobOptions<T = number | string> {
  label: string;
  accent?: string;
  size?: number;
  /** Discrete stepped encoder values (mutually exclusive with min/max) */
  steps?: RotaryKnobStepOption<T>[];
  /** Continuous range mode */
  min?: number;
  max?: number;
  step?: number;
  formatValue?: (val: T) => string;
  initialValue: T;
  onChange: (val: T) => void;
  onDetentClick?: () => void;
}

/**
 * Tactile Hardware Rotary Knob (V3.2 Bench Instrument Control):
 * Supports pointer drag (vertical or circular), mouse wheel, and Arrow/Home/End keys.
 * Every knob is functionally live — zero decorative-only dials!
 */
export class RotaryKnob<T = number | string> {
  public readonly el: HTMLElement;
  private readonly dialEl: HTMLElement;
  private readonly readoutEl: HTMLElement;
  private readonly opts: RotaryKnobOptions<T>;
  private value: T;
  private stepIdx = 0;

  constructor(opts: RotaryKnobOptions<T>) {
    this.opts = opts;
    this.value = opts.initialValue;
    if (opts.steps && opts.steps.length > 0) {
      const found = opts.steps.findIndex((s) => s.value === opts.initialValue);
      this.stepIdx = found >= 0 ? found : 0;
      this.value = opts.steps[this.stepIdx].value;
    }

    const sz = opts.size ?? 44;
    const accent = opts.accent ?? '#56A8F5';
    const tickCount = opts.steps ? opts.steps.length : 11;
    const ticksHtml = Array.from({ length: tickCount }, (_, i) => {
      const frac = tickCount <= 1 ? 0.5 : i / (tickCount - 1);
      const deg = -135 + frac * 270;
      return `<i class="rknob-tick" style="transform:rotate(${deg}deg)"></i>`;
    }).join('');

    this.el = document.createElement('div');
    this.el.className = 'rknob-wrap';
    this.el.style.setProperty('--rknob-sz', `${sz}px`);
    this.el.style.setProperty('--rknob-accent', accent);
    this.el.innerHTML = `
      <span class="rknob-lbl">${opts.label}</span>
      <div class="rknob-body" role="slider" tabindex="0" aria-label="${opts.label}" title="${opts.label}（上下拖动 / 滚轮 / 方向键调节）">
        <div class="rknob-ticks">${ticksHtml}</div>
        <div class="rknob-cap">
          <span class="rknob-pointer"></span>
        </div>
      </div>
      <span class="rknob-val"></span>
    `;

    this.dialEl = this.el.querySelector<HTMLElement>('.rknob-body')!;
    this.readoutEl = this.el.querySelector<HTMLElement>('.rknob-val')!;

    this.renderState();
    this.bindEvents();
  }

  public setValue(val: T, emit = false): void {
    if (this.opts.steps && this.opts.steps.length > 0) {
      const idx = this.opts.steps.findIndex((s) => s.value === val);
      if (idx < 0) return;
      if (idx === this.stepIdx && !emit) {
        this.renderState();
        return;
      }
      this.stepIdx = idx;
      this.value = this.opts.steps[idx].value;
    } else {
      const min = this.opts.min ?? 0;
      const max = this.opts.max ?? 10;
      const step = this.opts.step ?? 0.1;
      const raw = Number(val);
      const snapped = Math.round((Math.max(min, Math.min(max, raw)) - min) / step) * step + min;
      const fixed = Number(snapped.toFixed(4)) as unknown as T;
      if (fixed === this.value && !emit) {
        this.renderState();
        return;
      }
      this.value = fixed;
    }
    this.renderState();
    if (emit) {
      this.opts.onChange(this.value);
      this.opts.onDetentClick?.();
    }
  }

  public getValue(): T {
    return this.value;
  }

  private getNormalized(): number {
    if (this.opts.steps && this.opts.steps.length > 1) {
      return this.stepIdx / (this.opts.steps.length - 1);
    }
    const min = this.opts.min ?? 0;
    const max = this.opts.max ?? 10;
    return max > min ? (Number(this.value) - min) / (max - min) : 0.5;
  }

  private renderState(): void {
    const norm = Math.max(0, Math.min(1, this.getNormalized()));
    const deg = -135 + norm * 270;
    const cap = this.dialEl.querySelector<HTMLElement>('.rknob-cap');
    if (cap) cap.style.transform = `rotate(${deg.toFixed(1)}deg)`;

    let txt = '';
    if (this.opts.steps && this.opts.steps[this.stepIdx]) {
      txt = this.opts.steps[this.stepIdx].label;
    } else if (this.opts.formatValue) {
      txt = this.opts.formatValue(this.value);
    } else {
      txt = String(this.value);
    }
    this.readoutEl.textContent = txt;
    this.dialEl.setAttribute('aria-valuetext', txt);
  }

  private stepDelta(dir: number): void {
    if (this.opts.steps && this.opts.steps.length > 0) {
      const nextIdx = Math.max(0, Math.min(this.opts.steps.length - 1, this.stepIdx + dir));
      if (nextIdx !== this.stepIdx) {
        this.setValue(this.opts.steps[nextIdx].value, true);
      }
    } else {
      const step = this.opts.step ?? 0.1;
      const nextVal = (Number(this.value) + dir * step) as unknown as T;
      this.setValue(nextVal, true);
    }
  }

  private bindEvents(): void {
    let dragging = false;
    let startY = 0;
    let startNorm = 0;
    let lastEmittedStep = this.stepIdx;

    this.dialEl.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      e.preventDefault();
      e.stopPropagation();
      dragging = true;
      startY = e.clientY;
      startNorm = this.getNormalized();
      lastEmittedStep = this.stepIdx;
      this.dialEl.classList.add('dragging');
      this.dialEl.focus();
      this.dialEl.setPointerCapture(e.pointerId);
    });

    this.dialEl.addEventListener('pointermove', (e) => {
      if (!dragging) return;
      const dy = startY - e.clientY; // drag UP = increase
      const sensitivity = this.opts.steps ? 130 : 150;
      const nextNorm = Math.max(0, Math.min(1, startNorm + dy / sensitivity));

      if (this.opts.steps && this.opts.steps.length > 0) {
        const idx = Math.round(nextNorm * (this.opts.steps.length - 1));
        if (idx !== lastEmittedStep) {
          lastEmittedStep = idx;
          this.setValue(this.opts.steps[idx].value, true);
        }
      } else {
        const min = this.opts.min ?? 0;
        const max = this.opts.max ?? 10;
        const raw = min + nextNorm * (max - min);
        this.setValue(raw as unknown as T, true);
      }
    });

    const endDrag = () => {
      dragging = false;
      this.dialEl.classList.remove('dragging');
    };
    this.dialEl.addEventListener('pointerup', endDrag);
    this.dialEl.addEventListener('pointercancel', endDrag);

    this.dialEl.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault();
        e.stopPropagation();
        this.stepDelta(e.deltaY < 0 ? 1 : -1);
      },
      { passive: false }
    );

    this.dialEl.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowUp' || e.key === 'ArrowRight') {
        e.preventDefault();
        e.stopPropagation();
        this.stepDelta(1);
      } else if (e.key === 'ArrowDown' || e.key === 'ArrowLeft') {
        e.preventDefault();
        e.stopPropagation();
        this.stepDelta(-1);
      } else if (e.key === 'Home') {
        e.preventDefault();
        e.stopPropagation();
        if (this.opts.steps) this.setValue(this.opts.steps[0].value, true);
        else this.setValue((this.opts.min ?? 0) as unknown as T, true);
      } else if (e.key === 'End') {
        e.preventDefault();
        e.stopPropagation();
        if (this.opts.steps) this.setValue(this.opts.steps[this.opts.steps.length - 1].value, true);
        else this.setValue((this.opts.max ?? 10) as unknown as T, true);
      }
    });
  }
}
