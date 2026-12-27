import type {
  ChassisFaultId,
  ChassisTelemetry,
  RoadSurface,
  ValvePhase,
  WheelTelemetry,
} from './chassisTypes';

const SURFACE_MU: Record<RoadSurface, [number, number, number, number]> = {
  // [FL, FR, RL, RR] road peak friction coefficient mu
  dry: [0.92, 0.92, 0.90, 0.90],
  wet: [0.52, 0.52, 0.50, 0.50],
  ice: [0.18, 0.18, 0.17, 0.17],
  split: [0.90, 0.18, 0.88, 0.18], // Classic split-mu (Left Dry / Right Ice!)
};

/**
 * Coupled Vehicle Longitudinal Slip, 4-Channel 3-Phase ABS, ESC Yaw-Moment,
 * and Speed-Sensitive EPS Assist Physics Solver!
 */
export class ChassisPhysicsEngine {
  public surface: RoadSurface = 'ice';
  public targetSpeedKmh = 60;
  public brakePedalPct = 0; // 0..100%
  public steerAngleDeg = 0; // -32..+32 deg
  public absEnabled = true;
  public escEnabled = true;
  public readonly activeFaults = new Set<ChassisFaultId>();

  private wheelSpeeds = [60, 60, 60, 60]; // FL, FR, RL, RR km/h
  private wheelPressures = [0, 0, 0, 0];  // MPa (0..13)
  private wheelPhases: ValvePhase[] = ['idle', 'idle', 'idle', 'idle'];
  private wheelAngles = [0, 0, 0, 0];
  private yawRateDegS = 0;
  private chassisYawVisualRad = 0;
  private simTime = 0;

  public telemetry: ChassisTelemetry;

  constructor() {
    this.telemetry = this.computeStep(0.016);
  }

  public resetState(opts?: {
    surface?: RoadSurface;
    speedKmh?: number;
    brakePct?: number;
    steerDeg?: number;
    absEnabled?: boolean;
    escEnabled?: boolean;
    faults?: ChassisFaultId[];
  }): void {
    this.surface = opts?.surface ?? 'ice';
    this.targetSpeedKmh = opts?.speedKmh ?? 60;
    this.brakePedalPct = opts?.brakePct ?? 0;
    this.steerAngleDeg = opts?.steerDeg ?? 0;
    this.absEnabled = opts?.absEnabled ?? true;
    this.escEnabled = opts?.escEnabled ?? true;
    this.activeFaults.clear();
    if (opts?.faults) {
      for (const f of opts.faults) {
        if (f !== 'none') this.activeFaults.add(f);
      }
    }
    this.wheelSpeeds = [this.targetSpeedKmh, this.targetSpeedKmh, this.targetSpeedKmh, this.targetSpeedKmh];
    this.wheelPressures = [0, 0, 0, 0];
    this.wheelPhases = ['idle', 'idle', 'idle', 'idle'];
    this.yawRateDegS = 0;
    this.chassisYawVisualRad = 0;
    this.telemetry = this.computeStep(0.016);
  }

  public step(dt: number): ChassisTelemetry {
    const safeDt = Math.min(0.05, Math.max(0.002, dt));
    this.simTime += safeDt;
    this.telemetry = this.computeStep(safeDt);
    return this.telemetry;
  }

  /** Multi-condition automated verifier helper */
  public testScenario(
    surface: RoadSurface,
    speedKmh: number,
    brakePct: number,
    steerDeg: number
  ): ChassisTelemetry {
    const sim = new ChassisPhysicsEngine();
    sim.resetState({
      surface,
      speedKmh,
      brakePct,
      steerDeg,
      absEnabled: true,
      escEnabled: true,
      faults: Array.from(this.activeFaults),
    });
    let t = sim.telemetry;
    for (let i = 0; i < 65; i++) {
      t = sim.step(0.02);
    }
    return t;
  }

