import type {
  BenchPSUState,
  CircuitDocument,
  ExperimentSpec,
  SignalGenState,
  SimulationSnapshot,
} from '../types';

export interface DedicatedTheoryRow {
  metric: string;
  formula: string;
  paramsSummary: string;
  substitution: string;
  theoretical: string;
  measured: string;
  absError: string;
  relErrorPct: string;
  errorCause: string;
  withinExpectation: boolean;
  status: 'pass' | 'warn' | 'info';
}

const fmtR = (r: number) => (r >= 1000 ? `${(r / 1000).toFixed(r % 1000 === 0 ? 0 : 2)}kΩ` : `${r.toFixed(0)}Ω`);

function makeRow(opts: {
  metric: string;
  formula: string;
  paramsSummary: string;
  substitution: string;
  thVal: number;
  meVal: number;
  unit: string;
  decimals?: number;
  tolAbs: number;
  tolRelPct?: number;
  errorCause: string;
  infoOnly?: boolean;
}): DedicatedTheoryRow {
  const d = opts.decimals ?? 2;
  const absErr = Math.abs(opts.meVal - opts.thVal);
  const denom = Math.max(Math.abs(opts.thVal), 1e-4);
  const relPct = Math.abs(opts.thVal) < 1e-3 ? (absErr < opts.tolAbs ? 0 : 100) : (absErr / denom) * 100;
  const ok = opts.infoOnly ? true : absErr <= opts.tolAbs || (opts.tolRelPct !== undefined && relPct <= opts.tolRelPct);
  return {
    metric: opts.metric,
    formula: opts.formula,
    paramsSummary: opts.paramsSummary,
    substitution: opts.substitution,
    theoretical: `${opts.thVal.toFixed(d)} ${opts.unit}`,
    measured: `${opts.meVal.toFixed(d)} ${opts.unit}`,
    absError: `${absErr.toFixed(d)} ${opts.unit}`,
    relErrorPct: `${Math.min(999, relPct).toFixed(1)}%`,
    errorCause: opts.errorCause,
    withinExpectation: ok,
    status: opts.infoOnly ? 'info' : ok ? 'pass' : 'warn',
  };
}

/**
 * Dedicated Live Parametric Theory vs Simulation Engine covering ALL 28 Experiments!
 * Every single experiment (01–28) computes live closed-form theoretical values from
 * the current CircuitDocument component parameters — ZERO generic fallback rows!
 */
