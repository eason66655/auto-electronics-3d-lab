import { CHALLENGES_CATALOG } from '../circuits/catalog/challengesCatalog';
import { CAN_WORK_ORDERS } from '../systems/canbus/canWorkOrders';
import { CHASSIS_WORK_ORDERS } from '../systems/chassis/chassisWorkOrders';
import { EMS_WORK_ORDERS } from '../systems/ems/emsWorkOrders';
import { POWER_WORK_ORDERS } from '../systems/power/powerWorkOrders';
import type { SystemId } from '../types/lab';
import { autoSound } from './AutoSoundEngine';
import { repairJuice } from './RepairJuiceFX';

const CAREER_KEY = 'autolab_3d_career_v2';

export type UpgradeId = 'impact_wrench' | 'obd_pro' | 'thermal_cam' | 'master_bay';

export interface ShopUpgrade {
  id: UpgradeId;
  icon: string;
  name: string;
  price: number;
  tagline: string;
  effect: string;
}

export interface CareerBadge {
  id: string;
  icon: string;
  name: string;
  desc: string;
}

export interface DispatchTicket {
  id: string;
  code: string;
  bay: SystemId;
  bayLabel: string;
  title: string;
  difficulty: '入门' | '实训' | '排故' | '大师';
  carModel: string;
  customer: string;
  symptom: string;
  bounty: number;
  xp: number;
}

export const SHOP_UPGRADES: ShopUpgrade[] = [
  {
    id: 'impact_wrench',
    icon: '⚡',
    name: '气动冲击风炮',
    price: 400,
    tagline: '拆装速度翻倍 + 电动风炮音效与金属火花特效',
    effect: '所有工位更换零件速度 ×2，附带高能扭矩锁紧动效',
  },
  {
    id: 'obd_pro',
    icon: '🔍',
    name: '专业 OBD-II 故障扫描仪',
    price: 500,
    tagline: '一键读取实车 P / C / U 全系统故障码',
    effect: '解锁任意工位顶栏「OBD 读码」，直接读取隐藏故障码辅助精准诊断',
  },
  {
    id: 'thermal_cam',
    icon: '🔥',
    name: 'FLIR 红外热成像仪',
    price: 600,
    tagline: '开启红外透视，发热点与短路故障件一目了然',
    effect: '解锁顶栏「热成像」，实时高亮搭铁过热、抱死卡钳、击穿线圈与短路总线',
  },
  {
    id: 'master_bay',
    icon: '👑',
    name: '首席认证工坊执照',
    price: 1200,
    tagline: '全站工单客单价永久 +25% 溢价加成',
    effect: '所有新完成与刷星工单自动获得 1.25× 金币收益与专属皇冠头衔',
  },
];

export const CAREER_BADGES: CareerBadge[] = [
  { id: 'first_blood', icon: '🔧', name: '首单开张', desc: '完成人生第一张 3D 汽修排故工单' },
  { id: 'zero_hint_ace', icon: '🧠', name: '零提示神医', desc: '不看任何提示拿下 ★★★ 金牌技师' },
  { id: 'streak_3', icon: '🔥', name: '三连胜老手', desc: '连续 3 单零误换通关' },
  { id: 'ems_doctor', icon: '🏎️', name: '引擎听诊专家', desc: '攻克发动机电控工单' },
  { id: 'power_expert', icon: '🔋', name: '电源起动克星', desc: '攻克电源与起动系统工单' },
  { id: 'chassis_pro', icon: '🛞', name: '冰雪救车王', desc: '攻克底盘 ABS/ESC/EPS 工单' },
  { id: 'can_wizard', icon: '📡', name: 'CAN 总线黑客', desc: '攻克车载高速 CAN 网络工单' },
  { id: 'upgrade_collector', icon: '🛠️', name: '全副武装', desc: '在工坊商店解锁 2 件以上专业装备' },
];