  private computeStep(dt: number): ChassisTelemetry {
    const fWssFlOpen = this.activeFaults.has('wss_fl_open');
    const fPumpFuseOpen = this.activeFaults.has('abs_pump_fuse_open');
    const fOutletStuck = this.activeFaults.has('hcu_outlet_stuck');
    const fYrsFault = this.activeFaults.has('yrs_sensor_fault');
    const fEpsTorque = this.activeFaults.has('eps_torque_fault');
    const fEpsMotor = this.activeFaults.has('eps_motor_open');

    const vVeh = Math.max(0, this.targetSpeedKmh);
    const mus = SURFACE_MU[this.surface];
    const masterPressureMpa = (this.brakePedalPct / 100) * 12.5; // Up to 12.5 MPa hydraulic line pressure

    // ABS system can only actively modulate if enabled & pump fuse intact
    const absCanOperate = this.absEnabled && !fPumpFuseOpen && vVeh > 8;
    const escCanOperate = this.escEnabled && !fPumpFuseOpen && !fYrsFault && !fWssFlOpen && vVeh > 15;

    // Desired yaw rate from steering angle & speed (deg/s)
    const targetYawDegS = (this.steerAngleDeg * Math.min(1, vVeh / 55)) * 1.15;
    // Split-mu braking or hard cornering on ice creates real destabilizing yaw disturbance!
    let externalYawDisturb = 0;
    if (this.surface === 'split' && this.brakePedalPct > 35) {
      // Left side has 0.90 grip, right side 0.18 ice -> strong pull to the LEFT!
      externalYawDisturb = -26 * (this.brakePedalPct / 100) * Math.min(1, vVeh / 50);
    } else if (this.surface === 'ice' && Math.abs(this.steerAngleDeg) >= 12) {
      // Oversteer / fishtail slip on ice!
      externalYawDisturb = Math.sign(this.steerAngleDeg) * 24 * Math.min(1, vVeh / 50);
    }

    const escIntervening = escCanOperate && Math.abs(externalYawDisturb) > 8;
    const desiredActualYaw = escIntervening
      ? targetYawDegS + externalYawDisturb * 0.16 // ESC stabilizes ~84% of yaw spin!
      : targetYawDegS + externalYawDisturb;
    this.yawRateDegS += (desiredActualYaw - this.yawRateDegS) * Math.min(1, dt * 6);
    const yawErrorDegS = this.yawRateDegS - targetYawDegS;
    const targetVisualYaw = THREE.MathUtils.clamp((yawErrorDegS / 30) * 0.28, -0.34, 0.34);
    this.chassisYawVisualRad += (targetVisualYaw - this.chassisYawVisualRad) * Math.min(1, dt * 5);

    // Pick which single corrective wheel ESC pulses to counter yaw error!
    const escBrakeWheelIdx = escIntervening ? (externalYawDisturb < 0 ? 1 : 0) : -1; // FR or FL counter-yaw brake

    const ids: ('fl' | 'fr' | 'rl' | 'rr')[] = ['fl', 'fr', 'rl', 'rr'];
    const labels = ['左前轮 FL', '右前轮 FR', '左后轮 RL', '右后轮 RR'];
    let anyAbsActive = false;
    let hcuPumpRunning = false;

    const wheelOutputs: WheelTelemetry[] = [];

    for (let i = 0; i < 4; i++) {
      const mu = mus[i];
      const sensorBroken = i === 0 && fWssFlOpen;
      const outletStuck = i === 0 && fOutletStuck;
      const escPulseOnThis = i === escBrakeWheelIdx;

      // Caliper demand pressure (either driver brake pedal or ESC single-wheel intervention!)
      let cmdPressure = masterPressureMpa;
      if (escPulseOnThis) {
        cmdPressure = Math.max(cmdPressure, 6.2 + 1.8 * Math.sin(this.simTime * 28));
      }

      // Compute current wheel slip ratio (0..100%)
      const curSlip = vVeh > 1 ? Math.max(0, Math.min(100, ((vVeh - this.wheelSpeeds[i]) / vVeh) * 100)) : 0;

      // 3-Phase Electro-Hydraulic ABS Control Law (Build / Hold / Dump)!
      let phase: ValvePhase = 'idle';
      if (cmdPressure < 0.3) {
        phase = 'idle';
        this.wheelPressures[i] = Math.max(0, this.wheelPressures[i] - 38 * dt);
      } else if (absCanOperate && !sensorBroken) {
        // Real ABS slip threshold (~11.5% hold, ~17% dump, <11.5% rebuild) for razor-sharp 8Hz sawtooth modulation
        if (curSlip > 17) {
          if (outletStuck) {
            // Fault CH-03: Outlet dump valve coil is dead -> stuck in HOLD/BUILD -> wheel locks!
            phase = 'hold';
            this.wheelPressures[i] += (cmdPressure - this.wheelPressures[i]) * Math.min(1, dt * 3.5);
          } else {
            phase = 'dump';
            anyAbsActive = true;
            hcuPumpRunning = true;
            this.wheelPressures[i] = Math.max(0.6, this.wheelPressures[i] - 42 * dt);
          }
        } else if (curSlip > 11.5) {
          phase = 'hold';
          anyAbsActive = true;
          // Pressure holds steady
        } else {
          phase = 'build';
          // Pulse-rebuild pressure cleanly
          const rebuildRate = curSlip > 7 ? 24 : 36;
          this.wheelPressures[i] = Math.min(cmdPressure, this.wheelPressures[i] + rebuildRate * dt);
        }
      } else {
        // No ABS active (or sensor open / pump fuse blown) -> raw master pressure slams directly to caliper!
        phase = 'build';
        this.wheelPressures[i] += (cmdPressure - this.wheelPressures[i]) * Math.min(1, dt * 10);
      }
      this.wheelPhases[i] = phase;

      // Wheel rotational physics: Brake torque proportional to pressure vs Road tire grip proportional to mu!
      // On dry (mu=0.92), locks above ~11.2 MPa; on wet (0.52), locks above ~6.2 MPa; on ice (0.18), locks above ~2.3 MPa!
      const gripLimitMpa = mu * 12.2;
      const netBrakeExcess = this.wheelPressures[i] - gripLimitMpa;
      if (vVeh < 0.5) {
        this.wheelSpeeds[i] = 0;
      } else if (netBrakeExcess > 0.1) {
        // Tire exceeds traction peak -> wheel decelerates rapidly toward lockup!
        this.wheelSpeeds[i] = Math.max(0, this.wheelSpeeds[i] - netBrakeExcess * 34 * dt);
      } else {
        // Tire grip spins wheel back up toward vehicle ground speed!
        const recovery = (gripLimitMpa - this.wheelPressures[i]) * 26 + 18;
        this.wheelSpeeds[i] = Math.min(vVeh, this.wheelSpeeds[i] + recovery * dt);
      }

      const finalSlip = vVeh > 1 ? Math.max(0, Math.min(100, ((vVeh - this.wheelSpeeds[i]) / vVeh) * 100)) : 0;
      const locked = vVeh > 10 && finalSlip > 72;
      if (escPulseOnThis) hcuPumpRunning = true;

      // Advance 3D wheel visual spin angle
      const wheelRadSec = (this.wheelSpeeds[i] / 3.6) / 0.32;
      this.wheelAngles[i] += wheelRadSec * dt * 0.45;

      // Hall WSS square-wave sample (48 teeth/rev)
      const toothFreqHz = sensorBroken ? 0 : (this.wheelSpeeds[i] / 3.6 / (2 * Math.PI * 0.32)) * 48;
      const wssSignalV = sensorBroken
        ? 0.0
        : Math.sin(this.wheelAngles[i] * 14 + i) >= 0
          ? 4.8
          : 0.4;

      wheelOutputs.push({
        id: ids[i],
        label: labels[i],
        speedKmh: this.wheelSpeeds[i],
        slipPct: finalSlip,
        pressureMpa: this.wheelPressures[i],
        valvePhase: phase,
        locked,
        angleRad: this.wheelAngles[i],
        wssSignalV,
        escActive: escPulseOnThis,
      });
      void toothFreqHz;
    }

    // 2. EPS Electric Power Steering Speed-Sensitive Physics!
    const steerNorm = this.steerAngleDeg / 32; // -1..+1
    const speedWeight = 0.38 + Math.min(1, vVeh / 110) * 0.62; // Higher speed -> firmer steering, less assist
    const epsHealthy = !fEpsTorque && !fEpsMotor;
    const totalRackLoadNm = steerNorm * (26 - Math.min(14, vVeh * 0.14)); // Heavy at parking, lighter at speed
    const assistRatio = epsHealthy ? 0.84 - speedWeight * 0.34 : 0;
    const epsAssistTorqueNm = totalRackLoadNm * assistRatio;
    const driverTorqueNm = totalRackLoadNm - epsAssistTorqueNm; // Jumps 4x heavier when EPS fails!
    const epsMotorCurrentA = epsHealthy ? Math.abs(epsAssistTorqueNm) * 2.1 : 0;

    // Dual complementary Hall torque sensor T1 + T2 = 5.00V!
    const epsT1Voltage = fEpsTorque ? 0.05 : THREE.MathUtils.clamp(2.5 + steerNorm * 1.65, 0.5, 4.5);
    const epsT2Voltage = fEpsTorque ? 0.05 : THREE.MathUtils.clamp(2.5 - steerNorm * 1.65, 0.5, 4.5);
    const epsHeavyWarning = !epsHealthy;

    // Dashboard MIL Warning Lamps
    const absLampOn = fWssFlOpen || fPumpFuseOpen || fOutletStuck || !this.absEnabled;
    const escLampOn = fYrsFault || absLampOn || !this.escEnabled;
    const epsLampOn = fEpsTorque || fEpsMotor;

    // 3D Test Point DC Voltages & Frequencies for Virtual DMM!
    const freqOf = (wSpeed: number, broken: boolean) =>
      broken ? 0 : (wSpeed / 3.6 / (2 * Math.PI * 0.32)) * 48;

    const nodeDcV: Record<string, number> = {
      tp_ch_gnd: 0.0,
      tp_wss_fl: fWssFlOpen ? 0.0 : 2.6,
      tp_wss_fr: 2.6,
      tp_abs_pwr: fPumpFuseOpen ? 0.0 : 12.6,
      tp_hcu_out: fOutletStuck ? 0.0 : wheelOutputs[0].valvePhase === 'dump' ? 11.4 : 0.15,
      tp_yrs_sig: fYrsFault ? 0.05 : THREE.MathUtils.clamp(2.5 + (this.yawRateDegS / 35) * 1.4, 0.5, 4.5),
      tp_eps_t1: epsT1Voltage,
      tp_eps_mot: fEpsMotor ? 0.0 : Math.min(11.8, epsMotorCurrentA * 0.28),
    };

    const nodeFreqHz: Record<string, number> = {
      tp_ch_gnd: 0,
      tp_wss_fl: freqOf(wheelOutputs[0].speedKmh, fWssFlOpen),
      tp_wss_fr: freqOf(wheelOutputs[1].speedKmh, false),
      tp_abs_pwr: 0,
      tp_hcu_out: fOutletStuck ? 0 : wheelOutputs[0].valvePhase === 'dump' ? 10.5 : 0,
      tp_yrs_sig: 0,
      tp_eps_t1: 0,
      tp_eps_mot: epsMotorCurrentA > 1 ? 2000 : 0,
    };

    return {
      surface: this.surface,
      vehicleSpeedKmh: vVeh,
      targetSpeedKmh: this.targetSpeedKmh,
      brakePedalPct: this.brakePedalPct,
      steerAngleDeg: this.steerAngleDeg,
      absEnabled: this.absEnabled,
      escEnabled: this.escEnabled,
      wheels: wheelOutputs as [WheelTelemetry, WheelTelemetry, WheelTelemetry, WheelTelemetry],
      hcuPumpRunning,
      absActive: anyAbsActive,
      escActive: escIntervening,
      yawRateDegS: this.yawRateDegS,
      targetYawDegS,
      yawErrorDegS,
      chassisYawVisualRad: this.chassisYawVisualRad,
      driverTorqueNm,
      epsAssistTorqueNm,
      epsMotorCurrentA,
      epsT1Voltage,
      epsT2Voltage,
      epsHeavyWarning,
      absLampOn,
      escLampOn,
      epsLampOn,
      nodeDcV,
      nodeFreqHz,
    };
  }
}

// Local tiny clamp helper so PhysicsEngine stays independent of Three.js for fast Node testing!
const THREE = {
  MathUtils: {
    clamp: (v: number, min: number, max: number) => Math.max(min, Math.min(max, v)),
  },
};
