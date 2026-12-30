import { EMS_PART_ORDER, EMS_PARTS_CATALOG } from '../data/emsCatalog';
import { EMS_EXPLODE_STAGES, type LabEngine } from '../engine/LabEngine';
import { autoSound } from '../game/AutoSoundEngine';
import { garageCareer } from '../game/GarageCareer';
import { repairJuice } from '../game/RepairJuiceFX';
import type { EMSSystem } from '../systems/ems/EMSSystem';
import {
  EMS_WORK_ORDERS,
  type EmsVerifyResult,
  type EmsWorkOrder,
} from '../systems/ems/emsWorkOrders';
import type { CameraPreset, ClipAxis, RpmPreset, SystemId } from '../types/lab';
import { ECUOscilloscope } from './Oscilloscope';
import { icon } from './icons';

export class UIController {
  private readonly engine: LabEngine;
  private readonly ems: EMSSystem;
  private readonly scope: ECUOscilloscope;
  private readonly onSystemChange?: (sysId: SystemId) => void;

  // DOM References
  private readonly treeEl = document.getElementById('component-tree')!;
  private readonly panelLeft = document.getElementById('panel-left')!;
  private readonly btnCollapseLeft = document.getElementById('btn-collapse-left')!;

  private readonly inspectorTitle = document.getElementById('inspector-title')!;
  private readonly inspectorEn = document.getElementById('inspector-en')!;
  private readonly inspectorBadge = document.getElementById('inspector-badge')!;
  private readonly inspectorBody = document.getElementById('inspector-body')!;

  private readonly btnIsolate = document.getElementById('btn-isolate-part') as HTMLButtonElement;
  private readonly btnXray = document.getElementById('btn-xray-part') as HTMLButtonElement;
  private readonly btnFocus = document.getElementById('btn-focus-part') as HTMLButtonElement;

  private readonly localExplodeBox = document.getElementById('local-explode-box')!;
  private readonly localExplodeSlider = document.getElementById('local-explode-slider') as HTMLInputElement;
  private readonly localExplodeVal = document.getElementById('local-explode-val')!;

  private readonly explodeSlider = document.getElementById('explode-slider') as HTMLInputElement;
  private readonly explodeValue = document.getElementById('explode-value')!;

  private readonly clipSlider = document.getElementById('clip-slider') as HTMLInputElement;
  private readonly clipValue = document.getElementById('clip-value')!;
  private readonly btnClipFlip = document.getElementById('btn-clip-flip') as HTMLButtonElement;

  private readonly rpmDisplay = document.getElementById('rpm-display')!;
  private readonly btnSimPlay = document.getElementById('btn-sim-play') as HTMLButtonElement;
  private readonly btnSignalFlow = document.getElementById('btn-signal-flow') as HTMLButtonElement;

  private readonly btnToggleLabels = document.getElementById('btn-toggle-labels') as HTMLButtonElement;
  private readonly btnToggleScope = document.getElementById('btn-toggle-scope') as HTMLButtonElement;
  private readonly btnResetView = document.getElementById('btn-reset-view') as HTMLButtonElement;

  private readonly scopeWidget = document.getElementById('scope-widget')!;
  private readonly scopePhase = document.getElementById('scope-phase')!;
  private readonly hoverTooltip = document.getElementById('hover-tooltip')!;

  private readonly isolateBanner = document.getElementById('isolate-banner')!;
  private readonly isolatePartName = document.getElementById('isolate-part-name')!;
  private readonly btnExitIsolate = document.getElementById('btn-exit-isolate') as HTMLButtonElement;

  private readonly roadmapOverlay = document.getElementById('module-roadmap-overlay')!;
  private readonly btnReturnEms = document.getElementById('btn-return-ems') as HTMLButtonElement;

  // UI State (Clean hero 3D view by default; 1-click toggles in header!)
  private clipAxis: ClipAxis = 'off';
  private clipFlipped = false;
  private labelsOn = false;
  private scopeOn = false;
  private signalFlowOn = true;
  private lastTelemetryUiUpdate = 0;

  // Module 01 Engine Work-Order State (5 real engine misfire / no-start tickets!)
  private activeWo: EmsWorkOrder | null = null;
  private woSolved = false;
  private woHintsRevealed = 0;
  private woHintsOpen = false;
  private woHudCollapsed = false;
  private woStartMs = 0;
  private woElapsedSec = 0;
  private woRepairCount = 0;
  private woVerifyResult: EmsVerifyResult | null = null;
  private readonly emsWoListEl = document.getElementById('ems-wo-list')!;
  private readonly emsWoHudEl = document.getElementById('ems-wo-hud')!;

