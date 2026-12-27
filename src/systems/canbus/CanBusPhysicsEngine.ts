import type { CanFaultId, CanFrameLogEntry, CanTelemetry } from './canTypes';

const ECU_META: Record<'ecu_ecm' | 'ecu_abs' | 'ecu_eps' | 'ecu_bcm', { idHex: string; name: string; color: string }> = {
  ecu_ecm: { idHex: '0x100', name: 'ECM', color: '#38bdf8' },
  ecu_abs: { idHex: '0x180', name: 'ABS', color: '#34d399' },
  ecu_eps: { idHex: '0x220', name: 'EPS', color: '#fbbf24' },
  ecu_bcm: { idHex: '0x340', name: 'BCM', color: '#c084fc' },
};

// Realistic CAN 2.0A bit stream pattern (SOF=0, 11-bit ID, DLC, Data, CRC, ACK, EOF)
const BIT_PATTERN = [
  1, 1, 1, 0, // Idle -> SOF (dominant 0!)
  0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, // ID 0x100
  0, 0, 0, 0, 1, 0, 0, 0, // Control + DLC=8
  1, 0, 1, 1, 0, 0, 1, 0, 1, 1, 0, 1, 0, 0, 1, 1, // Data bits
  0, 1, 0, 1, 1, 0, 1, 0, // CRC
  0, 1, 1, 1, 1, 1, 1, 1, // ACK + EOF idle
];

/**
 * Authentic ISO 11898-2 High-Speed CAN 2.0A Physical & Protocol Layer Simulator:
 * - Differential Voltage Pair: Recessive (CAN-H = 2.5V, CAN-L = 2.5V, Vdiff = 0V),
 *   Dominant (CAN-H = 3.5V, CAN-L = 1.5V, Vdiff = 2.0V).
 * - Bus Termination Physics: R1 (120Ω) || R2 (120Ω) = 60.0Ω; 1 open -> 120.0Ω + reflection ringing!
 * - Interactive Non-Destructive Bitwise Arbitration Demo (ECM 0x100 beats BCM 0x340).
 * - Live OBD-II U-series DTC Generator & Scrolling CAN Bus Frame Monitor.
 */
export class CanBusPhysicsEngine {
  public bitrateKbps: 250 | 500 = 500;
  public manualR1Installed = true;
  public manualR2Installed = true;
  public readonly activeFaults = new Set<CanFaultId>();

  private simTime = 0;
  private bitCursor = 0;
  private frameAccum = 0;
  private frameSeq = 1;
  private txCycleIdx = 0;
  private arbTimer = 0; // >0 while arbitration slow-mo demo is running
  private recentFrames: CanFrameLogEntry[] = [];

  public telemetry: CanTelemetry;

  constructor() {
    this.telemetry = this.computeStep(0.016);
  }

  public resetState(opts?: {
    bitrateKbps?: 250 | 500;
    faults?: CanFaultId[];
    r1?: boolean;
    r2?: boolean;
  }): void {
    this.bitrateKbps = opts?.bitrateKbps ?? 500;
    this.manualR1Installed = opts?.r1 ?? true;
    this.manualR2Installed = opts?.r2 ?? true;
    this.activeFaults.clear();
    if (opts?.faults) {
      for (const f of opts.faults) {
        if (f !== 'none') this.activeFaults.add(f);
      }
    }
    this.arbTimer = 0;
    this.recentFrames = [];
    this.frameSeq = 1;
    this.telemetry = this.computeStep(0.016);
  }

  public triggerArbitration(): void {
    this.arbTimer = 3.2; // 3.2 seconds visual collision & arbitration replay!
  }

  public step(dt: number): CanTelemetry {
    const safeDt = Math.min(0.05, Math.max(0.002, dt));
    this.simTime += safeDt;
    if (this.arbTimer > 0) {
      this.arbTimer = Math.max(0, this.arbTimer - safeDt);
    }
    this.telemetry = this.computeStep(safeDt);
    return this.telemetry;
  }

  /** Automated snapshot evaluator for Work-Order multi-check verification */
  public testSnapshot(): CanTelemetry {
    const sim = new CanBusPhysicsEngine();
    sim.resetState({
      bitrateKbps: this.bitrateKbps,
      r1: this.manualR1Installed,
      r2: this.manualR2Installed,
      faults: Array.from(this.activeFaults),
    });
    let t = sim.telemetry;
    for (let i = 0; i < 20; i++) {
      t = sim.step(0.03);
    }
    return t;
  }

