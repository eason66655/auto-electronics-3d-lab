export type RoadSurface = 'dry' | 'wet' | 'ice' | 'split';

export type ChassisPartId =
  | 'hcu_abs'
  | 'esc_ecu'
  | 'wss_fl'
  | 'wss_fr'
  | 'brakes'
  | 'eps_motor'
  | 'eps_sensor';

export type ChassisFaultId =
  | 'none'
  | 'wss_fl_open'         // CH-01: Front-left Hall wheel speed sensor open / air-gap excessive
  | 'abs_pump_fuse_open'  // CH-02: ABS 40A return pump power fuse open -> wheels lock on ice!
  | 'hcu_outlet_stuck'    // CH-03: FL normally-closed outlet dump valve coil open -> cannot release lock!
  | 'yrs_sensor_fault'    // CH-04: ESC Yaw-Rate / Lateral-G IMU sensor fault -> no yaw stabilization!
  | 'eps_torque_fault'    // CH-05: EPS torque sensor / 60A assist power open -> heavy manual steering!
  | 'eps_motor_open';     // CH-06b: EPS brushless assist motor drive open

export type ValvePhase = 'idle' | 'build' | 'hold' | 'dump';

export interface ChassisTestPointDef {
  id: string;
  label: string;
  partId: ChassisPartId;
  worldPos: [number, number, number];
  description: string;
}

export interface ChassisPartSpec {
  id: ChassisPartId;
  code: string;
  name: string;
  enName: string;
  category: '制动液压' | '核心电控' | '轮速传感' | '电动转向';
  summary: string;
  purpose: string;
  principle: string;
  structureHighlights: string[];
  repairableFaults: ChassisFaultId[];
  focusOffset: [number, number, number];
}

export interface WheelTelemetry {
  id: 'fl' | 'fr' | 'rl' | 'rr';
  label: string;
  speedKmh: number;
  slipPct: number;       // 0..100%
  pressureMpa: number;   // 0..14 MPa
  valvePhase: ValvePhase;
  locked: boolean;
  angleRad: number;
  wssSignalV: number;    // Instantaneous Hall square-wave sample (0.7V / 1.4V -> scaled 0/5V)
  escActive: boolean;
}

export interface ChassisTelemetry {
  surface: RoadSurface;
  vehicleSpeedKmh: number;
  targetSpeedKmh: number;
  brakePedalPct: number;     // 0..100%
  steerAngleDeg: number;     // -32..+32 deg
  absEnabled: boolean;
  escEnabled: boolean;

  wheels: [WheelTelemetry, WheelTelemetry, WheelTelemetry, WheelTelemetry]; // FL, FR, RL, RR
  hcuPumpRunning: boolean;
  absActive: boolean;
  escActive: boolean;
  yawRateDegS: number;       // Actual yaw rate deg/s
  targetYawDegS: number;     // Desired yaw rate from steering
  yawErrorDegS: number;      // Skid deviation!
  chassisYawVisualRad: number;

  // EPS Electric Power Steering live signals
  driverTorqueNm: number;
  epsAssistTorqueNm: number;
  epsMotorCurrentA: number;
  epsT1Voltage: number;      // Main torque sensor 0.5..4.5V (center 2.5V)
  epsT2Voltage: number;      // Sub complementary sensor 4.5..0.5V (T1 + T2 = 5.0V!)
  epsHeavyWarning: boolean;

  // Dashboard MIL warning lamps
  absLampOn: boolean;
  escLampOn: boolean;
  epsLampOn: boolean;

  // Node DC Voltage & Frequency (Hz) at 3D Test Points for DMM probing!
  nodeDcV: Record<string, number>;
  nodeFreqHz: Record<string, number>;
}

export interface ChassisVerifyCase {
  label: string;
  ok: boolean;
  detail: string;
}

export interface ChassisVerifyResult {
  passed: boolean;
  summary: string;
  cases: ChassisVerifyCase[];
}

export interface ChassisWorkOrder {
  id: string;
  index: number;
  code: string;
  title: string;
  difficulty: '入门' | '实训' | '排故' | '大师';
  symptom: string;
  brief: string;
  hints: [string, string, string];
  initialFaults: ChassisFaultId[];
  initialSurface: RoadSurface;
  initialSpeedKmh: number;
  initialBrakePct: number;
  initialSteerDeg: number;
  parRepairs: number;
  checkPassed: (
    activeFaults: Set<ChassisFaultId>,
    eng: {
      testScenario: (
        surface: RoadSurface,
        speedKmh: number,
        brakePct: number,
        steerDeg: number
      ) => ChassisTelemetry;
    }
  ) => ChassisVerifyResult;
}
