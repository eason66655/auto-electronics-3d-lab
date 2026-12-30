import { icon } from '../../ui/icons';
import { workspaceSettings } from '../../ui/WorkspaceSettings';
import { COMPONENT_CATALOG } from '../catalog/componentCatalog';
import { getComponentKnowledge, getStandardSchematicSvg } from '../knowledge/componentKnowledge';
import type {
  CircuitDocument,
  ComponentRuntimeState,
  ExperimentSpec,
  PlacedComponent,
  SimulationSnapshot,
  WireEndpoint,
  WireSegment,
} from '../types';

export interface InspectorActionHandlers {
  onParamChange: (comp: PlacedComponent, key: string, value: number | string | boolean) => void;
  onOpenKnowledge: (type: PlacedComponent['type']) => void;
  onInspectNode: (comp: PlacedComponent) => void;
  onRotate: () => void;
  onDuplicate: () => void;
  onDelete: () => void;
  onReplace: (compId: string) => void;
  onOpenManual: () => void;
  onSwitchView2D: () => void;
  onRecolorWire?: (wireId: string, colorHex: string) => void;
  onDeleteWire?: (wireId: string) => void;
}

const epKey = (ep: WireEndpoint) => (ep.kind === 'hole' ? `hole:${ep.holeId}` : `pin:${ep.componentId}:${ep.pinId}`);
const epLabel = (ep: WireEndpoint, doc: CircuitDocument) => {
  if (ep.kind === 'hole') return `面包板孔 ${ep.holeId}`;
  const c = doc.components.find((x) => x.id === ep.componentId);
  const p = c ? COMPONENT_CATALOG[c.type]?.pins.find((x) => x.id === ep.pinId) : undefined;
  return `${c?.label ?? ep.componentId} · ${p?.label ?? ep.pinId}`;
};

