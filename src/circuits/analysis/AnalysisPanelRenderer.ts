import type {
  ACSmallSignalReport,
  AnalysisViewMode,
  NodeInspectionReport,
  OpAmpVirtualStatus,
  PowerHeatEntry,
} from './CircuitAnalysisEngine';
import { ANALYSIS_MODES } from './CircuitAnalysisEngine';

export interface AnalysisPanelRenderArgs {
  mode: AnalysisViewMode;
  acFreqHz: number;
  acReport: ACSmallSignalReport | null;
  opAmps: OpAmpVirtualStatus[];
  nodeReport: NodeInspectionReport | null;
  allNodeIds: number[];
  powerRanking: PowerHeatEntry[];
  dcNodeCount: number;
}

/**
 * Modular HTML renderer for the Stage 4 Circuit Analysis Drawer:
 * - 6 Visual Analysis Mode Selector
 * - AC Small-Signal frequency selector, transfer gain & hybrid-pi BJT table
 * - Dynamic Op-Amp Virtual Short / Virtual Open analyzer (strictly forbidding virtual short when saturated/open-loop)
 * - Interactive Click-Any-Node KCL & Calculation Step Inspector
 * - Component Power Dissipation & Thermal Ranking
 */
export function renderAnalysisPanelHtml(args: AnalysisPanelRenderArgs): string {
  const { mode, acFreqHz, acReport, opAmps, nodeReport, allNodeIds, powerRanking } = args;
  const activeMeta = ANALYSIS_MODES.find((m) => m.id === mode) ?? ANALYSIS_MODES[0];

  const modeButtons = ANALYSIS_MODES.map(
    (m) => `<button class="seg-btn ${m.id === mode ? 'active' : ''}" data-analysis-mode="${m.id}" title="${m.desc}">${m.short}</button>`
  ).join('');

  // 1. Mode-specific highlight card
  let modeCardHtml = '';
  if (mode === 'dc_path') {
    modeCardHtml = `
      <div class="an-card an-dc">
        <div class="an-card-title">🔋 直流通路等效法则</div>
        <ul class="an-mini-list">
          <li><b>电容器</b>（Cin / Cout / Ce）对直流视为<b>开路</b>（3D 中已半透明弱化），仅由直流偏置网络决定静态工作点 Q。</li>
          <li><b>电感器</b>对直流视为低阻导线；<b>独立交流源</b>置零（仅保留直流偏置）。</li>
        </ul>
      </div>`;
  } else if (mode === 'ac_small_signal') {
    const freqPresets = [1, 5, 7.23, 10, 50, 100, 1000, 10000];
    const presetBtns = freqPresets
      .map(
        (f) =>
          `<button class="seg-btn ${Math.abs(acFreqHz - f) < 0.05 ? 'active' : ''}" data-ac-freq="${f}">${f >= 1000 ? `${f / 1000}k` : `${f}`}Hz</button>`
      )
      .join('');

    const gainHtml = acReport?.summaryGain
      ? `
        <div class="an-ac-gain-strip">
          <span>传输增益 <b>${acReport.summaryGain.outLabel} / ${acReport.summaryGain.inLabel}</b></span>
          <strong>|Av| = ${acReport.summaryGain.gainMag.toFixed(2)}× (${acReport.summaryGain.gainDb.toFixed(1)} dB) · 相移 ${acReport.summaryGain.phaseDiffDeg.toFixed(1)}°</strong>
        </div>`
      : '';

    const bjtHtml =
      acReport && acReport.bjtModels.length > 0
        ? `
          <div class="an-subhead">三极管混合 π 小信号等效参数 (由直流 Q 点线性化)</div>
          ${acReport.bjtModels
            .map(
              (b) => `
              <div class="an-role-row">
                <strong>${b.label}</strong>
                <span class="an-badge ${b.region.includes('有效') ? 'ok' : 'warn'}">${b.region}</span>
                <small>IcQ=${b.icMa.toFixed(2)}mA · VceQ=${b.vceV.toFixed(2)}V · gm=${b.gmMs.toFixed(1)}mS · rπ=${Number.isFinite(b.rPiOhm) ? b.rPiOhm.toFixed(0) + 'Ω' : '∞'}</small>
              </div>`
            )
            .join('')}`
        : '';

    const roleRows = acReport
      ? Array.from(acReport.roles.values())
          .filter((r) => r.visualKind !== 'normal')
          .slice(0, 8)
          .map(
            (r) => `
            <div class="an-role-row">
              <strong>${r.label}</strong>
              <span class="an-badge kind-${r.visualKind}">${r.roleTag}</span>
              <small>${r.detail}</small>
            </div>`
          )
          .join('')
      : '';

    modeCardHtml = `
      <div class="an-card an-ac">
        <div class="an-card-title">〰️ 交流小信号等效分析 (f = ${acFreqHz >= 1000 ? (acFreqHz / 1000).toFixed(2) + ' kHz' : acFreqHz.toFixed(2) + ' Hz'})</div>
        <div class="mini-seg an-freq-grid">${presetBtns}</div>
        <label class="an-slider-row">
          <span>自定义分析频率</span>
          <input type="range" id="cl-ac-freq-slider" min="0.5" max="1000" step="0.5" value="${Math.min(1000, acFreqHz)}" />
        </label>
        ${gainHtml}
        ${bjtHtml}
        ${roleRows ? `<div class="an-subhead">关键元件交流小信号等效处理</div>${roleRows}` : ''}
        <p class="an-note">${acReport?.assumptionsNote ?? ''}</p>
      </div>`;
  } else if (mode === 'power_heat') {
    const rowsHtml =
      powerRanking.length === 0
        ? '<p class="an-note">暂无元件功耗数据</p>'
        : powerRanking
            .slice(0, 8)
            .map((p) => {
              const pct = Math.min(100, Math.round(p.ratio * 100));
              const pFmt = p.powerW >= 1 ? `${p.powerW.toFixed(2)} W` : `${(p.powerW * 1000).toFixed(1)} mW`;
              return `
                <div class="an-heat-row heat-${p.status}">
                  <div class="an-heat-top"><span>${p.label} <small>(${p.type})</small></span><b>${pFmt} / ${p.ratedW}W</b></div>
                  <div class="an-heat-bar"><div class="an-heat-fill" style="width:${Math.max(3, pct)}%"></div></div>
                </div>`;
            })
            .join('');
    modeCardHtml = `
      <div class="an-card an-heat">
        <div class="an-card-title">🔥 元件实时耗散功率与发热排行</div>
        ${rowsHtml}
      </div>`;
  } else if (mode === 'node_voltage') {
    modeCardHtml = `
      <div class="an-card an-volt">
        <div class="an-card-title">⚡ 全网节点电位色阶图</div>
        <div class="an-legend-bar"><span>−12V 紫</span><span>0V 蓝</span><span>+5V 绿</span><span>+12V 红</span></div>
        <p class="an-note">直接点击 3D 工作台任意导线或引脚，或在下方选择节点编号，即刻展开 KCL 电流方程与推导过程！</p>
      </div>`;
  } else if (mode === 'current_flow') {
    modeCardHtml = `
      <div class="an-card">
        <div class="an-card-title">➡️ 支路电流方向强化显示</div>
        <p class="an-note">已放大 3D 导线约定电流箭头（黄）与电子漂移方向（青），流速按对数比例反映真实支路电流大小。</p>
      </div>`;
  }

  // 2. Dynamic Op-Amp Virtual Short / Virtual Open Card (shown whenever any op-amp or comparator exists!)
  const opAmpHtml =
    opAmps.length > 0
      ? `
        <div class="an-card an-opamp">
          <div class="an-card-title">🔺 运放 / 比较器「虚短・虚断」动态判别</div>
          ${opAmps
            .map(
              (op) => `
              <div class="an-opamp-item ${op.virtualShortValid ? 'valid' : 'forbidden'}">
                <div class="an-opamp-head">
                  <strong>${op.label}</strong>
                  <span class="an-badge ${op.virtualShortValid ? 'ok' : 'danger'}">${op.verdictBadge}</span>
                </div>
                <div class="an-opamp-metrics">
                  <span>IN+ = <b>${op.vPlus.toFixed(3)}V</b></span>
                  <span>IN− = <b>${op.vMinus.toFixed(3)}V</b></span>
                  <span>OUT = <b>${op.vOut.toFixed(2)}V</b></span>
                  <span>虚断: <b>${op.virtualOpenValid ? '✅成立' : '❌不成立'}</b></span>
                  <span>虚短: <b>${op.virtualShortValid ? '✅成立' : '🚫禁止套用'}</b></span>
                </div>
                <p class="an-opamp-exp">${op.explanation}</p>
                ${op.forbiddenWarning ? `<div class="an-forbid-banner">${op.forbiddenWarning}</div>` : ''}
              </div>`
            )
            .join('')}
        </div>`
      : '';

  // 3. Click-Any-Node Inspector Card (Always accessible!)
  const nodeOptions = allNodeIds
    .map(
      (id) =>
        `<option value="${id}" ${nodeReport?.nodeId === id ? 'selected' : ''}>${id === 0 ? 'Node #0 (GND 0.00V)' : `Node #${id}`}</option>`
    )
    .join('');

  let nodeDetailHtml = '<p class="an-note">点击 3D 工作台任意导线、元件引脚，或上方下拉选择节点查看实时电压与 KCL 计算过程。</p>';
  if (nodeReport) {
    const acText =
      nodeReport.acMagV !== undefined
        ? ` · AC ${nodeReport.acMagV.toFixed(3)}V∠${(nodeReport.acPhaseDeg ?? 0).toFixed(1)}°`
        : '';
    const branchRows = nodeReport.branches
      .map((b) => {
        const iMa = b.currentIntoPinA * 1000;
        const dirTag =
          Math.abs(iMa) < 0.005
            ? '≈ 0 mA'
            : iMa > 0
              ? `流出节点 ${iMa.toFixed(2)} mA →`
              : `← 流入节点 ${(-iMa).toFixed(2)} mA`;
        return `
          <div class="an-branch-row">
            <div><strong>${b.compLabel}.${b.pinLabel}</strong> <small>(${b.compType})</small></div>
            <span class="an-br-i ${iMa < -0.005 ? 'in' : iMa > 0.005 ? 'out' : ''}">${dirTag}</span>
            <small class="an-br-sub">${b.otherPinInfo}</small>
          </div>`;
      })
      .join('');

    nodeDetailHtml = `
      <div class="an-node-summary">
        <span class="an-node-v">V(${nodeReport.isGround ? 'GND' : 'N' + nodeReport.nodeId}) = <b>${nodeReport.voltageV.toFixed(3)} V</b>${acText}</span>
        <span class="an-kcl-ok">KCL: ΣI入=${nodeReport.sumInMa.toFixed(2)}mA · ΣI出=${nodeReport.sumOutMa.toFixed(2)}mA</span>
      </div>
      <div class="an-branch-list">${branchRows || '<small>该节点暂无连接支路</small>'}</div>
      <div class="an-steps">
        ${nodeReport.calculationSteps.map((s) => `<div>${s}</div>`).join('')}
      </div>
    `;
  }

  return `
    <div class="an-wrap">
      <div class="an-mode-grid">${modeButtons}</div>
      <div class="an-mode-desc">${activeMeta.desc}</div>
      ${modeCardHtml}
      ${opAmpHtml}
      <div class="an-card an-node-card">
        <div class="an-card-head-row">
          <div class="an-card-title">🔍 节点电压与 KCL 计算过程</div>
          <select id="cl-node-select" class="an-node-select">${nodeOptions}</select>
        </div>
        ${nodeDetailHtml}
      </div>
    </div>
  `;
}
