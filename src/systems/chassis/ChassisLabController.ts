import { LabAudioEngine } from '../../circuits/audio/LabAudioEngine';
import { attachPanelResizer } from '../../ui/PanelResizer';
import { icon } from '../../ui/icons';
import { autoSound } from '../../game/AutoSoundEngine';
import { garageCareer } from '../../game/GarageCareer';
import { repairJuice } from '../../game/RepairJuiceFX';
import { BenchThermalHighlighter } from '../../game/thermalHelper';
import type { ClipAxis } from '../../types/lab';
import { CHASSIS_PARTS_CATALOG, CHASSIS_PART_ORDER, CHASSIS_TEST_POINTS } from './chassisCatalog';
import { ChassisLabEngine } from './ChassisLabEngine';
import { ChassisOscilloscope } from './ChassisOscilloscope';
import { ChassisPhysicsEngine } from './ChassisPhysicsEngine';
import type {
  ChassisFaultId,
  ChassisPartId,
  ChassisTelemetry,
  ChassisVerifyResult,
  ChassisWorkOrder,
  RoadSurface,
} from './chassisTypes';
import { CHASSIS_WORK_ORDERS } from './chassisWorkOrders';

const CHASSIS_STARS_KEY = 'autolab_3d_chassis_stars_v1';

type ChassisToolId = 'dmm' | 'scope' | 'inspector' | 'faults';

const CHASSIS_REPAIR_ACTIONS: Record<Exclude<ChassisFaultId, 'none'>, { label: string; partId: ChassisPartId }> = {
  wss_fl_open: { label: '🔧 更换左前霍尔轮速传感器', partId: 'wss_fl' },
  abs_pump_fuse_open: { label: '🔧 更换 ABS 40A 主泵供电保险丝', partId: 'hcu_abs' },
  hcu_outlet_stuck: { label: '🔧 更换 HCU 左前出液电磁阀总成', partId: 'hcu_abs' },
  yrs_sensor_fault: { label: '🔧 更换横摆角速度 IMU 传感器', partId: 'esc_ecu' },
  eps_torque_fault: { label: '🔧 更换转向扭杆扭矩传感器', partId: 'eps_sensor' },
  eps_motor_open: { label: '🔧 更换 EPS 无刷助力电机总成', partId: 'eps_motor' },
};

/**
 * Interactive Controller for Module 03: Automotive Chassis Electronics 3D Lab (ABS / ESC / EPS).
 * Combines dynamic 4-surface road physics, 4CH oscilloscope, DC V / Hz Virtual DMM probing,
 * cutaway 3D inspection, and 6 hidden-fault Electude-style diagnostic work orders!
 */
export class ChassisLabController {
  private readonly rootEl: HTMLElement;
  private readonly engine: ChassisLabEngine;
  private readonly physics = new ChassisPhysicsEngine();
  private readonly scope: ChassisOscilloscope;
  private readonly audio = new LabAudioEngine();
  private readonly thermal = new BenchThermalHighlighter<ChassisPartId>();

  private openTool: ChassisToolId | null = null;
  private dmmMode: 'dcv' | 'hz' = 'dcv';
  private redTp: string | null = 'tp_wss_fl';
  private blackTp: string | null = 'tp_ch_gnd';
  private labelsOn = false;
  private testPointsOn = false;
  private flowOn = true;
  private clipAxis: ClipAxis = 'off';
  private uiAccum = 0;

  // Work-Order State (Hints ALWAYS hidden by default!)
  private activeWo: ChassisWorkOrder | null = null;
  private woSolved = false;
  private woHintsRevealed = 0;
  private woHintsOpen = false;
  private woHudCollapsed = false;
  private woStartMs = 0;
  private woElapsedSec = 0;
  private woRepairCount = 0;
  private woVerifyResult: ChassisVerifyResult | null = null;
  private woStars: Record<string, number> = {};

  private readonly partListEl: HTMLElement;
  private readonly woListEl: HTMLElement;
  private readonly woHudEl: HTMLElement;
  private readonly hoverEl: HTMLElement;
  private readonly inspectorEl: HTMLElement;
  private readonly dmmValEl: HTMLElement;
  private readonly dmmSubEl: HTMLElement;
  private readonly liveStripEl: HTMLElement;

  constructor(rootEl: HTMLElement) {
    this.rootEl = rootEl;
    this.woStars = this.loadStars();
    this.rootEl.innerHTML = this.buildMarkup();

    const vp = rootEl.querySelector<HTMLElement>('#ch-viewport')!;
    const lbl = rootEl.querySelector<HTMLElement>('#ch-label-layer')!;
    this.partListEl = rootEl.querySelector('#ch-part-list')!;
    this.woListEl = rootEl.querySelector('#ch-wo-list')!;
    this.woHudEl = rootEl.querySelector('#ch-wo-hud')!;
    this.hoverEl = rootEl.querySelector('#ch-hover-hint')!;
    this.inspectorEl = rootEl.querySelector('#ch-inspector-body')!;
    this.dmmValEl = rootEl.querySelector('#ch-dmm-val')!;
    this.dmmSubEl = rootEl.querySelector('#ch-dmm-sub')!;
    this.liveStripEl = rootEl.querySelector('#ch-live-strip')!;

    this.scope = new ChassisOscilloscope(rootEl.querySelector<HTMLCanvasElement>('#ch-scope-canvas')!);

    this.engine = new ChassisLabEngine(vp, lbl, {
      onSelectPart: (pid) => this.handleSelectPart(pid),
      onAttachProbe: (slot, tpId) => this.attachProbe(slot, tpId),
      onHoverInfo: (txt, x, y) => this.showHover(txt, x, y),
      onTick: (dt) => this.onTick(dt),
    });

    this.renderPartList();
    this.renderWorkOrderList();
    this.renderInspector(null);
    this.renderFaultInjector();
    this.bindEvents();
    this.engine.syncProbes(this.redTp, this.blackTp);
    this.engine.setLabelsVisible(false);
    this.engine.setTestPointsVisible(false);
    this.syncDockControls();
    this.setOpenTool(null);
    garageCareer.subscribe(() => this.syncThermal());
    const chLeft = this.rootEl.querySelector<HTMLElement>('#ch-panel-left');
    if (chLeft) attachPanelResizer(chLeft, 'left');
    const syncChResp = () => {
      chLeft?.classList.toggle('collapsed', window.matchMedia('(max-width: 1080px)').matches);
    };
    syncChResp();
    window.matchMedia('(max-width: 1080px)').addEventListener('change', syncChResp);
  }

