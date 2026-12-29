import type { SystemId } from '../types/lab';
import { autoSound } from './AutoSoundEngine';
import {
  buildAllDispatchTickets,
  CAREER_BADGES,
  garageCareer,
  SHOP_UPGRADES,
  type DispatchTicket,
  type UpgradeId,
} from './GarageCareer';
import { repairJuice } from './RepairJuiceFX';

export interface CareerModalCallbacks {
  onAcceptTicket: (bay: SystemId, orderId: string) => void;
}

/**
 * Sleek Glassmorphic AutoShop Dispatch, Equipment Store & Technician Career Modal.
 * Keeps the 3D canvas 100% pure until opened via the compact header Career Pill!
 */
export class CareerModal {
  private readonly overlay: HTMLDivElement;
  private readonly callbacks: CareerModalCallbacks;
  private readonly tickets: DispatchTicket[] = buildAllDispatchTickets();
  private activeTab: 'dispatch' | 'shop' | 'profile' = 'dispatch';
  private bayFilter: SystemId | 'all' = 'all';

  constructor(callbacks: CareerModalCallbacks) {
    this.callbacks = callbacks;
    this.overlay = document.createElement('div');
    this.overlay.className = 'career-modal-overlay hidden';
    this.overlay.id = 'career-modal-overlay';
    document.body.appendChild(this.overlay);

    this.overlay.addEventListener('click', (e) => {
      if (e.target === this.overlay) this.close();
    });

    garageCareer.subscribe(() => {
      if (!this.overlay.classList.contains('hidden')) {
        this.render();
      }
    });
  }

  public open(tab: 'dispatch' | 'shop' | 'profile' = 'dispatch'): void {
    this.activeTab = tab;
    this.overlay.classList.remove('hidden');
    autoSound.playUiClick(true);
    this.render();
  }

  public close(): void {
    this.overlay.classList.add('hidden');
  }

  private acceptTicket(t: DispatchTicket, rush = false): void {
    garageCareer.setRushOrder(rush ? t.id : null);
    this.close();
    autoSound.playUiClick(true);
    if (rush) {
      repairJuice.toast(`🚨 急诊抢修接单：${t.code}`, `${t.carModel} · 通关赏金 ×1.5！`, 'gold');
    }
    this.callbacks.onAcceptTicket(t.bay, t.id);
  }

  private launchRandomRush(): void {
    const solved = garageCareer.getSolvedStars();
    const unsolved = this.tickets.filter((t) => !solved[t.id]);
    const pool = unsolved.length > 0 ? unsolved : this.tickets;
    const pick = pool[Math.floor(Math.random() * pool.length)];
    if (pick) this.acceptTicket(pick, true);
  }

