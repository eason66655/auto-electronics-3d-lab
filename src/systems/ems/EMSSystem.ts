import * as THREE from 'three';
import { EMS_PARTS_CATALOG } from '../../data/emsCatalog';
import type { LabEngine } from '../../engine/LabEngine';
import { autoSound } from '../../game/AutoSoundEngine';
import { garageCareer } from '../../game/GarageCareer';
import type { EngineTelemetry, RpmPreset } from '../../types/lab';
import {
  EMS_FAULT_REPAIR_MAP,
  type EmsFaultId,
  type EmsSnapshotForVerify,
} from './emsWorkOrders';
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
  private revving = false;
  private revAmount = 0; // 0..1 smooth interactive throttle rev surge!
  private soundEnabled = true;

  public readonly activeFaults = new Set<EmsFaultId>();
  private readonly thermalSaved = new Map<THREE.MeshStandardMaterial, { hex: number; intensity: number }>();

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
    misfiring: false,
    ckpSignalAlive: true,
    o2ClosedLoop: true,
    ignCyl1Dead: false,
    injCyl3Dead: false,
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

  public setRevving(active: boolean): void {
    this.revving = active;
  }

  public setSoundActive(active: boolean): void {
    this.soundEnabled = active;
    if (!active) autoSound.stopEngineLoop();
  }

  public setFaults(faults: EmsFaultId[]): void {
    this.activeFaults.clear();
    for (const f of faults) this.activeFaults.add(f);
    this.syncThermalGlow();
  }

  public clearFaults(): void {
    this.activeFaults.clear();
    this.syncThermalGlow();
  }

  /** Repairs any active fault owned by partId. Returns true if an actual fault was fixed! */
  public repairPart(partId: string): boolean {
    let fixed = false;
    for (const f of Array.from(this.activeFaults)) {
      if (EMS_FAULT_REPAIR_MAP[f].partId === partId) {
        this.activeFaults.delete(f);
        fixed = true;
      }
    }
    this.syncThermalGlow();
    return fixed;
  }

  public getActiveDtcs(): { code: string; desc: string }[] {
    return Array.from(this.activeFaults).map((f) => ({
      code: EMS_FAULT_REPAIR_MAP[f].dtc,
      desc: EMS_FAULT_REPAIR_MAP[f].dtcDesc,
    }));
  }

  public getVerifySnapshot(): EmsSnapshotForVerify {
    const fCkp = this.activeFaults.has('ckp_open');
    const fIgn1 = this.activeFaults.has('ign_cyl1_open');
    const fInj3 = this.activeFaults.has('inj_cyl3_open');
    const fMaf = this.activeFaults.has('maf_dirty');
    const fO2 = this.activeFaults.has('o2_dead');
    const cfg = RPM_PRESETS[this.rpmPreset];
    const misfiring = !fCkp && (fIgn1 || fInj3);
    const rpm = fCkp ? 0 : Math.max(520, cfg.displayRpm - (misfiring ? 140 : 0));
    const maf = fCkp ? 0 : fMaf ? 1.2 : cfg.mafGramsPerSec;
    const lam = fCkp ? 1.0 : fInj3 ? 1.28 : fMaf ? 0.78 : fO2 ? 0.88 : 1.0;
    return {
      rpm,
      lambdaValue: lam,
      mafGramsPerSec: maf,
      injectorPulseMs: fCkp ? 0 : cfg.injectorPulseMs,
      misfiring,
      ckpSignalAlive: !fCkp,
      o2ClosedLoop: !fO2,
      activeFaults: new Set(this.activeFaults),
    };
  }

  public syncThermalGlow(): void {
    // Restore any previously tinted thermal materials
    for (const [mat, prev] of this.thermalSaved) {
      mat.emissive.setHex(prev.hex);
      mat.emissiveIntensity = prev.intensity;
    }
    this.thermalSaved.clear();

    if (!garageCareer.isThermalOn() || this.activeFaults.size === 0) return;

    const faultyParts = new Set(Array.from(this.activeFaults).map((f) => EMS_FAULT_REPAIR_MAP[f].partId));
    for (const pid of faultyParts) {
      const handle = this.engine.getPart(pid);
      if (!handle) continue;
      handle.root.traverse((obj) => {
        const m = (obj as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined;
        if (m && m.isMeshStandardMaterial && !this.thermalSaved.has(m)) {
          this.thermalSaved.set(m, { hex: m.emissive.getHex(), intensity: m.emissiveIntensity });
          m.emissive.setHex(0xff4500);
          m.emissiveIntensity = 1.45;
        }
      });
    }
  }

  private getStrokeLabel(localDeg: number): string {
    if (localDeg < 180) return '进气';
    if (localDeg < 360) return '压缩';
    if (localDeg < 540) return '做功';
    return '排气';
  }

  private update(dt: number, elapsed: number): void {
    const cfg = RPM_PRESETS[this.rpmPreset];
    const fCkp = this.activeFaults.has('ckp_open');
    const fIgn1 = this.activeFaults.has('ign_cyl1_open');
    const fInj3 = this.activeFaults.has('inj_cyl3_open');
    const fMaf = this.activeFaults.has('maf_dirty');
    const fO2 = this.activeFaults.has('o2_dead');

    // Interactive Throttle Rev Pedal smoothing (blasts up to 6200 RPM on hold!)
    const revTarget = this.revving && !fCkp ? 1 : 0;
    const revRate = revTarget > this.revAmount ? 4.8 : 2.6;
    this.revAmount += (revTarget - this.revAmount) * Math.min(1, dt * revRate);

    const effectiveRunning = this.running && !fCkp;
    const misfiring = effectiveRunning && (fIgn1 || fInj3);
    const revVisualBoost = this.revAmount * (fMaf ? 180 : 390);
    const visDegSec = effectiveRunning ? cfg.visualDegPerSec + revVisualBoost : 0;

    if (effectiveRunning) {
      this.crankAngleDeg = (this.crankAngleDeg + visDegSec * dt) % 720;
    }

    // Physical 3D misfire engine-block vibration shudder!
    this.engine.systemRoot.rotation.z = misfiring ? Math.sin(elapsed * 34) * 0.017 : 0;

    const crankRad = THREE.MathUtils.degToRad(this.crankAngleDeg);
    const camRad = crankRad * 0.5;

    // 1. Update engine mechanical kinematics (crank, pistons, conrods, twin cams)
    updateEngineKinematics(this.bench.animated, crankRad);

    // 2. Sync CKP 60-2 trigger wheel & CMP half-moon phase wheel!
    this.sensors.animated.ckpWheel.rotation.x = crankRad;
    this.sensors.animated.cmpWheel.rotation.x = camRad;

    // 3. Smoothly actuate brass butterfly throttle plate & TPS sector gear
    const targetThrottle = Math.min(100, cfg.throttlePct + this.revAmount * 84 + Math.sin(elapsed * 2.2) * 1.4);
    this.currentThrottlePct = THREE.MathUtils.lerp(
      this.currentThrottlePct,
      targetThrottle,
      Math.min(1, dt * 8)
    );
    const butterflyAngle = THREE.MathUtils.degToRad((this.currentThrottlePct / 100) * 82);
    this.sensors.animated.throttleButterfly.rotation.z = butterflyAngle;
    this.sensors.animated.tpsSectorGear.rotation.z = butterflyAngle * 0.85;

    // 4. O2 internal ceramic heater thermal glow & ECU MCU status LED pulse
    this.sensors.animated.o2HeaterMat.emissiveIntensity = fO2 ? 0.04 : 0.8 + Math.sin(elapsed * 3.2) * 0.25;
    this.ecu.statusLedMat.emissiveIntensity = effectiveRunning
      ? 1.1 + Math.sin(elapsed * 8.5) * 0.8
      : 0.2;

    // 5. Evaluate 4-Stroke Events across Cylinders 1–4 (Firing Order: 1-3-4-2)
    let activeInjectCyl = -1;
    let activeIgniteCyl = -1;
    const strokes: [string, string, string, string] = ['进气', '压缩', '做功', '排气'];

    for (let i = 0; i < 4; i++) {
      // Local cycle angle for cylinder i in [0, 720)
      const localDeg = (this.crankAngleDeg - CYL_PHASE_DEG[i] + 720) % 720;
      strokes[i] = this.getStrokeLabel(localDeg);

      // Fuel Injection Window: Intake stroke (25° .. 115° local angle)
      const injDead = i === 2 && fInj3;
      const inInjectWindow = localDeg >= 25 && localDeg <= 115 && !injDead;
      const sprayMat = this.actuators.animated.fuelSprayMats[i];
      const sprayMesh = this.actuators.animated.fuelSprays[i];
      if (inInjectWindow && effectiveRunning) {
        activeInjectCyl = i;
        const pulseEnvelope = Math.sin(((localDeg - 25) / 90) * Math.PI);
        sprayMat.opacity = 0.65 * pulseEnvelope;
        const s = 0.82 + 0.34 * pulseEnvelope;
        sprayMesh.scale.set(s, 0.75 + 0.38 * pulseEnvelope, s);
      } else {
        sprayMat.opacity = 0;
      }

      // Spark Ignition Window: End of Compression TDC (360° - advance .. 360° + 18°)
      const ignDead = i === 0 && fIgn1;
      const ignStart = 360 - cfg.sparkAdvanceDeg;
      const ignEnd = 360 + 22;
      const inIgniteWindow = localDeg >= ignStart && localDeg <= ignEnd && !ignDead;
      const arcMat = this.actuators.animated.sparkArcMats[i];
      const arcGroup = this.actuators.animated.sparkArcs[i];
      const sparkLight = this.actuators.animated.sparkLights[i];
      if (inIgniteWindow && effectiveRunning) {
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
    const speedScale = Math.max(0.2, visDegSec / 190);
    const harnessVisible =
      this.signalFlow.harnessHandle.visible && this.engine.getIsolatedPartId() === null;
    this.signalFlow.update(effectiveRunning ? dt : 0, speedScale, harnessVisible);

    // 7. Update shared telemetry object for HUD, Live Engine Audio & Oscilloscope
    const revRpmAdd = Math.round(this.revAmount * (fMaf ? 2600 : 5200));
    const displayRpm = effectiveRunning
      ? Math.min(6400, Math.max(480, cfg.displayRpm + revRpmAdd - (misfiring ? 150 : 0) + Math.round(Math.sin(elapsed * (misfiring ? 14 : 4.1)) * (misfiring ? 65 : 14))))
      : 0;
    const mafVal = !effectiveRunning ? 0 : fMaf ? 1.2 + this.revAmount * 9.5 : cfg.mafGramsPerSec + this.revAmount * 76;
    const lamVal = !effectiveRunning
      ? 1.0
      : fInj3
        ? 1.28 + Math.sin(elapsed * 5) * 0.04
        : fMaf
          ? 0.78 + Math.sin(elapsed * 4) * 0.03
          : fO2
            ? 0.88
            : 1.0 + Math.sin(elapsed * 3.8) * 0.03;

    this.telemetry.rpm = displayRpm;
    this.telemetry.crankAngleDeg = this.crankAngleDeg;
    this.telemetry.camAngleDeg = (this.crankAngleDeg * 0.5) % 360;
    this.telemetry.throttlePct = this.currentThrottlePct;
    this.telemetry.cylinderStrokes = strokes;
    this.telemetry.activeInjectCyl = activeInjectCyl;
    this.telemetry.activeIgniteCyl = activeIgniteCyl;
    this.telemetry.injectorPulseMs = !effectiveRunning ? 0 : cfg.injectorPulseMs + this.revAmount * 8.2;
    this.telemetry.sparkAdvanceDeg = Math.min(38, cfg.sparkAdvanceDeg + Math.round(this.revAmount * 16));
    this.telemetry.mafGramsPerSec = mafVal;
    this.telemetry.lambdaValue = lamVal;
    this.telemetry.misfiring = misfiring;
    this.telemetry.ckpSignalAlive = !fCkp;
    this.telemetry.o2ClosedLoop = !fO2;
    this.telemetry.ignCyl1Dead = fIgn1;
    this.telemetry.injCyl3Dead = fInj3;

    autoSound.updateEngineSound(this.soundEnabled && effectiveRunning, displayRpm, this.currentThrottlePct, misfiring);
  }
}
