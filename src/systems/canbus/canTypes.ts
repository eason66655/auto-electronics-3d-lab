export type CanNodeId =
  | 'ecu_ecm'
  | 'ecu_abs'
  | 'ecu_eps'
  | 'ecu_bcm'
  | 'obd_dlc'
  | 'term_r';

export type CanFaultId =
  | 'none'
  | 'term_r2_open'       // CN-01: Missing 120-ohm R2 terminator -> 120 ohm bus & signal ringing
  | 'can_h_short_gnd'    // CN-02: CAN-H shorted to GND -> CAN-H=0V, Bus Off (U0073)
  | 'can_hl_short'       // CN-03: CAN-H shorted to CAN-L -> R=0.2 ohm, Vdiff=0V, Bus Off
  | 'abs_branch_open'    // CN-04: ABS branch stub open -> 60 ohm OK, only ABS offline (U0121)
  | 'can_l_short_bat';   // CN-05: CAN-L shorted to +12V battery -> CAN-L ~11.8V, Bus Off

export interface CanTestPointDef {
  id: string;
  label: string;
  partId: CanNodeId;
  worldPos: [number, number, number];
  description: string;
}

export interface CanPartSpec {
  id: CanNodeId;
  code: string;
  canIdHex?: string;
  name: string;
  enName: string;
  category: '动力节点' | '底盘节点' | '车身节点' | '总线设施';
  summary: string;
  purpose: string;
  principle: string;
  structureHighlights: string[];
  repairableFaults: CanFaultId[];
  focusOffset: [number, number, number];
}

export interface CanFrameLogEntry {
  seq: number;
  idHex: string;
  sender: string;
  dataHex: string;
  status: 'OK' | 'RING' | 'ARB_WIN' | 'ERR';
  color: string;
}

export interface CanTelemetry {
  bitrateKbps: 250 | 500;
  termR1Installed: boolean;
  termR2Installed: boolean;
  busResistanceOhm: number; // 60 normal, 120 one open, 999999 OL, 0.2 short
  busOff: boolean;
  ringingActive: boolean;
  busLoadPct: number;
  errorFrameRate: number;

  // Instantaneous oscilloscope waveform samples (Volts)
  canHInstV: number;
  canLInstV: number;
  vDiffInstV: number;

  // Average DC voltage (what a real Fluke automotive DMM reads on a live CAN bus!)
  canHAvgV: number;
  canLAvgV: number;

  // Per-ECU live status
  nodeOnline: Record<'ecu_ecm' | 'ecu_abs' | 'ecu_eps' | 'ecu_bcm', boolean>;
  activeTxNode: 'ecu_ecm' | 'ecu_abs' | 'ecu_eps' | 'ecu_bcm' | null;
  arbitrationActive: boolean;
  arbitrationProgress: number; // 0..1 animation progress of ECM 0x100 vs BCM 0x340 collision!

  // Active OBD-II U-series DTC trouble codes
  dtcs: { code: string; desc: string }[];
  recentFrames: CanFrameLogEntry[];

  // Node DC Voltages for virtual DMM probing
  nodeDcV: Record<string, number>;
}

export interface CanVerifyCase {
  label: string;
  ok: boolean;
  detail: string;
}

export interface CanVerifyResult {
  passed: boolean;
  summary: string;
  cases: CanVerifyCase[];
}

export interface CanWorkOrder {
  id: string;
  index: number;
  code: string;
  title: string;
  difficulty: '入门' | '实训' | '排故' | '大师';
  symptom: string;
  brief: string;
  hints: [string, string, string];
  initialFaults: CanFaultId[];
  parRepairs: number;
  checkPassed: (
    activeFaults: Set<CanFaultId>,
    eng: { testSnapshot: () => CanTelemetry }
  ) => CanVerifyResult;
}
