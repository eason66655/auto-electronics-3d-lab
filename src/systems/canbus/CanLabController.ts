import { LabAudioEngine } from '../../circuits/audio/LabAudioEngine';
import { attachPanelResizer } from '../../ui/PanelResizer';
import { icon } from '../../ui/icons';
import { autoSound } from '../../game/AutoSoundEngine';
import { garageCareer } from '../../game/GarageCareer';
import { repairJuice } from '../../game/RepairJuiceFX';
import { BenchThermalHighlighter } from '../../game/thermalHelper';
import { CAN_PARTS_CATALOG, CAN_PART_ORDER, CAN_TEST_POINTS } from './canCatalog';
import { CanBusPhysicsEngine } from './CanBusPhysicsEngine';
import { CanLabEngine } from './CanLabEngine';
import { CanOscilloscope } from './CanOscilloscope';
import type {
  CanFaultId,
  CanNodeId,
  CanTelemetry,
  CanVerifyResult,
  CanWorkOrder,
} from './canTypes';
import { CAN_WORK_ORDERS } from './canWorkOrders';

const CAN_STARS_KEY = 'autolab_3d_can_stars_v1';

type CanToolId = 'dmm' | 'scope' | 'frames' | 'inspector' | 'faults';

const CAN_REPAIR_ACTIONS: Record<Exclude<CanFaultId, 'none'>, { label: string; partId: CanNodeId }> = {
  term_r2_open: { label: '🔧 补装/焊牢末端 120Ω 终端电阻 R2', partId: 'term_r' },
  can_h_short_gnd: { label: '🔧 修复 CAN-H 对地短路破皮线束', partId: 'obd_dlc' },
  can_hl_short: { label: '🔧 分离并绝缘修复 CAN-H / CAN-L 互短线束', partId: 'obd_dlc' },
  abs_branch_open: { label: '🔧 接通并修复 ABS 节点 CAN 支线插头', partId: 'ecu_abs' },
  can_l_short_bat: { label: '🔧 解除 CAN-L 对 +12V 电源短路', partId: 'obd_dlc' },
};

/**
 * Interactive Controller for Module 05: Automotive High-Speed CAN Bus Diagnostics 3D Lab.
 * Combines differential CAN-H/CAN-L oscilloscope, OBD-II Pin 6–14 DC V & Ω Terminator DMM,
 * Live Frame Sniffer & U-series DTC reader, Interactive Arbitration Demo, and 5 Hidden-Fault Work Orders!
 */
export class CanLabController {
  private readonly rootEl: HTMLElement;
  private readonly engine: CanLabEngine;
  private readonly physics = new CanBusPhysicsEngine();
  private readonly scope: CanOscilloscope;
  private readonly audio = new LabAudioEngine();
  private readonly thermal = new BenchThermalHighlighter<CanNodeId>();

  private openTool: CanToolId | null = null;
  private dmmMode: 'dcv' | 'ohm' = 'dcv';
  private redTp: string | null = 'tp_obd_6';
  private blackTp: string | null = 'tp_obd_4';
  private labelsOn = false;
  private flowOn = true;
  private uiAccum = 0;

  // Work-Order State (Hints ALWAYS hidden by default!)
  private activeWo: CanWorkOrder | null = null;
  private woSolved = false;
  private woHintsRevealed = 0;
  private woHintsOpen = false;
  private woHudCollapsed = false;
  private woStartMs = 0;
  private woElapsedSec = 0;
  private woRepairCount = 0;
  private woVerifyResult: CanVerifyResult | null = null;
  private woStars: Record<string, number> = {};

  private readonly partListEl: HTMLElement;
  private readonly woListEl: HTMLElement;
  private readonly woHudEl: HTMLElement;
  private readonly hoverEl: HTMLElement;
  private readonly inspectorEl: HTMLElement;
  private readonly dmmValEl: HTMLElement;
  private readonly dmmSubEl: HTMLElement;
  private readonly liveStripEl: HTMLElement;
  private readonly frameLogEl: HTMLElement;