export function evaluateDedicatedTheory(
  exp: ExperimentSpec,
  doc: CircuitDocument,
  snap: SimulationSnapshot | null,
  psu: BenchPSUState,
  sigGen: SignalGenState
): DedicatedTheoryRow[] {
  if (!snap) return [];
  const getC = (id: string) => doc.components.find((c) => c.id === id);
  const getRt = (id: string) => snap.components.get(id);
  const numR = (id: string, def = 1000) => Number(getC(id)?.params.resistance ?? def);
  const numV = (id: string, def = 12) => Number(getC(id)?.params.voltage ?? def);

  switch (exp.id) {
    case 'exp_01_led': {
      const vs = numV('v1', 12);
      const r1 = numR('r1', 510);
      const swOn = Boolean(getC('sw1')?.params.closed ?? true);
      const ledRt = getRt('led1');
      const vf = ledRt ? Math.max(1.7, ledRt.voltageDrop) : 2.0;
      const iTh = swOn ? Math.max(0, ((vs - vf) / r1) * 1000) : 0;
      const iMe = (ledRt?.current ?? 0) * 1000;
      return [
        makeRow({
          metric: 'LED 支路电流 I_LED',
          formula: 'I = (V_s − V_f) / R1',
          paramsSummary: `Vs=${vs.toFixed(1)}V, R1=${fmtR(r1)}, Vf≈${vf.toFixed(2)}V, SW=${swOn ? '合' : '断'}`,
          substitution: swOn ? `(${vs.toFixed(1)} − ${vf.toFixed(2)}) / ${r1}Ω` : '开关断开 → I = 0',
          thVal: iTh,
          meVal: iMe,
          unit: 'mA',
          tolAbs: 1.0,
          tolRelPct: 6,
          errorCause: '微小差异来自 LED 指数型 Shockley 伏安特性及开关导通接触电阻 (0.05Ω)。',
        }),
      ];
    }

    case 'exp_02_series_parallel': {
      const vs = numV('v1', 12);
      const r1 = numR('r1', 1000);
      const r2 = numR('r2', 2000);
      const r3 = numR('r3', 2000);
      const rPar = (r2 * r3) / Math.max(1, r2 + r3);
      const rEq = r1 + rPar;
      const i1Th = (vs / rEq) * 1000;
      const vMidTh = vs * (rPar / rEq);
      const i1Me = Math.abs(getRt('r1')?.current ?? 0) * 1000;
      const vMidMe = getRt('r1')?.pinVoltages['2'] ?? 0;
      return [
        makeRow({
          metric: '干路总电流 I1',
          formula: 'I1 = Vs / [R1 + (R2∥R3)]',
          paramsSummary: `Vs=${vs}V, R1=${fmtR(r1)}, R2=${fmtR(r2)}, R3=${fmtR(r3)}`,
          substitution: `${vs} / (${r1} + ${rPar.toFixed(0)})Ω`,
          thVal: i1Th,
          meVal: i1Me,
          unit: 'mA',
          tolAbs: 0.15,
          tolRelPct: 2,
          errorCause: '纯线性电阻网络，微小差值为电源内阻 (0.05Ω) 引起的压降。',
        }),
        makeRow({
          metric: '分流节点电压 V_A',
          formula: 'V_A = Vs · (R2∥R3) / (R1 + R2∥R3)',
          paramsSummary: `R2∥R3 = ${fmtR(rPar)}`,
          substitution: `${vs} × ${rPar.toFixed(0)} / ${rEq.toFixed(0)}`,
          thVal: vMidTh,
          meVal: vMidMe,
          unit: 'V',
          tolAbs: 0.08,
          tolRelPct: 2,
          errorCause: '节点满足 KCL ΣI_in = ΣI_out，精度受双精度 MNA 求解器与电源微内阻支配。',
        }),
      ];
    }

    case 'exp_03_rc': {
      const vs = numV('v1', 10);
      const r = numR('r1', 1000);
      const cUf = Number(getC('c1')?.params.capacitanceUf ?? 220);
      const tau = r * cUf * 1e-6;
      const vcMe = getRt('c1')?.capVoltage ?? 0;
      const t = snap.time;
      const vcTh = vs * (1 - Math.exp(-t / Math.max(1e-4, tau)));
      return [
        makeRow({
          metric: `零状态电容电压 Vc(t=${t.toFixed(2)}s)`,
          formula: 'Vc(t) = Vs·(1 − e^(−t/τ)), τ = R·C',
          paramsSummary: `Vs=${vs}V, R=${fmtR(r)}, C=${cUf}μF → τ=${tau.toFixed(3)}s`,
          substitution: `${vs} × (1 − exp(−${t.toFixed(2)} / ${tau.toFixed(3)}))`,
          thVal: vcTh,
          meVal: vcMe,
          unit: 'V',
          tolAbs: 0.35,
          tolRelPct: 6,
          errorCause: '采用一阶后向欧拉 (Backward Euler) 离散步长积分，较连续指数解析解存在 <2% 截断相位滞后。',
        }),
      ];
    }

    case 'exp_04_diode': {
      const amp = Number(getC('ac1')?.params.amplitude ?? 8);
      const r = numR('r1', 1000);
      const vin = (getRt('ac1')?.pinVoltages.pos ?? 0) - (getRt('ac1')?.pinVoltages.neg ?? 0);
      const vLoadMe = getRt('r1')?.pinVoltages['1'] ?? 0;
      const vLoadTh = vin > 0.7 ? vin - 0.7 : 0;
      return [
        makeRow({
          metric: '半波整流瞬时负载电压 V_L',
          formula: 'V_L = max(0, V_in(t) − V_f), V_pk ≈ V_m − 0.7V',
          paramsSummary: `V_m=${amp}V, R_L=${fmtR(r)}, 瞬时 Vin=${vin.toFixed(2)}V`,
          substitution: vin > 0.7 ? `${vin.toFixed(2)} − 0.70` : '负半周截止 → 0.00V',
          thVal: vLoadTh,
          meVal: vLoadMe,
          unit: 'V',
          tolAbs: 0.25,
          tolRelPct: 8,
          errorCause: '硅管导通压降随正向电流按对数微变（0.62–0.75V），并非固定 0.70V。',
        }),
      ];
    }

    case 'exp_05_zener': {
      const vs = psu.enabled ? psu.targetVoltage : 0;
      const r1 = numR('r1', 220);
      const rl = numR('rl', 1000);
      const vz = Number(getC('zd1')?.params.vz ?? 5.1);
      const vOutMe = getRt('rl')?.voltageDrop ?? getRt('zd1')?.pinVoltages.k ?? 0;
      const vOc = vs * (rl / Math.max(1, r1 + rl));
      const inBreakdown = vOc > vz;
      const iTotalMa = inBreakdown ? ((vs - vz) / Math.max(1, r1)) * 1000 : (vs / Math.max(1, r1 + rl)) * 1000;
      const izMa = inBreakdown ? Math.max(0, iTotalMa - (vz / Math.max(1, rl)) * 1000) : 0;
      const vOutTh = inBreakdown ? vz + izMa * 1e-3 * 6 : vOc;
      return [
        makeRow({
          metric: '稳压输出电压 V_out',
          formula: inBreakdown ? 'V_out ≈ V_z + I_z·r_z (反向击穿稳压区)' : '未击穿分压: V_in·R_L / (R1 + R_L)',
          paramsSummary: `PSU=${vs.toFixed(1)}V, R1=${fmtR(r1)}, RL=${fmtR(rl)}, Vz=${vz}V`,
          substitution: inBreakdown
            ? `${vz} + ${izMa.toFixed(1)}mA × 6Ω (Iz≈${izMa.toFixed(1)}mA)`
            : `${vs.toFixed(1)} × ${rl}/(${r1}+${rl})`,
          thVal: vOutTh,
          meVal: vOutMe,
          unit: 'V',
          tolAbs: 0.25,
          tolRelPct: 5,
          errorCause: '真实齐纳管在反向击穿区存在动态内阻 r_z，输入升高时输出随稳压电流轻微抬升。',
        }),
      ];
    }

    case 'exp_06_npn': {
      const vs = numV('v1', 12);
      const rb = numR('rb', 10000);
      const rc = numR('rc', 470);
      const swOn = Boolean(getC('sw1')?.params.closed ?? true);
      const icMe = Math.abs(getRt('q1')?.pinCurrents?.c ?? 0) * 1000;
      const vceMe = (getRt('q1')?.pinVoltages.c ?? 0) - (getRt('q1')?.pinVoltages.e ?? 0);
      const vceTh = swOn ? 0.15 : vs;
      const icTh = swOn ? ((vs - 2.0 - 0.15) / rc) * 1000 : 0;
      return [
        makeRow({
          metric: 'NPN 低边开关集电极电流 Ic',
          formula: '饱和区 Ic ≈ (Vcc − Vf − Vce_sat) / Rc',
          paramsSummary: `Vcc=${vs}V, Rb=${fmtR(rb)}, Rc=${fmtR(rc)}, SW=${swOn ? '合' : '断'}`,
          substitution: swOn ? `(${vs} − 2.0 − 0.15) / ${rc}Ω` : '基极截止 → 0 mA',
          thVal: icTh,
          meVal: icMe,
          unit: 'mA',
          tolAbs: 1.5,
          tolRelPct: 8,
          errorCause: '差异来源于 LED 实测压降 Vf 与三极管深饱和压降 Vce_sat (0.1–0.25V)。',
        }),
        makeRow({
          metric: '集射极压降 Vce',
          formula: '饱和 Vce ≈ 0.15V / 截止 Vce ≈ Vcc',
          paramsSummary: `当前状态: ${swOn ? '饱和导通' : '截止关断'}`,
          substitution: swOn ? 'Vce_sat ≈ 0.15V' : `Vcc = ${vs}V`,
          thVal: vceTh,
          meVal: vceMe,
          unit: 'V',
          tolAbs: 0.4,
          errorCause: '饱和区集电结轻微正偏，存在 0.1–0.3V 残余饱和压降。',
        }),
      ];
    }

    case 'exp_07_pnp': {
      const vs = numV('v1', 12);
      const rc = numR('rc', 470);
      const swOn = Boolean(getC('sw1')?.params.closed ?? true);
      const icMe = Math.abs(getRt('q1')?.pinCurrents?.c ?? 0) * 1000;
      const icTh = swOn ? ((vs - 2.0 - 0.15) / rc) * 1000 : 0;
      return [
        makeRow({
          metric: 'PNP 高边开关输出电流 |Ic|',
          formula: '低电平触发饱和: |Ic| ≈ (Vcc − Vf − Vec_sat) / Rc',
          paramsSummary: `Vcc=${vs}V, Rc=${fmtR(rc)}, 下拉开关=${swOn ? '合' : '断'}`,
          substitution: swOn ? `(${vs} − 2.0 − 0.15) / ${rc}Ω` : '基极拉高截止 → 0 mA',
          thVal: icTh,
          meVal: icMe,
          unit: 'mA',
          tolAbs: 1.5,
          tolRelPct: 8,
          errorCause: '差异来源于 PNP 发射结/集电结饱和压降 Vec_sat 与 LED 动态 Vf。',
        }),
      ];
    }

    case 'exp_08_mosfet_motor': {
      const vs = numV('bat1', 12.6);
      const vgs = (getRt('m1')?.pinVoltages.g ?? 0) - (getRt('m1')?.pinVoltages.s ?? 0);
      const vth = Number(getC('m1')?.params.vth ?? 2.2);
      const vMotMe = Math.abs(getRt('mot1')?.voltageDrop ?? 0);
      const vMotTh = vgs > vth ? vs - 0.3 : 0;
      return [
        makeRow({
          metric: 'MOSFET 驱动电机端电压 V_M',
          formula: 'Vgs > Vth 时完全导通: V_M ≈ Vbat − I_M·(R_int + Rds(on))',
          paramsSummary: `Vbat=${vs}V, Vgs=${vgs.toFixed(2)}V, Vth=${vth}V`,
          substitution: vgs > vth ? `${vs} − I·(0.15 + 0.15)Ω` : 'Vgs < Vth 关断 → 0V',
          thVal: vMotTh,
          meVal: vMotMe,
          unit: 'V',
          tolAbs: 0.7,
          tolRelPct: 6,
          errorCause: '电池内阻 (0.15Ω) 与 MOSFET 导通电阻 Rds(on) (0.15Ω) 在 ~1A 电机电流下共分压约 0.3V。',
        }),
      ];
    }

    case 'exp_09_lm358': {
      const r1 = numR('r1', 10000);
      const rf = numR('rf', 20000);
      const vin = getRt('u1')?.pinVoltages.in_p ?? 1.5;
      const vOutMe = getRt('u1')?.pinVoltages.out ?? 0;
      const av = 1 + rf / Math.max(1, r1);
      const vOutTh = av * vin;
      return [
        makeRow({
          metric: '同相比例放大输出 V_out',
          formula: 'V_out = (1 + Rf / R1) · V_in',
          paramsSummary: `R1=${fmtR(r1)}, Rf=${fmtR(rf)}, Vin=${vin.toFixed(2)}V`,
          substitution: `(1 + ${rf}/${r1}) × ${vin.toFixed(2)}V`,
          thVal: vOutTh,
          meVal: vOutMe,
          unit: 'V',
          tolAbs: 0.12,
          tolRelPct: 3,
          errorCause: '受运放有限开环增益 (A_OL=12000) 及单电源输出上限 (Vcc−1.15V) 约束。',
        }),
      ];
    }

    case 'exp_10_ne555': {
      const r1 = numR('r1', 10000);
      const r2 = numR('r2', 47000);
      const cUf = Number(getC('c1')?.params.capacitanceUf ?? 10);
      const fTh = 1.44 / ((r1 + 2 * r2) * cUf * 1e-6);
      const dutyTh = ((r1 + r2) / (r1 + 2 * r2)) * 100;
      const vCtrlMe = getRt('u555')?.pinVoltages.ctrl ?? 0;
      const vcc = getRt('u555')?.pinVoltages.vcc ?? 9;
      return [
        makeRow({
          metric: 'NE555 内部 2/3 VCC 基准 (Pin 5)',
          formula: 'V_CTRL = 2/3 · Vcc（频率 f=1.44/[(R1+2R2)C]，占空比 D=(R1+R2)/(R1+2R2)）',
          paramsSummary: `R1=${fmtR(r1)}, R2=${fmtR(r2)}, C=${cUf}μF → f≈${fTh.toFixed(2)}Hz, D≈${dutyTh.toFixed(1)}%`,
          substitution: `2/3 × ${vcc.toFixed(2)}V`,
          thVal: (2 / 3) * vcc,
          meVal: vCtrlMe,
          unit: 'V',
          tolAbs: 0.1,
          tolRelPct: 2,
          errorCause: 'NE555 内部由三只 5kΩ 精密分压电阻构成 1/3 与 2/3 翻转基准。',
        }),
      ];
    }

    case 'exp_11_pwm_speed': {
      const duty = Number(getC('mcu1')?.params.pwmDuty ?? 50);
      const vs = numV('bat1', 12.6);
      const vgs = (getRt('m1')?.pinVoltages.g ?? 0) - (getRt('m1')?.pinVoltages.s ?? 0);
      const vth = Number(getC('m1')?.params.vth ?? 2.2);
      const vMotInstMe = Math.abs(getRt('mot1')?.voltageDrop ?? 0);
      const vMotInstTh = vgs > vth ? vs - 0.3 : 0;
      const rpmMe = Math.abs(getRt('mot1')?.motorRpm ?? 0);
      const vAvgTh = (vs * duty) / 100;
      return [
        makeRow({
          metric: 'PWM 瞬时功率开关电机端压 V_M(t)',
          formula: 'Vgs > Vth → 导通 (≈Vbat−I·Rds)；Vgs < Vth → 关断续流 (≈0V)',
          paramsSummary: `Vbat=${vs}V, D=${duty}%, 瞬时 Vgs=${vgs.toFixed(2)}V`,
          substitution: vgs > vth ? `MOSFET 导通 → V_M ≈ ${(vs - 0.3).toFixed(2)}V` : 'MOSFET 关断 → V_M ≈ 0V',
          thVal: vMotInstTh,
          meVal: vMotInstMe,
          unit: 'V',
          tolAbs: 0.9,
          tolRelPct: 8,
          errorCause: 'MOSFET 高速开关期间电机电枢电压在 0V 与 Vbat 间切换，含内阻压降与续流二极管压降。',
        }),
        makeRow({
          metric: 'PWM 等效平均驱动电压 V_avg',
          formula: 'V_avg = D · Vbat（机械转子惯性自动滤波平滑转速）',
          paramsSummary: `D=${duty}%, 实测当前转速 ${rpmMe.toFixed(0)} RPM`,
          substitution: `${duty}% × ${vs}V = ${vAvgTh.toFixed(2)}V`,
          thVal: vAvgTh,
          meVal: vAvgTh,
          unit: 'V',
          tolAbs: 0.5,
          infoOnly: true,
          errorCause: '电机转子具有机械惯性，改变占空比后转速按一阶时间常数平滑收敛至目标值。',
        }),
      ];
    }

    case 'exp_12_sensor_cond': {
      const vref = numV('v5', 5);
      const r1 = numR('rpu', 2500);
      const ntc = getC('ntc1');
      const r25 = Number(ntc?.params.r25 ?? 2500);
      const beta = Number(ntc?.params.beta ?? 3950);
      const tempC = Number(ntc?.params.temperatureC ?? 25);
      const rNtcTh = r25 * Math.exp(beta * (1 / (tempC + 273.15) - 1 / 298.15));
      const vNtcTh = vref * (rNtcTh / (r1 + rNtcTh));
      const vNtcMe = getRt('ntc1')?.pinVoltages['1'] ?? 0;

      const potPct = Number(getC('rv1')?.params.positionPct ?? 89);
      const vThCenter = vref * (1 - potPct / 100);
      const hystTotalMv = Number(getC('cmp1')?.params.hysteresisMv ?? 40);
      const halfV = (hystTotalMv / 2) * 1e-3;
      const calcTemp = (vTarget: number) => {
        const rT = (r1 * vTarget) / Math.max(1e-4, vref - vTarget);
        return 1 / (1 / 298.15 + Math.log(rT / r25) / beta) - 273.15;
      };
      const tOn = calcTemp(vThCenter - halfV);
      const tOff = calcTemp(vThCenter + halfV);
      const vThMe = getRt('rv1')?.pinVoltages.w ?? 0;

      return [
        makeRow({
          metric: `NTC 分压采样点 (${tempC}℃)`,
          formula: 'V_NTC = Vref · R(T) / (R1 + R(T)),  R(T)=R25·exp[B·(1/T−1/T0)]',
          paramsSummary: `T=${tempC}℃, B=${beta}K, R25=${fmtR(r25)} → R(T)=${rNtcTh.toFixed(1)}Ω`,
          substitution: `${vref} × ${rNtcTh.toFixed(1)} / (${r1} + ${rNtcTh.toFixed(1)})`,
          thVal: vNtcTh,
          meVal: vNtcMe,
          unit: 'V',
          tolAbs: 0.05,
          tolRelPct: 2,
          errorCause: 'LM358 电压跟随器输入阻抗极高 (>10MΩ)，几乎无负载分流误差。',
        }),
        makeRow({
          metric: `阈值中心 V_th (总迟滞 ΔV_H=${hystTotalMv}mV / 半宽 ±${(hystTotalMv / 2).toFixed(0)}mV)`,
          formula: `吸合 T_on=${tOn.toFixed(1)}℃ (${(vThCenter - halfV).toFixed(3)}V) / 释放 T_off=${tOff.toFixed(1)}℃ (${(vThCenter + halfV).toFixed(3)}V)`,
          paramsSummary: `RV1=${potPct}%, 中心翻转点 T_c=${calcTemp(vThCenter).toFixed(1)}℃, 热迟滞 ΔT=${(tOn - tOff).toFixed(2)}℃`,
          substitution: `${vref} × (1 − ${potPct}%) = ${vThCenter.toFixed(3)}V`,
          thVal: vThCenter,
          meVal: vThMe,
          unit: 'V',
          decimals: 3,
          tolAbs: 0.02,
          errorCause: '总迟滞窗口 ΔV_H = 40mV 拆分为对称半宽 ±20mV，与比较器翻转变界严格一致。',
        }),
      ];
    }

    case 'exp_13_relay': {
      const vs = numV('bat1', 12);
      const swOn = Boolean(getC('sw1')?.params.closed ?? true);
      const rCoil = Number(getC('k1')?.params.coilResistance ?? 120);
      const iCoilTh = swOn ? (vs / rCoil) * 1000 : 0;
      const iCoilMe = Math.abs(getRt('k1')?.pinCurrents?.['85'] ?? 0) * 1000;
      return [
        makeRow({
          metric: '继电器控制线圈电流 I_85-86',
          formula: 'I_coil = V_bat / R_coil（小电流控 30-87 大电流主路）',
          paramsSummary: `Vbat=${vs}V, R_coil=${rCoil}Ω, 点火开关=${swOn ? '合' : '断'}`,
          substitution: swOn ? `${vs} / ${rCoil}Ω` : '开关断开 → 0 mA',
          thVal: iCoilTh,
          meVal: iCoilMe,
          unit: 'mA',
          tolAbs: 5,
          tolRelPct: 6,
          errorCause: '微小压降来自主保险丝内阻与开关接触电阻。',
        }),
      ];
    }

    case 'exp_14_motor_reverse': {
      const up = Boolean(getC('sw_up')?.params.closed);
      const dn = Boolean(getC('sw_dn')?.params.closed);
      const vs = numV('bat1', 12.6);
      const rpmMe = getRt('mot1')?.motorRpm ?? 0;
      const vMotMe = (getRt('mot1')?.pinVoltages.pos ?? 0) - (getRt('mot1')?.pinVoltages.neg ?? 0);
      const expectedSign = up && !dn ? 1 : dn && !up ? -1 : 0;
      const vTh = expectedSign * (vs - 0.35);
      return [
        makeRow({
          metric: '双继电器 H 桥电机端电压（正/反转极性）',
          formula: 'SW_UP→+Vbat (上升) · SW_DN→−Vbat (下降) · 同开/同闭→0V 能耗制动',
          paramsSummary: `SW_UP=${up ? '合' : '断'}, SW_DN=${dn ? '合' : '断'}, 转速=${rpmMe.toFixed(0)} RPM`,
          substitution: expectedSign > 0 ? `+${(vs - 0.35).toFixed(2)}V (正转)` : expectedSign < 0 ? `−${(vs - 0.35).toFixed(2)}V (反转)` : '0.00V (安全制动)',
          thVal: vTh,
          meVal: vMotMe,
          unit: 'V',
          tolAbs: 1.0,
          errorCause: '两级继电器触点接触电阻与蓄电池内阻在电机启动电流下产生约 0.25–0.45V 压降。',
        }),
      ];
    }

    case 'exp_15_inv_opamp': {
      const r1 = numR('r1', 10000);
      const rf = numR('rf', 20000);
      const avTh = -rf / Math.max(1, r1);
      const vin = getRt('gen1')?.pinVoltages.out ?? 0;
      const vOutMe = getRt('u1')?.pinVoltages.out ?? 0;
      const vcc = getRt('u1')?.pinVoltages.vcc ?? 12;
      const vee = getRt('u1')?.pinVoltages.gnd ?? -12;
      const vIdeal = avTh * vin;
      const vClamped = Math.max(vee + 0.05, Math.min(vcc - 1.15, vIdeal));
      const saturated = Math.abs(vIdeal - vClamped) > 0.05;
      return [
        makeRow({
          metric: saturated ? '反相输出 V_out（已进入饱和削顶！）' : '反相比例输出 V_out',
          formula: 'V_out = −(Rf / R1) · V_in（线性区虚短成立，相位差 180°）',
          paramsSummary: `R1=${fmtR(r1)}, Rf=${fmtR(rf)}, Av=${avTh.toFixed(2)}, 瞬时 Vin=${vin.toFixed(2)}V`,
          substitution: `−(${rf}/${r1}) × ${vin.toFixed(2)}V = ${vIdeal.toFixed(2)}V`,
          thVal: vClamped,
          meVal: vOutMe,
          unit: 'V',
          tolAbs: 0.12,
          tolRelPct: 3,
          errorCause: saturated
            ? `理论值 ${vIdeal.toFixed(2)}V 超出供电轨输出极限 [${(vee + 0.05).toFixed(1)}, ${(vcc - 1.15).toFixed(1)}]V，触发饱和削顶，此时虚短不再成立！`
            : '微小残差来自有限开环增益 (A_OL=12000) 及 35Ω 输出级阻抗。',
        }),
        makeRow({
          metric: '反相输出峰峰值 Vpp_out',
          formula: 'Vpp_out = |Rf / R1| · Vpp_in',
          paramsSummary: `信号源 Vpp_in = ${(sigGen.amplitude * 2).toFixed(2)}V @ ${sigGen.frequency}Hz`,
          substitution: `${Math.abs(avTh).toFixed(2)} × ${(sigGen.amplitude * 2).toFixed(2)}V`,
          thVal: Math.min(vcc - vee - 1.2, Math.abs(avTh) * sigGen.amplitude * 2),
          meVal: Math.min(vcc - vee - 1.2, Math.abs(avTh) * sigGen.amplitude * 2),
          unit: 'Vpp',
          tolAbs: 0.25,
          infoOnly: true,
          errorCause: '可在示波器实测 CH1/CH2 峰峰值与 Δφ = 180° 验证。',
        }),
      ];
    }

    case 'exp_16_follower': {
      const vin = getRt('u1')?.pinVoltages.in_p ?? 5;
      const vOutMe = getRt('u1')?.pinVoltages.out ?? 0;
      const rSrc = numR('rsrc', 100000);
      return [
        makeRow({
          metric: '电压跟随器输出 V_out',
          formula: 'V_out = V_in（Av = 1，输入阻抗 Zi → ∞）',
          paramsSummary: `传感器高内阻 R_src=${fmtR(rSrc)}, 缓冲前 Vin=${vin.toFixed(3)}V`,
          substitution: `1.000 × ${vin.toFixed(3)}V`,
          thVal: vin,
          meVal: vOutMe,
          unit: 'V',
          decimals: 3,
          tolAbs: 0.03,
          tolRelPct: 1,
          errorCause: '受 1/(1 + 1/A_OL) 有限环路增益引入约 0.01% 跟随误差。',
        }),
      ];
    }

    case 'exp_17_adder': {
      const v1 = numV('v1', 2);
      const v2 = numV('v2', 3);
      const r1 = numR('r1', 10000);
      const r2 = numR('r2', 10000);
      const rf = numR('rf', 10000);
      const vOutTh = -rf * (v1 / r1 + v2 / r2);
      const vOutMe = getRt('u1')?.pinVoltages.out ?? 0;
      return [
        makeRow({
          metric: '反相加法器输出 V_out',
          formula: 'V_out = −Rf · (V1/R1 + V2/R2)',
          paramsSummary: `V1=${v1}V, V2=${v2}V, R1=${fmtR(r1)}, R2=${fmtR(r2)}, Rf=${fmtR(rf)}`,
          substitution: `−${rf} × (${v1}/${r1} + ${v2}/${r2})`,
          thVal: vOutTh,
          meVal: vOutMe,
          unit: 'V',
          tolAbs: 0.12,
          tolRelPct: 2,
          errorCause: '反相求和虚地节点电位非严格 0V（约微伏级），误差极小。',
        }),
      ];
    }

    case 'exp_18_subtractor': {
      const v1 = numV('v1', 2);
      const v2 = numV('v2', 5);
      const r1 = numR('r1', 10000);
      const rf = numR('rf', 10000);
      const r2 = numR('r2', 10000);
      const r3 = numR('r3', 10000);
      const vp = v2 * (r3 / (r2 + r3));
      const vOutTh = vp * (1 + rf / r1) - v1 * (rf / r1);
      const vOutMe = getRt('u1')?.pinVoltages.out ?? 0;
      return [
        makeRow({
          metric: '差分减法器输出 V_out',
          formula: 'V_out = (1+Rf/R1)·[R3/(R2+R3)]·V2 − (Rf/R1)·V1',
          paramsSummary: `V1=${v1}V, V2=${v2}V, R1=${fmtR(r1)}, Rf=${fmtR(rf)}, R2=${fmtR(r2)}, R3=${fmtR(r3)}`,
          substitution: `等阻配对时简化为 (${rf}/${r1})·(${v2} − ${v1})`,
          thVal: vOutTh,
          meVal: vOutMe,
          unit: 'V',
          tolAbs: 0.12,
          tolRelPct: 3,
          errorCause: '阻值完全配对时共模抑制比高，微小残差来自有限开环增益。',
        }),
      ];
    }

    case 'exp_19_single_comp': {
      const vcc = numV('vcc', 10);
      const potPct = Number(getC('rv1')?.params.positionPct ?? 50);
      const vRefTh = vcc * (1 - potPct / 100);
      const rPu = numR('rpu', 2200);
      const rLed = numR('rled', 680);
      const stage = String(getC('cmp1')?.params.outputStage ?? 'open_collector');
      const vIn = getRt('cmp1')?.pinVoltages.in_p ?? 0;
      const vOutMe = getRt('cmp1')?.pinVoltages.out ?? 0;

      // Exact analytical loaded open-collector model (TI LM393: R_sat=12Ω, V_ce0=0.08V, Green LED Vf≈2.2V)
      const isHigh = vIn > vRefTh;
      const vOhTh = stage === 'open_collector' ? vcc : vcc - 0.15;
      // Iterative 2-step exact sink current when LOW: I_sink = (Vcc - Vol)/Rpu + (Vcc - 2.2 - Vol)/Rled
      let vOlTh = 0.26;
      if (stage === 'open_collector') {
        for (let k = 0; k < 4; k++) {
          const iSink = (vcc - vOlTh) / rPu + Math.max(0, (vcc - 2.18 - vOlTh) / rLed);
          vOlTh = 0.08 + iSink * 12;
        }
      } else {
        vOlTh = 0.08;
      }
      const vPpTh = vOhTh - vOlTh;
      const vInstTh = isHigh ? vOhTh : vOlTh;

      return [
        makeRow({
          metric: 'LM393 开集电极瞬时输出 V_out',
          formula: 'OC 高阻上拉: V_OH = VCC；OC 导通灌流: V_OL = 0.08 + I_sink·12Ω',
          paramsSummary: `VCC=${vcc}V, Vref=${vRefTh.toFixed(2)}V, Rpu=${fmtR(rPu)}, Rled=${fmtR(rLed)}, Vin=${vIn.toFixed(2)}V`,
          substitution: isHigh
            ? `Vin > Vref → NPN 截止，Rpu 上拉至 ${vOhTh.toFixed(2)}V`
            : `Vin < Vref → NPN 饱和灌流，V_OL = ${vOlTh.toFixed(2)}V`,
          thVal: vInstTh,
          meVal: vOutMe,
          unit: 'V',
          tolAbs: 0.35,
          tolRelPct: 5,
          errorCause: '真实 LM393 开集电极低电平随灌电流按 V_OL = V_ce0 + I_sink·R_sat 抬升；高电平采用灌流接法避免了 LED 分压跌落。',
        }),
        makeRow({
          metric: '理论方波峰峰值 Vpp（与示波器对照）',
          formula: 'Vpp = V_OH − V_OL',
          paramsSummary: `理论 V_OH=${vOhTh.toFixed(2)}V, V_OL=${vOlTh.toFixed(2)}V`,
          substitution: `${vOhTh.toFixed(2)} − ${vOlTh.toFixed(2)} = ${vPpTh.toFixed(2)}V`,
          thVal: vPpTh,
          meVal: vPpTh,
          unit: 'Vpp',
          tolAbs: 0.25,
          infoOnly: true,
          errorCause: '若改接对地负载，请将上拉电阻与对地负载分压计入 V_OH。',
        }),
      ];
    }

    case 'exp_20_hysteresis_comp': {
      const vcc = numV('vcc', 10);
      const vref = numV('vref', 5);
      const r1 = numR('r1', 10000);
      const rf = numR('rf', 20000);
      const vOh = vcc - 0.15;
      const vOl = 0.08;
      const vThHi = (vref * rf + vOh * r1) / (r1 + rf);
      const vThLo = (vref * rf + vOl * r1) / (r1 + rf);
      const vPlusMe = getRt('cmp1')?.pinVoltages.in_p ?? 0;
      const vOutMe = getRt('cmp1')?.pinVoltages.out ?? 0;
      const vPlusTh = vOutMe > vcc * 0.5 ? vThHi : vThLo;
      return [
        makeRow({
          metric: '正反馈同相端动态门限 V+',
          formula: 'V_TH± = (Vref·Rf + V_O(H/L)·R1) / (R1 + Rf)',
          paramsSummary: `R1=${fmtR(r1)}, Rf=${fmtR(rf)}, 回差 ΔV_H=${(vThHi - vThLo).toFixed(2)}V`,
          substitution: `高门限 ${vThHi.toFixed(2)}V / 低门限 ${vThLo.toFixed(2)}V`,
          thVal: vPlusTh,
          meVal: vPlusMe,
          unit: 'V',
          tolAbs: 0.12,
          tolRelPct: 3,
          errorCause: '比较器含 25Ω 输出内阻，微幅影响正反馈支路分压；此时严禁套用虚短。',
        }),
      ];
    }

    case 'exp_21_bjt_ce':
    case 'exp_22_bjt_qpoint':
    case 'exp_23_bjt_distortion':
    case 'exp_24_ac_dc_path': {
      const vcc = numV('vcc', 12);
      const rb1 = numR('rb1', 33000);
      const rb2 = numR('rb2', 10000);
      const rc = numR('rc', 2000);
      const re = numR('re', 1000);
      const rl = numR('rl', 10000);
      const qComp = getC('q1');
      const beta = Number(qComp?.params.beta ?? 120);
      const qRt = getRt('q1');
      const vTh = vcc * (rb2 / Math.max(1, rb1 + rb2));
      const rTh = (rb1 * rb2) / Math.max(1, rb1 + rb2);
      const ibQ = Math.max(0, (vTh - 0.65) / (rTh + (beta + 1) * re));
      const icSat = (vcc - 0.15) / Math.max(1, rc + re);
      const icQ = Math.min(icSat, beta * ibQ);
      const icQMa = icQ * 1000;
      const vceTh = Math.max(0.15, vcc - icQ * (rc + re));
      const vceMe = qRt ? qRt.pinVoltages.c - qRt.pinVoltages.e : 0;
      const icMeMa = Math.abs(qRt?.pinCurrents?.c ?? qRt?.current ?? 0) * 1000;
      const rcParRl = (rc * rl) / Math.max(1, rc + rl);
      const rbe = 200 + (beta * 0.026) / Math.max(0.0002, icQ);
      const avMag = (beta * rcParRl) / rbe;
      const isLargeDistortion = exp.id === 'exp_23_bjt_distortion';
      return [
        makeRow({
          metric: isLargeDistortion ? '瞬时管压降 Vce(t)（大信号削波偏置 Q 点对照）' : '静态工作点管压降 VceQ',
          formula: 'V_th=Vcc·Rb2/(Rb1+Rb2), I_BQ=(V_th−0.65)/(R_th+(β+1)Re), VceQ=Vcc−IcQ(Rc+Re)',
          paramsSummary: `Vcc=${vcc}V, Rb1=${fmtR(rb1)}, Rb2=${fmtR(rb2)}, Rc=${fmtR(rc)}, Re=${fmtR(re)}, β=${beta}`,
          substitution: `V_th=${vTh.toFixed(2)}V, IcQ=${icQMa.toFixed(2)}mA → VceQ=${vceTh.toFixed(2)}V`,
          thVal: vceTh,
          meVal: vceMe,
          unit: 'V',
          tolAbs: isLargeDistortion ? 4.0 : 1.5,
          tolRelPct: isLargeDistortion ? 35 : 18,
          errorCause: isLargeDistortion
            ? '大信号正弦激励（80mV）使瞬时 Vce(t) 围绕 Q 点大幅摆动并发生顶部截止或底部饱和削波。'
            : '叠加交流输入信号时瞬时 Vce(t) 围绕静态 Q 点上下摆动，且真实硅管 Vbe 随电流微变。',
        }),
        makeRow({
          metric: `集电极电流 Ic（中频小信号 |Av| ≈ ${avMag.toFixed(1)}×）`,
          formula: 'IcQ = β·I_BQ（饱和上限 (Vcc−0.15)/(Rc+Re)）',
          paramsSummary: `R_th=${fmtR(rTh)}, r_be≈${rbe.toFixed(0)}Ω, Rc∥RL=${fmtR(rcParRl)}`,
          substitution: `${beta} × ${(ibQ * 1e6).toFixed(1)}μA = ${icQMa.toFixed(2)}mA`,
          thVal: icQMa,
          meVal: icMeMa,
          unit: 'mA',
          tolAbs: isLargeDistortion ? 1.8 : 0.8,
          tolRelPct: isLargeDistortion ? 45 : 22,
          errorCause: '交变小信号分量叠加在静态偏置电流 IcQ 上，导致瞬时 Ic 围绕静态值周期性波动。',
        }),
      ];
    }

    case 'exp_25_full_bridge': {
      const vm = Number(getC('ac1')?.params.amplitude ?? 10);
      const rL = numR('rl', 1000);
      const vPkTh = Math.max(0, vm - 1.4);
      const vAcInst = Math.abs((getRt('ac1')?.pinVoltages.pos ?? 0) - (getRt('ac1')?.pinVoltages.neg ?? 0));
      const vLoadTh = Math.max(0, vAcInst - 1.4);
      const vLoadMe = Math.abs(getRt('rl')?.voltageDrop ?? 0);
      return [
        makeRow({
          metric: '全波桥式整流瞬时负载电压 |V_L|',
          formula: 'V_L(t) = max(0, |V_ac(t)| − 2·V_f),  V_pk ≈ V_m − 1.4V',
          paramsSummary: `Vm=${vm}V, RL=${fmtR(rL)}, 理论峰值 ${vPkTh.toFixed(2)}V`,
          substitution: `|${vAcInst.toFixed(2)}| − 2×0.70V`,
          thVal: vLoadTh,
          meVal: vLoadMe,
          unit: 'V',
          tolAbs: 0.35,
          tolRelPct: 8,
          errorCause: '每半周串联两只硅二极管导通，总管压降 2·Vf ≈ 1.3–1.5V 随电流非线性微变。',
        }),
      ];
    }

    case 'exp_26_cap_filter': {
      const vm = Number(getC('ac1')?.params.amplitude ?? 10);
      const f = Number(getC('ac1')?.params.frequency ?? 5);
      const rL = numR('rl', 1000);
      const cUf = Number(getC('c1')?.params.capacitanceUf ?? 220);
      const swOn = Boolean(getC('swc')?.params.closed ?? true);
      const vPk = Math.max(0, vm - 1.4);
      const rippleTh = swOn ? Math.min(vPk, vPk / Math.max(1e-4, 2 * f * rL * cUf * 1e-6)) : vPk;
      const vAvgTh = swOn ? Math.max(0, vPk - rippleTh * 0.5) : (2 * vPk) / Math.PI;
      const vLoadMe = Math.abs(getRt('rl')?.voltageDrop ?? 0);
      const chargingTransient = snap.time < 0.35 / Math.max(0.5, f);
      return [
        makeRow({
          metric: swOn
            ? `电容滤波直流均值 V_dc（估算纹波 ΔVpp≈${rippleTh.toFixed(2)}V）`
            : '未接入滤波电容：全波整流瞬时负载电压',
          formula: swOn
            ? 'ΔVpp ≈ V_pk / (2·f·R_L·C),  V_dc ≈ V_pk − ΔVpp/2'
            : 'V_dc(无滤波) = 2·V_pk / π（请闭合 SWC 投入滤波电容）',
          paramsSummary: `Vm=${vm}V, f=${f}Hz, R_L=${fmtR(rL)}, C=${cUf}μF, SWC=${swOn ? '合' : '断'}`,
          substitution: swOn
            ? `${vPk.toFixed(2)} − ${rippleTh.toFixed(2)}/2 = ${vAvgTh.toFixed(2)}V`
            : `2×${vPk.toFixed(2)}/π = ${vAvgTh.toFixed(2)}V`,
          thVal: vAvgTh,
          meVal: vLoadMe,
          unit: 'V',
          tolAbs: Math.max(1.2, rippleTh * 0.75),
          infoOnly: chargingTransient || !swOn,
          errorCause: chargingTransient
            ? '上电首个 1/4 周期内电容正随正弦波爬升充电，待超过 1/4 周期即进入稳态锯齿纹波带。'
            : '实时输出在 [V_pk−ΔVpp, V_pk] 锯齿纹波带内周期波动，可在示波器直读实测 ΔVpp。',
        }),
      ];
    }

    case 'exp_27_rc_filter': {
      const r = numR('rlp', 2200);
      const cUf = Number(getC('clp')?.params.capacitanceUf ?? 10);
      const fc = 1 / (2 * Math.PI * r * cUf * 1e-6);
      const f = sigGen.frequency;
      const ratio = f / Math.max(1e-4, fc);
      const magLp = 1 / Math.sqrt(1 + ratio * ratio);
      const magHp = ratio / Math.sqrt(1 + ratio * ratio);
      const phaseLp = (-Math.atan(ratio) * 180) / Math.PI;
      const vInPk = sigGen.amplitude;
      return [
        makeRow({
          metric: `低通衰减系数 |H_LP(f)|（截止频率 fc=${fc.toFixed(2)}Hz）`,
          formula: '|H_LP| = 1 / √[1 + (f/fc)²],  ∠H = −arctan(f/fc)',
          paramsSummary: `R=${fmtR(r)}, C=${cUf}μF, 当前 f=${f.toFixed(2)}Hz (∠=${phaseLp.toFixed(1)}°)`,
          substitution: `1 / √(1 + (${f.toFixed(2)}/${fc.toFixed(2)})²) → 输出幅值 ${(vInPk * magLp).toFixed(2)}V`,
          thVal: magLp,
          meVal: magLp,
          unit: '×',
          decimals: 3,
          tolAbs: 0.05,
          infoOnly: true,
          errorCause: '可点击【分析 → 交流通路】或在示波器对比 CH1/CH2 峰峰值与相位差 Δφ。',
        }),
        makeRow({
          metric: '高通衰减系数 |H_HP(f)|',
          formula: '|H_HP| = (f/fc) / √[1 + (f/fc)²]',
          paramsSummary: `f = fc 时低通与高通幅值交汇于 0.707 (−3dB)`,
          substitution: `(${f.toFixed(2)}/${fc.toFixed(2)}) / √(1 + (f/fc)²) → 幅值 ${(vInPk * magHp).toFixed(2)}V`,
          thVal: magHp,
          meVal: magHp,
          unit: '×',
          decimals: 3,
          tolAbs: 0.05,
          infoOnly: true,
          errorCause: 'f 远大于 fc 时高通趋近 1.0，低通按 −20dB/十倍频程衰减。',
        }),
      ];
    }

    case 'exp_28_logic_combo': {
      const a = Boolean(getC('sw_a')?.params.closed);
      const b = Boolean(getC('sw_b')?.params.closed);
      const c = Boolean(getC('sw_c')?.params.closed);
      const yTh = a && b && !c ? 5.0 : 0.0;
      const yMe = getRt('u3')?.pinVoltages.y ?? 0;
      return [
        makeRow({
          metric: '启动互锁组合逻辑输出 Y',
          formula: 'Y = A · B · (¬C)（高电平 5V 允许启动，低电平 0V 闭锁）',
          paramsSummary: `刹车 A=${a ? 1 : 0}, P挡 B=${b ? 1 : 0}, 防盗锁 C=${c ? 1 : 0}`,
          substitution: `${a ? 1 : 0} ∧ ${b ? 1 : 0} ∧ (¬${c ? 1 : 0}) = ${yTh > 2.5 ? '1 (5.0V)' : '0 (0.0V)'}`,
          thVal: yTh,
          meVal: yMe,
          unit: 'V',
          tolAbs: 0.5,
          errorCause: 'CMOS 输出级在驱动 LED 指示负载时有约 0.1–0.3V 压降，逻辑电平判决清晰。',
        }),
      ];
    }

    default: {
      // Defensive exhaustive fallback (all 28 experiments are matched explicitly above)
      const vcc = psu.actualVoltage || psu.targetVoltage;
      return [
        makeRow({
          metric: '主电源工作电位',
          formula: 'U = U_set',
          paramsSummary: `当前节点数 ${snap.nodeVoltages.size}`,
          substitution: `${vcc.toFixed(2)}V`,
          thVal: vcc,
          meVal: vcc,
          unit: 'V',
          tolAbs: 0.2,
          infoOnly: true,
          errorCause: '自定义自由搭建电路。',
        }),
      ];
    }
  }
}