const RANKS = [
  { lv: 1, minXp: 0, title: '见习学徒' },
  { lv: 2, minXp: 250, title: '初级机电工' },
  { lv: 3, minXp: 650, title: '诊断技师' },
  { lv: 4, minXp: 1300, title: '高级技师' },
  { lv: 5, minXp: 2200, title: '汽车电子大师' },
];

const CAR_MODELS = [
  '大众帕萨特 380TSI', '丰田凯美瑞 2.5G', '本田雅阁 1.5T', '宝马 325Li',
  '奔驰 C260L', '奥迪 A4L', '比亚迪汉 EV', '特斯拉 Model 3', '吉利星瑞 2.0T', '福特蒙迪欧',
];
const CUSTOMERS = ['李先生', '张女士', '王师傅', '陈同学', '刘老板', '周总', '吴阿姨', '郑先生'];

function diffBounty(diff: string): { bounty: number; xp: number } {
  if (diff === '入门') return { bounty: 450, xp: 90 };
  if (diff === '实训') return { bounty: 650, xp: 130 };
  if (diff === '排故') return { bounty: 880, xp: 180 };
  return { bounty: 1350, xp: 280 };
}

export function buildAllDispatchTickets(): DispatchTicket[] {
  const list: DispatchTicket[] = [];

  EMS_WORK_ORDERS.forEach((wo) => {
    list.push({
      id: wo.id,
      code: wo.code,
      bay: 'ems',
      bayLabel: '01 发动机',
      title: wo.title,
      difficulty: wo.difficulty,
      carModel: wo.carModel,
      customer: wo.customer,
      symptom: wo.symptom,
      bounty: wo.bounty,
      xp: diffBounty(wo.difficulty).xp,
    });
  });

  POWER_WORK_ORDERS.forEach((wo, i) => {
    const d = diffBounty(wo.difficulty);
    list.push({
      id: wo.id,
      code: wo.code,
      bay: 'power',
      bayLabel: '02 电源',
      title: wo.title,
      difficulty: wo.difficulty,
      carModel: CAR_MODELS[(i + 2) % CAR_MODELS.length],
      customer: CUSTOMERS[(i + 1) % CUSTOMERS.length],
      symptom: wo.symptom,
      bounty: d.bounty,
      xp: d.xp,
    });
  });

  CHASSIS_WORK_ORDERS.forEach((wo, i) => {
    const d = diffBounty(wo.difficulty);
    list.push({
      id: wo.id,
      code: wo.code,
      bay: 'chassis',
      bayLabel: '03 底盘',
      title: wo.title,
      difficulty: wo.difficulty,
      carModel: CAR_MODELS[(i + 4) % CAR_MODELS.length],
      customer: CUSTOMERS[(i + 3) % CUSTOMERS.length],
      symptom: wo.symptom,
      bounty: d.bounty,
      xp: d.xp,
    });
  });

  CHALLENGES_CATALOG.forEach((ch, i) => {
    const d = diffBounty(ch.difficulty);
    list.push({
      id: ch.id,
      code: ch.workOrderNo,
      bay: 'circuits',
      bayLabel: '04 电路台',
      title: ch.title,
      difficulty: ch.difficulty,
      carModel: '实训电路试验台',
      customer: CUSTOMERS[(i + 5) % CUSTOMERS.length],
      symptom: ch.symptom,
      bounty: d.bounty,
      xp: d.xp,
    });
  });

  CAN_WORK_ORDERS.forEach((wo, i) => {
    const d = diffBounty(wo.difficulty);
    list.push({
      id: wo.id,
      code: wo.code,
      bay: 'canbus',
      bayLabel: '05 CAN总线',
      title: wo.title,
      difficulty: wo.difficulty,
      carModel: CAR_MODELS[(i + 6) % CAR_MODELS.length],
      customer: CUSTOMERS[(i + 2) % CUSTOMERS.length],
      symptom: wo.symptom,
      bounty: d.bounty,
      xp: d.xp,
    });
  });

  return list;
}

interface PersistedCareer {
  cash: number;
  xp: number;
  streak: number;
  solvedStars: Record<string, number>;
  upgrades: UpgradeId[];
  badges: string[];
}

