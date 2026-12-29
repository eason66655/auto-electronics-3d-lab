import { LabAudioEngine } from '../../circuits/audio/LabAudioEngine';
import { attachPanelResizer } from '../../ui/PanelResizer';
import { icon } from '../../ui/icons';
import { autoSound } from '../../game/AutoSoundEngine';
import { garageCareer } from '../../game/GarageCareer';
import { repairJuice } from '../../game/RepairJuiceFX';
import { BenchThermalHighlighter } from '../../game/thermalHelper';
import type { ClipAxis } from '../../types/lab';
import { POWER_PARTS_CATALOG, POWER_PART_ORDER, POWER_TEST_POINTS } from './powerCatalog';
import { PowerLabEngine } from './PowerLabEngine';
import { PowerOscilloscope } from './PowerOscilloscope';
import { PowerPhysicsEngine } from './PowerPhysicsEngine';
import type {
  IgnitionPosition,
  PowerFaultId,
  PowerPartId,
  PowerTelemetry,
  PowerVerifyResult,
  PowerWorkOrder,
} from './powerTypes';
import { POWER_WORK_ORDERS } from './powerWorkOrders';

const POWER_STARS_KEY = 'autolab_3d_power_stars_v1';

type PowerToolId = 'dmm' | 'scope' | 'inspector' | 'faults';

const REPAIR_ACTION_LABELS: Record<Exclude<PowerFaultId, 'none'>, { label: string; partId: PowerPartId }> = {
  starter_fuse_open: { label: '🔧 更换起动控制保险丝 (ST 40A)', partId: 'fusebox' },
  alt_main_fuse_open: { label: '🔧 更换 100A 充电主保险丝', partId: 'fusebox' },
  ground_strap_corroded: { label: '🔧 更换主负极搭铁电缆', partId: 'battery' },
  regulator_brush_open: { label: '🔧 更换碳刷与励磁组件', partId: 'regulator' },
  regulator_shorted_full: { label: '🔧 更换 IC 电子电压调节器', partId: 'regulator' },
  rectifier_diode_open: { label: '🔧 更换 6 管硅整流桥总成', partId: 'alternator' },
  solenoid_contact_burnt: { label: '🔧 更换电磁开关主触点组件', partId: 'starter' },
};

/**
 * Interactive Controller for Module 02: Automotive Power & Starting System 3D Lab.
 * Combines Module 01's industrial cutaway inspection (Explode, Isolate, X-Ray, 3-Axis Clip, 4CH Scope)
 * with Electude-style Virtual DMM AC/DC Probing and 6 Hidden-Fault Automotive Work Orders!
 */
export class PowerLabController {
  private readonly rootEl: HTMLElement;
  private readonly engine: PowerLabEngine;
  private readonly physics = new PowerPhysicsEngine();
  private readonly scope: PowerOscilloscope;
  private readonly audio = new LabAudioEngine();
  private readonly thermal = new BenchThermalHighlighter<PowerPartId>();

  private openTool: PowerToolId | null = null;
  private dmmMode: 'dcv' | 'acv' = 'dcv';
  private redTp: string | null = 'tp_bat_pos';
  private blackTp: string | null = 'tp_bat_neg';
  private labelsOn = false;
  private testPointsOn = false;
  private flowOn = true;
  private clipAxis: ClipAxis = 'off';
  private autoCrankRemain = 0;
  private uiAccum = 0;
  private prevRelayStarter = false;
  private prevRelayMain = false;

  // Work-Order Campaign State (Hints 100% hidden by default!)
  private activeWo: PowerWorkOrder | null = null;
  private woSolved = false;
  private woHintsRevealed = 0;
  private woHintsOpen = false;
  private woHudCollapsed = false;
  private woStartMs = 0;
  private woElapsedSec = 0;
  private woRepairCount = 0;
  private woVerifyResult: PowerVerifyResult | null = null;
  private woStars: Record<string, number> = {};

  // DOM References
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

    const vp = rootEl.querySelector<HTMLElement>('#pw-viewport')!;
    const lbl = rootEl.querySelector<HTMLElement>('#pw-label-layer')!;
    this.partListEl = rootEl.querySelector('#pw-part-list')!;
    this.woListEl = rootEl.querySelector('#pw-wo-list')!;
    this.woHudEl = rootEl.querySelector('#pw-wo-hud')!;
    this.hoverEl = rootEl.querySelector('#pw-hover-hint')!;
    this.inspectorEl = rootEl.querySelector('#pw-inspector-body')!;
    this.dmmValEl = rootEl.querySelector('#pw-dmm-val')!;
    this.dmmSubEl = rootEl.querySelector('#pw-dmm-sub')!;
    this.liveStripEl = rootEl.querySelector('#pw-live-strip')!;

    this.scope = new PowerOscilloscope(rootEl.querySelector<HTMLCanvasElement>('#pw-scope-canvas')!);

