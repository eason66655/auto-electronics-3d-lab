import type { ExperimentSpec } from '../types';
import type { DedicatedTheoryRow } from '../catalog/experimentTheoryEngine';

export interface MeasurementRecordRow {
  id: string;
  timestamp: string;
  source: 'auto' | 'manual';
  condition: string;
  dmmReading: string;
  scopeSummary: string;
  theoryRef: string;
  note: string;
}

/**
 * Exports experiment measurement table to UTF-8 BOM CSV (opens cleanly in Excel with Chinese text!).
 */
export function exportMeasurementCsv(exp: ExperimentSpec, rows: MeasurementRecordRow[]): void {
  const header = ['序号', '记录时间', '来源', '实验工况/参数', '万用表读数', '示波器测量', '理论对照', '备注'];
  const esc = (s: string) => `"${String(s ?? '').replace(/"/g, '""')}"`;
  const lines = [
    header.map(esc).join(','),
    ...rows.map((r, i) =>
      [
        String(i + 1),
        r.timestamp,
        r.source === 'auto' ? '自动采集' : '手动录入',
        r.condition,
        r.dmmReading,
        r.scopeSummary,
        r.theoryRef,
        r.note,
      ]
        .map(esc)
        .join(',')
    ),
  ];
  const blob = new Blob(['\uFEFF' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `AutoLab3D_Exp${String(exp.index).padStart(2, '0')}_测量数据.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

/**
 * Generates a print-ready, self-contained HTML Engineering Lab Report and invokes browser
 * Save-as-PDF (`window.print()`) containing:
 * - Experiment metadata, purpose & principle
 * - Embedded live 2D standard schematic PNG snapshot
 * - Embedded live 2CH oscilloscope waveform PNG snapshot
 * - Live Parametric Theory vs Simulation Error Table
 * - Student Measurement Record Table
 */
export function exportExperimentReportPdf(opts: {
  exp: ExperimentSpec;
  schematicPng: string;
  scopePng: string;
  theoryRows: DedicatedTheoryRow[];
  records: MeasurementRecordRow[];
  paramsList: { label: string; spec: string }[];
}): void {
  const { exp, schematicPng, scopePng, theoryRows, records, paramsList } = opts;
  const nowStr = new Date().toLocaleString('zh-CN');

  const theoryHtml = theoryRows
    .map(
      (r) => `
      <tr>
        <td>${r.metric}</td>
        <td><code>${r.formula}</code><br/><small>${r.substitution}</small></td>
        <td>${r.theoretical}</td>
        <td>${r.measured}</td>
        <td>${r.absError} (${r.relErrorPct})</td>
        <td>${r.withinExpectation ? '符合' : '偏离'}</td>
      </tr>`
    )
    .join('');

  const recHtml =
    records.length === 0
      ? `<tr><td colspan="6" style="text-align:center;color:#64748b">暂未录入实测记录</td></tr>`
      : records
          .map(
            (r, i) => `
          <tr>
            <td>${i + 1}</td>
            <td>${r.timestamp}</td>
            <td>${r.condition}</td>
            <td>${r.dmmReading}</td>
            <td>${r.scopeSummary}</td>
            <td>${r.note || '—'}</td>
          </tr>`
          )
          .join('');

  const paramHtml = paramsList.map((p) => `<li><b>${p.label}</b>：${p.spec}</li>`).join('');

  const html = `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8" />
<title>汽车电子实验报告 — 实验 ${String(exp.index).padStart(2, '0')} ${exp.title}</title>
<style>
  @page { size: A4; margin: 14mm; }
  body { font-family: "Microsoft YaHei", "PingFang SC", sans-serif; color: #161a20; margin: 0; padding: 20px; font-size: 12px; line-height: 1.55; }
  h1 { font-size: 18px; margin: 0 0 4px; border-bottom: 2px solid #1c6ed5; padding-bottom: 6px; }
  .meta { color: #525f70; font-size: 11px; margin-bottom: 14px; }
  h2 { font-size: 13.5px; margin: 14px 0 6px; color: #1c6ed5; border-left: 3px solid #1c6ed5; padding-left: 7px; }
  .img-grid { display: grid; grid-template-columns: 1.25fr 1fr; gap: 12px; margin: 8px 0; }
  .img-box { border: 1px solid #cbd5e1; border-radius: 4px; padding: 6px; background: #fff; }
  .img-box img { width: 100%; height: auto; display: block; }
  .img-cap { font-size: 10.5px; color: #525f70; margin-top: 4px; text-align: center; }
  table { width: 100%; border-collapse: collapse; margin-top: 6px; font-size: 11px; }
  th, td { border: 1px solid #cbd5e1; padding: 5px 6px; text-align: left; }
  th { background: #f1f5f9; font-weight: 600; }
  code { font-family: Consolas, monospace; font-size: 10.5px; }
  ul { margin: 4px 0; padding-left: 18px; columns: 2; }
  .print-bar { margin-bottom: 12px; display: flex; gap: 8px; }
  .print-bar button { padding: 6px 14px; border: 1px solid #1c6ed5; background: #1c6ed5; color: #fff; border-radius: 4px; cursor: pointer; }
  @media print { .print-bar { display: none; } body { padding: 0; } }
</style>
</head>
<body>
  <div class="print-bar">
    <button onclick="window.print()">打印 / 另存为 PDF 报告</button>
  </div>
  <h1>汽车电子技术虚拟实训报告：实验 ${String(exp.index).padStart(2, '0')} · ${exp.title}</h1>
  <div class="meta">分类：${exp.category} · 难度：${exp.difficulty} · 生成时间：${nowStr} · 平台：AutoLab 3D V3.1</div>

  <h2>一、实验目标与工作原理</h2>
  <p><b>实验目标：</b>${exp.purpose}</p>
  <p><b>工作原理：</b>${exp.principle}</p>

  <h2>二、实时 2D 标准电路原理图与双通道示波器波形</h2>
  <div class="img-grid">
    <div class="img-box"><img src="${schematicPng}" alt="2D原理图" /><div class="img-cap">图 1 · 当前实验电路标准 2D 原理图</div></div>
    <div class="img-box"><img src="${scopePng}" alt="示波器波形" /><div class="img-cap">图 2 · 双通道数字示波器实测波形</div></div>
  </div>

  <h2>三、当前电路元器件参数清单</h2>
  <ul>${paramHtml}</ul>

  <h2>四、专属理论公式计算与实时仿真误差对照</h2>
  <table>
    <thead><tr><th>观测量</th><th>理论公式与参数代入</th><th>理论计算值</th><th>实时仿真值</th><th>绝对/相对误差</th><th>结论</th></tr></thead>
    <tbody>${theoryHtml}</tbody>
  </table>

  <h2>五、实验测量数据记录表</h2>
  <table>
    <thead><tr><th>#</th><th>时间</th><th>实验工况</th><th>万用表读数</th><th>示波器测量</th><th>备注</th></tr></thead>
    <tbody>${recHtml}</tbody>
  </table>
</body>
</html>`;

  const w = window.open('', '_blank', 'width=960,height=780');
  if (w) {
    w.document.open();
    w.document.write(html);
    w.document.close();
  } else {
    // Popup blocked fallback: download self-contained printable HTML report
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `AutoLab3D_Exp${String(exp.index).padStart(2, '0')}_实验报告.html`;
    a.click();
    URL.revokeObjectURL(url);
  }
}