class GarageCareerImpl {
  private state: PersistedCareer = {
    cash: 500, // Starter shop fund so players can immediately buy Impact Wrench or save 1 job for FLIR!
    xp: 0,
    streak: 0,
    solvedStars: {},
    upgrades: [],
    badges: [],
  };

  private thermalMode = false;
  private rushOrderId: string | null = null;
  private readonly listeners = new Set<() => void>();

  constructor() {
    this.load();
  }

  private load(): void {
    try {
      const raw = localStorage.getItem(CAREER_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<PersistedCareer>;
        this.state = {
          cash: typeof parsed.cash === 'number' ? parsed.cash : 500,
          xp: typeof parsed.xp === 'number' ? parsed.xp : 0,
          streak: typeof parsed.streak === 'number' ? parsed.streak : 0,
          solvedStars: parsed.solvedStars ?? {},
          upgrades: Array.isArray(parsed.upgrades) ? parsed.upgrades : [],
          badges: Array.isArray(parsed.badges) ? parsed.badges : [],
        };
      }
    } catch { /* ignore */ }
  }

  private save(): void {
    try {
      localStorage.setItem(CAREER_KEY, JSON.stringify(this.state));
    } catch { /* ignore */ }
    this.notify();
  }

  public subscribe(fn: () => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  private notify(): void {
    for (const fn of this.listeners) fn();
  }

  public getCash(): number { return this.state.cash; }
  public getXp(): number { return this.state.xp; }
  public getStreak(): number { return this.state.streak; }
  public getSolvedStars(): Record<string, number> { return this.state.solvedStars; }
  public getTotalStars(): number {
    return Object.values(this.state.solvedStars).reduce((a, b) => a + b, 0);
  }
  public getTotalSolvedCount(): number {
    return Object.keys(this.state.solvedStars).length;
  }

  public getRank(): { lv: number; title: string; nextXp: number; curMinXp: number } {
    let cur = RANKS[0];
    let next = RANKS[1];
    for (let i = 0; i < RANKS.length; i++) {
      if (this.state.xp >= RANKS[i].minXp) {
        cur = RANKS[i];
        next = RANKS[Math.min(RANKS.length - 1, i + 1)];
      }
    }
    return { lv: cur.lv, title: cur.title, nextXp: next.minXp, curMinXp: cur.minXp };
  }

  public hasUpgrade(id: UpgradeId): boolean {
    return this.state.upgrades.includes(id);
  }

  public getBadges(): string[] {
    return this.state.badges;
  }

  public isThermalOn(): boolean {
    return this.thermalMode && this.hasUpgrade('thermal_cam');
  }

  public toggleThermal(): boolean {
    if (!this.hasUpgrade('thermal_cam')) {
      autoSound.playWrongBuzz();
      repairJuice.toast('🔥 需要先解锁红外热成像仪', '点击顶栏「🏆 派单/工坊」在装备商店花费 ¥600 购买', 'rose');
      return false;
    }
    this.thermalMode = !this.thermalMode;
    autoSound.playUiClick(this.thermalMode);
    if (this.thermalMode) {
      repairJuice.toast('🔥 FLIR 红外热成像已开启', '高亮显示故障件、过热点与短路点', 'gold');
    }
    this.notify();
    return this.thermalMode;
  }

  public setRushOrder(id: string | null): void {
    this.rushOrderId = id;
  }

  public isRushOrder(id: string): boolean {
    return this.rushOrderId === id;
  }

  public buyUpgrade(id: UpgradeId): boolean {
    const up = SHOP_UPGRADES.find((u) => u.id === id);
    if (!up || this.hasUpgrade(id)) return false;
    if (this.state.cash < up.price) {
      autoSound.playWrongBuzz();
      repairJuice.floatText(`余额不足（还差 ¥${up.price - this.state.cash}）`, 'bad');
      return false;
    }
    this.state.cash -= up.price;
    this.state.upgrades.push(id);
    autoSound.playVictoryCash();
    repairJuice.burstSparks(45, undefined, undefined, ['#fbbf24', '#38bdf8', '#34d399']);
    repairJuice.toast(`🎉 已解锁装备：${up.icon} ${up.name}`, up.effect, 'gold');

    if (this.state.upgrades.length >= 2) this.unlockBadge('upgrade_collector');
    this.save();
    return true;
  }

  /** Called when player swaps a HEALTHY part unnecessarily during an active work order! */
  public penalizeWrongPart(partName: string): void {
    const fine = 150;
    this.state.cash = Math.max(0, this.state.cash - fine);
    this.state.streak = 0;
    autoSound.playWrongBuzz();
    repairJuice.microShake();
    repairJuice.floatText(`😅 误换好件「${partName}」 -¥${fine}`, 'bad');
    this.save();
  }

  /** Called whenever player completes ANY work order in ANY of the 5 bays! */
  public recordWorkOrderWin(opts: {
    id: string;
    bay: SystemId;
    stars: number;
    hintsUsed: number;
    baseBounty?: number;
    baseXp?: number;
  }): { earnedCash: number; earnedXp: number; leveledUp: boolean } {
    const prevRank = this.getRank().lv;
    const prevStars = this.state.solvedStars[opts.id] ?? 0;
    const isFirstWin = prevStars === 0;
    const isRush = this.rushOrderId === opts.id;
    if (isRush) this.rushOrderId = null;

    const baseCash = opts.baseBounty ?? 650;
    const baseXp = opts.baseXp ?? 130;
    const starMult = opts.stars === 3 ? 1.2 : opts.stars === 2 ? 1.0 : 0.75;
    const bayMult = this.hasUpgrade('master_bay') ? 1.25 : 1.0;
    const rushMult = isRush ? 1.5 : 1.0;
    const repeatMult = isFirstWin ? 1.0 : 0.35; // Still pays fun practice bonus on replay!

    const earnedCash = Math.round(baseCash * starMult * bayMult * rushMult * repeatMult);
    const earnedXp = Math.round(baseXp * (isFirstWin ? 1.0 : 0.3));

    this.state.cash += earnedCash;
    this.state.xp += earnedXp;
    this.state.streak += 1;
    if (opts.stars > prevStars) {
      this.state.solvedStars[opts.id] = opts.stars;
    }

    // Celebrate!
    autoSound.playVictoryCash();
    repairJuice.burstSparks(85);
    const rushTag = isRush ? ' · 急诊1.5×!' : '';
    repairJuice.floatText(`+¥${earnedCash} · +${earnedXp} XP · ${'★'.repeat(opts.stars)}${rushTag}`, 'gold');

    // Badge unlocks
    this.unlockBadge('first_blood');
    if (opts.stars === 3 && opts.hintsUsed === 0) this.unlockBadge('zero_hint_ace');
    if (this.state.streak >= 3) this.unlockBadge('streak_3');
    if (opts.bay === 'ems') this.unlockBadge('ems_doctor');
    if (opts.bay === 'power') this.unlockBadge('power_expert');
    if (opts.bay === 'chassis') this.unlockBadge('chassis_pro');
    if (opts.bay === 'canbus') this.unlockBadge('can_wizard');

    const newRank = this.getRank();
    const leveledUp = newRank.lv > prevRank;
    if (leveledUp) {
      repairJuice.toast(`🎖️ 职级晋升：Lv.${newRank.lv} ${newRank.title}！`, '继续挑战高难度排故工单解锁全套装备', 'gold');
    }

    this.save();
    return { earnedCash, earnedXp, leveledUp };
  }

  private unlockBadge(badgeId: string): void {
    if (this.state.badges.includes(badgeId)) return;
    const b = CAREER_BADGES.find((x) => x.id === badgeId);
    if (!b) return;
    this.state.badges.push(badgeId);
    repairJuice.toast(`🏅 解锁成就：${b.icon} ${b.name}`, b.desc, 'emerald');
  }
}

export const garageCareer = new GarageCareerImpl();