export function renderWireInspector(
  titleEl: HTMLElement,
  bodyEl: HTMLElement,
  wire: WireSegment,
  doc: CircuitDocument,
  snap: SimulationSnapshot | null,
  handlers: InspectorActionHandlers
): void {
  titleEl.textContent = `导线检查 · ${wire.id.toUpperCase()}`;
  const kFrom = epKey(wire.from);
  const kTo = epKey(wire.to);
  const nodeId = snap?.endpointToNode.get(kFrom) ?? snap?.endpointToNode.get(kTo) ?? null;
  const nodeV = nodeId !== null ? (snap?.nodeVoltages.get(nodeId) ?? 0) : null;

  // Determine honestly whether branch current on THIS wire is uniquely identifiable!
  const degreeOf = (k: string) => doc.wires.filter((w) => epKey(w.from) === k || epKey(w.to) === k).length;
  const degFrom = degreeOf(kFrom);
  const degTo = degreeOf(kTo);
  const uniqueEnd: WireEndpoint | null =
    degFrom === 1 && wire.from.kind === 'pin'
      ? wire.from
      : degTo === 1 && wire.to.kind === 'pin'
        ? wire.to
        : null;

  let currentDisplay = '不可唯一确定（多支路汇流节点）';
  let currentNote = '该导线两端均为多支路汇流节点（度 ≥ 2），仅凭理想导线等电位无法唯一拆分此段分流电流；请在目标支路串联万用表 DC A 挡或点击相邻串联元件查看电流。';
  if (uniqueEnd && uniqueEnd.kind === 'pin' && uniqueEnd.componentId && uniqueEnd.pinId && snap) {
    const rt = snap.components.get(uniqueEnd.componentId);
    const iPin = rt?.pinCurrents?.[uniqueEnd.pinId] ?? rt?.current;
    if (iPin !== undefined && Number.isFinite(iPin)) {
      currentDisplay = `${(Math.abs(iPin) * 1000).toFixed(2)} mA`;
      currentNote = `端点 ${epLabel(uniqueEnd, doc)} 仅由此单根导线引出，根据基尔霍夫电流定律（KCL）支路电流唯一确定。动画流速仅作教学方向示意。`;
    }
  }

  // Gather all endpoints sharing this electrical node
  const peers: string[] = [];
  if (nodeId !== null && snap) {
    for (const [k, n] of snap.endpointToNode) {
      if (n !== nodeId) continue;
      if (k.startsWith('pin:')) {
        const [, cid, pid] = k.split(':');
        peers.push(epLabel({ kind: 'pin', componentId: cid, pinId: pid }, doc));
      }
    }
  }

  const swatches = ['#ef4444', '#1e293b', '#38bdf8', '#22c55e', '#f59e0b', '#a855f7', '#cbd5e1'];
  bodyEl.innerHTML = `
    <div class="cl-insp-section">
      <h4>电气节点与实时状态</h4>
      <div class="cl-insp-kv-grid">
        <div class="cl-insp-kv"><span>所属节点</span><strong>${nodeId === 0 ? 'GND (N0)' : nodeId !== null ? `N${nodeId}` : '悬空'}</strong></div>
        <div class="cl-insp-kv"><span>节点对地电位</span><strong>${nodeV !== null ? `${nodeV >= 0 ? '+' : ''}${nodeV.toFixed(3)} V` : '—'}</strong></div>
      </div>
      <div class="cl-insp-kv" style="margin-top:4px">
        <span>该段导线电流（KCL 严谨判定）</span>
        <strong style="font-size:13.5px">${currentDisplay}</strong>
      </div>
      <p style="margin:4px 0 0;font-size:12px;color:var(--ind-text-2);line-height:1.5">${currentNote}</p>
    </div>

    <div class="cl-insp-section">
      <h4>导线端点连接</h4>
      <div style="font-size:12.5px;color:var(--ind-text-1)">起点：${epLabel(wire.from, doc)}</div>
      <div style="font-size:12.5px;color:var(--ind-text-1)">终点：${epLabel(wire.to, doc)}</div>
      ${peers.length > 0 ? `<div style="font-size:12px;color:var(--ind-text-2);margin-top:4px">同节点互连（${peers.length} 端子）：${peers.slice(0, 8).join('、')}</div>` : ''}
    </div>

    <div class="cl-insp-section">
      <h4>绝缘皮颜色与操作</h4>
      <div style="display:flex;gap:6px;flex-wrap:wrap">
        ${swatches.map((hex) => `<button type="button" data-w-col="${hex}" style="width:22px;height:22px;border-radius:4px;border:2px solid ${wire.color === hex ? 'var(--ind-accent)' : 'var(--ind-border)'};background:${hex};cursor:pointer" title="更换导线颜色 ${hex}"></button>`).join('')}
      </div>
      <button type="button" class="action-btn danger" id="insp-del-wire" style="margin-top:6px">${icon('trash', 13)} 剪断并删除此导线 (Del)</button>
    </div>
  `;

  bodyEl.querySelectorAll<HTMLButtonElement>('[data-w-col]').forEach((b) => {
    b.addEventListener('click', () => handlers.onRecolorWire?.(wire.id, b.dataset.wCol!));
  });
  bodyEl.querySelector('#insp-del-wire')?.addEventListener('click', () => handlers.onDeleteWire?.(wire.id));
}

/**
 * Renders the Right Docked Resizable Inspector Panel for Module 04 (Circuit Workbench):
 * - When a component is selected: schematic symbol, live V/I/P/Estimated Temp, editable parameters,
 *   pinout voltages & descriptions, knowledge card link, and engineering actions.
 * - When nothing is selected: helpful concise engineering guide & active experiment status.
 */
