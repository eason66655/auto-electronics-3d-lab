export type ComponentCategory = 'basic' | 'semiconductor' | 'ic' | 'power';

export type ComponentType =
  // Basic (12)
  | 'resistor'
  | 'capacitor'
  | 'electrolytic_cap'
  | 'inductor'
  | 'potentiometer'
  | 'thermistor'
  | 'ldr'
  | 'switch'
  | 'pushbutton'
  | 'fuse'
  | 'relay'
  | 'dc_motor'
  | 'bulb'
  | 'buzzer'
  // Semiconductor (9)
  | 'diode'
  | 'zener'
  | 'led'
  | 'photodiode'
  | 'npn'
  | 'pnp'
  | 'nmos'
  | 'pmos'
  | 'bridge_rectifier'
  // IC (7)
  | 'lm358'
  | 'ne555'
  | 'comparator'
  | 'logic_gate'
  | 'regulator'
  | 'mcu'
  | 'can_transceiver'
  // Power & Reference (6)
  | 'dc_source'
  | 'ac_source'
  | 'battery'
  | 'bench_psu'
  | 'sig_gen'
  | 'ground';

export interface PinDef {
  id: string;
  label: string;
  /** Local 3D coordinates (x, y, z) relative to component root in workbench units (1 unit = 10mm) */
  localPos: [number, number, number];
  /** Optional polarity or electrical role hint for pedagogical tooltips */
  role?: 'pos' | 'neg' | 'gnd' | 'vcc' | 'in' | 'out' | 'ctrl' | 'base' | 'collector' | 'emitter' | 'gate' | 'drain' | 'source' | 'coil' | 'contact' | 'bus';
}

export interface ParamSchema {
  key: string;
  label: string;
  unit: string;
  type: 'number' | 'select' | 'boolean';
  min?: number;
  max?: number;
  step?: number;
  options?: { value: string | number; label: string }[];
}

export interface ComponentDefinition {
  type: ComponentType;
  name: string;
  enName: string;
  category: ComponentCategory;
  categoryLabel: string;
  shortCode: string;
  description: string;
  pins: PinDef[];
  defaultParams: Record<string, number | string | boolean>;
  paramSchemas: ParamSchema[];
  /** Explicit simulation scope / limitation disclosure for complex ICs */
  simulationNote?: string;
}

export type WireFaultType = 'none' | 'open' | 'high_resistance';

export type ComponentFaultType = 'none' | 'open' | 'high_resistance' | 'coil_open' | 'contact_oxidized';

export interface PlacedComponent {
  id: string;
  type: ComponentType;
  label: string;
  position: [number, number, number]; // [x, y, z] on workbench
  rotationY: number; // radians (0, PI/2, PI, 3PI/2)
  params: Record<string, number | string | boolean>;
  /** Optional mapping of pinId -> breadboard holeId when inserted into breadboard */
  breadboardHoles?: Record<string, string>;
  /** Optional hidden automotive troubleshooting fault (Electude-style invisible defect solved by DMM testing!) */
  hiddenFault?: ComponentFaultType;
  /** Extra fault resistance in Ohms when hiddenFault is 'high_resistance' or 'contact_oxidized' */
  faultResistanceOhm?: number;
}

export interface WireEndpoint {
  kind: 'pin' | 'hole';
  componentId?: string;
  pinId?: string;
  holeId?: string;
}

export interface WireSegment {
  id: string;
  from: WireEndpoint;
  to: WireEndpoint;
  color: string; // Hex string e.g. '#ef4444'
  label?: string;
  /** Optional hidden wiring harness fault ('open' = internal break, 'high_resistance' = corroded/loose ground) */
  hiddenFault?: WireFaultType;
  /** Extra fault resistance in Ohms when hiddenFault === 'high_resistance' */
  faultResistanceOhm?: number;
}

export interface CircuitDocument {
  version: number;
  name: string;
  breadboardEnabled: boolean;
  components: PlacedComponent[];
  wires: WireSegment[];
}

export type CurrentFlowMode = 'conventional' | 'electron' | 'both';

export type MultimeterMode = 'dcv' | 'acv' | 'dca' | 'ohm' | 'diode' | 'continuity';

export type WaveformType = 'sine' | 'square' | 'triangle' | 'pwm';

export interface BenchPSUState {
  enabled: boolean;
  targetVoltage: number; // 0..24 V
  currentLimit: number;  // 0.05..5.0 A
  actualVoltage: number;
  actualCurrent: number;
  inCurrentLimit: boolean;
}

