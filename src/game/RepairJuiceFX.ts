import { autoSound } from './AutoSoundEngine';

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  life: number;
  maxLife: number;
  rot: number;
  vrot: number;
}

/**
 * Tactile "Game Juice" Overlay Engine:
 * - Zero-layout-impact transparent celebration spark/confetti canvas
 * - Floating arcade reward/penalty popups (+¥900, +120 XP, 误换 -¥150)
 * - Interactive 0.45s–0.7s Pneumatic Impact-Wrench part-swap modal animation
 * - Subtle viewport mechanical micro-shake on torque lock & engine kick
 */
class RepairJuiceFXImpl {
  private canvas: HTMLCanvasElement | null = null;
  private ctx: CanvasRenderingContext2D | null = null;
  private particles: Particle[] = [];
  private rafId = 0;
  private toastHost: HTMLElement | null = null;

  private ensureLayers(): void {
    if (typeof document === 'undefined') return;
    if (!this.canvas) {
      const c = document.createElement('canvas');
      c.className = 'juice-fx-canvas';
      c.width = window.innerWidth;
      c.height = window.innerHeight;
      document.body.appendChild(c);
      this.canvas = c;
      this.ctx = c.getContext('2d');
      window.addEventListener('resize', () => {
        if (!this.canvas) return;
        this.canvas.width = window.innerWidth;
        this.canvas.height = window.innerHeight;
      });
    }
    if (!this.toastHost) {
      const host = document.createElement('div');
      host.className = 'juice-toast-host';
      document.body.appendChild(host);
      this.toastHost = host;
    }
  }

  /** Fires a crisp burst of celebration confetti / repair sparks */
  public burstSparks(count = 65, originX?: number, originY?: number, palette?: string[]): void {
    this.ensureLayers();
    if (!this.canvas) return;
    const cx = originX ?? this.canvas.width * 0.5;
    const cy = originY ?? this.canvas.height * 0.42;
    const colors = palette ?? ['#38bdf8', '#34d399', '#fbbf24', '#f472b6', '#ffffff'];

    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 2.4 + Math.random() * 8.5;
      this.particles.push({
        x: cx,
        y: cy,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 3.6,
        size: 4 + Math.random() * 5,
        color: colors[i % colors.length],
        life: 0,
        maxLife: 0.75 + Math.random() * 0.65,
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 0.28,
      });
    }
    if (!this.rafId) this.loop();
  }

  /** Rising arcade floating text (e.g. "+¥850 · +140 XP", "🔧 拆装完成!", "-¥150 误换") */
  public floatText(text: string, tone: 'good' | 'gold' | 'bad' | 'info' = 'gold'): void {
    this.ensureLayers();
    const el = document.createElement('div');
    el.className = `juice-float-text tone-${tone}`;
    el.textContent = text;
    document.body.appendChild(el);
    window.setTimeout(() => el.remove(), 1650);
  }

  /** Slide-in garage notification toast (achievements, OBD scan results, rank up!) */
  public toast(title: string, subtitle: string, tone: 'gold' | 'cyan' | 'emerald' | 'rose' = 'cyan'): void {
    this.ensureLayers();
    if (!this.toastHost) return;
    const card = document.createElement('div');
    card.className = `juice-toast tone-${tone}`;
    card.innerHTML = `<strong>${title}</strong><span>${subtitle}</span>`;
    this.toastHost.appendChild(card);
    window.setTimeout(() => {
      card.classList.add('fade-out');
      window.setTimeout(() => card.remove(), 260);
    }, 3400);
  }

  /** Subtle mechanical impact shake on the 3D workspace */
  public microShake(): void {
    const ws = document.querySelector<HTMLElement>('.lab-workspace');
    if (!ws) return;
    ws.classList.remove('juice-shake');
    void ws.offsetWidth;
    ws.classList.add('juice-shake');
    window.setTimeout(() => ws.classList.remove('juice-shake'), 240);
  }

  /**
   * Tactile "Car Mechanic Simulator" Pneumatic Impact-Wrench Part Replacement Sequence!
   * Plays realistic bolt-unscrew audio + shows sleek progress ring + triggers spark burst + calls onDone!
   */
  public runWrenchSwap(partLabel: string, upgraded: boolean, onDone: () => void): void {
    this.ensureLayers();
    autoSound.playImpactWrench(upgraded);

    const durMs = upgraded ? 340 : 580;
    const overlay = document.createElement('div');
    overlay.className = 'juice-wrench-pill';
    overlay.innerHTML = `
      <span class="jw-icon">${upgraded ? '⚡' : '🔧'}</span>
      <div class="jw-body">
        <div class="jw-title">${upgraded ? '气动风炮极速换件' : '拆装紧固中'} · ${partLabel}</div>
        <div class="jw-track"><div class="jw-fill" style="animation-duration:${durMs}ms"></div></div>
      </div>
    `;
    document.body.appendChild(overlay);

    window.setTimeout(() => {
      overlay.remove();
      this.microShake();
      this.burstSparks(26, undefined, undefined, ['#38bdf8', '#34d399', '#facc15']);
      onDone();
    }, durMs);
  }

  private readonly loop = (): void => {
    if (!this.canvas || !this.ctx) {
      this.rafId = 0;
      return;
    }
    const ctx = this.ctx;
    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);

    const dt = 0.016;
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life += dt;
      if (p.life >= p.maxLife) {
        this.particles.splice(i, 1);
        continue;
      }
      p.x += p.vx;
      p.y += p.vy;
      p.vy += 0.24; // gravity
      p.vx *= 0.985;
      p.rot += p.vrot;

      const alpha = 1 - p.life / p.maxLife;
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.fillStyle = p.color;
      ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size * 0.62);
      ctx.restore();
    }

    if (this.particles.length > 0) {
      this.rafId = requestAnimationFrame(this.loop);
    } else {
      this.rafId = 0;
    }
  };
}

export const repairJuice = new RepairJuiceFXImpl();