  private computeStep(dt: number): CanTelemetry {
    const fTermR2Open = this.activeFaults.has('term_r2_open');
    const fHShortGnd = this.activeFaults.has('can_h_short_gnd');
    const fHLShort = this.activeFaults.has('can_hl_short');
    const fAbsOpen = this.activeFaults.has('abs_branch_open');
    const fLShortBat = this.activeFaults.has('can_l_short_bat');

    const termR1Installed = this.manualR1Installed;
    const termR2Installed = this.manualR2Installed && !fTermR2Open;

    // 1. Exact OBD-II Pin 6 - Pin 14 Bus Resistance Calculation!
    let busResistanceOhm = 999999; // OL
    if (fHLShort) {
      busResistanceOhm = 0.2;
    } else if (termR1Installed && termR2Installed) {
      busResistanceOhm = 60.0;
    } else if (termR1Installed || termR2Installed) {
      busResistanceOhm = 120.0;
    }

    // 2. Bus-Off & Signal Reflection Ringing Determination
    const busOff = fHShortGnd || fHLShort || fLShortBat || (!termR1Installed && !termR2Installed);
    const ringingActive = !busOff && (!termR1Installed || !termR2Installed);

    // 3. Per-Node Online Status
    const nodeOnline = {
      ecu_ecm: !busOff,
      ecu_abs: !busOff && !fAbsOpen,
      ecu_eps: !busOff,
      ecu_bcm: !busOff,
    };

    // 4. Advance Bit Pattern & Generate Authentic Differential CAN-H / CAN-L Waveforms!
    const bitSpeed = this.bitrateKbps === 500 ? 34 : 20;
    const prevIdx = Math.floor(this.bitCursor);
    this.bitCursor = (this.bitCursor + dt * bitSpeed) % BIT_PATTERN.length;
    const curIdx = Math.floor(this.bitCursor);
    const bitFrac = this.bitCursor - curIdx;
    const bitVal = BIT_PATTERN[curIdx]; // 0 = Dominant, 1 = Recessive!
    const prevBit = BIT_PATTERN[(curIdx - 1 + BIT_PATTERN.length) % BIT_PATTERN.length];
    const edgeJustHappened = bitVal !== prevBit || curIdx !== prevIdx;

    // Signal reflection damped sinusoidal ringing when a 120-ohm terminator is missing!
    let ringOffset = 0;
    if (ringingActive) {
      const decay = Math.exp(-bitFrac * 2.8);
      ringOffset = Math.sin(bitFrac * Math.PI * 5.5) * 0.58 * decay;
    }

    let canHInstV = 2.5;
    let canLInstV = 2.5;
    let canHAvgV = 2.66;
    let canLAvgV = 2.34;

    if (fHShortGnd) {
      canHInstV = 0.02;
      canLInstV = 2.48;
      canHAvgV = 0.02;
      canLAvgV = 2.48;
    } else if (fHLShort) {
      canHInstV = 2.50;
      canLInstV = 2.50;
      canHAvgV = 2.50;
      canLAvgV = 2.50;
    } else if (fLShortBat) {
      canHInstV = 3.55;
      canLInstV = 11.82;
      canHAvgV = 3.55;
      canLAvgV = 11.82;
    } else if (busOff) {
      canHInstV = 2.5;
      canLInstV = 2.5;
      canHAvgV = 2.5;
      canLAvgV = 2.5;
    } else {
      // Healthy (or ringing 120-ohm) live differential bit stream!
      const isDominant = bitVal === 0;
      canHInstV = (isDominant ? 3.52 : 2.50) + ringOffset;
      canLInstV = (isDominant ? 1.48 : 2.50) - ringOffset;
      canHAvgV = ringingActive ? 2.74 : 2.66;
      canLAvgV = ringingActive ? 2.26 : 2.34;
    }
    const vDiffInstV = canHInstV - canLInstV;
    void edgeJustHappened;

    // 5. Generate Live CAN Bus Frame Log & Active TX Node for 3D Flying Packet Visualization
    const onlineKeys = (['ecu_ecm', 'ecu_abs', 'ecu_eps', 'ecu_bcm'] as const).filter((k) => nodeOnline[k]);
    let activeTxNode: 'ecu_ecm' | 'ecu_abs' | 'ecu_eps' | 'ecu_bcm' | null = null;
    if (onlineKeys.length > 0) {
      activeTxNode = this.arbTimer > 0 ? 'ecu_ecm' : onlineKeys[this.txCycleIdx % onlineKeys.length];
    }

    this.frameAccum += dt;
    if (this.frameAccum >= 0.24) {
      this.frameAccum = 0;
      if (busOff) {
        this.pushFrame({
          seq: this.frameSeq++,
          idHex: 'ERR',
          sender: 'BUS',
          dataHex: 'BUS-OFF / 物理层故障',
          status: 'ERR',
          color: '#fb7185',
        });
      } else if (this.arbTimer > 1.0 && this.arbTimer < 2.2) {
        this.pushFrame({
          seq: this.frameSeq++,
          idHex: '0x100',
          sender: 'ECM',
          dataHex: '仲裁胜出! (0x100 > 0x340)',
          status: 'ARB_WIN',
          color: '#38bdf8',
        });
      } else if (onlineKeys.length > 0) {
        const senderKey = onlineKeys[this.txCycleIdx % onlineKeys.length];
        this.txCycleIdx++;
        const meta = ECU_META[senderKey];
        const payloads: Record<typeof senderKey, string> = {
          ecu_ecm: '0B B8 2A 5C 00 41 18 F0',
          ecu_abs: '17 70 17 6E 17 71 00 04',
          ecu_eps: '00 84 09 C4 09 C4 12 00',
          ecu_bcm: '80 01 00 44 00 00 02 10',
        };
        this.pushFrame({
          seq: this.frameSeq++,
          idHex: meta.idHex,
          sender: meta.name,
          dataHex: payloads[senderKey],
          status: ringingActive ? 'RING' : 'OK',
          color: meta.color,
        });
      }
    }

    // 6. Authentic OBD-II U-Series Diagnostic Trouble Codes (DTCs)
    const dtcs: { code: string; desc: string }[] = [];
    if (fHShortGnd) dtcs.push({ code: 'U0073', desc: '控制模块通信总线关闭 (CAN-H 对地短路)' });
    if (fHLShort) dtcs.push({ code: 'U0073', desc: '高速 CAN 总线关闭 (CAN-H 与 CAN-L 互短)' });
    if (fLShortBat) dtcs.push({ code: 'U0073', desc: '控制模块通信总线关闭 (CAN-L 对 +12V 短路)' });
    if (!termR1Installed || !termR2Installed) {
      dtcs.push({ code: 'U0001', desc: '高速 CAN 终端阻抗异常 / 波形反射振铃 (120Ω/OL)' });
    }
    if (fAbsOpen && !busOff) {
      dtcs.push({ code: 'U0121', desc: '与防抱死制动系统 ABS 控制模块失去通信 (支线断路)' });
    }

    const busLoadPct = busOff ? 0 : ringingActive ? 68 : 32 + Math.sin(this.simTime * 1.4) * 4;
    const errorFrameRate = busOff ? 100 : ringingActive ? 42 : 0;

    // 7. 3D Test Point DC Voltages (what a real DMM measures at each physical pin!)
    const nodeDcV: Record<string, number> = {
      tp_obd_4: 0.0,
      tp_obd_6: canHAvgV,
      tp_obd_14: canLAvgV,
      tp_ecm_can: canHAvgV,
      tp_abs_can: fAbsOpen ? 0.0 : canHAvgV, // Classic branch-open signature: 0.00V on ABS stub while OBD-6 is 2.66V!
      tp_term_r2: termR2Installed ? canHAvgV : 0.0,
    };

    return {
      bitrateKbps: this.bitrateKbps,
      termR1Installed,
      termR2Installed,
      busResistanceOhm,
      busOff,
      ringingActive,
      busLoadPct,
      errorFrameRate,
      canHInstV,
      canLInstV,
      vDiffInstV,
      canHAvgV,
      canLAvgV,
      nodeOnline,
      activeTxNode,
      arbitrationActive: this.arbTimer > 0 && !busOff,
      arbitrationProgress: this.arbTimer > 0 ? 1 - this.arbTimer / 3.2 : 0,
      dtcs,
      recentFrames: [...this.recentFrames],
      nodeDcV,
    };
  }

  private pushFrame(entry: CanFrameLogEntry): void {
    this.recentFrames.unshift(entry);
    if (this.recentFrames.length > 7) this.recentFrames.pop();
  }
}