export interface SignalGenState {
  enabled: boolean;
  waveform: WaveformType;
  frequency: number; // Hz
  amplitude: number; // Peak V (0.5..12V)
  dcOffset: number;  // -5..12V
  dutyCycle: number; // 5..95 %
}

export interface OscilloscopeConfig {
  running: boolean;
  timebaseMsPerDiv: number;
  ch1VPerDiv: number;
  ch2VPerDiv: number;
  ch1OffsetDiv?: number;
  ch2OffsetDiv?: number;
  hOffsetDiv?: number;
  ch1Probe: WireEndpoint | null;
  ch2Probe: WireEndpoint | null;
}

export interface MultimeterConfig {
  mode: MultimeterMode;
  redProbe: WireEndpoint | null;
  blackProbe: WireEndpoint | null;
  rangeMode?: 'auto' | 'manual';
  manualRangeMax?: number;
  activeJack?: 'vohm' | 'ma' | '10a';
}

export interface ComponentRuntimeState {
  id: string;
  pinVoltages: Record<string, number>;
  /** Main branch current (A), positive entering pin 0 / positive terminal */
  current: number;
  /** Pin currents entering each pin (A) */
  pinCurrents: Record<string, number>;
  /** Voltage drop across primary terminals (V) */
  voltageDrop: number;
  /** Instantaneous power dissipation (W) */
  power: number;
  /** Normalized visual state: LED brightness 0..1.5, cap charge 0..1, motor rpm, relay energized, fuse blown */
  ledBrightness?: number;
  ledOvercurrent?: boolean;
  capVoltage?: number;
  capChargeRatio?: number;
  motorRpm?: number;
  motorAngle?: number;
  relayEnergized?: boolean;
  fuseBlown?: boolean;
  ne555OutHigh?: boolean;
  bulbGlow?: number;
  buzzerVolume?: number;
  buzzerFreq?: number;
  statusText: string;
}

export interface WireRuntimeState {
  wireId: string;
  nodeVoltage: number;
  /** Estimated current along this wire in Amps (+ from -> to) */
  current: number;
}

export type DiagnosticSeverity = 'fault' | 'overlimit' | 'tip';

export interface DiagnosticMessage {
  id: string;
  severity: DiagnosticSeverity;
  title: string;
  reason: string;
  suggestion: string;
  componentId?: string;
}

export interface SimulationSnapshot {
  time: number;
  converged: boolean;
  nodeVoltages: Map<number, number>;
  endpointToNode: Map<string, number>;
  components: Map<string, ComponentRuntimeState>;
  wires: Map<string, WireRuntimeState>;
  diagnostics: DiagnosticMessage[];
  psuActualVoltage: number;
  psuActualCurrent: number;
  psuInCC: boolean;
}

export interface ScopeSample {
  t: number;
  ch1: number | null;
  ch2: number | null;
}

export interface ExperimentSpec {
  id: string;
  index: number;
  title: string;
  enTitle: string;
  category: string;
  difficulty: '基础' | '进阶' | '汽车专项';
  /** If true, pre-charges coupling/bypass capacitors to exact MNA DC Q-point on load */
  prechargeDC?: boolean;
  purpose: string;
  requiredParts: string[];
  schematicAscii: string;
  steps: string[];
  principle: string;
  operationGuide: string;
  expectedResult: string;
  questions: string[];
  /** Preset ready-to-run circuit document */
  circuit: CircuitDocument;
  /** Recommended instrument setup when loaded */
  recommendedInstruments?: {
    psu?: Partial<BenchPSUState>;
    sigGen?: Partial<SignalGenState>;
    scopeCh1?: WireEndpoint;
    scopeCh2?: WireEndpoint;
    scopeTimebaseMs?: number;
    scopeCh1VDiv?: number;
    scopeCh2VDiv?: number;
    dmmRed?: WireEndpoint;
    dmmBlack?: WireEndpoint;
    dmmMode?: MultimeterMode;
  };
}

export interface FormulaCompareRow {
  metric: string;
  formula: string;
  theoretical: string;
  measured: string;
  status: 'match' | 'warn' | 'info';
}

export interface ExperimentGradeItem {
  label: string;
  earned: number;
  max: number;
  passed: boolean;
  detail: string;
}

export interface ExperimentGradeReport {
  experimentId: string;
  score: number;
  maxScore: number;
  gradeLabel: '优秀' | '良好' | '及格' | '待改进';
  summary: string;
  items: ExperimentGradeItem[];
  weakTopics: string[];
}
