import type {
  IgnitionPosition,
  PowerFaultId,
  PowerLoadFlags,
  PowerTelemetry,
} from './powerTypes';

/**
 * Coupled Automotive Power, Starting & Charging System Physics Engine.
 * Models real battery OCV + internal resistance, heavy-cable & ground-strap voltage drop,
 * solenoid dual-coil plunger engagement, starter cranking surge + flywheel catch,
 * 3-phase alternator EMF, 6-diode rectifier ripple (including single-diode open fault!),
 * and closed-loop IC Voltage Regulator PWM field chopping!
 */
export class PowerPhysicsEngine {
  public ignition: IgnitionPosition = 'ig';
  public engineRunning = true;
  public targetRunRpm = 850;
  public loads: PowerLoadFlags = { headlights: false, blower: false, defogger: false };
  public readonly activeFaults = new Set<PowerFaultId>();

  private engineRpm = 850;
  private batterySoc = 84; // %
  private solenoidPlunger = 0; // 0..1
  private crankTimer = 0;
  private flywheelAngle = 0;
  private alternatorAngle = 0;
  private starterArmatureAngle = 0;
  private simTime = 0;
  private prevFieldDuty = 0.36;

  public telemetry: PowerTelemetry;

  constructor() {
    this.telemetry = this.computeInstantaneous(0.016);
  }

  public resetState(opts?: {
    ignition?: IgnitionPosition;
    running?: boolean;
    rpm?: number;
    loads?: PowerLoadFlags;
    faults?: PowerFaultId[];
  }): void {
    this.ignition = opts?.ignition ?? 'ig';
    this.engineRunning = opts?.running ?? true;
    this.targetRunRpm = opts?.rpm ?? 850;
    this.engineRpm = this.engineRunning ? this.targetRunRpm : 0;
    this.loads = opts?.loads ? { ...opts.loads } : { headlights: false, blower: false, defogger: false };
    this.activeFaults.clear();
    if (opts?.faults) {
      for (const f of opts.faults) {
        if (f !== 'none') this.activeFaults.add(f);
      }
    }
    this.batterySoc = 84;
    this.solenoidPlunger = 0;
    this.crankTimer = 0;
    this.telemetry = this.computeInstantaneous(0.016);
  }

  public setIgnition(pos: IgnitionPosition): void {
    this.ignition = pos;
    if (pos === 'off' || pos === 'acc') {
      this.engineRunning = false;
      this.crankTimer = 0;
    }
    if (pos === 'start') {
      this.crankTimer = 0;
    }
  }

  public step(dt: number): PowerTelemetry {
    const safeDt = Math.min(0.05, Math.max(0.001, dt));
    this.simTime += safeDt;
    this.telemetry = this.computeInstantaneous(safeDt);
    return this.telemetry;
  }

  /** Stateless scenario evaluator used by multi-condition work-order verification! */
  public testScenario(
    ig: IgnitionPosition,
    run: boolean,
    rpm: number,
    loads: PowerLoadFlags
  ): PowerTelemetry {
    const sim = new PowerPhysicsEngine();
    sim.resetState({
      ignition: ig,
      running: run,
      rpm,
      loads,
      faults: Array.from(this.activeFaults),
    });
    let t = sim.telemetry;
    // Settle 1.6s so cranking catch / alternator regulation reach steady state
    for (let i = 0; i < 80; i++) {
      t = sim.step(0.02);
    }
    return t;
  }