  public launchWorkOrderById(woId: string): void {
    const wo = CHASSIS_WORK_ORDERS.find((x) => x.id === woId);
    if (wo) this.startWorkOrder(wo);
  }

  public runObdScan(): void {
    autoSound.playObdScan();
    const dtcMap: Record<Exclude<ChassisFaultId, 'none'>, string> = {
      wss_fl_open: 'C0031 左前轮速传感器信号电路开路',
      abs_pump_fuse_open: 'C0110 ABS 回油泵电机 40A 主供电故障',
      hcu_outlet_stuck: 'C0121 左前常闭出液电磁阀线圈开路/卡滞',
      yrs_sensor_fault: 'C0196 ESC 横摆角速度 IMU 传感器失效',
      eps_torque_fault: 'C0545 EPS 转向管柱扭矩传感器 T1/T2 校验失常',
      eps_motor_open: 'C0550 EPS 无刷助力电机驱动回路开路',
    };
    const active = Array.from(this.physics.activeFaults).filter((f): f is Exclude<ChassisFaultId, 'none'> => f !== 'none');
    if (active.length === 0) {
      repairJuice.toast('🔍 OBD-II 扫描完成：0 故障码', 'ABS / ESC / EPS 底盘电控全部健康', 'emerald');
    } else {
      repairJuice.toast(`🔍 检出 ${active.length} 个底盘故障码`, active.map((f) => dtcMap[f]).join(' ｜ '), 'rose');
    }
  }

  public syncThermal(): void {
    const faultyParts = new Set<ChassisPartId>();
    for (const f of this.physics.activeFaults) {
      if (f !== 'none') faultyParts.add(CHASSIS_REPAIR_ACTIONS[f].partId);
    }
    this.thermal.sync(this.engine.bench.parts, faultyParts);
  }

  public setActive(active: boolean): void {
    this.rootEl.classList.toggle('hidden', !active);
    this.engine.setActive(active);
    if (!active) {
      this.engine.setPendingProbeSlot(null);
      this.rootEl.querySelector('#ch-hover-hint')?.classList.add('hidden');
    }
  }

