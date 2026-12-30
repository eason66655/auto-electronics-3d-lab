import katex from 'katex';
import 'katex/dist/katex.min.css';

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

/**
 * Converts clean engineering ASCII/Unicode formula segments into valid KaTeX LaTeX.
 * Leaves Chinese prose untouched outside math spans so CJK characters render in crisp sans-serif!
 */
function segmentToLatex(expr: string): string {
  let s = expr.trim();
  s = s
    .replace(/×/g, '\\times ')
    .replace(/·/g, '\\cdot ')
    .replace(/÷/g, '\\div ')
    .replace(/±/g, '\\pm ')
    .replace(/≈/g, '\\approx ')
    .replace(/≤/g, '\\le ')
    .replace(/≥/g, '\\ge ')
    .replace(/≠/g, '\\ne ')
    .replace(/π/g, '\\pi ')
    .replace(/ω/g, '\\omega ')
    .replace(/Ω/g, '\\Omega ')
    .replace(/μ/g, '\\mu ')
    .replace(/β/g, '\\beta ')
    .replace(/τ/g, '\\tau ')
    .replace(/Δ/g, '\\Delta ')
    .replace(/φ/g, '\\varphi ')
    .replace(/°/g, '^\\circ ')
    .replace(/√\(([^)]+)\)/g, '\\sqrt{$1}')
    .replace(/√([0-9A-Za-z]+)/g, '\\sqrt{$1}')
    .replace(/([A-Za-z])_\{([^}]+)\}/g, '$1_{$2}')
    .replace(/([A-Za-z])_([A-Za-z0-9+\-]+)/g, '$1_{$2}')
    .replace(/\b(Vout|Vin|Vcc|Vee|Vref|Vbe|Vce|Vgs|Vds|Vth|Vpp|Vrms|Vavg|Vsat|Vf|Vz|Ib|Ic|Ie|Id|Rf|Rin|RL|Rc|Re|Rb|R1|R2|R3|C1|C2|fc|f0|Av|T0|R0)\b/g, (m) => {
      if (m.length <= 1) return m;
      return `${m[0]}_{\\mathrm{${m.slice(1)}}}`;
    })
    // Convert simple (A) / (B) or A / B fractions when surrounded cleanly
    .replace(/\(([^()]+)\)\s*\/\s*\(([^()]+)\)/g, '\\frac{$1}{$2}')
    .replace(/([A-Za-z0-9_{}\\.]+)\s*\/\s*\(([^()]+)\)/g, '\\frac{$1}{$2}')
    .replace(/\(([^()]+)\)\s*\/\s*([A-Za-z0-9_{}\\.]+)/g, '\\frac{$1}{$2}');
  return s;
}

/**
 * Renders mixed Chinese + engineering equation strings cleanly with KaTeX math blocks.
 * Splits clauses separated by '；' or ' · ' or '|' and applies KaTeX to mathematical expressions
 * while keeping descriptive Chinese labels readable in standard UI font.
 */
export function renderFormulaHtml(raw: string): string {
  if (!raw || !raw.trim()) return '';
  const hasCjk = /[\u4e00-\u9fff]/;

  // Split multi-clause strings (e.g. "反相增益 Av = -Rf/Rin ； 输出 Vout = Av × Vin")
  const clauses = raw.split(/(\s*[；;|]\s*)/);
  return clauses
    .map((part) => {
      if (/^\s*[；;|]\s*$/.test(part)) {
        return `<span class="math-clause-sep">·</span>`;
      }
      const trimmed = part.trim();
      if (!trimmed) return '';

      // If clause contains a prefix Chinese label before ':' or '：', render prefix as label and RHS as KaTeX!
      const colonIdx = trimmed.search(/[:：]/);
      if (colonIdx > 0 && hasCjk.test(trimmed.slice(0, colonIdx))) {
        const prefix = trimmed.slice(0, colonIdx + 1);
        const rest = trimmed.slice(colonIdx + 1).trim();
        return `<span class="math-clause"><span class="math-cn-lbl">${escapeHtml(prefix)}</span>${renderMathPiece(rest)}</span>`;
      }

      // If clause has trailing Chinese parenthetical explanation, split it out cleanly
      const parenMatch = trimmed.match(/^([^（）()]+?)\s*[（(]([^()（）]*[\u4e00-\u9fff][^()（）]*)[）)]$/);
      if (parenMatch) {
        return `<span class="math-clause">${renderMathPiece(parenMatch[1])}<span class="math-cn-note">（${escapeHtml(parenMatch[2])}）</span></span>`;
      }

      return `<span class="math-clause">${renderMathPiece(trimmed)}</span>`;
    })
    .join(' ');
}

function renderMathPiece(piece: string): string {
  const hasCjk = /[\u4e00-\u9fff]/;
  const hasMathOp = /[=<>≈±×÷·/√^_]/.test(piece);
  if (!hasMathOp) {
    return `<span class="math-cn-lbl">${escapeHtml(piece)}</span>`;
  }

  // If mixed Chinese + math without colon, isolate inline Latin/math equation spans
  if (hasCjk.test(piece)) {
    const tokens = piece.split(/([A-Za-z0-9_.\s+\-×·÷/=()^<>≈±≤≥≠πωΩμβτΔφ√°%]+=[A-Za-z0-9_.\s+\-×·÷/=()^<>≈±≤≥≠πωΩμβτΔφ√°%]+)/g);
    return tokens
      .map((tk) => {
        if (!tk.trim()) return '';
        if (!hasCjk.test(tk) && /[=]/.test(tk)) {
          return renderKatexSafe(tk);
        }
        return `<span class="math-cn-lbl">${escapeHtml(tk)}</span>`;
      })
      .join(' ');
  }

  return renderKatexSafe(piece);
}

function renderKatexSafe(expr: string): string {
  try {
    const tex = segmentToLatex(expr);
    return `<span class="math-katex-inline">${katex.renderToString(tex, {
      throwOnError: false,
      displayMode: false,
      strict: 'ignore',
    })}</span>`;
  } catch {
    return `<code class="math-fallback">${escapeHtml(expr)}</code>`;
  }
}
