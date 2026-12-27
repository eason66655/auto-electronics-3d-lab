import * as THREE from 'three';
import { EMS_PARTS_CATALOG } from '../../data/emsCatalog';
import type { LabEngine } from '../../engine/LabEngine';
import type { EngineTelemetry, RpmPreset } from '../../types/lab';
import { buildActuators, type ActuatorsBuildResult } from './parts/ActuatorsBuilder';
import { buildECU, type ECUBuildResult } from './parts/ECUBuilder';
import {
  buildEngineBench,
  CYL_PHASE_DEG,
  updateEngineKinematics,
  type EngineBenchBuildResult,
} from './parts/EngineBenchBuilder';
import { buildSensors, type SensorsBuildResult } from './parts/SensorsBuilder';
import { SignalFlowManager } from './SignalFlowManager';

interface RpmPresetConfig {
  displayRpm: number;
  /** Visual crank angular speed in deg/sec (scaled to clear pedagogical pace) */
  visualDegPerSec: number;
  throttlePct: number;
  injectorPulseMs: number;
  sparkAdvanceDeg: number;
  mafGramsPerSec: number;
}

const RPM_PRESETS: Record<RpmPreset, RpmPresetConfig> = {
  slow: {
    displayRpm: 600,
    visualDegPerSec: 88,
    throttlePct: 8,
    injectorPulseMs: 2.3,
    sparkAdvanceDeg: 8,
    mafGramsPerSec: 2.4,
  },
  idle: {
    displayRpm: 850,
    visualDegPerSec: 190,
    throttlePct: 12,
    injectorPulseMs: 2.8,
    sparkAdvanceDeg: 12,
    mafGramsPerSec: 3.1,
  },
  cruise: {
    displayRpm: 2500,
    visualDegPerSec: 340,
    throttlePct: 38,
    injectorPulseMs: 5.4,
    sparkAdvanceDeg: 26,
    mafGramsPerSec: 18.6,
  },
  wot: {
    displayRpm: 5500,
    visualDegPerSec: 540,
    throttlePct: 92,
    injectorPulseMs: 11.8,
    sparkAdvanceDeg: 34,
    mafGramsPerSec: 78.4,
  },
};

/**
 * Module 1: Engine Electronic Control System (EMS) Orchestrator.
 * Assembles the cutaway I4 DOHC engine bench, all 9 electronic components,
 * routed wiring harnesses, 1-3-4-2 four-stroke physics, fuel spray & spark arcs,
 * and live diagnostic telemetry.
 */
export class EMSSystem {
  private readonly engine: LabEngine;
  private readonly bench: EngineBenchBuildResult;
  private readonly ecu: ECUBuildResult;
  private readonly sensors: SensorsBuildResult;
  private readonly actuators: ActuatorsBuildResult;
  private readonly signalFlow: SignalFlowManager;

  private running = true;
  private rpmPreset: RpmPreset = 'idle';
  private crankAngleDeg = 0; // 0..720 full 4-stroke cycle
  private currentThrottlePct = 12;

  // Track last active cylinder events to trigger harness pulses once per event
  private lastInjectCyl = -1;
  private lastIgniteCyl = -1;

  public readonly telemetry: EngineTelemetry = {
    rpm: 850,
    crankAngleDeg: 0,
    camAngleDeg: 0,
    throttlePct: 12,
    cylinderStrokes: ['进气', '排气', '做功', '压缩'],
    activeInjectCyl: -1,
    activeIgniteCyl: -1,
    injectorPulseMs: 2.8,
    sparkAdvanceDeg: 12,
    mafGramsPerSec: 3.1,
    lambdaValue: 1.0,
  };