  private buildMarkup(): string {
    return `
      <div class="pw-viewport-wrap" id="ch-viewport">
        <div class="label-layer" id="ch-label-layer"></div>
        <div class="hover-tooltip hidden" id="ch-hover-hint"></div>
        <div class="challenge-hud hidden" id="ch-wo-hud"></div>
      </div>

      <!-- LEFT COMPACT DRAWER: 7 Chassis Assemblies & 6 Hidden-Fault Work Orders -->
      <aside class="panel cl-drawer-left pw-drawer-left" id="ch-panel-left">
        <div class="cl-tab-bar" id="ch-left-tabs">
          <button class="cl-tab active" data-ch-tab="parts">结构零件</button>
          <button class="cl-tab" data-ch-tab="workorders">6道排故</button>
          <button class="panel-collapse-btn" id="ch-collapse-left" title="收起/展开侧栏">
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M15 18l-6-6 6-6"/></svg>
          </button>
        </div>

        <div class="cl-tab-pane active" data-ch-pane="parts">
          <div class="pw-live-strip" id="ch-live-strip"></div>
          <div class="cl-scroll-list" id="ch-part-list"></div>
        </div>

        <div class="cl-tab-pane" data-ch-pane="workorders">
          <div class="cl-hint-strip" id="ch-wo-summary">6道实车 ABS/ESC/EPS 暗病工单 · 提示默认隐藏</div>
          <div class="cl-scroll-list" id="ch-wo-list"></div>
        </div>
      </aside>

      <!-- TOP-RIGHT FLOATING INSTRUMENT BAR -->
      <div class="cl-inst-launcher" id="ch-tool-bar">
        <button class="inst-pill" data-ch-tool="dmm"><i class="inst-led emerald"></i>万用表</button>
        <button class="inst-pill active" data-ch-tool="scope"><i class="inst-led cyan"></i>4CH示波器</button>
        <button class="inst-pill" data-ch-tool="inspector"><i class="inst-led amber"></i>零件检修</button>
        <button class="inst-pill" data-ch-tool="faults"><i class="inst-led violet"></i>故障演示</button>
      </div>

      <!-- FLOATING TOOL SHEETS -->
      <div class="cl-floating-tool" id="ch-floating-tool">
        <!-- DMM -->
        <section class="inst-card tool-sheet" data-ch-sheet="dmm">
          <div class="inst-head">
            <span class="inst-title"><i class="inst-led emerald"></i>底盘数字万用表 <small>DC V / 频率 Hz</small></span>
            <button class="tool-close-btn" data-ch-close="dmm">✕</button>
          </div>
          <div class="dmm-lcd">
            <div class="dmm-top-bar"><span>AUTO RANGE</span><span id="ch-dmm-badge">DC VOLTAGE</span></div>
            <div class="dmm-value" id="ch-dmm-val">2.60 V</div>
            <div class="dmm-sub" id="ch-dmm-sub">红: WSS-FL · 黑: GND（可直接点 3D 测点直扎红表笔）</div>
          </div>
          <div class="mini-seg cl-full-seg" id="ch-dmm-modes">
            <button class="seg-btn active" data-ch-dmm="dcv">DC V 信号/供电</button>
            <button class="seg-btn" data-ch-dmm="hz">FREQ Hz 轮速脉冲</button>
          </div>
          <div class="inst-btn-row">
            <button class="action-btn probe-red" id="ch-probe-red"><i class="jack-dot red"></i>红表笔</button>
            <button class="action-btn probe-blk" id="ch-probe-blk"><i class="jack-dot blk"></i>黑表笔</button>
            <button class="action-btn" id="ch-probe-gnd" title="黑表笔一键夹车架搭铁 GND">黑→GND</button>
          </div>
        </section>

        <!-- 4CH Oscilloscope -->
        <section class="inst-card tool-sheet active" data-ch-sheet="scope">
          <div class="inst-head">
            <span class="inst-title"><i class="inst-led cyan"></i>底盘电控示波器 <small>4CH DSO</small></span>
            <button class="tool-close-btn" data-ch-close="scope">✕</button>
          </div>
          <div class="scope-bezel">
            <canvas id="ch-scope-canvas" width="340" height="164"></canvas>
          </div>
          <div class="pw-scope-legend">
            <span style="color:#fbbf24">CH1 左前轮速方波</span>
            <span style="color:#34d399">CH2 左前油压MPa</span>
            <span style="color:#38bdf8">CH3 横摆率/期望</span>
            <span style="color:#fb7185">CH4 EPS T1/T2</span>
          </div>
        </section>

        <!-- Part Inspector & Electude Repair Panel -->
        <section class="inst-card tool-sheet tool-scroll" data-ch-sheet="inspector">
          <div class="inst-head">
            <span class="inst-title"><i class="inst-led amber"></i>零件内部原理与检修换件</span>
            <button class="tool-close-btn" data-ch-close="inspector">✕</button>
          </div>
          <div id="ch-inspector-body"></div>
        </section>

        <!-- Free-Study Fault Injection -->
        <section class="inst-card tool-sheet tool-scroll" data-ch-sheet="faults">
          <div class="inst-head">
            <span class="inst-title"><i class="inst-led violet"></i>教学故障手动注入对比</span>
            <button class="tool-close-btn" data-ch-close="faults">✕</button>
          </div>
          <div id="ch-fault-injector"></div>
        </section>
      </div>

      <!-- BOTTOM INDUSTRIAL DRIVING & CHASSIS TEST DOCK (Streamlined Clean Studio Bar) -->
      <section class="control-dock cl-dock pw-dock ch-dock">
        <div class="dock-row" id="ch-surface-group" title="切换路面附着系数 μ">
          <button class="seg-btn" data-ch-surf="dry">干燥</button>
          <button class="seg-btn active" data-ch-surf="ice">冰雪</button>
          <button class="seg-btn" data-ch-surf="split" title="左干右冰对开路面 — 经典 ESC 考验工况">对开</button>
        </div>

        <div class="dock-divider"></div>

        <div class="dock-row">
          <span class="pw-mini-lbl">制动</span>
          <input type="range" id="ch-brake-slider" min="0" max="100" value="0" style="width:52px" />
          <button class="play-btn pw-start-btn" id="ch-btn-slam" title="一键满压紧急制动，观察 ABS 点刹与油压调制">${icon('zap', 12)} 急刹</button>
        </div>

        <div class="dock-divider"></div>

        <div class="dock-row">
          <span class="pw-mini-lbl">转向</span>
          <input type="range" id="ch-steer-slider" min="-32" max="32" value="0" style="width:52px" />
          <button class="seg-btn" id="ch-btn-center" title="方向盘回正">回正</button>
        </div>

        <div class="dock-divider"></div>

        <div class="dock-row">
          <span class="pw-mini-lbl">爆炸</span>
          <input type="range" id="ch-explode-slider" min="0" max="100" value="0" style="width:46px" />
          <button class="seg-btn" id="ch-btn-labels">标注</button>
          <button class="seg-btn" data-ch-cam="iso">全车</button>
          <button class="seg-btn" data-ch-cam="hcu">HCU</button>
          <button class="seg-btn" data-ch-cam="eps">EPS</button>
        </div>
      </section>
    `;
  }

  private setOpenTool(tool: ChassisToolId | null): void {
    this.openTool = tool;
    this.rootEl.querySelectorAll<HTMLButtonElement>('[data-ch-tool]').forEach((b) => {
      b.classList.toggle('active', b.dataset.chTool === tool);
    });
    const host = this.rootEl.querySelector<HTMLElement>('#ch-floating-tool')!;
    host.classList.toggle('hidden', tool === null);
    this.rootEl.querySelectorAll<HTMLElement>('[data-ch-sheet]').forEach((s) => {
      s.classList.toggle('active', s.dataset.chSheet === tool);
    });
    const showTps = tool === 'dmm' || this.activeWo !== null;
    this.testPointsOn = showTps;
    this.engine.setTestPointsVisible(showTps);
  }

  private renderPartList(): void {
    this.partListEl.innerHTML = '';
    for (const id of CHASSIS_PART_ORDER) {
      const spec = CHASSIS_PARTS_CATALOG[id];
      const item = document.createElement('div');
      item.className = `part-row-compact ${this.engine.getSelectedPartId() === id ? 'active' : ''}`;
      item.innerHTML = `
        <span class="exp-num">${spec.code}</span>
        <span class="prc-name">${spec.name}</span>
        <span class="prc-cat">${spec.category}</span>
      `;
      item.addEventListener('click', () => this.engine.selectPart(id, true));
      this.partListEl.appendChild(item);
    }
  }