    this.engine = new PowerLabEngine(vp, lbl, {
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
    this.setOpenTool(null);
    garageCareer.subscribe(() => this.syncThermal());
    const pwLeft = this.rootEl.querySelector<HTMLElement>('#pw-panel-left');
    if (pwLeft) attachPanelResizer(pwLeft, 'left');
    const syncPwResp = () => {
      pwLeft?.classList.toggle('collapsed', window.matchMedia('(max-width: 1080px)').matches);
    };
    syncPwResp();
    window.matchMedia('(max-width: 1080px)').addEventListener('change', syncPwResp);
  }

  public launchWorkOrderById(woId: string): void {
    const wo = POWER_WORK_ORDERS.find((x) => x.id === woId);
    if (wo) this.startWorkOrder(wo);
  }

  public runObdScan(): void {
    autoSound.playObdScan();
    const dtcMap: Record<Exclude<PowerFaultId, 'none'>, string> = {
      starter_fuse_open: 'P0615 起动机继电器控制供电开路 (ST 40A)',
      alt_main_fuse_open: 'P0562 系统蓄电池充电电压过低 (B+ 100A开路)',
      ground_strap_corroded: 'P0560 主搭铁压降过大 (>1.5V)',
      regulator_brush_open: 'P0620 发电机励磁 F/DF 回路开路',
      regulator_shorted_full: 'P0563 系统充电电压过高 (>16V 失控)',
      rectifier_diode_open: 'P0625 发电机输出交流纹波超标 (整流管击穿)',
      solenoid_contact_burnt: 'P0617 起动机电磁开关主触点接触不良',
    };
    const active = Array.from(this.physics.activeFaults).filter((f): f is Exclude<PowerFaultId, 'none'> => f !== 'none');
    if (active.length === 0) {
      repairJuice.toast('🔍 OBD-II 扫描完成：0 故障码', '蓄电池充电与起动系统电气状态健康', 'emerald');
    } else {
      repairJuice.toast(`🔍 检出 ${active.length} 个电源系统故障码`, active.map((f) => dtcMap[f]).join(' ｜ '), 'rose');
    }
  }

  public syncThermal(): void {
    const faultyParts = new Set<PowerPartId>();
    for (const f of this.physics.activeFaults) {
      if (f !== 'none') faultyParts.add(REPAIR_ACTION_LABELS[f].partId);
    }
    this.thermal.sync(this.engine.bench.parts, faultyParts);
  }

  public setActive(active: boolean): void {
    this.rootEl.classList.toggle('hidden', !active);
    this.engine.setActive(active);
    if (!active) {
      this.engine.setPendingProbeSlot(null);
      this.rootEl.querySelector('#pw-hover-hint')?.classList.add('hidden');
    }
  }

  private buildMarkup(): string {
    return `
      <div class="pw-viewport-wrap" id="pw-viewport">
        <div class="label-layer" id="pw-label-layer"></div>
        <div class="hover-tooltip hidden" id="pw-hover-hint"></div>
        <div class="challenge-hud hidden" id="pw-wo-hud"></div>
      </div>

      <!-- LEFT COMPACT DRAWER: 7 Cutaway Assemblies & 6 Automotive Work Orders -->
      <aside class="panel cl-drawer-left pw-drawer-left" id="pw-panel-left">
        <div class="cl-tab-bar" id="pw-left-tabs">
          <button class="cl-tab active" data-pw-tab="parts">结构零件</button>
          <button class="cl-tab" data-pw-tab="workorders">6道排故</button>
          <button class="panel-collapse-btn" id="pw-collapse-left" title="收起/展开侧栏">
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M15 18l-6-6 6-6"/></svg>
          </button>
        </div>

        <div class="cl-tab-pane active" data-pw-pane="parts">
          <div class="pw-live-strip" id="pw-live-strip"></div>
          <div class="cl-scroll-list" id="pw-part-list"></div>
        </div>

        <div class="cl-tab-pane" data-pw-pane="workorders">
          <div class="cl-hint-strip" id="pw-wo-summary">6道实车电源与起动暗病工单 · 提示默认隐藏</div>
          <div class="cl-scroll-list" id="pw-wo-list"></div>
        </div>
      </aside>

      <!-- TOP-RIGHT FLOATING INSTRUMENT & INSPECTOR BAR -->
      <div class="cl-inst-launcher" id="pw-tool-bar">
        <button class="inst-pill" data-pw-tool="dmm"><i class="inst-led emerald"></i>万用表</button>
        <button class="inst-pill active" data-pw-tool="scope"><i class="inst-led cyan"></i>4CH示波器</button>
        <button class="inst-pill" data-pw-tool="inspector"><i class="inst-led amber"></i>零件检修</button>
        <button class="inst-pill" data-pw-tool="faults"><i class="inst-led violet"></i>故障演示</button>
      </div>

      <!-- ON-DEMAND FLOATING TOOL SHEET -->
      <div class="cl-floating-tool" id="pw-floating-tool">
        <!-- DMM -->
        <section class="inst-card tool-sheet" data-pw-sheet="dmm">
          <div class="inst-head">
            <span class="inst-title"><i class="inst-led emerald"></i>车用数字万用表 <small>DC / AC 纹波</small></span>
            <button class="tool-close-btn" data-pw-close="dmm">✕</button>
          </div>
          <div class="dmm-lcd">
            <div class="dmm-top-bar"><span>AUTO RANGE</span><span id="pw-dmm-badge">DC VOLTAGE</span></div>
            <div class="dmm-value" id="pw-dmm-val">14.10 V</div>
            <div class="dmm-sub" id="pw-dmm-sub">红: BAT+ · 黑: BAT-（可直接点 3D 测点直扎红表笔）</div>
          </div>
          <div class="mini-seg cl-full-seg" id="pw-dmm-modes">
            <button class="seg-btn active" data-pw-dmm="dcv">DC V 直流/压降</button>
            <button class="seg-btn" data-pw-dmm="acv">AC V 交流纹波</button>
          </div>
          <div class="inst-btn-row">
            <button class="action-btn probe-red" id="pw-probe-red"><i class="jack-dot red"></i>红表笔</button>
            <button class="action-btn probe-blk" id="pw-probe-blk"><i class="jack-dot blk"></i>黑表笔</button>
            <button class="action-btn" id="pw-probe-gnd" title="黑表笔一键夹电瓶负极 BAT-">黑→BAT-</button>
          </div>
        </section>

        <!-- 4CH Oscilloscope -->
        <section class="inst-card tool-sheet active" data-pw-sheet="scope">
          <div class="inst-head">
            <span class="inst-title"><i class="inst-led cyan"></i>发/起电实时示波器 <small>4CH DSO</small></span>
            <button class="tool-close-btn" data-pw-close="scope">✕</button>
          </div>
          <div class="scope-bezel">
            <canvas id="pw-scope-canvas" width="340" height="164"></canvas>
          </div>
          <div class="pw-scope-legend">
            <span style="color:#fbbf24">CH1 定子U相AC</span>
            <span style="color:#34d399">CH2 B+整流纹波</span>
            <span style="color:#38bdf8">CH3 调节器DF PWM</span>
            <span style="color:#fb7185">CH4 电瓶压降</span>
          </div>
        </section>

        <!-- Part Inspector & Electude Repair Panel -->
        <section class="inst-card tool-sheet tool-scroll" data-pw-sheet="inspector">
          <div class="inst-head">
            <span class="inst-title"><i class="inst-led amber"></i>零件内部原理与检修换件</span>
            <button class="tool-close-btn" data-pw-close="inspector">✕</button>
          </div>
          <div id="pw-inspector-body"></div>
        </section>

        <!-- Free-Study Fault Injection Lab -->
        <section class="inst-card tool-sheet tool-scroll" data-pw-sheet="faults">
          <div class="inst-head">
            <span class="inst-title"><i class="inst-led violet"></i>教学故障手动注入对比</span>
            <button class="tool-close-btn" data-pw-close="faults">✕</button>
          </div>
          <div id="pw-fault-injector"></div>
        </section>
      </div>

      <!-- BOTTOM INDUSTRIAL CONTROL DOCK: Streamlined Clean Showcase Bar -->
      <section class="control-dock cl-dock pw-dock">
        <div class="dock-row" id="pw-ign-group" title="汽车点火钥匙开关">
          <button class="seg-btn" data-pw-ign="off">OFF</button>
          <button class="seg-btn active" data-pw-ign="ig">IG</button>
          <button class="play-btn pw-start-btn" id="pw-btn-start" title="点击拧钥匙起动发动机，观察起动机齿轮前移啮合与电瓶压降">${icon('play', 12)} 起动</button>
        </div>

        <div class="dock-divider"></div>

        <div class="dock-row" id="pw-rpm-group">
          <button class="seg-btn active" data-pw-rpm="850">850</button>
          <button class="seg-btn" data-pw-rpm="2000">2000</button>
        </div>

        <div class="dock-divider"></div>

        <div class="dock-row" id="pw-load-group">
          <button class="seg-btn" data-pw-load="headlights" title="前照大灯 12A 负载">大灯 12A</button>
          <button class="seg-btn" data-pw-load="defogger" title="后窗电热除霜 18A 负载">除霜 18A</button>
        </div>

        <div class="dock-divider"></div>

        <div class="dock-row">
          <span class="pw-mini-lbl">爆炸</span>
          <input type="range" id="pw-explode-slider" min="0" max="100" value="0" style="width:54px" />
          <button class="seg-btn" id="pw-btn-labels">标注</button>
          <button class="seg-btn" data-pw-cam="iso">全机</button>
          <button class="seg-btn" data-pw-cam="starter">起动</button>
          <button class="seg-btn" data-pw-cam="alternator">发电</button>
        </div>
      </section>
    `;
  }

  private setOpenTool(tool: PowerToolId | null): void {
    this.openTool = tool;
    this.rootEl.querySelectorAll<HTMLButtonElement>('[data-pw-tool]').forEach((b) => {
      b.classList.toggle('active', b.dataset.pwTool === tool);
    });
    const host = this.rootEl.querySelector<HTMLElement>('#pw-floating-tool')!;
    host.classList.toggle('hidden', tool === null);
    this.rootEl.querySelectorAll<HTMLElement>('[data-pw-sheet]').forEach((s) => {
      s.classList.toggle('active', s.dataset.pwSheet === tool);
    });
    // Show yellow 3D test points & probes ONLY when measuring (DMM open or active work order)!
    const showTps = tool === 'dmm' || this.activeWo !== null;
    this.testPointsOn = showTps;
    this.engine.setTestPointsVisible(showTps);
  }

  private renderPartList(): void {
    this.partListEl.innerHTML = '';
    for (const id of POWER_PART_ORDER) {
      const spec = POWER_PARTS_CATALOG[id];
      const item = document.createElement('div');
      item.className = `part-row-compact ${this.engine.getSelectedPartId() === id ? 'active' : ''}`;
      item.innerHTML = `
        <span class="exp-num">${spec.code}</span>
        <span class="prc-name">${spec.name}</span>
        <span class="prc-cat">${spec.category}</span>
      `;
      item.addEventListener('click', () => {
        this.engine.selectPart(id, true);
      });
      this.partListEl.appendChild(item);
    }
  }

  private handleSelectPart(partId: PowerPartId | null): void {
    this.renderPartList();
    this.renderInspector(partId);
    if (partId) {
      if (window.matchMedia('(max-width: 860px)').matches) {
        this.rootEl.querySelector('#pw-panel-left')?.classList.add('collapsed');
      }
      this.setOpenTool('inspector');
    }
  }

  private renderInspector(partId: PowerPartId | null): void {
    if (!partId) {
      this.inspectorEl.innerHTML = `
        <div class="pw-insp-empty">
          <p>点击 3D 场景或左侧列表中的任意核心总成（蓄电池 / 发电机 / 调节器 / 起动机 / 保险丝盒 / 继电器）查看内部结构原理与排故检修换件按钮。</p>
          <p style="margin-top:6px;color:#7dd3fc">💡 提示：直接点击 3D 场景中的黄色测点圆环可将万用表红表笔直扎该点测压降与交流纹波！</p>
        </div>
      `;
      return;
    }
    const spec = POWER_PARTS_CATALOG[partId];
    const repairs = spec.repairableFaults
      .filter((f): f is Exclude<PowerFaultId, 'none'> => f !== 'none')
      .map((fid) => `<button class="action-btn primary pw-repair-btn" data-pw-repair="${fid}">${REPAIR_ACTION_LABELS[fid].label}</button>`)
      .join('');

    this.inspectorEl.innerHTML = `
      <div class="pw-insp-head">
        <strong>${spec.code} · ${spec.name}</strong>
        <small>${spec.enName}</small>
      </div>
      <div class="inst-btn-row" style="margin:7px 0">
        <button class="action-btn" id="pw-insp-iso">单独查看</button>
        <button class="action-btn" id="pw-insp-xray">外壳透视</button>
        <button class="action-btn" id="pw-insp-focus">聚焦特写</button>
      </div>
      ${repairs ? `<div class="pw-repair-box"><div class="pw-repair-title">Electude 排故检修操作（精准换件）</div>${repairs}</div>` : ''}
      <div class="pw-insp-block"><b>功用：</b>${spec.purpose}</div>
      <div class="pw-insp-block"><b>工作原理：</b>${spec.principle}</div>
      <ul class="pw-insp-list">${spec.structureHighlights.map((s) => `<li>${s}</li>`).join('')}</ul>
    `;

    this.inspectorEl.querySelector('#pw-insp-iso')?.addEventListener('click', () => {
      const isoBtn = this.inspectorEl.querySelector('#pw-insp-iso')!;
      const isIso = isoBtn.classList.toggle('primary');
      this.engine.isolatePart(isIso ? partId : null);
      isoBtn.textContent = isIso ? '返回全机' : '单独查看';
    });
    this.inspectorEl.querySelector('#pw-insp-xray')?.addEventListener('click', () => {
      const on = this.engine.togglePartXray(partId);
      this.inspectorEl.querySelector('#pw-insp-xray')!.classList.toggle('primary', on);
    });
    this.inspectorEl.querySelector('#pw-insp-focus')?.addEventListener('click', () => {
      this.engine.focusPart(partId);
    });
    this.inspectorEl.querySelectorAll<HTMLButtonElement>('[data-pw-repair]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const fid = btn.dataset.pwRepair as Exclude<PowerFaultId, 'none'>;
        btn.disabled = true;
        const cleanName = REPAIR_ACTION_LABELS[fid].label.replace('🔧 更换', '');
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
    const host = this.rootEl.querySelector('#pw-fault-injector');
    if (!host) return;
    if (this.activeWo) {
      host.innerHTML = `<div class="pw-insp-empty">当前正在执行排故工单 <b>${this.activeWo.code}</b>，已禁用手动故障开关防止剧透。请用万用表与示波器自主排查！</div>`;
      return;
    }
    const items = Object.entries(REPAIR_ACTION_LABELS) as [Exclude<PowerFaultId, 'none'>, { label: string; partId: PowerPartId }][];
    host.innerHTML = `
      <div class="pw-insp-empty" style="margin-bottom:8px">自由学习模式：可手动注入任意真实汽车电源故障，实时对比示波器波形与电流走向变化。</div>
      <div class="pw-fault-list">
        ${items
          .map(([fid, info]) => {
            const on = this.physics.activeFaults.has(fid);
            return `<button class="seg-btn ${on ? 'danger active' : ''}" data-pw-inject="${fid}">${on ? '🔴 故障中：' : '⚪ 注入：'}${info.label.replace('🔧 更换', '')}</button>`;
          })
          .join('')}
      </div>
    `;
    host.querySelectorAll<HTMLButtonElement>('[data-pw-inject]').forEach((b) => {
      b.addEventListener('click', () => {
        const fid = b.dataset.pwInject as PowerFaultId;
        if (this.physics.activeFaults.has(fid)) this.physics.activeFaults.delete(fid);
        else this.physics.activeFaults.add(fid);
        this.audio.playSwitchClick(this.physics.activeFaults.has(fid));
        this.renderFaultInjector();
      });
    });
  }

  private renderWorkOrderList(): void {
    const earned = Object.values(this.woStars).reduce((a, b) => a + b, 0);
    const sumEl = this.rootEl.querySelector('#pw-wo-summary');
    if (sumEl) {
      sumEl.textContent = `6道电源与起动排故工单 · 总星级 ★ ${earned}/${POWER_WORK_ORDERS.length * 3} · 提示默认隐藏`;
    }
    this.woListEl.innerHTML = '';
    for (const wo of POWER_WORK_ORDERS) {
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
          <button class="seg-btn active" data-start-wo="${wo.id}">${st > 0 ? '再次挑战' : '接单排故'}</button>
          ${starTxt ? `<span class="ch-card-stars">${starTxt}</span>` : ''}
        </div>
      `;
      card.querySelector(`[data-start-wo="${wo.id}"]`)!.addEventListener('click', () => this.startWorkOrder(wo));
      this.woListEl.appendChild(card);
    }
  }

  private startWorkOrder(wo: PowerWorkOrder): void {
    this.activeWo = wo;
    this.woSolved = false;
    this.woHintsRevealed = 0; // ALWAYS hidden by default!
    this.woHintsOpen = false;
    this.woHudCollapsed = false;
    this.woStartMs = performance.now();
    this.woElapsedSec = 0;
    this.woRepairCount = 0;
    this.woVerifyResult = null;
    this.autoCrankRemain = 0;

    this.physics.resetState({
      ignition: wo.initialIgnition,
      running: wo.initialRunning,
      rpm: wo.initialRpm,
      loads: wo.initialLoads,
      faults: wo.initialFaults,
    });
    this.scope.clear();
    this.syncThermal();
    this.syncDockControls();
    this.renderWorkOrderList();
    this.renderFaultInjector();
    const isMobile = window.matchMedia('(max-width: 860px)').matches;
    if (isMobile) {
      this.rootEl.querySelector('#pw-panel-left')?.classList.add('collapsed');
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
            ${this.woHintsRevealed < 3 && !this.woSolved ? `<button class="ch-next-hint-btn" id="pw-wo-unlock">解锁 ${tierNames[this.woHintsRevealed]}</button>` : ''}
          </div>`
        : '';

    const verifyHtml = this.woVerifyResult
      ? `<div class="ch-verify-list">
          ${this.woVerifyResult.cases.map((c) => `<div class="ch-verify-row ${c.ok ? 'ok' : 'fail'}"><span>${c.ok ? '✓' : '✗'} ${c.label}</span><small>${c.detail}</small></div>`).join('')}
        </div>`
      : '';

    const nextIdx = POWER_WORK_ORDERS.findIndex((x) => x.id === wo.id) + 1;
    const nextWo = nextIdx < POWER_WORK_ORDERS.length ? POWER_WORK_ORDERS[nextIdx] : null;
    const rating = this.computeWoStars(wo);
    const scorecardHtml = this.woSolved
      ? `<div class="ch-scorecard">
          <div class="ch-stars-row">
            <span class="ch-stars">${'★'.repeat(rating.stars)}${'☆'.repeat(3 - rating.stars)}</span>
            <span class="ch-rank">${rating.rank}</span>
            <span class="ch-score-meta">耗时 ${this.fmtTime(this.woElapsedSec)} · 换件 ${this.woRepairCount}/${wo.parRepairs} · 提示 ${this.woHintsRevealed}/3</span>
          </div>
          <div class="ch-score-actions">
            ${nextWo ? `<button class="play-btn active" id="pw-wo-next">下一工单 (${nextWo.code}) →</button>` : ''}
            <button class="seg-btn" id="pw-wo-retry">重做刷满星</button>
          </div>
        </div>`
      : '';

    this.woHudEl.innerHTML = `
      <div class="ch-hud-top">
        <span class="ch-tag">${this.woSolved ? '🎉 验收通过' : `${wo.code} · ${wo.difficulty}`}</span>
        <strong>${wo.title}</strong>
        <span class="ch-meta" id="pw-wo-meta">⏱ ${this.fmtTime(this.woElapsedSec)} · 换件 ${this.woRepairCount}/${wo.parRepairs}</span>
        <button class="ch-close" id="pw-wo-fold">${this.woHudCollapsed ? '展开' : '收起'}</button>
        <button class="ch-close" id="pw-wo-reset">重置</button>
        <button class="ch-close" id="pw-wo-exit">退出</button>
      </div>
      ${
        this.woHudCollapsed && !this.woSolved
          ? `<div class="ch-status-bar">
              <span class="ch-progress" id="pw-wo-prog">点击 3D 测点或总成排查后提交验收</span>
              <div class="ch-hud-actions">
                <button class="seg-btn ch-hint-toggle ${this.woHintsOpen ? 'active' : ''}" id="pw-wo-hint">${hintBtnTxt}</button>
                <button class="play-btn active ch-verify-btn" id="pw-wo-verify">▶ 验收</button>
              </div>
            </div>${hintsHtml}`
          : `<div class="ch-symptom"><b>报修现象：</b>${wo.symptom}</div>
            <div class="ch-brief">${wo.brief}</div>
            <div class="ch-status-bar">
              <span class="ch-progress" id="pw-wo-prog">${this.woVerifyResult?.summary ?? '请用万用表/示波器诊断后点击对应 3D 总成更换故障件'}</span>
              <div class="ch-hud-actions">
                ${!this.woSolved ? `<button class="seg-btn ch-hint-toggle ${this.woHintsOpen ? 'active' : ''}" id="pw-wo-hint">${hintBtnTxt}</button>` : ''}
                ${!this.woSolved ? `<button class="play-btn active ch-verify-btn" id="pw-wo-verify">▶ 提交多工况验收</button>` : ''}
              </div>
            </div>
            ${hintsHtml}
            ${verifyHtml}
            ${scorecardHtml}`
      }
    `;

    this.woHudEl.querySelector('#pw-wo-exit')!.addEventListener('click', () => {
      this.activeWo = null;
      this.woSolved = false;
      this.woHudEl.classList.add('hidden');
      this.physics.resetState({ ignition: 'ig', running: true, rpm: 850 });
      this.engine.selectPart(null);
      this.engine.resetCamera();
      this.setOpenTool(null);
      this.syncDockControls();
      this.renderWorkOrderList();
      this.renderFaultInjector();
    });
    this.woHudEl.querySelector('#pw-wo-reset')!.addEventListener('click', () => this.startWorkOrder(wo));
    this.woHudEl.querySelector('#pw-wo-fold')!.addEventListener('click', () => {
      this.woHudCollapsed = !this.woHudCollapsed;
      this.renderWorkOrderHud();
    });
    this.woHudEl.querySelector('#pw-wo-hint')?.addEventListener('click', () => {
      if (this.woHintsRevealed === 0) {
        this.woHintsRevealed = 1;
        this.woHintsOpen = true;
      } else {
        this.woHintsOpen = !this.woHintsOpen;
      }
      this.renderWorkOrderHud();
    });
    this.woHudEl.querySelector('#pw-wo-unlock')?.addEventListener('click', () => {
      this.woHintsRevealed = Math.min(3, this.woHintsRevealed + 1);
      this.woHintsOpen = true;
      this.renderWorkOrderHud();
    });
    this.woHudEl.querySelector('#pw-wo-verify')?.addEventListener('click', () => {
      const res = wo.checkPassed(this.physics.activeFaults, this.physics);
      this.woVerifyResult = res;
      if (res.passed) {
        this.woSolved = true;
        this.woElapsedSec = (performance.now() - this.woStartMs) / 1000;
        const { stars } = this.computeWoStars(wo);
        if (stars > (this.woStars[wo.id] ?? 0)) {
          this.woStars[wo.id] = stars;
          try { localStorage.setItem(POWER_STARS_KEY, JSON.stringify(this.woStars)); } catch { /* ignore */ }
        }
        this.audio.playSuccessChime();
        garageCareer.recordWorkOrderWin({
          id: wo.id,
          bay: 'power',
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
    this.woHudEl.querySelector('#pw-wo-next')?.addEventListener('click', () => {
      if (nextWo) this.startWorkOrder(nextWo);
    });
    this.woHudEl.querySelector('#pw-wo-retry')?.addEventListener('click', () => this.startWorkOrder(wo));
  }

  private computeWoStars(wo: PowerWorkOrder): { stars: number; rank: string } {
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
      const raw = localStorage.getItem(POWER_STARS_KEY);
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
    this.rootEl.querySelectorAll<HTMLButtonElement>('[data-pw-ign]').forEach((b) => {
      b.classList.toggle('active', b.dataset.pwIgn === this.physics.ignition);
    });
    this.rootEl.querySelectorAll<HTMLButtonElement>('[data-pw-rpm]').forEach((b) => {
      b.classList.toggle('active', Number(b.dataset.pwRpm) === this.physics.targetRunRpm);
    });
    this.rootEl.querySelectorAll<HTMLButtonElement>('[data-pw-load]').forEach((b) => {
      const k = b.dataset.pwLoad as keyof typeof this.physics.loads;
      b.classList.toggle('active', this.physics.loads[k]);
    });
  }

  private onTick(dt: number): PowerTelemetry {
    if (this.autoCrankRemain > 0) {
      this.autoCrankRemain -= dt;
      if (this.autoCrankRemain <= 0 || this.physics.engineRunning) {
        this.autoCrankRemain = 0;
        if (this.physics.ignition === 'start') {
          this.physics.setIgnition('ig');
          this.syncDockControls();
        }
      }
    }

    const t = this.physics.step(dt);

    // Audible solenoid clack & rhythmic cranking sound!
    if (t.relayStarterOn !== this.prevRelayStarter) {
      this.prevRelayStarter = t.relayStarterOn;
      if (t.relayStarterOn) autoSound.playSolenoidClack();
      else this.audio.playRelayClack(false);
    }
    if (t.relayMainOn !== this.prevRelayMain) {
      this.prevRelayMain = t.relayMainOn;
      this.audio.playRelayClack(t.relayMainOn);
    }
    if (t.cranking) {
      autoSound.tickCranking(t.batteryTerminalV);
    }

    this.scope.pushAndDraw(t);

    this.uiAccum += dt;
    if (this.uiAccum >= 0.1) {
      this.uiAccum = 0;
      this.refreshDmm(t);
      this.refreshLiveStrip(t);
      if (this.activeWo && !this.woSolved) {
        this.woElapsedSec = (performance.now() - this.woStartMs) / 1000;
        const mEl = this.woHudEl.querySelector('#pw-wo-meta');
        if (mEl) mEl.textContent = `⏱ ${this.fmtTime(this.woElapsedSec)} · 换件 ${this.woRepairCount}/${this.activeWo.parRepairs}`;
      }
    }
    return t;
  }

  private refreshDmm(t: PowerTelemetry): void {
    const rName = POWER_TEST_POINTS.find((x) => x.id === this.redTp)?.label.split(' ')[0] ?? '--';
    const bName = POWER_TEST_POINTS.find((x) => x.id === this.blackTp)?.label.split(' ')[0] ?? '--';
    const badge = this.rootEl.querySelector('#pw-dmm-badge');
    if (badge) badge.textContent = this.dmmMode === 'dcv' ? 'DC VOLTAGE' : 'AC RIPPLE RMS';

    if (!this.redTp || !this.blackTp) {
      this.dmmValEl.textContent = '--.-- V';
      this.dmmSubEl.textContent = '请挂载红、黑表笔（点 3D 黄色测点直扎红表笔）';
      return;
    }
    if (this.dmmMode === 'dcv') {
      const diff = (t.nodeDcV[this.redTp] ?? 0) - (t.nodeDcV[this.blackTp] ?? 0);
      this.dmmValEl.textContent = `${diff >= 0 ? '' : '-'}${Math.abs(diff).toFixed(2)} V`;
      this.dmmSubEl.textContent = `DC 压差 · 红(${rName}) - 黑(${bName})`;
    } else {
      const ac = Math.abs((t.nodeAcV[this.redTp] ?? 0) - (this.blackTp === 'tp_bat_neg' || this.blackTp === 'tp_gnd' ? 0 : (t.nodeAcV[this.blackTp] ?? 0)));
      this.dmmValEl.textContent = `${ac.toFixed(2)} V AC`;
      this.dmmSubEl.textContent = `交流纹波 RMS · 红(${rName})（健康应 < 0.20V AC）`;
    }
  }

  private refreshLiveStrip(t: PowerTelemetry): void {
    const batSign = t.batteryCurrentA >= 0 ? '+' : '';
    const vClass = t.overchargeWarning ? 'warn-red' : t.batteryTerminalV >= 13.7 ? 'ok-grn' : 'warn-amb';
    this.liveStripEl.innerHTML = `
      <div class="pw-stat-grid" style="margin-bottom:0">
        <div class="pw-stat"><small>电瓶电压 / 电流</small><strong class="${vClass}">${t.batteryTerminalV.toFixed(1)}V · ${batSign}${t.batteryCurrentA.toFixed(0)}A</strong></div>
        <div class="pw-stat"><small>转速 / 状态</small><strong class="${t.chargeWarningLamp ? 'warn-red' : 'ok-grn'}">${Math.round(t.engineRpm)} · ${t.chargeWarningLamp ? '报警' : '正常'}</strong></div>
      </div>
    `;
  }

  private bindEvents(): void {
    // Left Drawer Tabs & Collapse
    this.rootEl.querySelectorAll<HTMLButtonElement>('[data-pw-tab]').forEach((tab) => {
      tab.addEventListener('click', () => {
        const target = tab.dataset.pwTab!;
        this.rootEl.querySelectorAll('[data-pw-tab]').forEach((b) => b.classList.toggle('active', b === tab));
        this.rootEl.querySelectorAll<HTMLElement>('[data-pw-pane]').forEach((p) => {
          p.classList.toggle('active', p.dataset.pwPane === target);
        });
      });
    });
    this.rootEl.querySelector('#pw-collapse-left')!.addEventListener('click', () => {
      this.rootEl.querySelector('#pw-panel-left')!.classList.toggle('collapsed');
    });

    // Top-Right Floating Tools
    this.rootEl.querySelectorAll<HTMLButtonElement>('[data-pw-tool]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const tid = btn.dataset.pwTool as PowerToolId;
        this.setOpenTool(this.openTool === tid ? null : tid);
      });
    });
    this.rootEl.querySelectorAll<HTMLButtonElement>('[data-pw-close]').forEach((btn) => {
      btn.addEventListener('click', () => this.setOpenTool(null));
    });

    // DMM Controls
    this.rootEl.querySelectorAll<HTMLButtonElement>('[data-pw-dmm]').forEach((b) => {
      b.addEventListener('click', () => {
        this.dmmMode = b.dataset.pwDmm as 'dcv' | 'acv';
        this.rootEl.querySelectorAll('[data-pw-dmm]').forEach((x) => x.classList.toggle('active', x === b));
        this.refreshDmm(this.physics.telemetry);
      });
    });
    this.rootEl.querySelector('#pw-probe-red')!.addEventListener('click', () => {
      this.engine.setPendingProbeSlot('red');
    });
    this.rootEl.querySelector('#pw-probe-blk')!.addEventListener('click', () => {
      this.engine.setPendingProbeSlot('black');
    });
    this.rootEl.querySelector('#pw-probe-gnd')!.addEventListener('click', () => {
      this.attachProbe('black', 'tp_bat_neg');
    });

    // Ignition Key Switch (OFF / ACC / IG + Hold or Click START!)
    this.rootEl.querySelectorAll<HTMLButtonElement>('[data-pw-ign]').forEach((b) => {
      b.addEventListener('click', () => {
        this.autoCrankRemain = 0;
        this.physics.setIgnition(b.dataset.pwIgn as IgnitionPosition);
        this.audio.playSwitchClick(b.dataset.pwIgn !== 'off');
        this.syncDockControls();
      });
    });

    const startBtn = this.rootEl.querySelector<HTMLButtonElement>('#pw-btn-start')!;
    const beginStart = () => {
      this.physics.engineRunning = false; // Allow re-cranking cleanly to inspect starter engagement!
      this.physics.setIgnition('start');
      this.autoCrankRemain = 1.65; // Smooth automatic crank burst even on single click!
      this.syncDockControls();
    };
    startBtn.addEventListener('pointerdown', beginStart);
    startBtn.addEventListener('click', () => {
      if (this.physics.ignition !== 'start') beginStart();
    });

    // RPM Presets
    this.rootEl.querySelectorAll<HTMLButtonElement>('[data-pw-rpm]').forEach((b) => {
      b.addEventListener('click', () => {
        this.physics.targetRunRpm = Number(b.dataset.pwRpm);
        this.syncDockControls();
      });
    });

    // Vehicle Load Bank Toggles
    this.rootEl.querySelectorAll<HTMLButtonElement>('[data-pw-load]').forEach((b) => {
      b.addEventListener('click', () => {
        const k = b.dataset.pwLoad as keyof typeof this.physics.loads;
        this.physics.loads[k] = !this.physics.loads[k];
        this.audio.playSwitchClick(this.physics.loads[k]);
        this.syncDockControls();
      });
    });

    // Explode Slider & Clipping Plane
    this.rootEl.querySelector<HTMLInputElement>('#pw-explode-slider')!.addEventListener('input', (e) => {
      this.engine.setExplode(Number((e.target as HTMLInputElement).value) / 100);
    });
    this.rootEl.querySelectorAll<HTMLButtonElement>('[data-pw-clip]').forEach((b) => {
      b.addEventListener('click', () => {
        this.clipAxis = b.dataset.pwClip as ClipAxis;
        this.rootEl.querySelectorAll('[data-pw-clip]').forEach((x) => x.classList.toggle('active', x === b));
        this.engine.setClipPlane(this.clipAxis, 0.52);
      });
    });

    // Labels & Camera Presets
    const lblBtn = this.rootEl.querySelector<HTMLButtonElement>('#pw-btn-labels');
    lblBtn?.addEventListener('click', () => {
      this.labelsOn = !this.labelsOn;
      lblBtn.classList.toggle('active', this.labelsOn);
      this.engine.setLabelsVisible(this.labelsOn);
    });
    this.rootEl.querySelectorAll<HTMLButtonElement>('[data-pw-cam]').forEach((b) => {
      b.addEventListener('click', () => {
        this.engine.setCameraPreset(b.dataset.pwCam as 'iso' | 'starter' | 'alternator');
      });
    });
    void this.flowOn;
    void this.testPointsOn;
    void this.clipAxis;
  }
}