  constructor(engine: LabEngine) {
    this.engine = engine;
    const mats = engine.materials;

    // 1. Build mechanical cutaway bench + all 9 EMS electronic assemblies
    this.bench = buildEngineBench(mats, EMS_PARTS_CATALOG.engine_bench);
    this.ecu = buildECU(mats, EMS_PARTS_CATALOG.ecu);
    this.sensors = buildSensors(mats, EMS_PARTS_CATALOG);
    this.actuators = buildActuators(mats, EMS_PARTS_CATALOG);

    // 2. Build 3D wiring harness & directional signal pulse manager
    this.signalFlow = new SignalFlowManager(mats, EMS_PARTS_CATALOG.harness, {
      ecu: this.ecu.connectorWorldAnchor,
      ckp: this.sensors.anchors.ckp,
      cmp: this.sensors.anchors.cmp,
      maf: this.sensors.anchors.maf,
      tps: this.sensors.anchors.tps,
      o2: this.sensors.anchors.o2,
      injectors: this.actuators.anchors.injectors,
      coils: this.actuators.anchors.coils,
    });

    // 3. Add all assemblies to scene & register with LabEngine
    const handles = [
      this.bench.handle,
      this.ecu.handle,
      this.sensors.handles.ckp,
      this.sensors.handles.cmp,
      this.sensors.handles.maf,
      this.sensors.handles.tps,
      this.sensors.handles.o2,
      this.actuators.handles.injectors,
      this.actuators.handles.coils,
      this.actuators.handles.sparkplugs,
      this.signalFlow.harnessHandle,
    ];

    for (const h of handles) {
      engine.systemRoot.add(h.root);
      engine.registerPart(h);
    }
    engine.systemRoot.add(this.signalFlow.pulseGroup);

    // Initial kinematic pose
    this.update(0, 0);

    // Attach frame simulation hook
    engine.addFrameHook((dt, elapsed) => this.update(dt, elapsed));
  }

  public setRunning(running: boolean): void {
    this.running = running;
  }

  public isRunning(): boolean {
    return this.running;
  }

  public setRpmPreset(preset: RpmPreset): void {
    this.rpmPreset = preset;
  }

  public getRpmPreset(): RpmPreset {
    return this.rpmPreset;
  }

  public setSignalFlowEnabled(enabled: boolean): void {
    this.signalFlow.setEnabled(enabled);
  }

  private getStrokeLabel(localDeg: number): string {
    if (localDeg < 180) return '进气';
    if (localDeg < 360) return '压缩';
    if (localDeg < 540) return '做功';
    return '排气';
  }