  private computeInstantaneous(dt: number): PowerTelemetry {
    const fStarterFuseOpen = this.activeFaults.has('starter_fuse_open');
    const fGroundCorroded = this.activeFaults.has('ground_strap_corroded');
    const fBrushOpen = this.activeFaults.has('regulator_brush_open');
    const fDiodeOpen = this.activeFaults.has('rectifier_diode_open');
    const fRegShorted = this.activeFaults.has('regulator_shorted_full');
    const fSolenoidBurnt = this.activeFaults.has('solenoid_contact_burnt');
    const fAltFuseOpen = this.activeFaults.has('alt_main_fuse_open');

    // 1. Battery OCV & internal resistance
    const batteryOcv = 11.85 + (this.batterySoc / 100) * 0.9; // ~12.6V at 84% SOC
    const rBatInt = 0.009; // 9 mΩ healthy AGM
    const rGroundStrap = fGroundCorroded ? 0.036 : 0.0025; // Corroded strap -> massive drop under 150A crank!

    // 2. Relay states & electrical accessory load demand
    const relayMainOn = this.ignition === 'ig' || this.ignition === 'start';
    const relayHeadlightOn = (this.ignition === 'acc' || relayMainOn) && this.loads.headlights;
    const relayStarterOn = this.ignition === 'start' && !fStarterFuseOpen;

    let loadTotalA = 0;
    if (relayMainOn) loadTotalA += 4.5; // ECU + Fuel pump + Ignition base draw
    if (this.ignition === 'acc' || relayMainOn) {
      if (this.loads.headlights) loadTotalA += 12.0;
      if (this.loads.blower) loadTotalA += 15.0;
      if (this.loads.defogger) loadTotalA += 18.0;
    }

    // 3. Starter Solenoid kinematics & Cranking physics
    const solenoidEnergized = relayStarterOn && !this.engineRunning;
    const targetPlunger = solenoidEnergized ? 1 : 0;
    const plungerRate = solenoidEnergized ? 7.5 : 9.0;
    this.solenoidPlunger += Math.sign(targetPlunger - this.solenoidPlunger) * Math.min(Math.abs(targetPlunger - this.solenoidPlunger), plungerRate * dt);
    const pinionMeshed = this.solenoidPlunger > 0.72;
    const mainContactClosed = this.solenoidPlunger > 0.85;

    let starterCurrentA = 0;
    let cranking = false;
    const rStarterCable = 0.004;
    const rSolenoidContact = fSolenoidBurnt ? 0.068 : 0.003;
    const rStarterArmature = 0.042;

    if (mainContactClosed && solenoidEnergized) {
      cranking = true;
      const rLoop = rBatInt + rStarterCable + rSolenoidContact + rStarterArmature + rGroundStrap;
      const backEmf = (this.engineRpm / 280) * 2.6;
      starterCurrentA = Math.max(0, (batteryOcv - backEmf) / rLoop);
      // Cranking torque drives RPM proportionally to starter current (needs >= 145A to reach ~220 RPM catch speed!)
      const crankTargetRpm = Math.min(265, Math.max(0, (starterCurrentA - 42) * 1.45));
      this.engineRpm += (crankTargetRpm - this.engineRpm) * Math.min(1, dt * 6.5);
      if (this.engineRpm >= 195) {
        this.crankTimer += dt;
        if (this.crankTimer >= 0.75) {
          // Engine fires & catches cleanly!
          this.engineRunning = true;
          this.engineRpm = this.targetRunRpm;
        }
      }
    } else if (this.engineRunning) {
      this.engineRpm += (this.targetRunRpm - this.engineRpm) * Math.min(1, dt * 5.0);
    } else {
      this.engineRpm = Math.max(0, this.engineRpm - 650 * dt);
    }

    // 4. Alternator & IC Voltage Regulator closed-loop physics
    const altRpm = this.engineRpm * 2.2; // Pulley step-up ratio 2.2:1
    let regulatorFieldDuty = 0;
    let regulatorFieldCurrentA = 0;
    let alternatorBPlusV = batteryOcv;
    let alternatorOutputA = 0;
    let alternatorRippleVpp = 0;

    if (relayMainOn && this.engineRpm > 350) {
      if (fBrushOpen) {
        regulatorFieldDuty = 95; // Regulator begs for max field, but open brush blocks current!
        regulatorFieldCurrentA = 0;
        alternatorBPlusV = 0.2;
        alternatorOutputA = 0;
        alternatorRippleVpp = 0;
      } else if (fRegShorted) {
        // Shorted driver transistor forces 100% full field excitation -> dangerous overcharge!
        regulatorFieldDuty = 100;
        regulatorFieldCurrentA = 4.6;
        const speedGain = Math.min(1.0, (altRpm - 600) / 2600);
        const rawOverV = 14.9 + speedGain * 2.25 - loadTotalA * 0.018;
        alternatorBPlusV = fAltFuseOpen ? rawOverV + 0.4 : rawOverV;
        alternatorOutputA = fAltFuseOpen ? 0 : Math.min(95, loadTotalA + (alternatorBPlusV - batteryOcv) / 0.08);
        alternatorRippleVpp = 0.22;
      } else {
        // Healthy IC Voltage Regulator closed-loop PWM maintaining ~14.20V
        const targetRegV = 14.22;
        const maxAltCapacityA = Math.min(115, Math.max(0, (altRpm - 700) * 0.042));
        const diodePenalty = fDiodeOpen ? 0.68 : 1.0; // Missing 1 of 6 diodes drops avg output & injects huge ripple!
        const effectiveCapA = maxAltCapacityA * diodePenalty;

        const desiredChargeA = fAltFuseOpen ? 0 : Math.max(0, (targetRegV - batteryOcv) * 14);
        const totalDemandA = fAltFuseOpen ? 0.5 : loadTotalA + desiredChargeA;
        const neededDuty = effectiveCapA > 1 ? Math.min(98, Math.max(12, (totalDemandA / effectiveCapA) * 78 + 10)) : 95;
        this.prevFieldDuty += (neededDuty - this.prevFieldDuty) * Math.min(1, dt * 8);
        regulatorFieldDuty = this.prevFieldDuty;
        regulatorFieldCurrentA = (regulatorFieldDuty / 100) * 4.2;

        if (fAltFuseOpen) {
          // Alternator regulates its own stud to 14.25V, but cannot deliver current through the open main fuse!
          alternatorBPlusV = fDiodeOpen ? 13.5 : 14.25;
          alternatorOutputA = 0;
          alternatorRippleVpp = fDiodeOpen ? 1.45 : 0.1;
        } else {
          alternatorOutputA = Math.min(effectiveCapA, totalDemandA);
          const sag = Math.max(0, totalDemandA - effectiveCapA) * 0.045;
          const diodeSag = fDiodeOpen ? 0.65 : 0;
          alternatorBPlusV = Math.max(batteryOcv, targetRegV - sag - diodeSag);
          alternatorRippleVpp = fDiodeOpen
            ? 1.55 + (loadTotalA / 45) * 0.65 // Textbook ~1.6-2.2Vpp open-diode ripple (~0.6-0.9V AC RMS)!
            : 0.11 + (loadTotalA / 50) * 0.08;
        }
      }
    } else {
      regulatorFieldDuty = relayMainOn ? 18 : 0;
      regulatorFieldCurrentA = relayMainOn && !fBrushOpen ? 0.55 : 0;
      alternatorOutputA = 0;
      alternatorRippleVpp = 0;
    }

    // 5. Net Battery Current & Bus / Node Voltages
    const totalDrawA = loadTotalA + starterCurrentA + regulatorFieldCurrentA;
    // + means charging INTO battery, - means discharging OUT of battery
    const batteryCurrentA = alternatorOutputA - totalDrawA;

    let batteryTerminalV: number;
    if (batteryCurrentA >= 0 && alternatorOutputA > 0.5 && !fAltFuseOpen) {
      batteryTerminalV = Math.min(alternatorBPlusV - 0.08, batteryOcv + batteryCurrentA * 0.065);
      // Keep healthy regulated bus right around 14.15 - 14.25V (or 16.5V+ if shorted regulator!)
      if (fRegShorted) batteryTerminalV = alternatorBPlusV - 0.12;
      else if (!fDiodeOpen) batteryTerminalV = Math.max(batteryTerminalV, alternatorBPlusV - 0.12);
    } else {
      batteryTerminalV = Math.max(4.5, batteryOcv + batteryCurrentA * (rBatInt + rGroundStrap * 0.35));
    }

    // If alternator B+ fuse is open, B+ stud voltage stays decoupled from battery bus
    const pdcBusV = batteryTerminalV - loadTotalA * 0.005;
    const altStudV =
      !this.engineRunning || fBrushOpen
        ? fAltFuseOpen
          ? 0.0
          : pdcBusV
        : alternatorBPlusV;

    // Ground strap voltage drop (relative to Battery NEG = 0.00V!)
    const groundCurrentA = Math.abs(starterCurrentA) + loadTotalA;
    const groundDropV = groundCurrentA * rGroundStrap;

    // Starter terminal voltages (relative to Battery NEG = 0.00V)
    const starterTerminal30V = Math.max(0, batteryTerminalV - starterCurrentA * rStarterCable);
    const starterTerminal50V = relayStarterOn ? Math.max(0, pdcBusV - 0.25) : 0;

    // Slowly update SOC gently so students see charging/discharging direction
    this.batterySoc = Math.max(20, Math.min(100, this.batterySoc + batteryCurrentA * dt * 0.004));

    // Dashboard Warning Lights
    const chargeWarningLamp =
      relayMainOn && (!this.engineRunning || alternatorOutputA < 2.0 || fBrushOpen || fAltFuseOpen);
    const overchargeWarning = batteryTerminalV > 15.2;

    // 6. Advance Mechanical Rotation Angles
    const crankRadPerSec = (this.engineRpm / 60) * Math.PI * 2;
    this.flywheelAngle += crankRadPerSec * dt * 0.16; // Visually legible speed
    this.alternatorAngle += crankRadPerSec * 2.2 * dt * 0.16;
    if (cranking) {
      this.starterArmatureAngle += crankRadPerSec * 10 * dt * 0.12;
    }

    // 7. Instantaneous Waveform Samples for 4CH Oscilloscope
    const elecFreqHz = Math.max(0.5, (altRpm / 60) * 6); // 12-pole = 6 electrical cycles/rev
    const phase = this.simTime * Math.min(elecFreqHz * 0.15, 22) * Math.PI * 2;
    const statorAmp = this.engineRunning && !fBrushOpen ? 10.5 + (regulatorFieldDuty / 100) * 5.0 : 0;
    const phaseUVoltage = statorAmp * Math.sin(phase);

    // Six-pulse rectified waveform (if 1 diode open, 1 of every 6 half-pulses dips sharply!)
    const pulse6 = Math.abs(Math.sin(phase * 3));
    const missingDip = fDiodeOpen && Math.sin(phase) < -0.5 ? -alternatorRippleVpp * 0.85 * Math.abs(Math.sin(phase)) : 0;
    const bPlusInstV =
      altStudV +
      (this.engineRunning && !fBrushOpen ? (pulse6 - 0.65) * alternatorRippleVpp * 0.55 + missingDip : 0);

    const pwmPhase = (this.simTime * 6.5) % 1;
    const dfPwmLevel =
      relayMainOn && !fBrushOpen
        ? pwmPhase < regulatorFieldDuty / 100
          ? batteryTerminalV
          : 0.2
        : 0;

    // 8. Node DC & AC Voltages for Virtual DMM Test Points (referenced to BAT- = 0.00V!)
    const acRippleRms = this.engineRunning && !fBrushOpen && !fAltFuseOpen
      ? alternatorRippleVpp / 2.6
      : 0.01;
    const altStudAcRms = this.engineRunning && !fBrushOpen ? alternatorRippleVpp / 2.4 : 0.01;

    const nodeDcV: Record<string, number> = {
      tp_bat_pos: batteryTerminalV,
      tp_bat_neg: 0.0,
      tp_gnd: groundDropV,
      tp_st_30: starterTerminal30V,
      tp_st_50: starterTerminal50V,
      tp_alt_b: altStudV,
      tp_reg_df: fBrushOpen ? 0.05 : relayMainOn ? batteryTerminalV * (regulatorFieldDuty / 100) : 0,
      tp_pdc_bus: pdcBusV,
    };

    const nodeAcV: Record<string, number> = {
      tp_bat_pos: acRippleRms,
      tp_bat_neg: 0.0,
      tp_gnd: 0.01,
      tp_st_30: acRippleRms * 0.9,
      tp_st_50: 0.01,
      tp_alt_b: altStudAcRms,
      tp_reg_df: relayMainOn && !fBrushOpen ? (fRegShorted ? 0.02 : 4.2) : 0.01,
      tp_pdc_bus: acRippleRms,
    };

    return {
      ignition: this.ignition,
      engineRunning: this.engineRunning,
      cranking,
      engineRpm: this.engineRpm,
      targetRpm: this.targetRunRpm,
      solenoidPlunger: this.solenoidPlunger,
      pinionMeshed,
      starterArmatureAngle: this.starterArmatureAngle,
      flywheelAngle: this.flywheelAngle,
      alternatorAngle: this.alternatorAngle,
      batterySoc: this.batterySoc,
      batteryOcv,
      batteryTerminalV,
      batteryCurrentA,
      alternatorBPlusV: altStudV,
      alternatorOutputA,
      alternatorRippleVpp,
      regulatorFieldDuty,
      regulatorFieldCurrentA,
      starterTerminal30V,
      starterTerminal50V,
      starterCurrentA,
      loadTotalA,
      groundDropV,
      chargeWarningLamp,
      overchargeWarning,
      relayStarterOn,
      relayMainOn,
      relayHeadlightOn,
      nodeDcV,
      nodeAcV,
      phaseUVoltage,
      bPlusInstV,
      dfPwmLevel,
    };
  }
}