  constructor(engine: LabEngine, ems: EMSSystem, onSystemChange?: (sysId: SystemId) => void) {
    this.engine = engine;
    this.ems = ems;
    this.onSystemChange = onSystemChange;
    this.scope = new ECUOscilloscope(document.getElementById('scope-canvas') as HTMLCanvasElement);

    this.engine.setLabelsVisible(false);
    this.scope.setVisible(false);
    this.scopeWidget.classList.add('hidden');

    this.renderComponentTree();
    this.renderEmsWorkOrderList();
    this.renderSystemOverview();
    this.bindControls();

    garageCareer.subscribe(() => {
      this.ems.syncThermalGlow();
      this.renderEmsWorkOrderList();
    });

    // Auto-collapse left drawer on tablets & phones so the 3D engine gets >85% viewport!
    const syncEmsResponsive = () => {
      const compact = window.matchMedia('(max-width: 1080px)').matches;
      const pLeft = document.getElementById('panel-left');
      if (compact) {
        pLeft?.classList.add('collapsed');
        this.btnCollapseLeft.textContent = '▶';
      } else {
        pLeft?.classList.remove('collapsed');
        this.btnCollapseLeft.textContent = '◀';
      }
    };
    syncEmsResponsive();
    window.matchMedia('(max-width: 1080px)').addEventListener('change', syncEmsResponsive);

    // Update live telemetry & oscilloscope in animation loop
    this.engine.addFrameHook((_dt, elapsed) => {
      if (this.scopeOn) this.scope.draw(this.ems.telemetry);
      if (elapsed - this.lastTelemetryUiUpdate > 0.1) {
        this.lastTelemetryUiUpdate = elapsed;
        this.updateLiveTelemetryReadouts();
        if (this.activeWo && !this.woSolved) {
          this.woElapsedSec = (performance.now() - this.woStartMs) / 1000;
          const m = this.emsWoHudEl.querySelector('#ems-wo-meta');
          if (m) m.textContent = `⏱ ${this.fmtTime(this.woElapsedSec)} · 换件 ${this.woRepairCount}/${this.activeWo.parRepairs}`;
        }
      }
    });
  }

  public switchToSystem(sysId: SystemId): void {
    this.switchSystemTab(sysId);
  }

  public launchWorkOrderById(woId: string): void {
    const wo = EMS_WORK_ORDERS.find((x) => x.id === woId);
    if (wo) this.startEmsWorkOrder(wo);
  }

  public runObdScan(): void {
    const dtcs = this.ems.getActiveDtcs();
    autoSound.playObdScan();
    if (dtcs.length === 0) {
      repairJuice.toast('🔍 OBD-II 扫描完成：0 故障码', '发动机电控各传感器与执行器状态健康', 'emerald');
    } else {
      const msg = dtcs.map((d) => `${d.code} ${d.desc}`).join(' ｜ ');
      repairJuice.toast(`🔍 OBD-II 检出 ${dtcs.length} 个发动机故障码`, msg, 'rose');
    }
  }

  public handlePartSelected(partId: string | null): void {
    // Sync selection highlights in Left Component Tree
    this.treeEl.querySelectorAll<HTMLElement>('.tree-item').forEach((row) => {
      row.classList.toggle('selected', row.dataset.partId === partId);
    });

    const rightPanel = document.getElementById('panel-right');
    if (!partId) {
      rightPanel?.classList.add('hidden');
      this.renderSystemOverview();
      return;
    }

    const part = this.engine.getPart(partId);
    if (!part) return;
    if (window.matchMedia('(max-width: 860px)').matches) {
      document.getElementById('panel-left')?.classList.add('collapsed');
      this.btnCollapseLeft.textContent = '▶';
    }
    rightPanel?.classList.remove('hidden');
    this.renderPartInspector(partId);
  }

  public handlePartHovered(partId: string | null, clientX: number, clientY: number): void {
    if (!partId) {
      this.hoverTooltip.classList.add('hidden');
      return;
    }
    const meta = EMS_PARTS_CATALOG[partId];
    if (!meta) return;
    this.hoverTooltip.innerHTML = `<span class="tt-code">${meta.code}</span><strong>${meta.name}</strong>`;
    this.hoverTooltip.style.left = `${clientX + 16}px`;
    this.hoverTooltip.style.top = `${clientY - 12}px`;
    this.hoverTooltip.classList.remove('hidden');
  }