  private render(): void {
    const rank = garageCareer.getRank();
    const cash = garageCareer.getCash();
    const xp = garageCareer.getXp();
    const totalStars = garageCareer.getTotalStars();
    const maxStars = this.tickets.length * 3;
    const streak = garageCareer.getStreak();

    const xpSpan = Math.max(1, rank.nextXp - rank.curMinXp);
    const xpPct = rank.lv >= 5 ? 100 : Math.min(100, Math.round(((xp - rank.curMinXp) / xpSpan) * 100));

    let bodyHtml = '';
    if (this.activeTab === 'dispatch') {
      const solved = garageCareer.getSolvedStars();
      const filtered = this.bayFilter === 'all' ? this.tickets : this.tickets.filter((t) => t.bay === this.bayFilter);
      const bayFilters: { id: SystemId | 'all'; label: string }[] = [
        { id: 'all', label: `全部 (${this.tickets.length})` },
        { id: 'ems', label: '01 发动机' },
        { id: 'power', label: '02 电源' },
        { id: 'chassis', label: '03 底盘' },
        { id: 'circuits', label: '04 电路台' },
        { id: 'canbus', label: '05 CAN' },
      ];
      bodyHtml = `
        <div class="cm-dispatch-top">
          <div class="cm-filter-row">
            ${bayFilters.map((f) => `<button class="seg-btn ${this.bayFilter === f.id ? 'active' : ''}" data-cm-bay="${f.id}">${f.label}</button>`).join('')}
          </div>
          <button class="play-btn pw-start-btn cm-rush-btn" id="cm-btn-rush">🎲 随机急诊抢修 (1.5×赏金)</button>
        </div>
        <div class="cm-ticket-grid">
          ${filtered
            .map((t) => {
              const st = solved[t.id] ?? 0;
              const starStr = st > 0 ? '★'.repeat(st) + '☆'.repeat(3 - st) : '未接单';
              return `
                <div class="cm-ticket ${st === 3 ? 'perfect' : ''}">
                  <div class="cm-t-head">
                    <span class="exp-num">${t.code}</span>
                    <span class="cm-t-bay">${t.bayLabel}</span>
                    <span class="exp-diff diff-ch-${t.difficulty}">${t.difficulty}</span>
                    <span class="cm-t-bounty">¥${t.bounty}</span>
                  </div>
                  <div class="cm-t-title">${t.title}</div>
                  <div class="cm-t-car">${t.carModel} · ${t.customer}</div>
                  <div class="cm-t-sym">${t.symptom}</div>
                  <div class="cm-t-foot">
                    <span class="cm-t-stars ${st > 0 ? 'lit' : ''}">${starStr}</span>
                    <button class="action-btn primary" data-cm-go="${t.id}">${st > 0 ? '再刷满星' : '接单入位 →'}</button>
                  </div>
                </div>
              `;
            })
            .join('')}
        </div>
      `;
    } else if (this.activeTab === 'shop') {
      bodyHtml = `
        <div class="cm-shop-hint">用排故赚来的维修费解锁专业汽车诊断装备——每件装备都能在 3D 工位里真实生效！</div>
        <div class="cm-shop-grid">
          ${SHOP_UPGRADES.map((u) => {
            const owned = garageCareer.hasUpgrade(u.id);
            const canAfford = cash >= u.price;
            return `
              <div class="cm-shop-card ${owned ? 'owned' : ''}">
                <div class="cm-s-icon">${u.icon}</div>
                <div class="cm-s-body">
                  <div class="cm-s-head">
                    <strong>${u.name}</strong>
                    <span class="cm-s-price">${owned ? '✓ 已拥有' : `¥${u.price}`}</span>
                  </div>
                  <div class="cm-s-tag">${u.tagline}</div>
                  <div class="cm-s-eff">${u.effect}</div>
                </div>
                <div class="cm-s-act">
                  ${
                    owned
                      ? `<button class="seg-btn active" disabled>已装备</button>`
                      : `<button class="action-btn ${canAfford ? 'primary' : ''}" data-cm-buy="${u.id}" ${canAfford ? '' : 'disabled'}>${canAfford ? `购买 ¥${u.price}` : `还差 ¥${u.price - cash}`}</button>`
                  }
                </div>
              </div>
            `;
          }).join('')}
        </div>
      `;
    } else {
      const ownedBadges = garageCareer.getBadges();
      bodyHtml = `
        <div class="cm-profile-card">
          <div class="cm-prof-row">
            <div>
              <div class="cm-prof-rank">Lv.${rank.lv} · ${rank.title}${garageCareer.hasUpgrade('master_bay') ? ' 👑' : ''}</div>
              <div class="cm-prof-sub">累计经验 ${xp} XP · 当前连胜 ${streak} 单 · 总星级 ★ ${totalStars}/${maxStars}</div>
            </div>
            <div class="cm-prof-cash">¥${cash}</div>
          </div>
          <div class="cm-xp-bar"><div class="cm-xp-fill" style="width:${xpPct}%"></div></div>
        </div>
        <div class="cm-badge-grid">
          ${CAREER_BADGES.map((b) => {
            const got = ownedBadges.includes(b.id);
            return `
              <div class="cm-badge-card ${got ? 'unlocked' : ''}">
                <span class="cm-b-icon">${b.icon}</span>
                <div>
                  <strong>${b.name}</strong>
                  <small>${b.desc}</small>
                </div>
              </div>
            `;
          }).join('')}
        </div>
      `;
    }

    this.overlay.innerHTML = `
      <div class="career-modal-card">
        <div class="cm-header">
          <div class="cm-title-wrap">
            <h2>🏆 AutoLab 3D 汽修工坊大厅</h2>
            <span class="cm-sub">Lv.${rank.lv} ${rank.title} · 💰 ¥${cash} · ★ ${totalStars}/${maxStars}${streak >= 2 ? ` · 🔥 ${streak}连胜` : ''}</span>
          </div>
          <div class="cm-tabs">
            <button class="seg-btn ${this.activeTab === 'dispatch' ? 'active' : ''}" data-cm-tab="dispatch">📋 客户派单 (34)</button>
            <button class="seg-btn ${this.activeTab === 'shop' ? 'active' : ''}" data-cm-tab="shop">🛒 装备商店</button>
            <button class="seg-btn ${this.activeTab === 'profile' ? 'active' : ''}" data-cm-tab="profile">🏅 技师勋章</button>
          </div>
          <button class="tool-close-btn" id="cm-close">✕</button>
        </div>
        <div class="cm-content">${bodyHtml}</div>
      </div>
    `;

    this.overlay.querySelector('#cm-close')?.addEventListener('click', () => this.close());
    this.overlay.querySelectorAll<HTMLButtonElement>('[data-cm-tab]').forEach((b) => {
      b.addEventListener('click', () => {
        this.activeTab = b.dataset.cmTab as 'dispatch' | 'shop' | 'profile';
        autoSound.playUiClick(true);
        this.render();
      });
    });
    this.overlay.querySelectorAll<HTMLButtonElement>('[data-cm-bay]').forEach((b) => {
      b.addEventListener('click', () => {
        this.bayFilter = b.dataset.cmBay as SystemId | 'all';
        this.render();
      });
    });
    this.overlay.querySelector('#cm-btn-rush')?.addEventListener('click', () => this.launchRandomRush());
    this.overlay.querySelectorAll<HTMLButtonElement>('[data-cm-go]').forEach((b) => {
      b.addEventListener('click', () => {
        const t = this.tickets.find((x) => x.id === b.dataset.cmGo);
        if (t) this.acceptTicket(t, false);
      });
    });
    this.overlay.querySelectorAll<HTMLButtonElement>('[data-cm-buy]').forEach((b) => {
      b.addEventListener('click', () => {
        garageCareer.buyUpgrade(b.dataset.cmBuy as UpgradeId);
        this.render();
      });
    });
  }
}