  constructor(rootEl: HTMLElement) {
    this.rootEl = rootEl;
    this.woStars = this.loadStars();
    this.rootEl.innerHTML = this.buildMarkup();

    const vp = rootEl.querySelector<HTMLElement>('#cn-viewport')!;
    const lbl = rootEl.querySelector<HTMLElement>('#cn-label-layer')!;
    this.partListEl = rootEl.querySelector('#cn-part-list')!;
    this.woListEl = rootEl.querySelector('#cn-wo-list')!;
    this.woHudEl = rootEl.querySelector('#cn-wo-hud')!;
    this.hoverEl = rootEl.querySelector('#cn-hover-hint')!;
    this.inspectorEl = rootEl.querySelector('#cn-inspector-body')!;
    this.dmmValEl = rootEl.querySelector('#cn-dmm-val')!;
    this.dmmSubEl = rootEl.querySelector('#cn-dmm-sub')!;
    this.liveStripEl = rootEl.querySelector('#cn-live-strip')!;
    this.frameLogEl = rootEl.querySelector('#cn-frame-log')!;

    this.scope = new CanOscilloscope(rootEl.querySelector<HTMLCanvasElement>('#cn-scope-canvas')!);

    this.engine = new CanLabEngine(vp, lbl, {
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
    const cnLeft = this.rootEl.querySelector<HTMLElement>('#cn-panel-left');
    if (cnLeft) attachPanelResizer(cnLeft, 'left');
    const syncCnResp = () => {
      cnLeft?.classList.toggle('collapsed', window.matchMedia('(max-width: 1080px)').matches);
    };
    syncCnResp();
    window.matchMedia('(max-width: 1080px)').addEventListener('change', syncCnResp);
  }

  public launchWorkOrderById(woId: string): void {
    const wo = CAN_WORK_ORDERS.find((x) => x.id === woId);
    if (wo) this.startWorkOrder(wo);
  }

  public runObdScan(): void {
    autoSound.playObdScan();
    const dtcs = this.physics.telemetry.dtcs;
    if (dtcs.length === 0) {
      repairJuice.toast('🔍 OBD-II 扫描完成：0 故障码', '高速 CAN 500kbps 网络物理层与 4 节点全部在线', 'emerald');
    } else {
      repairJuice.toast(`🔍 检出 ${dtcs.length} 个 CAN 网络故障码`, dtcs.map((d) => `${d.code} ${d.desc}`).join(' ｜ '), 'rose');
    }
  }

  public syncThermal(): void {
    const faultyParts = new Set<CanNodeId>();
    for (const f of this.physics.activeFaults) {
      if (f !== 'none') faultyParts.add(CAN_REPAIR_ACTIONS[f].partId);
    }
    this.thermal.sync(this.engine.bench.parts, faultyParts);
  }

  public setActive(active: boolean): void {
    this.rootEl.classList.toggle('hidden', !active);
    this.engine.setActive(active);
    if (!active) {
      this.engine.setPendingProbeSlot(null);
      this.rootEl.querySelector('#cn-hover-hint')?.classList.add('hidden');
    }
  }

  private buildMarkup(): string {
    return `
      <div class="pw-viewport-wrap" id="cn-viewport">
        <div class="label-layer" id="cn-label-layer"></div>
        <div class="hover-tooltip hidden" id="cn-hover-hint"></div>
        <div class="challenge-hud hidden" id="cn-wo-hud"></div>
      </div>

      <!-- LEFT COMPACT DRAWER: 6 Network Nodes & 5 CAN Diagnostic Work Orders -->
      <aside class="panel cl-drawer-left pw-drawer-left" id="cn-panel-left">
        <div class="cl-tab-bar" id="cn-left-tabs">
          <button class="cl-tab active" data-cn-tab="parts">网络节点</button>
          <button class="cl-tab" data-cn-tab="workorders">5道排故</button>
          <button class="panel-collapse-btn" id="cn-collapse-left" title="收起/展开侧栏">
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M15 18l-6-6 6-6"/></svg>
          </button>
        </div>

        <div class="cl-tab-pane active" data-cn-pane="parts">
          <div class="pw-live-strip" id="cn-live-strip"></div>
          <div class="cl-scroll-list" id="cn-part-list"></div>
        </div>

        <div class="cl-tab-pane" data-cn-pane="workorders">
          <div class="cl-hint-strip" id="cn-wo-summary">5道实车 CAN 物理层与通信排故工单 · 提示默认隐藏</div>
          <div class="cl-scroll-list" id="cn-wo-list"></div>
        </div>
      </aside>

      <!-- TOP-RIGHT FLOATING INSTRUMENT BAR -->
      <div class="cl-inst-launcher" id="cn-tool-bar">
        <button class="inst-pill" data-cn-tool="dmm"><i class="inst-led emerald"></i>OBD万用表</button>
        <button class="inst-pill active" data-cn-tool="scope"><i class="inst-led cyan"></i>差分示波器</button>
        <button class="inst-pill" data-cn-tool="frames"><i class="inst-led amber"></i>报文/DTC</button>
        <button class="inst-pill" data-cn-tool="inspector"><i class="inst-led violet"></i>节点检修</button>
        <button class="inst-pill" data-cn-tool="faults"><i class="inst-led rose"></i>故障演示</button>
      </div>

      <!-- FLOATING TOOL SHEETS -->
      <div class="cl-floating-tool" id="cn-floating-tool">
        <!-- OBD-II Digital Multimeter (DC V / 60-Ohm Termination) -->
        <section class="inst-card tool-sheet" data-cn-sheet="dmm">
          <div class="inst-head">
            <span class="inst-title"><i class="inst-led emerald"></i>OBD-II 诊断万用表 <small>DC V / 60Ω 终端</small></span>
            <button class="tool-close-btn" data-cn-close="dmm">✕</button>
          </div>
          <div class="dmm-lcd">
            <div class="dmm-top-bar"><span>OBD-II AUTO</span><span id="cn-dmm-badge">DC VOLTAGE</span></div>
            <div class="dmm-value" id="cn-dmm-val">2.66 V</div>
            <div class="dmm-sub" id="cn-dmm-sub">红: OBD-6 CAN-H · 黑: OBD-4 GND</div>
          </div>
          <div class="mini-seg cl-full-seg" id="cn-dmm-modes">
            <button class="seg-btn active" data-cn-dmm="dcv">DC V 电平偏置</button>
            <button class="seg-btn" data-cn-dmm="ohm">Ω 终端电阻 (6-14)</button>
          </div>
          <div class="inst-btn-row">
            <button class="action-btn probe-red" id="cn-probe-red"><i class="jack-dot red"></i>红表笔</button>
            <button class="action-btn probe-blk" id="cn-probe-blk"><i class="jack-dot blk"></i>黑表笔</button>
            <button class="action-btn" id="cn-probe-obd6" title="一键测 OBD-6 CAN-H 对地">测 Pin6</button>
            <button class="action-btn" id="cn-probe-obd14" title="一键测 OBD-14 CAN-L 对地">测 Pin14</button>
          </div>
        </section>

        <!-- High-Speed Differential CAN Oscilloscope -->
        <section class="inst-card tool-sheet active" data-cn-sheet="scope">
          <div class="inst-head">
            <span class="inst-title"><i class="inst-led cyan"></i>CAN 差分双通道示波器 <small>ISO 11898-2</small></span>
            <button class="tool-close-btn" data-cn-close="scope">✕</button>
          </div>
          <div class="scope-bezel">
            <canvas id="cn-scope-canvas" width="340" height="164"></canvas>
          </div>
          <div class="pw-scope-legend">
            <span style="color:#facc15">CAN-H (2.5↔3.5V)</span>
            <span style="color:#34d399">CAN-L (2.5↔1.5V)</span>
            <span style="color:#38bdf8">V_diff 压差 (0↔2.0V)</span>
            <span style="color:#94a3b8">虚线 = 2.5V 隐性基准</span>
          </div>
        </section>

        <!-- Live CAN Bus Frame Sniffer & OBD-II U-Series DTC Reader -->
        <section class="inst-card tool-sheet tool-scroll" data-cn-sheet="frames">
          <div class="inst-head">
            <span class="inst-title"><i class="inst-led amber"></i>实时 CAN 报文抓包与 DTC 故障码</span>
            <button class="tool-close-btn" data-cn-close="frames">✕</button>
          </div>
          <div id="cn-frame-log"></div>
        </section>

        <!-- Node Inspector & Repair Panel -->
        <section class="inst-card tool-sheet tool-scroll" data-cn-sheet="inspector">
          <div class="inst-head">
            <span class="inst-title"><i class="inst-led violet"></i>节点架构原理与物理层检修</span>
            <button class="tool-close-btn" data-cn-close="inspector">✕</button>
          </div>
          <div id="cn-inspector-body"></div>
        </section>

        <!-- Free-Study Fault Injection -->
        <section class="inst-card tool-sheet tool-scroll" data-cn-sheet="faults">
          <div class="inst-head">
            <span class="inst-title"><i class="inst-led rose"></i>CAN 典型物理层故障注入</span>
            <button class="tool-close-btn" data-cn-close="faults">✕</button>
          </div>
          <div id="cn-fault-injector"></div>
        </section>
      </div>

      <!-- BOTTOM INDUSTRIAL CAN NETWORK CONTROL DOCK (Streamlined Clean Studio Bar) -->
      <section class="control-dock cl-dock pw-dock">
        <div class="dock-row">
          <button class="play-btn pw-start-btn" id="cn-btn-arb" title="让 ECM (0x100) 与 BCM (0x340) 同时发帧，慢动作演示非破坏性逐位仲裁">${icon('zap', 12)} 触发碰撞仲裁</button>
          <button class="seg-btn active" id="cn-btn-r2" title="插拔末端 120Ω 终端电阻 R2，对比 60Ω 干净方波 vs 120Ω 振铃">R2 已插 (60Ω)</button>
        </div>

        <div class="dock-divider"></div>

        <div class="dock-row">
          <span class="pw-mini-lbl">爆炸</span>
          <input type="range" id="cn-explode-slider" min="0" max="100" value="0" style="width:52px" />
          <button class="seg-btn" id="cn-btn-labels">标注</button>
          <button class="seg-btn" data-cn-cam="iso">全网</button>
          <button class="seg-btn" data-cn-cam="obd">OBD座</button>
          <button class="seg-btn" data-cn-cam="term">120Ω</button>
        </div>
      </section>
    `;
  }

  private setOpenTool(tool: CanToolId | null): void {
    this.openTool = tool;
    this.rootEl.querySelectorAll<HTMLButtonElement>('[data-cn-tool]').forEach((b) => {
      b.classList.toggle('active', b.dataset.cnTool === tool);
    });
    const host = this.rootEl.querySelector<HTMLElement>('#cn-floating-tool')!;
    host.classList.toggle('hidden', tool === null);
    this.rootEl.querySelectorAll<HTMLElement>('[data-cn-sheet]').forEach((s) => {
      s.classList.toggle('active', s.dataset.cnSheet === tool);
    });
    const showTps = tool === 'dmm' || this.activeWo !== null;
    this.engine.setTestPointsVisible(showTps);
  }

  private renderPartList(): void {
    this.partListEl.innerHTML = '';
    for (const id of CAN_PART_ORDER) {
      const spec = CAN_PARTS_CATALOG[id];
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

  private handleSelectPart(partId: CanNodeId | null): void {
    this.renderPartList();
    this.renderInspector(partId);
    if (partId) {
      if (window.matchMedia('(max-width: 860px)').matches) {
        this.rootEl.querySelector('#cn-panel-left')?.classList.add('collapsed');
      }
      this.setOpenTool('inspector');
    }
  }

  private renderInspector(partId: CanNodeId | null): void {
    if (!partId) {
      this.inspectorEl.innerHTML = `
        <div class="pw-insp-empty">
          <p>点击 3D 场景中的任意 CAN 节点（ECM / ABS / EPS / BCM / OBD-II 16针座 / 120Ω 终端电阻）查看总线架构原理与检修按钮。</p>
          <p style="margin-top:6px;color:#7dd3fc">💡 提示：直接点击 3D 黄色测点（H-6 / L-14 / ABS）即可快速测偏置电压，或切「Ω 终端电阻」一键读 60Ω！</p>
        </div>
      `;
      return;
    }
    const spec = CAN_PARTS_CATALOG[partId];
    const repairs = spec.repairableFaults
      .filter((f): f is Exclude<CanFaultId, 'none'> => f !== 'none')
      .map((fid) => `<button class="action-btn primary pw-repair-btn" data-cn-repair="${fid}">${CAN_REPAIR_ACTIONS[fid].label}</button>`)
      .join('');

    this.inspectorEl.innerHTML = `
      <div class="pw-insp-head">
        <strong>${spec.code} · ${spec.name}</strong>
        <small>${spec.enName}</small>
      </div>
      <div class="inst-btn-row" style="margin:7px 0">
        <button class="action-btn" id="cn-insp-iso">单独查看</button>
        <button class="action-btn" id="cn-insp-focus">聚焦特写</button>
      </div>
      ${repairs ? `<div class="pw-repair-box"><div class="pw-repair-title">Electude 排故检修操作（精准修复）</div>${repairs}</div>` : ''}
      <div class="pw-insp-block"><b>功用：</b>${spec.purpose}</div>
      <div class="pw-insp-block"><b>协议与电气原理：</b>${spec.principle}</div>
      <ul class="pw-insp-list">${spec.structureHighlights.map((s) => `<li>${s}</li>`).join('')}</ul>
    `;

    this.inspectorEl.querySelector('#cn-insp-iso')?.addEventListener('click', () => {
      const btn = this.inspectorEl.querySelector('#cn-insp-iso')!;
      const isIso = btn.classList.toggle('primary');
      this.engine.isolatePart(isIso ? partId : null);
      btn.textContent = isIso ? '返回全网' : '单独查看';
    });
    this.inspectorEl.querySelector('#cn-insp-focus')?.addEventListener('click', () => this.engine.focusPart(partId));
    this.inspectorEl.querySelectorAll<HTMLButtonElement>('[data-cn-repair]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const fid = btn.dataset.cnRepair as Exclude<CanFaultId, 'none'>;
        btn.disabled = true;
        const cleanName = CAN_REPAIR_ACTIONS[fid].label.replace('🔧 ', '');
        repairJuice.runWrenchSwap(cleanName, garageCareer.hasUpgrade('impact_wrench'), () => {
          const wasFaulty = this.physics.activeFaults.has(fid);
          this.physics.activeFaults.delete(fid);
          if (fid === 'term_r2_open') this.physics.manualR2Installed = true;
          this.syncThermal();
          if (this.activeWo && !this.woSolved) {
            this.woRepairCount++;
            if (!wasFaulty) garageCareer.penalizeWrongPart(cleanName);
            else repairJuice.floatText('✓ 总线故障已精准排除！', 'good');
          }
          this.syncDockControls();
          this.renderFaultInjector();
          btn.textContent = wasFaulty ? '✓ 修复完成（总线故障消除）' : '✓ 已执行检修维护';
        });
      });
    });
  }

  private renderFaultInjector(): void {
    const host = this.rootEl.querySelector('#cn-fault-injector');
    if (!host) return;
    if (this.activeWo) {
      host.innerHTML = `<div class="pw-insp-empty">当前正在执行排故工单 <b>${this.activeWo.code}</b>，已禁用手动故障注入开关。请使用万用表与示波器自主定位！</div>`;
      return;
    }
    const items = Object.entries(CAN_REPAIR_ACTIONS) as [Exclude<CanFaultId, 'none'>, { label: string; partId: CanNodeId }][];
    host.innerHTML = `
      <div class="pw-insp-empty" style="margin-bottom:8px">自由学习模式：注入真实 CAN 物理层故障，实时观察差分波形、60Ω 阻值与 U 系列故障码变化。</div>
      <div class="pw-fault-list">
        ${items
          .map(([fid, info]) => {
            const on = this.physics.activeFaults.has(fid);
            return `<button class="seg-btn ${on ? 'danger active' : ''}" data-cn-inject="${fid}">${on ? '🔴 故障中：' : '⚪ 注入：'}${info.label.replace(/^🔧\s*(补装\/焊牢|修复|分离并绝缘修复|接通并修复|解除)/, '')}</button>`;
          })
          .join('')}
      </div>
    `;
    host.querySelectorAll<HTMLButtonElement>('[data-cn-inject]').forEach((b) => {
      b.addEventListener('click', () => {
        const fid = b.dataset.cnInject as CanFaultId;
        if (this.physics.activeFaults.has(fid)) this.physics.activeFaults.delete(fid);
        else this.physics.activeFaults.add(fid);
        this.audio.playSwitchClick(this.physics.activeFaults.has(fid));
        this.syncDockControls();
        this.renderFaultInjector();
      });
    });
  }

  private renderWorkOrderList(): void {
    const earned = Object.values(this.woStars).reduce((a, b) => a + b, 0);
    const sumEl = this.rootEl.querySelector('#cn-wo-summary');
    if (sumEl) {
      sumEl.textContent = `5道 CAN 总线排故工单 · 总星级 ★ ${earned}/${CAN_WORK_ORDERS.length * 3} · 提示默认隐藏`;
    }
    this.woListEl.innerHTML = '';
    for (const wo of CAN_WORK_ORDERS) {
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
          <button class="seg-btn active" data-start-cn-wo="${wo.id}">${st > 0 ? '再次挑战' : '接单排故'}</button>
          ${starTxt ? `<span class="ch-card-stars">${starTxt}</span>` : ''}
        </div>
      `;
      card.querySelector(`[data-start-cn-wo="${wo.id}"]`)!.addEventListener('click', () => this.startWorkOrder(wo));
      this.woListEl.appendChild(card);
    }
  }

  private startWorkOrder(wo: CanWorkOrder): void {
    this.activeWo = wo;
    this.woSolved = false;
    this.woHintsRevealed = 0; // ALWAYS hidden by default!
    this.woHintsOpen = false;
    this.woHudCollapsed = false;
    this.woStartMs = performance.now();
    this.woElapsedSec = 0;
    this.woRepairCount = 0;
    this.woVerifyResult = null;

    this.physics.resetState({ bitrateKbps: 500, faults: wo.initialFaults });
    this.scope.clear();
    this.syncThermal();
    this.syncDockControls();
    this.renderWorkOrderList();
    this.renderFaultInjector();
    const isMobile = window.matchMedia('(max-width: 860px)').matches;
    if (isMobile) {
      this.rootEl.querySelector('#cn-panel-left')?.classList.add('collapsed');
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
    const tierNames = ['1级 · 排查方向', '2级 · 测点线索', '3级 · 精确修复'];
    const hintsHtml =
      this.woHintsOpen && this.woHintsRevealed > 0
        ? `<div class="ch-hint-drawer">
            ${wo.hints.slice(0, this.woHintsRevealed).map((h, i) => `<div class="ch-hint-item"><span class="ch-hint-lvl">${tierNames[i]}</span><span>${h}</span></div>`).join('')}
            ${this.woHintsRevealed < 3 && !this.woSolved ? `<button class="ch-next-hint-btn" id="cn-wo-unlock">解锁 ${tierNames[this.woHintsRevealed]}</button>` : ''}
          </div>`
        : '';

    const verifyHtml = this.woVerifyResult
      ? `<div class="ch-verify-list">
          ${this.woVerifyResult.cases.map((c) => `<div class="ch-verify-row ${c.ok ? 'ok' : 'fail'}"><span>${c.ok ? '✓' : '✗'} ${c.label}</span><small>${c.detail}</small></div>`).join('')}
        </div>`
      : '';

    const nextIdx = CAN_WORK_ORDERS.findIndex((x) => x.id === wo.id) + 1;
    const nextWo = nextIdx < CAN_WORK_ORDERS.length ? CAN_WORK_ORDERS[nextIdx] : null;
    const rating = this.computeWoStars(wo);
    const scorecardHtml = this.woSolved
      ? `<div class="ch-scorecard">
          <div class="ch-stars-row">
            <span class="ch-stars">${'★'.repeat(rating.stars)}${'☆'.repeat(3 - rating.stars)}</span>
            <span class="ch-rank">${rating.rank}</span>
            <span class="ch-score-meta">耗时 ${this.fmtTime(this.woElapsedSec)} · 修复 ${this.woRepairCount}/${wo.parRepairs} · 提示 ${this.woHintsRevealed}/3</span>
          </div>
          <div class="ch-score-actions">
            ${nextWo ? `<button class="play-btn active" id="cn-wo-next">下一工单 (${nextWo.code}) →</button>` : ''}
            <button class="seg-btn" id="cn-wo-retry">重做刷满星</button>
          </div>
        </div>`
      : '';

    this.woHudEl.innerHTML = `
      <div class="ch-hud-top">
        <span class="ch-tag">${this.woSolved ? '🎉 验收通过' : `${wo.code} · ${wo.difficulty}`}</span>
        <strong>${wo.title}</strong>
        <span class="ch-meta" id="cn-wo-meta">⏱ ${this.fmtTime(this.woElapsedSec)} · 修复 ${this.woRepairCount}/${wo.parRepairs}</span>
        <button class="ch-close" id="cn-wo-fold">${this.woHudCollapsed ? '展开' : '收起'}</button>
        <button class="ch-close" id="cn-wo-reset">重置</button>
        <button class="ch-close" id="cn-wo-exit">退出</button>
      </div>
      ${
        this.woHudCollapsed && !this.woSolved
          ? `<div class="ch-status-bar">
              <span class="ch-progress">测电压/60Ω 电阻排查后点击对应节点修复</span>
              <div class="ch-hud-actions">
                <button class="seg-btn ch-hint-toggle ${this.woHintsOpen ? 'active' : ''}" id="cn-wo-hint">${hintBtnTxt}</button>
                <button class="play-btn active ch-verify-btn" id="cn-wo-verify">▶ 验收</button>
              </div>
            </div>${hintsHtml}`
          : `<div class="ch-symptom"><b>报修现象：</b>${wo.symptom}</div>
            <div class="ch-brief">${wo.brief}</div>
            <div class="ch-status-bar">
              <span class="ch-progress">${this.woVerifyResult?.summary ?? '请用万用表/差分示波器定位故障后点击对应 3D 节点修复'}</span>
              <div class="ch-hud-actions">
                ${!this.woSolved ? `<button class="seg-btn ch-hint-toggle ${this.woHintsOpen ? 'active' : ''}" id="cn-wo-hint">${hintBtnTxt}</button>` : ''}
                ${!this.woSolved ? `<button class="play-btn active ch-verify-btn" id="cn-wo-verify">▶ 提交总线验收</button>` : ''}
              </div>
            </div>
            ${hintsHtml}
            ${verifyHtml}
            ${scorecardHtml}`
      }
    `;

    this.woHudEl.querySelector('#cn-wo-exit')!.addEventListener('click', () => {
      this.activeWo = null;
      this.woSolved = false;
      this.woHudEl.classList.add('hidden');
      this.physics.resetState({ bitrateKbps: 500 });
      this.engine.selectPart(null);
      this.engine.resetCamera();
      this.setOpenTool(null);
      this.syncDockControls();
      this.renderWorkOrderList();
      this.renderFaultInjector();
    });
    this.woHudEl.querySelector('#cn-wo-reset')!.addEventListener('click', () => this.startWorkOrder(wo));
    this.woHudEl.querySelector('#cn-wo-fold')!.addEventListener('click', () => {
      this.woHudCollapsed = !this.woHudCollapsed;
      this.renderWorkOrderHud();
    });
    this.woHudEl.querySelector('#cn-wo-hint')?.addEventListener('click', () => {
      if (this.woHintsRevealed === 0) {
        this.woHintsRevealed = 1;
        this.woHintsOpen = true;
      } else {
        this.woHintsOpen = !this.woHintsOpen;
      }
      this.renderWorkOrderHud();
    });
    this.woHudEl.querySelector('#cn-wo-unlock')?.addEventListener('click', () => {
      this.woHintsRevealed = Math.min(3, this.woHintsRevealed + 1);
      this.woHintsOpen = true;
      this.renderWorkOrderHud();
    });
    this.woHudEl.querySelector('#cn-wo-verify')?.addEventListener('click', () => {
      const res = wo.checkPassed(this.physics.activeFaults, this.physics);
      this.woVerifyResult = res;
      if (res.passed) {
        this.woSolved = true;
        this.woElapsedSec = (performance.now() - this.woStartMs) / 1000;
        const { stars } = this.computeWoStars(wo);
        if (stars > (this.woStars[wo.id] ?? 0)) {
          this.woStars[wo.id] = stars;
          try { localStorage.setItem(CAN_STARS_KEY, JSON.stringify(this.woStars)); } catch { /* ignore */ }
        }
        this.audio.playSuccessChime();
        garageCareer.recordWorkOrderWin({
          id: wo.id,
          bay: 'canbus',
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
    this.woHudEl.querySelector('#cn-wo-next')?.addEventListener('click', () => {
      if (nextWo) this.startWorkOrder(nextWo);
    });
    this.woHudEl.querySelector('#cn-wo-retry')?.addEventListener('click', () => this.startWorkOrder(wo));
  }

  private computeWoStars(wo: CanWorkOrder): { stars: number; rank: string } {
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
      const raw = localStorage.getItem(CAN_STARS_KEY);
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
    this.rootEl.querySelectorAll<HTMLButtonElement>('[data-cn-rate]').forEach((b) => {
      b.classList.toggle('active', Number(b.dataset.cnRate) === this.physics.bitrateKbps);
    });
    const r2Installed = this.physics.manualR2Installed && !this.physics.activeFaults.has('term_r2_open');
    const r2Btn = this.rootEl.querySelector<HTMLButtonElement>('#cn-btn-r2');
    if (r2Btn) {
      r2Btn.classList.toggle('active', r2Installed);
      r2Btn.textContent = r2Installed ? 'R2 已插 (60Ω)' : 'R2 拔除 (120Ω)';
    }
  }

  private onTick(dt: number): CanTelemetry {
    const t = this.physics.step(dt);

    if (this.openTool === 'scope') {
      this.scope.pushAndDraw(t);
    }

    this.uiAccum += dt;
    if (this.uiAccum >= 0.1) {
      this.uiAccum = 0;
      this.refreshDmm(t);
      this.refreshLiveStrip(t);
      if (this.openTool === 'frames') this.refreshFrameLog(t);
      if (this.activeWo && !this.woSolved) {
        this.woElapsedSec = (performance.now() - this.woStartMs) / 1000;
        const metaEl = this.woHudEl.querySelector('#cn-wo-meta');
        if (metaEl) metaEl.textContent = `⏱ ${this.fmtTime(this.woElapsedSec)} · 修复 ${this.woRepairCount}/${this.activeWo.parRepairs}`;
      }
    }
    return t;
  }

  private refreshDmm(t: CanTelemetry): void {
    const badge = this.rootEl.querySelector('#cn-dmm-badge');
    if (this.dmmMode === 'ohm') {
      if (badge) badge.textContent = 'OBD PIN 6–14 OHM';
      if (t.busResistanceOhm > 9999) {
        this.dmmValEl.textContent = 'O.L. Ω';
      } else {
        this.dmmValEl.textContent = `${t.busResistanceOhm.toFixed(1)} Ω`;
      }
      this.dmmSubEl.textContent = '标准双终端 = 60.0 Ω · 缺一终端 = 120.0 Ω · 互短 ≈ 0.2 Ω';
      return;
    }

    if (badge) badge.textContent = 'DC VOLTAGE';
    const rDef = CAN_TEST_POINTS.find((x) => x.id === this.redTp);
    const bDef = CAN_TEST_POINTS.find((x) => x.id === this.blackTp);
    if (!rDef || !bDef) {
      this.dmmValEl.textContent = '---';
      this.dmmSubEl.textContent = '请点击 3D 黄色测点连接红/黑表笔';
      return;
    }
    const diff = (t.nodeDcV[rDef.id] ?? 0) - (t.nodeDcV[bDef.id] ?? 0);
    this.dmmValEl.textContent = `${diff >= 0 ? '' : '-'}${Math.abs(diff).toFixed(2)} V`;
    this.dmmSubEl.textContent = `红: ${rDef.label} · 黑: ${bDef.label}`;
  }

  private refreshLiveStrip(t: CanTelemetry): void {
    const rStr = t.busResistanceOhm > 9999 ? 'OL' : `${t.busResistanceOhm.toFixed(0)}Ω`;
    const rOk = Math.abs(t.busResistanceOhm - 60) < 2;
    const onlineCnt = Object.values(t.nodeOnline).filter(Boolean).length;
    this.liveStripEl.innerHTML = `
      <div class="pw-stat"><span>H / L · 终端阻值</span><strong style="color:${rOk && !t.busOff ? '#34d399' : '#fb7185'}">${t.canHAvgV.toFixed(1)}/${t.canLAvgV.toFixed(1)}V · ${rStr}</strong></div>
      <div class="pw-stat"><span>在线节点 / 故障</span><strong style="color:${t.dtcs.length > 0 ? '#fb7185' : '#38bdf8'}">${onlineCnt}/4 · ${t.dtcs.length} DTC</strong></div>
    `;
  }

  private refreshFrameLog(t: CanTelemetry): void {
    const dtcHtml =
      t.dtcs.length > 0
        ? `<div class="cn-dtc-box">${t.dtcs.map((d) => `<div class="cn-dtc-row"><b>${d.code}</b><span>${d.desc}</span></div>`).join('')}</div>`
        : `<div class="cn-dtc-ok">✓ 0 个 U 系列网络故障码 · 总线物理层健康</div>`;

    const framesHtml = t.recentFrames
      .map(
        (f) => `<div class="cn-frame-row">
          <span class="cn-fid" style="color:${f.color}">${f.idHex}</span>
          <span class="cn-fsrc">${f.sender}</span>
          <span class="cn-fdata">${f.dataHex}</span>
          <span class="cn-fstat ${f.status.toLowerCase()}">${f.status}</span>
        </div>`
      )
      .join('');

    this.frameLogEl.innerHTML = `
      ${dtcHtml}
      <div class="cn-frame-list">${framesHtml}</div>
    `;
  }

  private bindEvents(): void {
    this.rootEl.querySelectorAll<HTMLButtonElement>('[data-cn-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const tab = btn.dataset.cnTab!;
        this.rootEl.querySelectorAll('[data-cn-tab]').forEach((x) => x.classList.toggle('active', x === btn));
        this.rootEl.querySelectorAll<HTMLElement>('[data-cn-pane]').forEach((p) => {
          p.classList.toggle('active', p.dataset.cnPane === tab);
        });
      });
    });
    this.rootEl.querySelector('#cn-collapse-left')?.addEventListener('click', () => {
      this.rootEl.querySelector('#cn-panel-left')!.classList.toggle('collapsed');
    });

    this.rootEl.querySelectorAll<HTMLButtonElement>('[data-cn-tool]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const t = btn.dataset.cnTool as CanToolId;
        this.setOpenTool(this.openTool === t ? null : t);
        if (t === 'frames') this.refreshFrameLog(this.physics.telemetry);
      });
    });
    this.rootEl.querySelectorAll<HTMLButtonElement>('[data-cn-close]').forEach((btn) => {
      btn.addEventListener('click', () => this.setOpenTool(null));
    });

    this.rootEl.querySelectorAll<HTMLButtonElement>('[data-cn-dmm]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.dmmMode = btn.dataset.cnDmm as 'dcv' | 'ohm';
        this.rootEl.querySelectorAll('[data-cn-dmm]').forEach((x) => x.classList.toggle('active', x === btn));
        this.refreshDmm(this.physics.telemetry);
      });
    });
    this.rootEl.querySelector('#cn-probe-red')?.addEventListener('click', () => this.engine.setPendingProbeSlot('red'));
    this.rootEl.querySelector('#cn-probe-blk')?.addEventListener('click', () => this.engine.setPendingProbeSlot('black'));
    this.rootEl.querySelector('#cn-probe-obd6')?.addEventListener('click', () => {
      this.dmmMode = 'dcv';
      this.rootEl.querySelectorAll<HTMLButtonElement>('[data-cn-dmm]').forEach((x) => x.classList.toggle('active', x.dataset.cnDmm === 'dcv'));
      this.blackTp = 'tp_obd_4';
      this.attachProbe('red', 'tp_obd_6');
    });
    this.rootEl.querySelector('#cn-probe-obd14')?.addEventListener('click', () => {
      this.dmmMode = 'dcv';
      this.rootEl.querySelectorAll<HTMLButtonElement>('[data-cn-dmm]').forEach((x) => x.classList.toggle('active', x.dataset.cnDmm === 'dcv'));
      this.blackTp = 'tp_obd_4';
      this.attachProbe('red', 'tp_obd_14');
    });

    // Bottom Dock: Trigger Non-Destructive Bitwise Arbitration Demo!
    this.rootEl.querySelector('#cn-btn-arb')?.addEventListener('click', () => {
      this.physics.triggerArbitration();
      autoSound.playCanPing();
    });

    // Bitrate 250k / 500k
    this.rootEl.querySelectorAll<HTMLButtonElement>('[data-cn-rate]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.physics.bitrateKbps = Number(btn.dataset.cnRate) as 250 | 500;
        this.audio.playSwitchClick(true);
        this.syncDockControls();
      });
    });

    // Manual plug/unplug R2 120Ω terminator (disabled from cheating in active work order)
    this.rootEl.querySelector('#cn-btn-r2')?.addEventListener('click', () => {
      if (this.activeWo) return; // Must repair properly via 3D Terminator Inspector during exam!
      this.physics.manualR2Installed = !this.physics.manualR2Installed;
      this.audio.playSwitchClick(this.physics.manualR2Installed);
      this.syncDockControls();
    });

    const expSlider = this.rootEl.querySelector<HTMLInputElement>('#cn-explode-slider')!;
    expSlider.addEventListener('input', () => this.engine.setExplode(Number(expSlider.value) / 100));

    this.rootEl.querySelector('#cn-btn-flow')?.addEventListener('click', (e) => {
      this.flowOn = !this.flowOn;
      (e.currentTarget as HTMLElement).classList.toggle('active', this.flowOn);
      this.engine.setShowFlow(this.flowOn);
    });
    this.rootEl.querySelector('#cn-btn-labels')?.addEventListener('click', (e) => {
      this.labelsOn = !this.labelsOn;
      (e.currentTarget as HTMLElement).classList.toggle('active', this.labelsOn);
      this.engine.setLabelsVisible(this.labelsOn);
    });
    this.rootEl.querySelectorAll<HTMLButtonElement>('[data-cn-cam]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.engine.setCameraPreset(btn.dataset.cnCam as 'iso' | 'obd' | 'term' | 'top');
      });
    });
    void this.flowOn;
  }
}
