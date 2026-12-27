export type IgnitionPosition = 'off' | 'acc' | 'ig' | 'start';

export type PowerPartId =
  | 'battery'
  | 'alternator'
  | 'regulator'
  | 'starter'
  | 'flywheel'
  | 'fusebox'
  | 'relays';

export type PowerFaultId =
  | 'none'
  | 'starter_fuse_open'       // PW-01: 40A starter control fuse hairline-open
  | 'ground_strap_corroded'   // PW-02: Main negative ground cable oxidized (0.045Ω -> massive cranking drop)
  | 'regulator_brush_open'    // PW-03: Alternator field brush/coil open -> zero charging!
  | 'rectifier_diode_open'    // PW-04: 1 of 6 rectifier diodes open -> huge AC ripple on B+!
  | 'regulator_shorted_full'  // PW-05: IC regulator driver transistor shorted -> 16.8V overcharge!
  | 'solenoid_contact_burnt'  // PW-06a: Starter solenoid main contact oxidized -> sluggish crank
  | 'alt_main_fuse_open';     // PW-06b: 100A/30A alternator B+ main fuse open -> zero charge path

export interface PowerLoadFlags {
  headlights: boolean;  // ~12A
  blower: boolean;      // ~15A
  defogger: boolean;    // ~18A
}

export interface PowerTestPointDef {
  id: string;
  label: string;
  partId: PowerPartId;
  localOffset: [number, number, number];
  worldPos: [number, number, number];
  description: string;
}

export interface PowerPartSpec {
  id: PowerPartId;
  code: string;
  name: string;
  enName: string;
  category: '电源存储' | '发电稳压' | '起动执行' | '配电保护';
  summary: string;
  purpose: string;
  principle: string;
  structureHighlights: string[];
  repairableFaults: PowerFaultId[];
  focusOffset: [number, number, number];
}

export interface PowerTelemetry {
  ignition: IgnitionPosition;
  engineRunning: boolean;
  cranking: boolean;
  engineRpm: number;
  targetRpm: number;

  // Mechanical kinematics (0..1)
  solenoidPlunger: number;     // 0 retracted .. 1 engaged
  pinionMeshed: boolean;
  starterArmatureAngle: number;
  flywheelAngle: number;
  alternatorAngle: number;

  // Electrical real-time values
  batterySoc: number;          // 0..100%
  batteryOcv: number;          // ~12.6V
  batteryTerminalV: number;    // sags to ~10.3V cranking, rises to ~14.2V charging
  batteryCurrentA: number;     // + charging into battery, - discharging out of battery
  alternatorBPlusV: number;    // V at alternator B+ stud
  alternatorOutputA: number;   // A delivered by alternator
  alternatorRippleVpp: number; // Vpp AC ripple (normal ~0.12V, bad diode ~1.8V!)
  regulatorFieldDuty: number;  // 0..100% DF PWM duty cycle
  regulatorFieldCurrentA: number;
  starterTerminal30V: number;
  starterTerminal50V: number;
  starterCurrentA: number;
  loadTotalA: number;
  groundDropV: number;         // Voltage drop on main chassis ground strap!
  chargeWarningLamp: boolean;  // Red battery dashboard warning light!
  overchargeWarning: boolean;  // >15.2V overcharge alarm!
  relayStarterOn: boolean;
  relayMainOn: boolean;
  relayHeadlightOn: boolean;

  // Live node potentials (DC V & AC Ripple Vrms) for DMM probing at every test point!
  nodeDcV: Record<string, number>;
  nodeAcV: Record<string, number>;

  // Instantaneous scope samples
  phaseUVoltage: number;
  bPlusInstV: number;
  dfPwmLevel: number;          // 0 or 12V instantaneous PWM sample
}

export interface PowerVerifyCase {
  label: string;
  ok: boolean;
  detail: string;
}

export interface PowerVerifyResult {
  passed: boolean;
  summary: string;
  cases: PowerVerifyCase[];
}

export interface PowerWorkOrder {
  id: string;
  index: number;
  code: string;
  title: string;
  difficulty: '入门' | '实训' | '排故' | '大师';
  symptom: string;
  brief: string;
  hints: [string, string, string];
  initialFaults: PowerFaultId[];
  initialIgnition: IgnitionPosition;
  initialRunning: boolean;
  initialRpm: number;
  initialLoads: PowerLoadFlags;
  parRepairs: number;
  checkPassed: (
    activeFaults: Set<PowerFaultId>,
    engine: { testScenario: (ig: IgnitionPosition, run: boolean, rpm: number, loads: PowerLoadFlags) => PowerTelemetry }
  ) => PowerVerifyResult;
}