  private handleSelectPart(partId: ChassisPartId | null): void {
    this.renderPartList();
    this.renderInspector(partId);
    if (partId) {
      if (window.matchMedia('(max-width: 860px)').matches) {
        this.rootEl.querySelector('#ch-panel-left')?.classList.add('collapsed');
      }
      this.setOpenTool('inspector');
    }
  }

  private renderInspector(partId: ChassisPartId | null): void {
    if (!partId) {
      this.inspectorEl.innerHTML = `
        <div class="pw-insp-empty">
          <p>点击 3D 场景或左侧列表中的任意底盘电控总成（ABS 液压调节器 / ESC 陀螺 / 霍尔轮速传感器 / 四轮卡钳 / EPS 扭矩传感器与助力电机）查看内部原理与检修换件。</p>
          <p style="margin-top:6px;color:#7dd3fc">💡 提示：直接点击 3D 场景中的黄色测点圆环可将万用表红表笔直扎该测点！</p>
        </div>
      `;
      return;
    }
    const spec = CHASSIS_PARTS_CATALOG[partId];
    const repairs = spec.repairableFaults
      .filter((f): f is Exclude<ChassisFaultId, 'none'> => f !== 'none')
      .map((fid) => `<button class="action-btn primary pw-repair-btn" data-ch-repair="${fid}">${CHASSIS_REPAIR_ACTIONS[fid].label}</button>`)
      .join('');

    this.inspectorEl.innerHTML = `
      <div class="pw-insp-head">
        <strong>${spec.code} · ${spec.name}</strong>
        <small>${spec.enName}</small>
      </div>
      <div class="inst-btn-row" style="margin:7px 0">
        <button class="action-btn" id="ch-insp-iso">单独查看</button>
        <button class="action-btn" id="ch-insp-xray">外壳透视</button>
        <button class="action-btn" id="ch-insp-focus">聚焦特写</button>
      </div>
      ${repairs ? `<div class="pw-repair-box"><div class="pw-repair-title">Electude 排故检修操作（精准换件）</div>${repairs}</div>` : ''}
      <div class="pw-insp-block"><b>功用：</b>${spec.purpose}</div>
      <div class="pw-insp-block"><b>工作原理：</b>${spec.principle}</div>
      <ul class="pw-insp-list">${spec.structureHighlights.map((s) => `<li>${s}</li>`).join('')}</ul>
    `;

    this.inspectorEl.querySelector('#ch-insp-iso')?.addEventListener('click', () => {
      const btn = this.inspectorEl.querySelector('#ch-insp-iso')!;
      const isIso = btn.classList.toggle('primary');
      this.engine.isolatePart(isIso ? partId : null);
      btn.textContent = isIso ? '返回全车' : '单独查看';
    });
    this.inspectorEl.querySelector('#ch-insp-xray')?.addEventListener('click', () => {
      const on = this.engine.togglePartXray(partId);
      this.inspectorEl.querySelector('#ch-insp-xray')!.classList.toggle('primary', on);
    });
    this.inspectorEl.querySelector('#ch-insp-focus')?.addEventListener('click', () => this.engine.focusPart(partId));
    this.inspectorEl.querySelectorAll<HTMLButtonElement>('[data-ch-repair]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const fid = btn.dataset.chRepair as Exclude<ChassisFaultId, 'none'>;
        btn.disabled = true;
        const cleanName = CHASSIS_REPAIR_ACTIONS[fid].label.replace('🔧 更换', '');
        repairJuice.runWrenchSwap(cleanName, garageCareer.hasUpgrade('impact_wrench'), () => {
          const wasFaulty = this.physics.activeFaults.has(fid);
          this.physics.activeFaults.delete(fid);
          this.syncThermal();
          if (this.activeWo && !this.woSolved) {
            this.woRepairCount++;
            if (!wasFaulty) garageCareer.penalizeWrongPart(cleanName);
            else repairJuice.floatText('✓ 故障已精准排除！', 'good');
          }
          this.renderFaultInjector();
          btn.textContent = wasFaulty ? '✓ 已换全新原厂件（故障消除）' : '✓ 已更换全新备件';
        });
      });
    });
  }

  private renderFaultInjector(): void {
    const host = this.rootEl.querySelector('#ch-fault-injector');
    if (!host) return;
    if (this.activeWo) {
      host.innerHTML = `<div class="pw-insp-empty">当前正在执行排故工单 <b>${this.activeWo.code}</b>，已隐藏故障开关防止剧透。请用万用表与示波器自主诊断！</div>`;
      return;
    }
    const items = Object.entries(CHASSIS_REPAIR_ACTIONS) as [Exclude<ChassisFaultId, 'none'>, { label: string; partId: ChassisPartId }][];
    host.innerHTML = `
      <div class="pw-insp-empty" style="margin-bottom:6px">台架工况调节与故障注入：</div>
      <div class="inst-btn-row" style="margin-bottom:6px">
        <button class="seg-btn ${this.physics.targetSpeedKmh === 15 ? 'active' : ''}" data-ch-spd="15">15 km/h</button>
        <button class="seg-btn ${this.physics.targetSpeedKmh === 60 ? 'active' : ''}" data-ch-spd="60">60 km/h</button>
        <button class="seg-btn ${this.physics.targetSpeedKmh === 90 ? 'active' : ''}" data-ch-spd="90">90 km/h</button>
        <button class="seg-btn ${this.physics.absEnabled ? 'active' : ''}" id="ch-flt-abs">ABS</button>
        <button class="seg-btn ${this.physics.escEnabled ? 'active' : ''}" id="ch-flt-esc">ESC</button>
      </div>
      <div class="pw-fault-list">
        ${items
          .map(([fid, info]) => {
            const on = this.physics.activeFaults.has(fid);
            return `<button class="seg-btn ${on ? 'danger active' : ''}" data-ch-inject="${fid}">${on ? '🔴 故障中：' : '⚪ 注入：'}${info.label.replace('🔧 更换', '')}</button>`;
          })
          .join('')}
      </div>
    `;
    host.querySelectorAll<HTMLButtonElement>('[data-ch-spd]').forEach((b) => {
      b.addEventListener('click', () => {
        this.physics.targetSpeedKmh = Number(b.dataset.chSpd);
        this.audio.playSwitchClick(true);
        this.renderFaultInjector();
      });
    });
    host.querySelector('#ch-flt-abs')?.addEventListener('click', () => {
      this.physics.absEnabled = !this.physics.absEnabled;
      this.audio.playSwitchClick(this.physics.absEnabled);
      this.renderFaultInjector();
    });
    host.querySelector('#ch-flt-esc')?.addEventListener('click', () => {
      this.physics.escEnabled = !this.physics.escEnabled;
      this.audio.playSwitchClick(this.physics.escEnabled);
      this.renderFaultInjector();
    });
    host.querySelectorAll<HTMLButtonElement>('[data-ch-inject]').forEach((b) => {
      b.addEventListener('click', () => {
        const fid = b.dataset.chInject as ChassisFaultId;
        if (this.physics.activeFaults.has(fid)) this.physics.activeFaults.delete(fid);
        else this.physics.activeFaults.add(fid);
        this.audio.playSwitchClick(this.physics.activeFaults.has(fid));
        this.renderFaultInjector();
      });
    });
  }

  private renderWorkOrderList(): void {
    const earned = Object.values(this.woStars).reduce((a, b) => a + b, 0);
    const sumEl = this.rootEl.querySelector('#ch-wo-summary');
    if (sumEl) {
      sumEl.textContent = `6道底盘电控排故工单 · 总星级 ★ ${earned}/${CHASSIS_WORK_ORDERS.length * 3} · 提示默认隐藏`;
    }
    this.woListEl.innerHTML = '';
    for (const wo of CHASSIS_WORK_ORDERS) {
      const st = this.woStars[wo.id] ?? 0;
      const starTxt = st > 0 ? '★'.repeat(st) + '☆'.repeat(3 - st) : '';
      const card = document.createElement('div');
      card.className = `exp-card ${this.activeWo?.id === wo.id ? 'active' : ''}`;
      card.innerHTML = `
        <div class="exp-top">
          <span class="exp-num">${wo.code}</span>
          <span class="exp-title">${wo.title}</span>
          <span class="exp-diff diff-ch-${wo.difficulty}">${wo.difficulty}</span>
        </div>
        <div class="exp-cat" style="line-height:1.45">${wo.symptom}</div>
        <div class="exp-btns">
          <button class="seg-btn active" data-start-ch-wo="${wo.id}">${st > 0 ? '再次挑战' : '接单排故'}</button>
          ${starTxt ? `<span class="ch-card-stars">${starTxt}</span>` : ''}
        </div>
      `;
      card.querySelector(`[data-start-ch-wo="${wo.id}"]`)!.addEventListener('click', () => this.startWorkOrder(wo));
      this.woListEl.appendChild(card);
    }
  }

  private startWorkOrder(wo: ChassisWorkOrder): void {
    this.activeWo = wo;
    this.woSolved = false;
    this.woHintsRevealed = 0; // ALWAYS hidden by default!
    this.woHintsOpen = false;
    this.woHudCollapsed = false;
    this.woStartMs = performance.now();
    this.woElapsedSec = 0;
    this.woRepairCount = 0;
    this.woVerifyResult = null;

    this.physics.resetState({
      surface: wo.initialSurface,
      speedKmh: wo.initialSpeedKmh,
      brakePct: wo.initialBrakePct,
      steerDeg: wo.initialSteerDeg,
      faults: wo.initialFaults,
    });
    this.scope.clear();
    this.syncThermal();
    this.syncDockControls();
    this.renderWorkOrderList();
    this.renderFaultInjector();
    const isMobile = window.matchMedia('(max-width: 860px)').matches;
    if (isMobile) {
      this.rootEl.querySelector('#ch-panel-left')?.classList.add('collapsed');
      this.setOpenTool(null);
    } else {
      this.setOpenTool('dmm');
    }
    this.renderWorkOrderHud();
  }

  private renderWorkOrderHud(): void {
    const wo = this.activeWo;
    if (!wo) {
      this.woHudEl.classList.add('hidden');
      return;
    }
    this.woHudEl.classList.remove('hidden');
    this.woHudEl.classList.toggle('solved', this.woSolved);

    const hintBtnTxt = this.woHintsOpen
      ? `隐藏提示 (${this.woHintsRevealed}/3)`
      : this.woHintsRevealed === 0
        ? '💡 提示 (0/3)'
        : `💡 显示提示 (${this.woHintsRevealed}/3)`;
    const tierNames = ['1级 · 排查方向', '2级 · 测点线索', '3级 · 精确换件'];
    const hintsHtml =
      this.woHintsOpen && this.woHintsRevealed > 0
        ? `<div class="ch-hint-drawer">
            ${wo.hints.slice(0, this.woHintsRevealed).map((h, i) => `<div class="ch-hint-item"><span class="ch-hint-lvl">${tierNames[i]}</span><span>${h}</span></div>`).join('')}
            ${this.woHintsRevealed < 3 && !this.woSolved ? `<button class="ch-next-hint-btn" id="ch-wo-unlock">解锁 ${tierNames[this.woHintsRevealed]}</button>` : ''}
          </div>`
        : '';

    const verifyHtml = this.woVerifyResult
      ? `<div class="ch-verify-list">
          ${this.woVerifyResult.cases.map((c) => `<div class="ch-verify-row ${c.ok ? 'ok' : 'fail'}"><span>${c.ok ? '✓' : '✗'} ${c.label}</span><small>${c.detail}</small></div>`).join('')}
        </div>`
      : '';

    const nextIdx = CHASSIS_WORK_ORDERS.findIndex((x) => x.id === wo.id) + 1;
    const nextWo = nextIdx < CHASSIS_WORK_ORDERS.length ? CHASSIS_WORK_ORDERS[nextIdx] : null;
    const rating = this.computeWoStars(wo);
    const scorecardHtml = this.woSolved
      ? `<div class="ch-scorecard">
          <div class="ch-stars-row">
            <span class="ch-stars">${'★'.repeat(rating.stars)}${'☆'.repeat(3 - rating.stars)}</span>
            <span class="ch-rank">${rating.rank}</span>
            <span class="ch-score-meta">耗时 ${this.fmtTime(this.woElapsedSec)} · 换件 ${this.woRepairCount}/${wo.parRepairs} · 提示 ${this.woHintsRevealed}/3</span>
          </div>
          <div class="ch-score-actions">
            ${nextWo ? `<button class="play-btn active" id="ch-wo-next">下一工单 (${nextWo.code}) →</button>` : ''}
            <button class="seg-btn" id="ch-wo-retry">重做刷满星</button>
          </div>
        </div>`
      : '';

    this.woHudEl.innerHTML = `
      <div class="ch-hud-top">
        <span class="ch-tag">${this.woSolved ? '🎉 验收通过' : `${wo.code} · ${wo.difficulty}`}</span>
        <strong>${wo.title}</strong>
        <span class="ch-meta" id="ch-wo-meta">⏱ ${this.fmtTime(this.woElapsedSec)} · 换件 ${this.woRepairCount}/${wo.parRepairs}</span>
        <button class="ch-close" id="ch-wo-fold">${this.woHudCollapsed ? '展开' : '收起'}</button>
        <button class="ch-close" id="ch-wo-reset">重置</button>
        <button class="ch-close" id="ch-wo-exit">退出</button>
      </div>
      ${
        this.woHudCollapsed && !this.woSolved
          ? `<div class="ch-status-bar">
              <span class="ch-progress">测点排查后点击对应 3D 总成更换故障件</span>
              <div class="ch-hud-actions">
                <button class="seg-btn ch-hint-toggle ${this.woHintsOpen ? 'active' : ''}" id="ch-wo-hint">${hintBtnTxt}</button>
                <button class="play-btn active ch-verify-btn" id="ch-wo-verify">▶ 验收</button>
              </div>
            </div>${hintsHtml}`
          : `<div class="ch-symptom"><b>报修现象：</b>${wo.symptom}</div>
            <div class="ch-brief">${wo.brief}</div>
            <div class="ch-status-bar">
              <span class="ch-progress">${this.woVerifyResult?.summary ?? '请用万用表/示波器诊断后点击对应 3D 总成更换故障件'}</span>
              <div class="ch-hud-actions">
                ${!this.woSolved ? `<button class="seg-btn ch-hint-toggle ${this.woHintsOpen ? 'active' : ''}" id="ch-wo-hint">${hintBtnTxt}</button>` : ''}
                ${!this.woSolved ? `<button class="play-btn active ch-verify-btn" id="ch-wo-verify">▶ 提交多工况验收</button>` : ''}
              </div>
            </div>
            ${hintsHtml}
            ${verifyHtml}
            ${scorecardHtml}`
      }
    `;

    this.woHudEl.querySelector('#ch-wo-exit')!.addEventListener('click', () => {
      this.activeWo = null;
      this.woSolved = false;
      this.woHudEl.classList.add('hidden');
      this.physics.resetState({ surface: 'ice', speedKmh: 60, brakePct: 0, steerDeg: 0 });
      this.engine.selectPart(null);
      this.engine.resetCamera();
      this.setOpenTool(null);
      this.syncDockControls();
      this.renderWorkOrderList();
      this.renderFaultInjector();
    });
    this.woHudEl.querySelector('#ch-wo-reset')!.addEventListener('click', () => this.startWorkOrder(wo));
    this.woHudEl.querySelector('#ch-wo-fold')!.addEventListener('click', () => {
      this.woHudCollapsed = !this.woHudCollapsed;
      this.renderWorkOrderHud();
    });
    this.woHudEl.querySelector('#ch-wo-hint')?.addEventListener('click', () => {
      if (this.woHintsRevealed === 0) {
        this.woHintsRevealed = 1;
        this.woHintsOpen = true;
      } else {
        this.woHintsOpen = !this.woHintsOpen;
      }
      this.renderWorkOrderHud();
    });
    this.woHudEl.querySelector('#ch-wo-unlock')?.addEventListener('click', () => {
      this.woHintsRevealed = Math.min(3, this.woHintsRevealed + 1);
      this.woHintsOpen = true;
      this.renderWorkOrderHud();
    });
    this.woHudEl.querySelector('#ch-wo-verify')?.addEventListener('click', () => {
      const res = wo.checkPassed(this.physics.activeFaults, this.physics);
      this.woVerifyResult = res;
      if (res.passed) {
        this.woSolved = true;
        this.woElapsedSec = (performance.now() - this.woStartMs) / 1000;
        const { stars } = this.computeWoStars(wo);
        if (stars > (this.woStars[wo.id] ?? 0)) {
          this.woStars[wo.id] = stars;
          try { localStorage.setItem(CHASSIS_STARS_KEY, JSON.stringify(this.woStars)); } catch { /* ignore */ }
        }
        this.audio.playSuccessChime();
        garageCareer.recordWorkOrderWin({
          id: wo.id,
          bay: 'chassis',
          stars,
          hintsUsed: this.woHintsRevealed,
        });
        this.renderWorkOrderList();
      } else {
        autoSound.playWrongBuzz();
        repairJuice.microShake();
      }
      this.renderWorkOrderHud();
    });
    this.woHudEl.querySelector('#ch-wo-next')?.addEventListener('click', () => {
      if (nextWo) this.startWorkOrder(nextWo);
    });
    this.woHudEl.querySelector('#ch-wo-retry')?.addEventListener('click', () => this.startWorkOrder(wo));
  }

  private computeWoStars(wo: ChassisWorkOrder): { stars: number; rank: string } {
    if (this.woHintsRevealed >= 3) return { stars: 1, rank: '合格技师' };
    if (this.woHintsRevealed >= 1 || this.woRepairCount > wo.parRepairs + 1) {
      return { stars: 2, rank: '熟练技师' };
    }
    return { stars: 3, rank: '金牌技师' };
  }

  private fmtTime(sec: number): string {
    const s = Math.max(0, Math.floor(sec));
    return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
  }

  private loadStars(): Record<string, number> {
    try {
      const raw = localStorage.getItem(CHASSIS_STARS_KEY);
      if (raw) return JSON.parse(raw) as Record<string, number>;
    } catch { /* ignore */ }
    return {};
  }

  private attachProbe(slot: 'red' | 'black', tpId: string): void {
    if (slot === 'red') this.redTp = tpId;
    else this.blackTp = tpId;
    this.engine.syncProbes(this.redTp, this.blackTp);
    this.audio.playWireSnap();
    this.setOpenTool('dmm');
    this.refreshDmm(this.physics.telemetry);
  }

  private showHover(text: string | null, x: number, y: number): void {
    if (!text) {
      this.hoverEl.classList.add('hidden');
      return;
    }
    this.hoverEl.textContent = text;
    this.hoverEl.style.left = `${x + 14}px`;
    this.hoverEl.style.top = `${y - 14}px`;
    this.hoverEl.classList.remove('hidden');
  }

  private syncDockControls(): void {
    this.rootEl.querySelectorAll<HTMLButtonElement>('[data-ch-surf]').forEach((b) => {
      b.classList.toggle('active', b.dataset.chSurf === this.physics.surface);
    });
    this.rootEl.querySelectorAll<HTMLButtonElement>('[data-ch-spd]').forEach((b) => {
      b.classList.toggle('active', Number(b.dataset.chSpd) === this.physics.targetSpeedKmh);
    });
    const brkSlider = this.rootEl.querySelector<HTMLInputElement>('#ch-brake-slider');
    if (brkSlider) brkSlider.value = String(Math.round(this.physics.brakePedalPct));
    const slamBtn = this.rootEl.querySelector<HTMLButtonElement>('#ch-btn-slam');
    if (slamBtn) slamBtn.classList.toggle('active', this.physics.brakePedalPct >= 80);

    const strSlider = this.rootEl.querySelector<HTMLInputElement>('#ch-steer-slider');
    if (strSlider) strSlider.value = String(Math.round(this.physics.steerAngleDeg));

    this.rootEl.querySelector('#ch-btn-abs')?.classList.toggle('active', this.physics.absEnabled);
    this.rootEl.querySelector('#ch-btn-esc')?.classList.toggle('active', this.physics.escEnabled);
  }

  private onTick(dt: number): ChassisTelemetry {
    const t = this.physics.step(dt);

    // Authentic ABS hydraulic pump chatter & locked-tire screech acoustics!
    if (t.absActive) autoSound.tickAbsChatter();
    if (t.wheels.some((w) => w.locked)) autoSound.tickTireScreech();

    if (this.openTool === 'scope') {
      this.scope.pushAndDraw(t);
    }

    this.uiAccum += dt;
    if (this.uiAccum >= 0.08) {
      this.uiAccum = 0;
      this.refreshDmm(t);
      this.refreshLiveStrip(t);
      if (this.activeWo && !this.woSolved) {
        this.woElapsedSec = (performance.now() - this.woStartMs) / 1000;
        const metaEl = this.woHudEl.querySelector('#ch-wo-meta');
        if (metaEl) metaEl.textContent = `⏱ ${this.fmtTime(this.woElapsedSec)} · 换件 ${this.woRepairCount}/${this.activeWo.parRepairs}`;
      }
    }
    return t;
  }

  private refreshDmm(t: ChassisTelemetry): void {
    const rDef = CHASSIS_TEST_POINTS.find((x) => x.id === this.redTp);
    const bDef = CHASSIS_TEST_POINTS.find((x) => x.id === this.blackTp);
    const badge = this.rootEl.querySelector('#ch-dmm-badge');
    if (badge) badge.textContent = this.dmmMode === 'dcv' ? 'DC VOLTAGE' : 'PULSE FREQ (Hz)';

    if (!rDef || !bDef) {
      this.dmmValEl.textContent = '---';
      this.dmmSubEl.textContent = '请点击 3D 黄色测点连接红/黑表笔';
      return;
    }
    if (this.dmmMode === 'dcv') {
      const vr = t.nodeDcV[rDef.id] ?? 0;
      const vb = t.nodeDcV[bDef.id] ?? 0;
      const diff = vr - vb;
      this.dmmValEl.textContent = `${diff >= 0 ? '' : '-'}${Math.abs(diff).toFixed(2)} V`;
    } else {
      const hz = t.nodeFreqHz[rDef.id] ?? 0;
      this.dmmValEl.textContent = `${hz.toFixed(1)} Hz`;
    }
    this.dmmSubEl.textContent = `红: ${rDef.label} · 黑: ${bDef.label}`;
  }

  private refreshLiveStrip(t: ChassisTelemetry): void {
    const fl = t.wheels[0];
    const fr = t.wheels[1];
    const warn = t.absLampOn || t.escLampOn || t.epsLampOn;
    const statusTxt = warn ? '故障报警' : t.escActive ? 'ESC 纠偏' : t.absActive ? 'ABS 点刹' : `EPS ${t.epsMotorCurrentA.toFixed(0)}A`;
    this.liveStripEl.innerHTML = `
      <div class="pw-stat"><span>左/右前轮油压</span><strong style="color:${fl.locked || fr.locked ? '#fb7185' : '#34d399'}">${fl.pressureMpa.toFixed(1)} / ${fr.pressureMpa.toFixed(1)} MPa</strong></div>
      <div class="pw-stat"><span>系统状态</span><strong style="color:${warn ? '#fb7185' : '#38bdf8'}">${statusTxt}</strong></div>
    `;
  }

  private bindEvents(): void {
    // Left drawer tabs & collapse
    this.rootEl.querySelectorAll<HTMLButtonElement>('[data-ch-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const tab = btn.dataset.chTab!;
        this.rootEl.querySelectorAll('[data-ch-tab]').forEach((x) => x.classList.toggle('active', x === btn));
        this.rootEl.querySelectorAll<HTMLElement>('[data-ch-pane]').forEach((p) => {
          p.classList.toggle('active', p.dataset.chPane === tab);
        });
      });
    });
    this.rootEl.querySelector('#ch-collapse-left')?.addEventListener('click', () => {
      this.rootEl.querySelector('#ch-panel-left')!.classList.toggle('collapsed');
    });

    // Floating tools
    this.rootEl.querySelectorAll<HTMLButtonElement>('[data-ch-tool]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const t = btn.dataset.chTool as ChassisToolId;
        this.setOpenTool(this.openTool === t ? null : t);
      });
    });
    this.rootEl.querySelectorAll<HTMLButtonElement>('[data-ch-close]').forEach((btn) => {
      btn.addEventListener('click', () => this.setOpenTool(null));
    });

    // DMM controls
    this.rootEl.querySelectorAll<HTMLButtonElement>('[data-ch-dmm]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.dmmMode = btn.dataset.chDmm as 'dcv' | 'hz';
        this.rootEl.querySelectorAll('[data-ch-dmm]').forEach((x) => x.classList.toggle('active', x === btn));
        this.refreshDmm(this.physics.telemetry);
      });
    });
    this.rootEl.querySelector('#ch-probe-red')?.addEventListener('click', () => this.engine.setPendingProbeSlot('red'));
    this.rootEl.querySelector('#ch-probe-blk')?.addEventListener('click', () => this.engine.setPendingProbeSlot('black'));
    this.rootEl.querySelector('#ch-probe-gnd')?.addEventListener('click', () => this.attachProbe('black', 'tp_ch_gnd'));

    // Bottom Dock: Road Surface
    this.rootEl.querySelectorAll<HTMLButtonElement>('[data-ch-surf]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.physics.surface = btn.dataset.chSurf as RoadSurface;
        this.audio.playSwitchClick(true);
        this.syncDockControls();
      });
    });

    // Speed presets
    this.rootEl.querySelectorAll<HTMLButtonElement>('[data-ch-spd]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.physics.targetSpeedKmh = Number(btn.dataset.chSpd);
        this.audio.playSwitchClick(true);
        this.syncDockControls();
      });
    });

    // Brake pedal slider & One-Click Slam Brake!
    const brakeSlider = this.rootEl.querySelector<HTMLInputElement>('#ch-brake-slider')!;
    brakeSlider.addEventListener('input', () => {
      this.physics.brakePedalPct = Number(brakeSlider.value);
      this.syncDockControls();
    });
    this.rootEl.querySelector('#ch-btn-slam')?.addEventListener('click', () => {
      this.physics.brakePedalPct = this.physics.brakePedalPct >= 80 ? 0 : 90;
      this.audio.playSwitchClick(this.physics.brakePedalPct > 0);
      this.syncDockControls();
    });

    // Steering slider & Center button
    const steerSlider = this.rootEl.querySelector<HTMLInputElement>('#ch-steer-slider')!;
    steerSlider.addEventListener('input', () => {
      this.physics.steerAngleDeg = Number(steerSlider.value);
    });
    this.rootEl.querySelector('#ch-btn-center')?.addEventListener('click', () => {
      this.physics.steerAngleDeg = 0;
      this.syncDockControls();
    });

    // ABS / ESC toggles
    this.rootEl.querySelector('#ch-btn-abs')?.addEventListener('click', () => {
      this.physics.absEnabled = !this.physics.absEnabled;
      this.audio.playSwitchClick(this.physics.absEnabled);
      this.syncDockControls();
    });
    this.rootEl.querySelector('#ch-btn-esc')?.addEventListener('click', () => {
      this.physics.escEnabled = !this.physics.escEnabled;
      this.audio.playSwitchClick(this.physics.escEnabled);
      this.syncDockControls();
    });

    // Explode, Flow, Labels, Camera presets
    const expSlider = this.rootEl.querySelector<HTMLInputElement>('#ch-explode-slider')!;
    expSlider.addEventListener('input', () => this.engine.setExplode(Number(expSlider.value) / 100));

    this.rootEl.querySelector('#ch-btn-flow')?.addEventListener('click', (e) => {
      this.flowOn = !this.flowOn;
      (e.currentTarget as HTMLElement).classList.toggle('active', this.flowOn);
      this.engine.setShowFlow(this.flowOn);
    });
    this.rootEl.querySelector('#ch-btn-labels')?.addEventListener('click', (e) => {
      this.labelsOn = !this.labelsOn;
      (e.currentTarget as HTMLElement).classList.toggle('active', this.labelsOn);
      this.engine.setLabelsVisible(this.labelsOn);
    });

    this.rootEl.querySelectorAll<HTMLButtonElement>('[data-ch-cam]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.engine.setCameraPreset(btn.dataset.chCam as 'iso' | 'hcu' | 'eps' | 'top');
      });
    });

    // Keep testPoints & clipAxis referenced cleanly
    void this.testPointsOn;
    void this.clipAxis;
  }
}