  private renderComponentTree(): void {
    const groups: { title: string; categories: string[] }[] = [
      { title: '控制核心', categories: ['ecu'] },
      { title: '核心传感器 (5)', categories: ['sensor'] },
      { title: '关键执行器 (3)', categories: ['actuator'] },
      { title: '电气与机械载体', categories: ['harness', 'mechanical'] },
    ];

    this.treeEl.innerHTML = '';

    for (const grp of groups) {
      const section = document.createElement('div');
      section.className = 'tree-group';

      const heading = document.createElement('div');
      heading.className = 'tree-group-title';
      heading.textContent = grp.title;
      section.appendChild(heading);

      for (const id of EMS_PART_ORDER) {
        const meta = EMS_PARTS_CATALOG[id];
        if (!meta || !grp.categories.includes(meta.category)) continue;

        const row = document.createElement('div');
        row.className = `tree-item cat-${meta.category}`;
        row.dataset.partId = id;
        row.innerHTML = `
          <button class="tree-select-btn" type="button">
            <span class="cat-dot"></span>
            <span class="tree-name-wrap">
              <span class="tree-name">${meta.name}</span>
              <span class="tree-code">${meta.code}</span>
            </span>
          </button>
          <button class="tree-eye-btn" type="button" title="显示/隐藏此零件" data-visible="true">${icon('eye', 13)}</button>
        `;

        row.querySelector('.tree-select-btn')!.addEventListener('click', () => {
          this.engine.selectPart(id);
          this.engine.focusPart(id);
        });

        const eyeBtn = row.querySelector<HTMLButtonElement>('.tree-eye-btn')!;
        eyeBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          const part = this.engine.getPart(id);
          if (!part) return;
          const nextVis = !part.visible;
          this.engine.setPartVisibility(id, nextVis);
          this.syncTreeVisibilityState();
        });

        section.appendChild(row);
      }
      this.treeEl.appendChild(section);
    }
  }

  private syncTreeVisibilityState(): void {
    this.treeEl.querySelectorAll<HTMLElement>('.tree-item').forEach((row) => {
      const id = row.dataset.partId;
      if (!id) return;
      const part = this.engine.getPart(id);
      if (!part) return;
      row.classList.toggle('dimmed', !part.visible);
      const eye = row.querySelector<HTMLButtonElement>('.tree-eye-btn');
      if (eye) {
        eye.dataset.visible = String(part.visible);
        eye.innerHTML = part.visible ? icon('eye', 13) : icon('eyeOff', 13);
      }
    });
  }

  private renderSystemOverview(): void {
    this.inspectorTitle.textContent = '发动机电子控制系统';
    this.inspectorEn.textContent = 'Engine Management System · I4 DOHC';
    this.inspectorBadge.textContent = '系统总览';
    this.inspectorBadge.className = 'cat-badge cat-ecu';

    this.btnIsolate.disabled = true;
    this.btnXray.disabled = true;
    this.btnFocus.disabled = true;
    const ghostBtn = document.getElementById('btn-ghost-others') as HTMLButtonElement | null;
    if (ghostBtn) {
      ghostBtn.disabled = true;
      ghostBtn.classList.remove('active');
    }
    if (this.engine.getOthersTranslucentId()) this.engine.setOthersTranslucent(null);
    this.btnIsolate.textContent = '单独查看';
    this.btnXray.classList.remove('active');
    this.localExplodeBox.classList.add('hidden');

    const t = this.ems.telemetry;
    this.inspectorBody.innerHTML = `
      <div class="info-block">
        <p class="lead-text">
          点击 3D 视口中任意传感器、执行器、ECU 或左侧清单零件，即可查看其<strong>工程参数、工作原理、内部结构与排故要点</strong>，并支持单独拆解查看与外壳透视。
        </p>
      </div>

      <div class="info-block">
        <h4>实时台架运行工况 (Live Telemetry)</h4>
        <div class="spec-grid">
          <div class="spec-card"><span>发动机转速</span><strong id="ov-rpm">${t.rpm} RPM</strong></div>
          <div class="spec-card"><span>喷油脉宽</span><strong id="ov-inj">${t.injectorPulseMs.toFixed(1)} ms</strong></div>
          <div class="spec-card"><span>点火提前角</span><strong id="ov-ign">${t.sparkAdvanceDeg}° BTDC</strong></div>
          <div class="spec-card"><span>进气质量流量</span><strong id="ov-maf">${t.mafGramsPerSec.toFixed(1)} g/s</strong></div>
          <div class="spec-card"><span>节气门开度</span><strong id="ov-tps">${t.throttlePct.toFixed(0)}%</strong></div>
          <div class="spec-card"><span>空燃比 λ</span><strong id="ov-lambda">${t.lambdaValue.toFixed(2)}</strong></div>
        </div>
      </div>

      <div class="info-block">
        <h4>四缸发火顺序监控 (1 - 3 - 4 - 2)</h4>
        <div class="cyl-grid" id="ov-cyl-grid">
          <div class="cyl-card"><span>缸 1</span><strong id="ov-c0">${t.cylinderStrokes[0]}</strong></div>
          <div class="cyl-card"><span>缸 2</span><strong id="ov-c1">${t.cylinderStrokes[1]}</strong></div>
          <div class="cyl-card"><span>缸 3</span><strong id="ov-c2">${t.cylinderStrokes[2]}</strong></div>
          <div class="cyl-card"><span>缸 4</span><strong id="ov-c3">${t.cylinderStrokes[3]}</strong></div>
        </div>
      </div>

      <div class="info-block">
        <h4>交互操作指南</h4>
        <ul class="tip-list">
          <li><strong>鼠标左键拖拽</strong>：360° 旋转视角；<strong>右键拖拽</strong>：平移；<strong>滚轮</strong>：缩放。</li>
          <li><strong>爆炸视图</strong>：0%–55% 为总成装配分离，55%–100% 展开 ECU 主板、线圈绕组、喷油器针阀等内部构造。</li>
          <li><strong>剖切视图</strong>：开启 X / Y / Z 实时激光剖切面，可任意切开缸体与传感器观察内部截面。</li>
        </ul>
      </div>
    `;
  }

  private renderPartInspector(partId: string): void {
    const part = this.engine.getPart(partId);
    const meta = EMS_PARTS_CATALOG[partId];
    if (!part || !meta) return;

    this.inspectorTitle.textContent = meta.name;
    this.inspectorEn.textContent = `${meta.code} · ${meta.enName}`;
    this.inspectorBadge.textContent = meta.categoryLabel;
    this.inspectorBadge.className = `cat-badge cat-${meta.category}`;

    const isIsolated = this.engine.getIsolatedPartId() === partId;
    this.btnIsolate.disabled = false;
    this.btnIsolate.textContent = isIsolated ? '退出单独查看' : '单独查看';
    this.btnIsolate.classList.toggle('active', isIsolated);

    this.btnXray.disabled = part.shellMeshes.length === 0;
    this.btnXray.classList.toggle('active', part.xray);
    this.btnFocus.disabled = false;
    const ghostBtn = document.getElementById('btn-ghost-others') as HTMLButtonElement | null;
    if (ghostBtn) {
      ghostBtn.disabled = false;
      ghostBtn.classList.toggle('active', this.engine.getOthersTranslucentId() === partId);
    }

    if (meta.hasInternalDetail) {
      this.localExplodeBox.classList.remove('hidden');
      const pct = Math.round(part.localExplode * 100);
      this.localExplodeSlider.value = String(pct);
      this.localExplodeVal.textContent = `${pct}%`;
    } else {
      this.localExplodeBox.classList.add('hidden');
    }

    const specsHtml = meta.specs
      .map((s) => `<div class="spec-card"><span>${s.label}</span><strong>${s.value}</strong></div>`)
      .join('');

    const internalsHtml = meta.internalStructures
      .map(
        (item) =>
          `<li><div class="struct-name">${item.name}</div><div class="struct-desc">${item.desc}</div></li>`
      )
      .join('');

    const faultsHtml = meta.faultTips.map((tip) => `<li>${tip}</li>`).join('');
    const repairableIds = new Set(['ckp', 'cmp', 'maf', 'tps', 'o2', 'injectors', 'coils', 'sparkplugs', 'ecu']);
    const repairBoxHtml = repairableIds.has(partId)
      ? `<div class="pw-repair-box">
          <div class="pw-repair-title">🔧 汽修工坊拆换总成（${garageCareer.hasUpgrade('impact_wrench') ? '⚡ 气动风炮已装备' : '棘轮扳手'}）</div>
          <button class="action-btn primary pw-repair-btn" id="btn-ems-repair-part">🔧 拆换全新「${meta.name}」</button>
        </div>`
      : '';

    this.inspectorBody.innerHTML = `
      ${repairBoxHtml}
      <div class="info-block">
        <p class="lead-text">${meta.summary}</p>
      </div>

      <div class="info-block">
        <h4>关键电气与结构参数</h4>
        <div class="spec-grid">${specsHtml}</div>
      </div>

      <div class="info-block">
        <h4>核心用途</h4>
        <p class="body-text">${meta.purpose}</p>
      </div>

      <div class="info-block">
        <h4>工作原理</h4>
        <p class="body-text">${meta.principle}</p>
      </div>

      <div class="info-block">
        <h4>内部核心结构（支持爆炸拆解 / 外壳透视）</h4>
        <ul class="struct-list">${internalsHtml}</ul>
      </div>

      <div class="info-block">
        <h4>实训诊断与典型故障要点</h4>
        <ul class="tip-list">${faultsHtml}</ul>
      </div>
    `;

    this.inspectorBody.querySelector<HTMLButtonElement>('#btn-ems-repair-part')?.addEventListener('click', (e) => {
      const btn = e.currentTarget as HTMLButtonElement;
      btn.disabled = true;
      repairJuice.runWrenchSwap(meta.name, garageCareer.hasUpgrade('impact_wrench'), () => {
        const wasFaulty = this.ems.repairPart(partId);
        if (this.activeWo && !this.woSolved) {
          this.woRepairCount++;
          if (!wasFaulty) {
            garageCareer.penalizeWrongPart(meta.name);
          } else {
            repairJuice.floatText(`✓ 故障已精准排除！`, 'good');
          }
          const m = this.emsWoHudEl.querySelector('#ems-wo-meta');
          if (m) m.textContent = `⏱ ${this.fmtTime(this.woElapsedSec)} · 换件 ${this.woRepairCount}/${this.activeWo.parRepairs}`;
        } else {
          repairJuice.floatText(`✓ 已换新「${meta.name}」`, 'info');
        }
        btn.textContent = wasFaulty ? '✓ 已换全新原厂件（故障排除！）' : '✓ 已更换全新备件';
      });
    });
  }

  private updateLiveTelemetryReadouts(): void {
    const t = this.ems.telemetry;
    this.rpmDisplay.textContent = `${t.rpm} RPM`;
    this.scopePhase.textContent = `缸1 ${t.cylinderStrokes[0]} · 曲轴 ${Math.round(t.crankAngleDeg)}°`;

    // If overview panel is displayed, refresh live numeric gauges
    const rpmEl = document.getElementById('ov-rpm');
    if (rpmEl) {
      rpmEl.textContent = `${t.rpm} RPM`;
      document.getElementById('ov-inj')!.textContent = `${t.injectorPulseMs.toFixed(1)} ms`;
      document.getElementById('ov-ign')!.textContent = `${t.sparkAdvanceDeg}° BTDC`;
      document.getElementById('ov-maf')!.textContent = `${t.mafGramsPerSec.toFixed(1)} g/s`;
      document.getElementById('ov-tps')!.textContent = `${t.throttlePct.toFixed(0)}%`;
      document.getElementById('ov-lambda')!.textContent = t.lambdaValue.toFixed(2);
      for (let i = 0; i < 4; i++) {
        const el = document.getElementById(`ov-c${i}`);
        if (!el) continue;
        el.textContent = t.cylinderStrokes[i];
        const card = el.parentElement!;
        card.classList.toggle('is-inject', t.activeInjectCyl === i);
        card.classList.toggle('is-ignite', t.activeIgniteCyl === i);
      }
    }
  }

  private bindControls(): void {
    // Left panel collapse toggle
    this.btnCollapseLeft.addEventListener('click', () => {
      const collapsed = this.panelLeft.classList.toggle('collapsed');
      this.btnCollapseLeft.textContent = collapsed ? '▶' : '◀';
    });

    // Quick visibility filters in Left Sidebar
    document.querySelectorAll<HTMLButtonElement>('.chip-btn[data-filter]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (this.engine.getIsolatedPartId()) this.exitIsolateMode();
        document.querySelectorAll('.chip-btn[data-filter]').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        const filter = btn.dataset.filter!;
        for (const p of this.engine.getAllParts()) {
          let show = true;
          if (filter === 'electronics') show = p.meta.category !== 'mechanical';
          else if (filter === 'sensors') show = p.meta.category === 'sensor' || p.meta.category === 'ecu';
          else if (filter === 'actuators') show = p.meta.category === 'actuator' || p.meta.category === 'ecu';
          this.engine.setPartVisibility(p.id, show);
        }
        this.syncTreeVisibilityState();
      });
    });

    // Right Inspector Action Buttons
    this.btnIsolate.addEventListener('click', () => {
      const sel = this.engine.getSelectedPartId();
      if (!sel) return;
      if (this.engine.getIsolatedPartId() === sel) {
        this.exitIsolateMode();
      } else {
        this.engine.isolatePart(sel);
        const meta = EMS_PARTS_CATALOG[sel];
        this.isolatePartName.textContent = `${meta.name} (${meta.code})`;
        this.isolateBanner.classList.remove('hidden');
        this.syncTreeVisibilityState();
        this.renderPartInspector(sel);
      }
    });

    this.btnExitIsolate.addEventListener('click', () => this.exitIsolateMode());

    const btnGhostOthers = document.getElementById('btn-ghost-others') as HTMLButtonElement | null;
    btnGhostOthers?.addEventListener('click', () => {
      const sel = this.engine.getSelectedPartId();
      if (!sel) return;
      const next = this.engine.getOthersTranslucentId() === sel ? null : sel;
      this.engine.setOthersTranslucent(next);
      btnGhostOthers.classList.toggle('active', next !== null);
    });

    this.btnXray.addEventListener('click', () => {
      const sel = this.engine.getSelectedPartId();
      if (!sel) return;
      const part = this.engine.getPart(sel);
      if (!part) return;
      this.engine.setPartXray(sel, !part.xray);
      this.btnXray.classList.toggle('active', part.xray);
    });

    this.btnFocus.addEventListener('click', () => {
      const sel = this.engine.getSelectedPartId();
      if (sel) this.engine.focusPart(sel);
    });

    // Per-part local internal structure explode slider
    this.localExplodeSlider.addEventListener('input', () => {
      const sel = this.engine.getSelectedPartId();
      if (!sel) return;
      const v = Number(this.localExplodeSlider.value);
      this.localExplodeVal.textContent = `${v}%`;
      this.engine.setPartLocalExplode(sel, v / 100);
    });

    // Staged Mechanical Explode View (0..5) + Step Explanation Toast + Speed Toggle
    let curStage = 0;
    let speedIdx = 1;
    const speeds = [0.5, 1, 2];
    const stageBadge = document.getElementById('explode-stage-badge');
    const stepToast = document.getElementById('explode-step-toast');
    const stepTitle = document.getElementById('explode-step-title');
    const stepDesc = document.getElementById('explode-step-desc');

    const updateStageUi = (pct: number, explicitStage?: number) => {
      this.explodeSlider.value = String(pct);
      this.explodeValue.textContent = `${pct}%`;
      this.engine.setGlobalExplode(pct / 100);
      document.querySelectorAll<HTMLButtonElement>('[data-explode]').forEach((b) => {
        b.classList.toggle('active', Number(b.dataset.explode) === pct);
      });
      if (explicitStage !== undefined) {
        curStage = explicitStage;
      } else {
        curStage = EMS_EXPLODE_STAGES.reduce(
          (best, s) => (pct >= s.pct - 4 ? s.stage : best),
          0
        );
      }
      if (stageBadge) stageBadge.textContent = `${curStage}/5`;
      const info = EMS_EXPLODE_STAGES[curStage];
      if (stepToast && stepTitle && stepDesc) {
        if (curStage === 0 && pct < 5) {
          stepToast.classList.add('hidden');
        } else {
          stepTitle.textContent = info.title;
          stepDesc.textContent = info.desc;
          stepToast.classList.remove('hidden');
        }
      }
    };

    this.explodeSlider.addEventListener('input', () => {
      updateStageUi(Number(this.explodeSlider.value));
    });

    document.querySelectorAll<HTMLButtonElement>('[data-explode]').forEach((btn) => {
      btn.addEventListener('click', () => updateStageUi(Number(btn.dataset.explode)));
    });

    document.getElementById('btn-explode-prev')?.addEventListener('click', () => {
      const next = Math.max(0, curStage - 1);
      updateStageUi(EMS_EXPLODE_STAGES[next].pct, next);
    });
    document.getElementById('btn-explode-next')?.addEventListener('click', () => {
      const next = Math.min(EMS_EXPLODE_STAGES.length - 1, curStage + 1);
      updateStageUi(EMS_EXPLODE_STAGES[next].pct, next);
    });
    const speedBtn = document.getElementById('btn-explode-speed');
    speedBtn?.addEventListener('click', () => {
      speedIdx = (speedIdx + 1) % speeds.length;
      const sp = speeds[speedIdx];
      this.engine.setExplodeSpeed(sp);
      speedBtn.textContent = `${sp}×`;
    });

    // Lock Camera & Custom Viewpoint Save / Restore
    const lockBtn = document.getElementById('btn-lock-cam');
    lockBtn?.addEventListener('click', () => {
      const next = !this.engine.isCameraLocked();
      this.engine.setCameraLocked(next);
      lockBtn.classList.toggle('active', next);
      lockBtn.textContent = next ? '已锁' : '锁定';
    });
    document.getElementById('btn-save-cam')?.addEventListener('click', () => {
      this.engine.saveCustomView('ems');
      repairJuice.toast('已保存自定义工程视角', '点击「调视角」可随时平滑回到当前机位', 'emerald');
    });
    document.getElementById('btn-load-cam')?.addEventListener('click', () => {
      const ok = this.engine.loadCustomView('ems');
      if (!ok) repairJuice.toast('尚未保存自定义视角', '先拖动到满意角度后点击「存视角」', 'gold');
    });

    // Real-time 3D Section Clipping Controls
    const updateClip = () => {
      const norm = Number(this.clipSlider.value) / 100;
      this.engine.setClipping(this.clipAxis, norm, this.clipFlipped);
      if (this.clipAxis === 'off') {
        this.clipValue.textContent = '关闭';
        this.clipSlider.disabled = true;
        this.btnClipFlip.disabled = true;
      } else {
        const axisName = this.clipAxis.toUpperCase();
        this.clipValue.textContent = `${axisName}轴 ${this.clipSlider.value}%`;
        this.clipSlider.disabled = false;
        this.btnClipFlip.disabled = false;
      }
    };

    document.querySelectorAll<HTMLButtonElement>('[data-clip-axis]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.clipAxis = btn.dataset.clipAxis as ClipAxis;
        document.querySelectorAll('[data-clip-axis]').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        updateClip();
      });
    });

    this.clipSlider.addEventListener('input', updateClip);

    this.btnClipFlip.addEventListener('click', () => {
      this.clipFlipped = !this.clipFlipped;
      this.btnClipFlip.classList.toggle('active', this.clipFlipped);
      updateClip();
    });

    // Engine Simulation Play / Pause / Signal Flow / RPM Presets
    this.btnSimPlay.addEventListener('click', () => {
      const next = !this.ems.isRunning();
      this.ems.setRunning(next);
      this.btnSimPlay.classList.toggle('active', next);
      this.btnSimPlay.textContent = next ? '运行' : '暂停';
    });

    this.btnSignalFlow.addEventListener('click', () => {
      this.signalFlowOn = !this.signalFlowOn;
      this.ems.setSignalFlowEnabled(this.signalFlowOn);
      this.btnSignalFlow.classList.toggle('active', this.signalFlowOn);
    });

    document.querySelectorAll<HTMLButtonElement>('[data-rpm]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const preset = btn.dataset.rpm as RpmPreset;
        this.ems.setRpmPreset(preset);
        document.querySelectorAll('[data-rpm]').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
      });
    });

    // Camera Presets
    document.querySelectorAll<HTMLButtonElement>('[data-cam]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const preset = btn.dataset.cam as CameraPreset;
        this.engine.setCameraPreset(preset);
        document.querySelectorAll('[data-cam]').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
      });
    });

    // Header Actions
    this.btnToggleLabels.addEventListener('click', () => {
      this.labelsOn = !this.labelsOn;
      this.btnToggleLabels.dataset.active = String(this.labelsOn);
      this.engine.setLabelsVisible(this.labelsOn);
    });

    this.btnToggleScope.addEventListener('click', () => {
      this.scopeOn = !this.scopeOn;
      this.btnToggleScope.dataset.active = String(this.scopeOn);
      this.scope.setVisible(this.scopeOn);
      this.scopeWidget.classList.toggle('hidden', !this.scopeOn);
    });

    this.btnResetView.addEventListener('click', () => {
      if (this.engine.getIsolatedPartId()) this.exitIsolateMode();
      if (this.engine.getOthersTranslucentId()) this.engine.setOthersTranslucent(null);
      updateStageUi(0, 0);
      this.clipAxis = 'off';
      this.clipSlider.value = '0';
      document.querySelectorAll('[data-clip-axis]').forEach((b) => {
        b.classList.toggle('active', (b as HTMLElement).dataset.clipAxis === 'off');
      });
      updateClip();
      for (const p of this.engine.getAllParts()) {
        this.engine.setPartVisibility(p.id, true);
        if (p.xray) this.engine.setPartXray(p.id, false);
        if (p.localExplode > 0) this.engine.setPartLocalExplode(p.id, 0);
      }
      this.syncTreeVisibilityState();
      this.engine.selectPart(null);
      this.engine.setCameraPreset('iso');
    });

    // Multi-System Switcher Tabs
    document.querySelectorAll<HTMLButtonElement>('.sys-tab').forEach((tab) => {
      tab.addEventListener('click', () => {
        const sysId = tab.dataset.system as SystemId;
        this.switchSystemTab(sysId);
      });
    });

    this.btnReturnEms.addEventListener('click', () => this.switchSystemTab('ems'));

    document.getElementById('btn-close-right')?.addEventListener('click', () => {
      this.engine.selectPart(null);
    });

    // Module 01 Left Drawer Tabs (零件清单 / 5道排故)
    document.querySelectorAll<HTMLButtonElement>('[data-ems-tab]').forEach((tab) => {
      tab.addEventListener('click', () => {
        const target = tab.dataset.emsTab!;
        document.querySelectorAll('[data-ems-tab]').forEach((b) => b.classList.toggle('active', b === tab));
        document.querySelectorAll<HTMLElement>('[data-ems-pane]').forEach((p) => {
          p.classList.toggle('active', p.dataset.emsPane === target);
        });
      });
    });

    // Interactive Hold/Tap Throttle Rev Pedal (🔥 踩油门 -> 6200 RPM + live roar!)
    const revBtn = document.getElementById('btn-rev-throttle');
    if (revBtn) {
      let tapRevTimer = 0;
      const startRev = () => {
        window.clearTimeout(tapRevTimer);
        this.ems.setRevving(true);
        revBtn.classList.add('active');
        autoSound.vibrate(14);
      };
      const stopRev = () => {
        this.ems.setRevving(false);
        revBtn.classList.remove('active');
      };
      revBtn.addEventListener('pointerdown', startRev);
      revBtn.addEventListener('pointerup', stopRev);
      revBtn.addEventListener('pointerleave', stopRev);
      revBtn.addEventListener('pointercancel', stopRev);
      // Short click also gives a crisp 1.1s rev blip!
      revBtn.addEventListener('click', () => {
        startRev();
        tapRevTimer = window.setTimeout(stopRev, 1100);
      });
    }

    // Keyboard shortcuts (ESC exits isolate / clears selection)
    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        if (this.engine.getIsolatedPartId()) {
          this.exitIsolateMode();
        } else {
          this.engine.selectPart(null);
        }
      }
    });
  }

  private exitIsolateMode(): void {
    const sel = this.engine.getSelectedPartId();
    this.engine.isolatePart(null);
    this.isolateBanner.classList.add('hidden');
    this.syncTreeVisibilityState();
    if (sel) this.renderPartInspector(sel);
  }

  private switchSystemTab(sysId: SystemId): void {
    document.querySelectorAll<HTMLButtonElement>('.sys-tab').forEach((t) => {
      t.classList.toggle('active', t.dataset.system === sysId);
    });

    const isEms = sysId === 'ems';
    document.getElementById('btn-toggle-labels')?.classList.toggle('hidden', !isEms);
    document.getElementById('btn-toggle-scope')?.classList.toggle('hidden', !isEms);
    document.getElementById('btn-reset-view')?.classList.toggle('hidden', !isEms);

    this.onSystemChange?.(sysId);
    this.roadmapOverlay.classList.add('hidden');
  }

  private renderEmsWorkOrderList(): void {
    const solved = garageCareer.getSolvedStars();
    const earned = EMS_WORK_ORDERS.reduce((sum, w) => sum + (solved[w.id] ?? 0), 0);
    const sumEl = document.getElementById('ems-wo-summary');
    if (sumEl) {
      sumEl.textContent = `5道发动机电控排故 · 星级 ★ ${earned}/${EMS_WORK_ORDERS.length * 3} · 提示默认隐藏`;
    }
    this.emsWoListEl.innerHTML = '';
    for (const wo of EMS_WORK_ORDERS) {
      const st = solved[wo.id] ?? 0;
      const starTxt = st > 0 ? '★'.repeat(st) + '☆'.repeat(3 - st) : '';
      const card = document.createElement('div');
      card.className = `exp-card ${this.activeWo?.id === wo.id ? 'active' : ''}`;
      card.innerHTML = `
        <div class="exp-top">
          <span class="exp-num">${wo.code}</span>
          <span class="exp-title">${wo.title}</span>
          <span class="exp-diff diff-ch-${wo.difficulty}">${wo.difficulty}</span>
        </div>
        <div class="exp-cat" style="line-height:1.45">${wo.carModel} · 赏金 ¥${wo.bounty} · ${wo.symptom}</div>
        <div class="exp-btns">
          <button class="seg-btn active" data-start-ems-wo="${wo.id}">${st > 0 ? '再次挑战' : '接单排故'}</button>
          ${starTxt ? `<span class="ch-card-stars">${starTxt}</span>` : ''}
        </div>
      `;
      card.querySelector(`[data-start-ems-wo="${wo.id}"]`)!.addEventListener('click', () => this.startEmsWorkOrder(wo));
      this.emsWoListEl.appendChild(card);
    }
  }

  private startEmsWorkOrder(wo: EmsWorkOrder): void {
    this.activeWo = wo;
    this.woSolved = false;
    this.woHintsRevealed = 0;
    this.woHintsOpen = false;
    this.woHudCollapsed = false;
    this.woStartMs = performance.now();
    this.woElapsedSec = 0;
    this.woRepairCount = 0;
    this.woVerifyResult = null;

    this.ems.setRunning(true);
    this.ems.setRpmPreset('idle');
    this.ems.setFaults(wo.initialFaults);
    this.engine.selectPart(null);

    if (window.matchMedia('(max-width: 860px)').matches) {
      document.getElementById('panel-left')?.classList.add('collapsed');
      this.btnCollapseLeft.textContent = '▶';
    }
    this.renderEmsWorkOrderList();
    this.renderEmsWorkOrderHud();
  }

  private renderEmsWorkOrderHud(): void {
    const wo = this.activeWo;
    if (!wo) {
      this.emsWoHudEl.classList.add('hidden');
      return;
    }
    this.emsWoHudEl.classList.remove('hidden');
    this.emsWoHudEl.classList.toggle('solved', this.woSolved);

    const hintBtnTxt = this.woHintsOpen
      ? `隐藏提示 (${this.woHintsRevealed}/3)`
      : this.woHintsRevealed === 0
        ? '💡 提示 (0/3)'
        : `💡 显示提示 (${this.woHintsRevealed}/3)`;
    const tierNames = ['1级 · 排查方向', '2级 · 诊断线索', '3级 · 精确换件'];
    const hintsHtml =
      this.woHintsOpen && this.woHintsRevealed > 0
        ? `<div class="ch-hint-drawer">
            ${wo.hints.slice(0, this.woHintsRevealed).map((h, i) => `<div class="ch-hint-item"><span class="ch-hint-lvl">${tierNames[i]}</span><span>${h}</span></div>`).join('')}
            ${this.woHintsRevealed < 3 && !this.woSolved ? `<button class="ch-next-hint-btn" id="ems-wo-unlock">解锁 ${tierNames[this.woHintsRevealed]}</button>` : ''}
          </div>`
        : '';

    const verifyHtml = this.woVerifyResult
      ? `<div class="ch-verify-list">
          ${this.woVerifyResult.cases.map((c) => `<div class="ch-verify-row ${c.ok ? 'ok' : 'fail'}"><span>${c.ok ? '✓' : '✗'} ${c.label}</span><small>${c.detail}</small></div>`).join('')}
        </div>`
      : '';

    const nextIdx = EMS_WORK_ORDERS.findIndex((x) => x.id === wo.id) + 1;
    const nextWo = nextIdx < EMS_WORK_ORDERS.length ? EMS_WORK_ORDERS[nextIdx] : null;
    const rating = this.computeWoStars(wo);
    const scorecardHtml = this.woSolved
      ? `<div class="ch-scorecard">
          <div class="ch-stars-row">
            <span class="ch-stars">${'★'.repeat(rating.stars)}${'☆'.repeat(3 - rating.stars)}</span>
            <span class="ch-rank">${rating.rank}</span>
            <span class="ch-score-meta">耗时 ${this.fmtTime(this.woElapsedSec)} · 换件 ${this.woRepairCount}/${wo.parRepairs} · 提示 ${this.woHintsRevealed}/3</span>
          </div>
          <div class="ch-score-actions">
            ${nextWo ? `<button class="play-btn active" id="ems-wo-next">下一工单 (${nextWo.code}) →</button>` : ''}
            <button class="seg-btn" id="ems-wo-retry">重做刷满星</button>
          </div>
        </div>`
      : '';

    this.emsWoHudEl.innerHTML = `
      <div class="ch-hud-top">
        <span class="ch-tag">${this.woSolved ? '🎉 验收通过' : `${wo.code} · ¥${wo.bounty}`}</span>
        <strong>${wo.title}</strong>
        <span class="ch-meta" id="ems-wo-meta">⏱ ${this.fmtTime(this.woElapsedSec)} · 换件 ${this.woRepairCount}/${wo.parRepairs}</span>
        <button class="ch-close" id="ems-wo-fold">${this.woHudCollapsed ? '展开' : '收起'}</button>
        <button class="ch-close" id="ems-wo-reset">重置</button>
        <button class="ch-close" id="ems-wo-exit">退出</button>
      </div>
      ${
        this.woHudCollapsed && !this.woSolved
          ? `<div class="ch-status-bar">
              <span class="ch-progress">观察跳火/示波器/OBD，点对应 3D 零件换件后验收</span>
              <div class="ch-hud-actions">
                <button class="seg-btn ch-hint-toggle ${this.woHintsOpen ? 'active' : ''}" id="ems-wo-hint">${hintBtnTxt}</button>
                <button class="play-btn active ch-verify-btn" id="ems-wo-verify">▶ 验收</button>
              </div>
            </div>${hintsHtml}`
          : `<div class="ch-symptom"><b>${wo.carModel}（${wo.customer}）：</b>${wo.symptom}</div>
            <div class="ch-brief">${wo.brief}</div>
            <div class="ch-status-bar">
              <span class="ch-progress">${this.woVerifyResult?.summary ?? '请诊断后点击对应 3D 发动机零件执行拆换，随后提交验收'}</span>
              <div class="ch-hud-actions">
                ${!this.woSolved ? `<button class="seg-btn ch-hint-toggle ${this.woHintsOpen ? 'active' : ''}" id="ems-wo-hint">${hintBtnTxt}</button>` : ''}
                ${!this.woSolved ? `<button class="play-btn active ch-verify-btn" id="ems-wo-verify">▶ 提交发动验收</button>` : ''}
              </div>
            </div>
            ${hintsHtml}
            ${verifyHtml}
            ${scorecardHtml}`
      }
    `;

    this.emsWoHudEl.querySelector('#ems-wo-exit')!.addEventListener('click', () => {
      this.activeWo = null;
      this.woSolved = false;
      this.emsWoHudEl.classList.add('hidden');
      this.ems.clearFaults();
      this.engine.selectPart(null);
      this.renderEmsWorkOrderList();
    });
    this.emsWoHudEl.querySelector('#ems-wo-reset')!.addEventListener('click', () => this.startEmsWorkOrder(wo));
    this.emsWoHudEl.querySelector('#ems-wo-fold')!.addEventListener('click', () => {
      this.woHudCollapsed = !this.woHudCollapsed;
      this.renderEmsWorkOrderHud();
    });
    this.emsWoHudEl.querySelector('#ems-wo-hint')?.addEventListener('click', () => {
      if (this.woHintsRevealed === 0) {
        this.woHintsRevealed = 1;
        this.woHintsOpen = true;
      } else {
        this.woHintsOpen = !this.woHintsOpen;
      }
      this.renderEmsWorkOrderHud();
    });
    this.emsWoHudEl.querySelector('#ems-wo-unlock')?.addEventListener('click', () => {
      this.woHintsRevealed = Math.min(3, this.woHintsRevealed + 1);
      this.woHintsOpen = true;
      this.renderEmsWorkOrderHud();
    });
    this.emsWoHudEl.querySelector('#ems-wo-verify')?.addEventListener('click', () => {
      const res = wo.checkPassed(this.ems.getVerifySnapshot());
      this.woVerifyResult = res;
      if (res.passed) {
        this.woSolved = true;
        this.woElapsedSec = (performance.now() - this.woStartMs) / 1000;
        const { stars } = this.computeWoStars(wo);
        garageCareer.recordWorkOrderWin({
          id: wo.id,
          bay: 'ems',
          stars,
          hintsUsed: this.woHintsRevealed,
          baseBounty: wo.bounty,
        });
        this.renderEmsWorkOrderList();
      } else {
        autoSound.playWrongBuzz();
        repairJuice.microShake();
      }
      this.renderEmsWorkOrderHud();
    });
    this.emsWoHudEl.querySelector('#ems-wo-next')?.addEventListener('click', () => {
      if (nextWo) this.startEmsWorkOrder(nextWo);
    });
    this.emsWoHudEl.querySelector('#ems-wo-retry')?.addEventListener('click', () => this.startEmsWorkOrder(wo));
  }

  private computeWoStars(wo: EmsWorkOrder): { stars: number; rank: string } {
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
}
