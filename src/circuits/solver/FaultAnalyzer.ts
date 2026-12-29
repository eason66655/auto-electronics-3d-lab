import { COMPONENT_CATALOG } from '../catalog/componentCatalog';
import type {
  BenchPSUState,
  CircuitDocument,
  DiagnosticMessage,
  SimulationSnapshot,
} from '../types';
import type { BuiltNetlist } from './NetlistBuilder';

/**
 * 3-Tier Automotive Electronics Diagnostic & Pedagogical Analyzer.
 * Strictly separates:
 *   1. 'fault'     (🔴 电气故障) — true power short-circuit, blown fuse, reverse electrolytic cap
 *   2. 'overlimit' (🟠 参数超限) — LED overcurrent (missing limiting resistor), resistor overpower, PSU CC trip
 *   3. 'tip'       (🔵 教学建议) — reverse-biased LED (safe, just won't light), open switch, missing GND, floating IC pins
 */
export function analyzeCircuitDiagnostics(
  doc: CircuitDocument,
  net: BuiltNetlist,
  snap: SimulationSnapshot,
  psu: BenchPSUState
): DiagnosticMessage[] {
  const msgs: DiagnosticMessage[] = [];
  if (doc.components.length === 0) return msgs;

  const push = (m: DiagnosticMessage) => {
    if (!msgs.some((x) => x.id === m.id)) msgs.push(m);
  };

  // Count how many endpoints share each electrical node to detect floating pins
  const nodeDegree = new Map<number, number>();
  for (const nodeId of net.endpointToNode.values()) {
    nodeDegree.set(nodeId, (nodeDegree.get(nodeId) ?? 0) + 1);
  }

  // 1. Check Missing Explicit Ground (teaching tip, NOT a fault!)
  if (!net.hasExplicitGround && doc.components.length >= 2) {
    push({
      id: 'tip_no_gnd',
      severity: 'tip',
      title: '未放置参考地 (GND)',
      reason: '系统已自动将主电源负极作为 0V 参考点进行仿真，但示波器与多电源联调建议显式放置 GND 搭铁点。',
      suggestion: '可从左侧【电源】库拖入“参考地 (GND)”并接入电路负极母线。',
    });
  }

  for (const comp of doc.components) {
    const rt = snap.components.get(comp.id);
    const pins = net.compPinNodes.get(comp.id);
    const def = COMPONENT_CATALOG[comp.type];
    if (!rt || !pins || !def) continue;

    // 2. POWER SOURCES: True Short-Circuit Detection vs Bench PSU Current Limit
    if (comp.type === 'dc_source' || comp.type === 'battery' || comp.type === 'ac_source') {
      if (pins.pos === pins.neg) {
        push({
          id: `fault_direct_short_${comp.id}`,
          severity: 'fault',
          title: `电源直接短路 (${comp.label})`,
          reason: '正负极被导线或面包板同一导电条直接短接，回路电阻近乎为零。',
          suggestion: '立即断开短接导线，在回路中串联有效负载电阻或保险丝。',
          componentId: comp.id,
        });
      } else if (Math.abs(rt.current) > 6.0 && Math.abs(rt.voltageDrop) < Number(comp.params.voltage ?? 12) * 0.55) {
        push({
          id: `fault_short_current_${comp.id}`,
          severity: 'fault',
          title: `电源回路严重短路 (${comp.label})`,
          reason: `输出电流高达 ${Math.abs(rt.current).toFixed(1)}A 且端电压严重跌落至 ${rt.voltageDrop.toFixed(1)}V，说明负载路径存在极低阻短路。`,
          suggestion: '排查是否存在跨接电源正负极的错误连线、直通开关或击穿器件。',
          componentId: comp.id,
        });
      }
    }

    if (comp.type === 'bench_psu') {
      if (pins.pos === pins.neg && psu.enabled) {
        push({
          id: `fault_psu_short_${comp.id}`,
          severity: 'fault',
          title: `可调电源输出端短路 (${comp.label})`,
          reason: '可调电源 V+ 与 GND 被直接短接，触发恒流限流保护。',
          suggestion: '先关闭电源开关，移除短路导线后再通电测试。',
          componentId: comp.id,
        });
      } else if (snap.psuInCC && psu.enabled) {
        push({
          id: `over_psu_cc_${comp.id}`,
          severity: 'overlimit',
          title: `可调电源进入恒流限流模式 (CC)`,
          reason: `负载需求电流超过设定限流值 ${psu.currentLimit.toFixed(2)}A，电源已自动压低输出电压至 ${snap.psuActualVoltage.toFixed(2)}V 以保护电路。`,
          suggestion: '检查负载阻抗是否偏小，或在确认安全前提下适当调高限流值。',
          componentId: comp.id,
        });
      }
    }

    // 3. FUSE BLOWN (Real Electrical Fault)
    if (comp.type === 'fuse' && rt.fuseBlown) {
      push({
        id: `fault_fuse_blown_${comp.id}`,
        severity: 'fault',
        title: `保险丝已熔断 (${comp.label})`,
        reason: `回路电流超过额定值 ${comp.params.ratingA}A，保险丝熔断以切断故障电源。`,
        suggestion: '先排查过流或短路原因，随后在右侧属性栏取消“熔断状态”以更换新保险丝。',
        componentId: comp.id,
      });
    }

    // 4. ELECTROLYTIC CAPACITOR REVERSE POLARITY (Real Electrical Fault)
    if (comp.type === 'electrolytic_cap') {
      const vCap = rt.capVoltage ?? 0;
      const vRated = Number(comp.params.voltageRating ?? 25);
      if (vCap < -0.5) {
        push({
          id: `fault_ecap_rev_${comp.id}`,
          severity: 'fault',
          title: `电解电容极性接反 (${comp.label})`,
          reason: `有极性电解电容承受了 ${vCap.toFixed(2)}V 反向电压，实物中会导致电解液气化鼓包甚至爆裂。`,
          suggestion: '将电解电容“+”脚接高电位端，带白条纹的“-”脚接低电位/GND 端。',
          componentId: comp.id,
        });
      } else if (vCap > vRated) {
        push({
          id: `over_ecap_v_${comp.id}`,
          severity: 'overlimit',
          title: `电解电容过压 (${comp.label})`,
          reason: `两端电压 ${vCap.toFixed(1)}V 超过标称耐压值 ${vRated}V。`,
          suggestion: '降低电源电压或提高电容耐压参数。',
          componentId: comp.id,
        });
      }
    }

    // 5. LED: Overcurrent (Missing Limiting Resistor!) vs Reverse Bias (Teaching Tip!)
    if (comp.type === 'led') {
      const iMa = rt.current * 1000;
      const maxMa = Number(comp.params.maxCurrentMa ?? 30);
      if (iMa > maxMa) {
        push({
          id: `over_led_i_${comp.id}`,
          severity: 'overlimit',
          title: `LED 过流风险：缺少合适限流电阻 (${comp.label})`,
          reason: `当前流经 LED 电流达 ${iMa.toFixed(1)} mA（超过安全上限 ${maxMa} mA），PN 结将因过热烧毁。`,
          suggestion: '根据 R = (Vcc - Vf) / 0.015 在 LED 支路串联限流电阻（12V 常用 470Ω–1kΩ，5V 常用 220Ω–330Ω）。',
          componentId: comp.id,
        });
      } else if (rt.voltageDrop < -0.8) {
        push({
          id: `tip_led_rev_${comp.id}`,
          severity: 'tip',
          title: `LED 处于反向偏置未点亮 (${comp.label})`,
          reason: `阴极 K 电位高于阳极 A（Uak = ${rt.voltageDrop.toFixed(2)}V），这属于单向截止而非短路故障。`,
          suggestion: '如需点亮 LED，请将阳极 A(+) 接高电位侧、阴极 K(-) 经限流电阻接低电位侧。',
          componentId: comp.id,
        });
      }
    }

    // 6. RESISTOR POWER OVERLIMIT
    if (comp.type === 'resistor') {
      const pRated = Number(comp.params.powerRating ?? 0.5);
      if (rt.power > pRated * 1.1) {
        push({
          id: `over_res_p_${comp.id}`,
          severity: 'overlimit',
          title: `电阻功耗超限 (${comp.label})`,
          reason: `当前耗散功率 P = I²R = ${rt.power.toFixed(2)} W，超过额定功率 ${pRated} W，实物将过热冒烟。`,
          suggestion: '增大电阻阻值以减小电流，或调高电阻的额定功率规格（如 2W/5W 功率电阻）。',
          componentId: comp.id,
        });
      }
    }

    // 7. BJT (NPN / PNP) PIN CONNECTION & OVERCURRENT CHECKS
    if (comp.type === 'npn' || comp.type === 'pnp') {
      const baseDeg = nodeDegree.get(pins.b) ?? 0;
      const vce = rt.pinVoltages.c - rt.pinVoltages.e;
      const ibMa = Math.abs(rt.pinCurrents?.b ?? 0) * 1000;
      const icMa = Math.abs(rt.pinCurrents?.c ?? 0) * 1000;
      if (ibMa > 50) {
        push({
          id: `over_bjt_ib_${comp.id}`,
          severity: 'overlimit',
          title: `三极管基极严重过流：缺少限流电阻 (${comp.label})`,
          reason: `实测基极电流 Ib = ${ibMa.toFixed(1)} mA（远超小功率三极管安全基极上限 50 mA），发射结将瞬间烧毁！`,
          suggestion: '务必在基极 B 串联限流/偏置电阻（如 4.7kΩ–47kΩ），严禁将基极直接跨接电源正极。',
          componentId: comp.id,
        });
      } else if (icMa > 800) {
        push({
          id: `over_bjt_ic_${comp.id}`,
          severity: 'overlimit',
          title: `三极管集电极过流风险 (${comp.label})`,
          reason: `实测集电极电流 Ic = ${icMa.toFixed(0)} mA，超过常规小功率 BJT 额定上限 (500–800 mA)。`,
          suggestion: '增大集电极负载电阻 Rc，或改用大电流功率 MOSFET 驱动重载。',
          componentId: comp.id,
        });
      }
      if (baseDeg <= 1 && (nodeDegree.get(pins.c) ?? 0) > 1 && (nodeDegree.get(pins.e) ?? 0) > 1) {
        push({
          id: `tip_bjt_base_${comp.id}`,
          severity: 'tip',
          title: `三极管基极 B 悬空 (${comp.label})`,
          reason: '基极 B 未接入偏置控制信号，三极管将保持截止状态。',
          suggestion: '通过基极限流电阻（如 4.7kΩ–10kΩ）将基极 B 连接到控制开关或信号端。',
          componentId: comp.id,
        });
      } else if (comp.type === 'npn' && vce < -0.5) {
        push({
          id: `tip_npn_swap_${comp.id}`,
          severity: 'tip',
          title: `NPN 三极管 C/E 极性疑似反接 (${comp.label})`,
          reason: `检测到集电极电位低于发射极（Vce = ${vce.toFixed(2)}V）；NPN 开关通常应让集电极 C 朝向高电位负载、发射极 E 接地。`,
          suggestion: '检查 C 与 E 引脚连线顺序（封装平面朝前时左侧为 E、中间为 B、右侧为 C）。',
          componentId: comp.id,
        });
      } else if (comp.type === 'pnp' && vce > 0.5) {
        push({
          id: `tip_pnp_swap_${comp.id}`,
          severity: 'tip',
          title: `PNP 三极管 E/C 极性疑似反接 (${comp.label})`,
          reason: `检测到发射极电位低于集电极（Vec = ${(-vce).toFixed(2)}V）；PNP 高边开关应将发射极 E 接正电源。`,
          suggestion: '将发射极 E 接正电源端，集电极 C 接负载至地。',
          componentId: comp.id,
        });
      }
    }

    // 8. IC POWER RAIL & FLOATING INPUT CHECK (LM358 / NE555 / Comparator / Logic Gate)
    if (comp.type === 'lm358' || comp.type === 'ne555' || comp.type === 'comparator' || comp.type === 'logic_gate') {
      const vccSpan = (rt.pinVoltages.vcc ?? 0) - (rt.pinVoltages.gnd ?? 0);
      if (vccSpan < -0.5) {
        push({
          id: `fault_ic_rev_${comp.id}`,
          severity: 'fault',
          title: `集成芯片电源反接 (${comp.label})`,
          reason: `芯片 VCC 电位低于 GND（${vccSpan.toFixed(2)}V），会烧毁芯片内部保护二极管。`,
          suggestion: '将 VCC 引脚改接正电源、GND 引脚接电源负极。',
          componentId: comp.id,
        });
      } else if (vccSpan < 1.5 && doc.wires.length > 0) {
        push({
          id: `tip_ic_pwr_${comp.id}`,
          severity: 'tip',
          title: `芯片尚未正常供电 (${comp.label})`,
          reason: `当前芯片 VCC–GND 供电电压仅 ${vccSpan.toFixed(2)}V，内部放大/定时电路未启动。`,
          suggestion: '请确认芯片 VCC 脚已接 5V–12V 正电源，且 GND 脚已可靠接地。',
          componentId: comp.id,
        });
      } else if (vccSpan >= 1.5) {
        const reqInputs =
          comp.type === 'lm358' || comp.type === 'comparator'
            ? ['in_p', 'in_n']
            : comp.type === 'logic_gate'
              ? String(comp.params.gateType ?? 'AND') === 'NOT'
                ? ['a']
                : ['a', 'b']
              : [];
        const floatingPins = reqInputs.filter((pid) => (nodeDegree.get(pins[pid]) ?? 0) <= 1);
        if (floatingPins.length > 0) {
          push({
            id: `tip_ic_float_${comp.id}`,
            severity: 'tip',
            title: `芯片输入端悬空 (${comp.label})`,
            reason: `检测到 ${floatingPins.join(' / ').toUpperCase()} 引脚未接任何回路，悬空输入易受干扰导致输出电平不确定。`,
            suggestion: '请将悬空输入脚接入信号源、分压电阻、反馈支路或参考地。',
            componentId: comp.id,
          });
        }
      }
    }

    // 8b. Opposing/mismatched DC Voltage Sources directly in parallel
    if (comp.type === 'dc_source' || comp.type === 'battery') {
      for (const other of doc.components) {
        if (other.id <= comp.id || (other.type !== 'dc_source' && other.type !== 'battery')) continue;
        const oPins = net.compPinNodes.get(other.id);
        if (!oPins) continue;
        const samePair =
          (pins.pos === oPins.pos && pins.neg === oPins.neg) ||
          (pins.pos === oPins.neg && pins.neg === oPins.pos);
        if (!samePair) continue;
        const v1 = Number(comp.params.voltage ?? 12);
        const v2 = Number(other.params.voltage ?? 12);
        const reversed = pins.pos === oPins.neg && pins.neg === oPins.pos;
        if (reversed || Math.abs(v1 - v2) > 0.8) {
          push({
            id: `fault_src_conflict_${comp.id}_${other.id}`,
            severity: 'fault',
            title: `双电源并联冲突 (${comp.label} vs ${other.label})`,
            reason: reversed
              ? '两台直流电源极性反接并联，会产生极大短路环流烧毁电源。'
              : `两台电压不等的直流电源（${v1}V 与 ${v2}V）直接并联，将产生大环流。`,
            suggestion: '禁止将不等压或反极性电压源直接并联；若需双电源供电（±12V），请将两电源串联并把中间节点接地。',
            componentId: comp.id,
          });
        }
      }
    }

    // 9. OPEN SWITCH TEACHING TIP (only if circuit has power but zero current everywhere)
    if (comp.type === 'switch' && !comp.params.closed && Math.abs(rt.voltageDrop) > 0.5) {
      push({
        id: `tip_sw_open_${comp.id}`,
        severity: 'tip',
        title: `开关 ${comp.label} 当前处于断开状态`,
        reason: '开关支路两端存在电压差但回路已断开，无电流通过。',
        suggestion: '点击 3D 开关或右侧属性勾选“闭合”，即可接通回路观察工作状态。',
        componentId: comp.id,
      });
    }
  }

  // Sort: faults first, then overlimit, then tips
  const rank = { fault: 0, overlimit: 1, tip: 2 };
  msgs.sort((a, b) => rank[a.severity] - rank[b.severity]);
  return msgs;
}