export function renderCircuitRightInspector(
  titleEl: HTMLElement,
  bodyEl: HTMLElement,
  comp: PlacedComponent | null,
  rt: ComponentRuntimeState | undefined,
  doc: CircuitDocument,
  snap: SimulationSnapshot | null,
  activeExp: ExperimentSpec,
  canReplace: boolean,
  handlers: InspectorActionHandlers
): void {
  if (!comp) {
    titleEl.textContent = '属性检查器';
    const isPro = workspaceSettings.get().experienceLevel === 'pro';
    const guided = workspaceSettings.get().guidedMode;
    const totalW = snap
      ? Array.from(snap.components.values()).reduce(
          (acc, c) => acc + (Number.isFinite(c.power) ? Math.max(0, c.power) : 0),
          0
        )
      : 0;
    const faultCnt = snap ? snap.diagnostics.filter((d) => d.severity !== 'tip').length : 0;

    bodyEl.innerHTML = `
      <div class="cl-insp-section">
        <h4>当前工作台概要</h4>
        <div class="cl-insp-kv-grid">
          <div class="cl-insp-kv"><span>元器件数</span><strong>${doc.components.length}</strong></div>
          <div class="cl-insp-kv"><span>导线连线</span><strong>${doc.wires.length}</strong></div>
          <div class="cl-insp-kv"><span>仿真节点</span><strong>${snap?.nodeVoltages.size ?? 0}</strong></div>
          <div class="cl-insp-kv"><span>估算总功耗</span><strong>${totalW >= 1 ? `${totalW.toFixed(2)} W` : `${(totalW * 1000).toFixed(1)} mW`}</strong></div>
        </div>
        <div style="font-size:11px;color:${faultCnt > 0 ? 'var(--ind-warn)' : 'var(--ind-ok)'}">
          ${faultCnt > 0 ? `检测到 ${faultCnt} 项电路告警，请打开【诊断】排查` : '电路拓扑运行正常，无电气告警'}
        </div>
      </div>

      <div class="cl-insp-section">
        <h4>当前实训项目</h4>
        <div style="font-size:12px;font-weight:600;color:var(--ind-text-1)">实验 ${String(activeExp.index).padStart(2, '0')} · ${activeExp.title}</div>
        <div style="font-size:11px;color:var(--ind-text-2);line-height:1.5">${activeExp.purpose}</div>
        <div style="display:flex;gap:6px;margin-top:2px">
          <button type="button" class="action-btn primary" id="insp-open-man" style="flex:1">${icon('fileText', 13)} 实验手册与误差对照</button>
          <button type="button" class="action-btn" id="insp-to-2d">${icon('schematic2d', 13)} 2D 原理图</button>
        </div>
      </div>

      ${
        guided && activeExp.steps.length > 0
          ? `<div class="cl-insp-section" style="border-color:var(--ind-accent-border)">
              <h4 style="color:var(--ind-accent)">引导模式 · 下一步建议</h4>
              <div style="font-size:11.5px;color:var(--ind-text-1);line-height:1.5">${activeExp.steps[0]}</div>
              <div style="font-size:10.5px;color:var(--ind-text-2)">所需器件：${activeExp.requiredParts.slice(0, 4).join(' · ')}</div>
            </div>`
          : ''
      }

      ${
        !isPro
          ? `<div class="cl-insp-section beginner-only">
              <h4>快捷操作指南</h4>
              <ul style="margin:0;padding-left:16px;font-size:11px;color:var(--ind-text-2);line-height:1.6">
                <li>点击任意 3D/2D 元件可在此调节参数、查看引脚电位与功耗温升</li>
                <li>按 <b>W</b> 切换连线模式，按 <b>R</b> 旋转元件，<b>Delete</b> 删除，<b>Ctrl+Z</b> 撤销</li>
                <li>可自由切换 <b>3D 实验台 / 2D 标准原理图</b>，电路拓扑与仿真完全同步</li>
                <li>顶部仪表栏支持同时打开并自由拖动万用表、示波器、稳压电源与信号源</li>
              </ul>
            </div>`
          : ''
      }
    `;

    bodyEl.querySelector('#insp-open-man')?.addEventListener('click', handlers.onOpenManual);
    bodyEl.querySelector('#insp-to-2d')?.addEventListener('click', handlers.onSwitchView2D);
    return;
  }

  const def = COMPONENT_CATALOG[comp.type];
  const kn = getComponentKnowledge(comp.type);
  const symSvg = getStandardSchematicSvg(comp.type);
  titleEl.textContent = `${comp.label} · ${def.name}`;

  const pW = rt?.power ?? 0;
  // Estimate steady junction/case temperature rise using typical passive/TO-92 thermal resistance (~120 °C/W)
  const rTh = comp.type === 'dc_motor' || comp.type === 'bulb' ? 18 : comp.type === 'resistor' ? 95 : 130;
  const estTempC = Math.min(185, 25 + pW * rTh);
  const vDrop = rt?.voltageDrop ?? 0;
  const iMa = (rt?.current ?? 0) * 1000;

  const paramControlsHtml = def.paramSchemas
    .map((sc) => {
      const curVal = comp.params[sc.key] ?? def.defaultParams[sc.key];
      if (sc.type === 'boolean') {
        return `
          <label class="ind-toggle-row" style="font-size:11.5px">
            <span>${sc.label}</span>
            <input type="checkbox" data-insp-bool="${sc.key}" ${curVal ? 'checked' : ''} />
          </label>`;
      }
      if (sc.type === 'select' && sc.options) {
        return `
          <label style="display:flex;flex-direction:column;gap:3px;font-size:11px;color:var(--ind-text-2)">
            <span>${sc.label}</span>
            <select data-insp-sel="${sc.key}" style="padding:4px 6px;border-radius:4px;border:1px solid var(--ind-border);background:var(--ind-bg-1);color:var(--ind-text-1);font-size:11px">
              ${sc.options.map((o) => `<option value="${o.value}" ${String(curVal) === o.value ? 'selected' : ''}>${o.label}</option>`).join('')}
            </select>
          </label>`;
      }
      const numVal = Number(curVal ?? 0);
      return `
        <div style="display:flex;flex-direction:column;gap:3px">
          <div style="display:flex;justify-content:space-between;font-size:11px;color:var(--ind-text-2)">
            <span>${sc.label}</span>
            <strong style="font-family:var(--font-mono);color:var(--ind-text-1)">${numVal}${sc.unit ?? ''}</strong>
          </div>
          <div style="display:flex;gap:6px;align-items:center">
            ${
              sc.min !== undefined && sc.max !== undefined
                ? `<input type="range" data-insp-rng="${sc.key}" min="${sc.min}" max="${sc.max}" step="${sc.step ?? 1}" value="${numVal}" style="flex:1" />`
                : ''
            }
            <input type="number" data-insp-num="${sc.key}" value="${numVal}" step="${sc.step ?? 'any'}" style="width:74px;padding:3px 5px;border-radius:4px;border:1px solid var(--ind-border);background:var(--ind-bg-1);color:var(--ind-text-1);font-family:var(--font-mono);font-size:11px" />
          </div>
        </div>`;
    })
    .join('');

  const pinRowsHtml = def.pins
    .map((p) => {
      const pv = rt?.pinVoltages[p.id];
      const pi = rt?.pinCurrents?.[p.id];
      const pg = kn?.pinGuide.find((g) => g.pinId === p.id);
      return `
        <tr>
          <td><b>${p.label}</b></td>
          <td>${pv !== undefined ? `${pv.toFixed(2)}V` : '—'}</td>
          <td>${pi !== undefined ? `${(pi * 1000).toFixed(2)}mA` : '—'}</td>
          <td style="font-family:var(--font-sans);color:var(--ind-text-2)">${pg?.role ?? p.role}</td>
        </tr>`;
    })
    .join('');

  bodyEl.innerHTML = `
    <div class="cl-insp-section">
      <div style="display:flex;align-items:center;justify-content:space-between;gap:8px">
        <div>
          <div style="font-size:12.5px;font-weight:600;color:var(--ind-text-1)">${comp.label} · ${def.name}</div>
          <div style="font-size:10.5px;color:var(--ind-text-3)">${rt?.statusText ?? '就绪'}</div>
        </div>
        <div style="width:58px;height:42px;display:grid;place-items:center;background:var(--ind-bg-1);border:1px solid var(--ind-border-subtle);border-radius:4px;padding:2px">
          ${symSvg}
        </div>
      </div>

      <div class="cl-insp-kv-grid">
        <div class="cl-insp-kv"><span>端电压 ΔV</span><strong>${vDrop.toFixed(2)} V</strong></div>
        <div class="cl-insp-kv"><span>支路电流 I</span><strong>${iMa.toFixed(2)} mA</strong></div>
        <div class="cl-insp-kv"><span>实时功耗 P</span><strong>${pW >= 1 ? `${pW.toFixed(2)} W` : `${(pW * 1000).toFixed(1)} mW`}</strong></div>
        <div class="cl-insp-kv"><span>估算温升 T</span><strong style="color:${estTempC > 75 ? 'var(--ind-fault)' : estTempC > 48 ? 'var(--ind-warn)' : 'var(--ind-ok)'}">${estTempC.toFixed(1)} ℃</strong></div>
      </div>

      <div style="display:flex;flex-wrap:wrap;gap:4px">
        <button type="button" class="seg-btn" id="insp-kn">${icon('bookOpen', 12)} 元件百科</button>
        <button type="button" class="seg-btn" id="insp-kcl">${icon('activity', 12)} 查节点 KCL</button>
        <button type="button" class="seg-btn" id="insp-rot">${icon('rotateCw', 12)} 旋转</button>
        <button type="button" class="seg-btn" id="insp-dup">${icon('copy', 12)} 复制</button>
        ${canReplace ? `<button type="button" class="seg-btn" id="insp-rep">${icon('wrench', 12)} 换新件</button>` : ''}
        <button type="button" class="seg-btn danger" id="insp-del">${icon('trash', 12)} 删除</button>
      </div>
    </div>

    ${paramControlsHtml ? `<div class="cl-insp-section"><h4>参数调节</h4>${paramControlsHtml}</div>` : ''}

    <div class="cl-insp-section">
      <h4>引脚实时电位与功能</h4>
      <table class="meas-table">
        <thead><tr><th>引脚</th><th>电位</th><th>电流</th><th>功能</th></tr></thead>
        <tbody>${pinRowsHtml}</tbody>
      </table>
    </div>

    ${
      kn
        ? `<div class="cl-insp-section">
            <h4>工程要点与关联知识</h4>
            <div style="font-size:11px;color:var(--ind-text-2);line-height:1.5">${kn.plainPrinciple}</div>
            <div style="font-family:var(--font-mono);font-size:10.5px;color:var(--ind-accent);background:var(--ind-bg-1);padding:4px 6px;border-radius:3px">${kn.keyFormula}</div>
          </div>`
        : ''
    }
  `;

  bodyEl.querySelector('#insp-kn')?.addEventListener('click', () => handlers.onOpenKnowledge(comp.type));
  bodyEl.querySelector('#insp-kcl')?.addEventListener('click', () => handlers.onInspectNode(comp));
  bodyEl.querySelector('#insp-rot')?.addEventListener('click', handlers.onRotate);
  bodyEl.querySelector('#insp-dup')?.addEventListener('click', handlers.onDuplicate);
  bodyEl.querySelector('#insp-del')?.addEventListener('click', handlers.onDelete);
  bodyEl.querySelector('#insp-rep')?.addEventListener('click', () => handlers.onReplace(comp.id));

  bodyEl.querySelectorAll<HTMLInputElement>('[data-insp-bool]').forEach((chk) => {
    chk.addEventListener('change', () => handlers.onParamChange(comp, chk.dataset.inspBool!, chk.checked));
  });
  bodyEl.querySelectorAll<HTMLSelectElement>('[data-insp-sel]').forEach((sel) => {
    sel.addEventListener('change', () => handlers.onParamChange(comp, sel.dataset.inspSel!, sel.value));
  });
  bodyEl.querySelectorAll<HTMLInputElement>('[data-insp-rng]').forEach((rng) => {
    rng.addEventListener('input', () => handlers.onParamChange(comp, rng.dataset.inspRng!, Number(rng.value)));
  });
  bodyEl.querySelectorAll<HTMLInputElement>('[data-insp-num]').forEach((inp) => {
    inp.addEventListener('change', () => {
      const v = Number(inp.value);
      if (Number.isFinite(v)) handlers.onParamChange(comp, inp.dataset.inspNum!, v);
    });
  });
}