  private update(dt: number, elapsed: number): void {
    const cfg = RPM_PRESETS[this.rpmPreset];

    if (this.running) {
      this.crankAngleDeg = (this.crankAngleDeg + cfg.visualDegPerSec * dt) % 720;
    }

    const crankRad = THREE.MathUtils.degToRad(this.crankAngleDeg);
    const camRad = crankRad * 0.5;

    // 1. Update engine mechanical kinematics (crank, pistons, conrods, twin cams)
    updateEngineKinematics(this.bench.animated, crankRad);

    // 2. Sync CKP 60-2 trigger wheel & CMP half-moon phase wheel!
    this.sensors.animated.ckpWheel.rotation.x = crankRad;
    this.sensors.animated.cmpWheel.rotation.x = camRad;

    // 3. Smoothly actuate brass butterfly throttle plate & TPS sector gear
    const targetThrottle = cfg.throttlePct + Math.sin(elapsed * 2.2) * 1.6;
    this.currentThrottlePct = THREE.MathUtils.lerp(
      this.currentThrottlePct,
      targetThrottle,
      Math.min(1, dt * 6)
    );
    const butterflyAngle = THREE.MathUtils.degToRad((this.currentThrottlePct / 100) * 82);
    this.sensors.animated.throttleButterfly.rotation.z = butterflyAngle;
    this.sensors.animated.tpsSectorGear.rotation.z = butterflyAngle * 0.85;

    // 4. O2 internal ceramic heater thermal glow & ECU MCU status LED pulse
    this.sensors.animated.o2HeaterMat.emissiveIntensity = 0.8 + Math.sin(elapsed * 3.2) * 0.25;
    this.ecu.statusLedMat.emissiveIntensity = this.running
      ? 1.1 + Math.sin(elapsed * 8.5) * 0.8
      : 0.45;

    // 5. Evaluate 4-Stroke Events across Cylinders 1–4 (Firing Order: 1-3-4-2)
    let activeInjectCyl = -1;
    let activeIgniteCyl = -1;
    const strokes: [string, string, string, string] = ['进气', '压缩', '做功', '排气'];

    for (let i = 0; i < 4; i++) {
      // Local cycle angle for cylinder i in [0, 720)
      const localDeg = (this.crankAngleDeg - CYL_PHASE_DEG[i] + 720) % 720;
      strokes[i] = this.getStrokeLabel(localDeg);

      // Fuel Injection Window: Intake stroke (25° .. 115° local angle)
      const inInjectWindow = localDeg >= 25 && localDeg <= 115;
      const sprayMat = this.actuators.animated.fuelSprayMats[i];
      const sprayMesh = this.actuators.animated.fuelSprays[i];
      if (inInjectWindow && this.running) {
        activeInjectCyl = i;
        const pulseEnvelope = Math.sin(((localDeg - 25) / 90) * Math.PI);
        sprayMat.opacity = 0.62 * pulseEnvelope;
        const s = 0.82 + 0.32 * pulseEnvelope;
        sprayMesh.scale.set(s, 0.75 + 0.35 * pulseEnvelope, s);
      } else {
        sprayMat.opacity = 0;
      }

      // Spark Ignition Window: End of Compression TDC (360° - advance .. 360° + 18°)
      const ignStart = 360 - cfg.sparkAdvanceDeg;
      const ignEnd = 360 + 22;
      const inIgniteWindow = localDeg >= ignStart && localDeg <= ignEnd;
      const arcMat = this.actuators.animated.sparkArcMats[i];
      const arcGroup = this.actuators.animated.sparkArcs[i];
      const sparkLight = this.actuators.animated.sparkLights[i];
      if (inIgniteWindow && this.running) {
        activeIgniteCyl = i;
        const sparkEnv = Math.sin(((localDeg - ignStart) / (ignEnd - ignStart)) * Math.PI);
        arcMat.opacity = 0.95 * sparkEnv;
        arcGroup.visible = true;
        arcGroup.rotation.y = elapsed * 24;
        sparkLight.intensity = 2.8 * sparkEnv;
      } else {
        arcMat.opacity = 0;
        arcGroup.visible = false;
        sparkLight.intensity = 0;
      }
    }

    // Trigger 3D wiring harness pulses when a new cylinder starts injection or ignition
    if (activeInjectCyl !== -1 && activeInjectCyl !== this.lastInjectCyl) {
      this.signalFlow.triggerActuatorBurst('inject', activeInjectCyl);
    }
    this.lastInjectCyl = activeInjectCyl;

    if (activeIgniteCyl !== -1 && activeIgniteCyl !== this.lastIgniteCyl) {
      this.signalFlow.triggerActuatorBurst('ignite', activeIgniteCyl);
    }
    this.lastIgniteCyl = activeIgniteCyl;

    // 6. Advance 3D harness current & signal particles
    const speedScale = cfg.visualDegPerSec / 190;
    const harnessVisible =
      this.signalFlow.harnessHandle.visible && this.engine.getIsolatedPartId() === null;
    this.signalFlow.update(this.running ? dt : 0, speedScale, harnessVisible);

    // 7. Update shared telemetry object for HUD & Live Oscilloscope
    this.telemetry.rpm = cfg.displayRpm + Math.round(Math.sin(elapsed * 4.1) * 14);
    this.telemetry.crankAngleDeg = this.crankAngleDeg;
    this.telemetry.camAngleDeg = (this.crankAngleDeg * 0.5) % 360;
    this.telemetry.throttlePct = this.currentThrottlePct;
    this.telemetry.cylinderStrokes = strokes;
    this.telemetry.activeInjectCyl = activeInjectCyl;
    this.telemetry.activeIgniteCyl = activeIgniteCyl;
    this.telemetry.injectorPulseMs = cfg.injectorPulseMs;
    this.telemetry.sparkAdvanceDeg = cfg.sparkAdvanceDeg;
    this.telemetry.mafGramsPerSec = cfg.mafGramsPerSec;
    this.telemetry.lambdaValue = 1.0 + Math.sin(elapsed * 3.8) * 0.03;
  }
}
