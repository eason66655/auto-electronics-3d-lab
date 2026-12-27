import * as THREE from 'three';
import { enableShadows, tagPartId } from '../../geometry/primitives';
import type { MaterialLibrary } from '../../materials/materialLibrary';
import type { LabPartHandle, PartMetadata, SignalPathSpec } from '../../types/lab';

interface ActivePulse {
  spec: SignalPathSpec;
  mesh: THREE.Mesh;
  t: number; // 0..1 along curve
  active: boolean;
}

export interface HarnessAnchors {
  ecu: THREE.Vector3;
  ckp: THREE.Vector3;
  cmp: THREE.Vector3;
  maf: THREE.Vector3;
  tps: THREE.Vector3;
  o2: THREE.Vector3;
  injectors: THREE.Vector3[];
  coils: THREE.Vector3[];
}

/**
 * Builds the 3D corrugated automotive wiring harness routing all 5 sensors
 * and 8 cylinder actuators cleanly into the ECU 64-pin header, and drives
 * real-time directional energy pulses showing current & signal transmission.
 */
export class SignalFlowManager {
  public readonly harnessHandle: LabPartHandle;
  public readonly pulseGroup: THREE.Group;

  private readonly paths: SignalPathSpec[] = [];
  private readonly pulses: ActivePulse[] = [];
  private readonly sensorPulseMat: THREE.MeshBasicMaterial;
  private readonly injectPulseMat: THREE.MeshBasicMaterial;
  private readonly ignitePulseMat: THREE.MeshBasicMaterial;

  private flowEnabled = true;

  constructor(
    mats: MaterialLibrary,
    meta: PartMetadata,
    anchors: HarnessAnchors
  ) {
    const harnessRoot = new THREE.Group();
    harnessRoot.name = 'part_harness';

    this.pulseGroup = new THREE.Group();
    this.pulseGroup.name = 'signal_flow_pulses';

    // Shared glowing pulse materials (HDR-bright additive pills)
    this.sensorPulseMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.95,
    });
    this.injectPulseMat = new THREE.MeshBasicMaterial({
      color: 0xf59e0b,
      transparent: true,
      opacity: 0.98,
    });
    this.ignitePulseMat = new THREE.MeshBasicMaterial({
      color: 0xa855f7,
      transparent: true,
      opacity: 0.98,
    });

    const ecuIn = anchors.ecu.clone();
    // Main trunk distribution hub just outside the ECU plug
    const trunkHub = new THREE.Vector3(2.22, 0.96, 0.65);
    const upperRailHub = new THREE.Vector3(2.15, 2.75, 0.78);

    // Helper to add a harness cable route + optional colored accent stripe
    const addRoute = (
      id: string,
      fromPartId: string,
      toPartId: string,
      type: 'sensor' | 'inject' | 'ignite',
      pts: THREE.Vector3[],
      tubeRadius: number,
      cylinderIndex?: number
    ) => {
      const curve = new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0.35);

      // Corrugated conduit outer sheath
      const tube = new THREE.Mesh(
        new THREE.TubeGeometry(curve, 36, tubeRadius, 8, false),
        mats.harnessConduit
      );
      harnessRoot.add(tube);

      // Subtle glowing signal trace filament hugging the conduit
      const traceColor =
        type === 'sensor' ? 0x0ea5e9 : type === 'inject' ? 0xd97706 : 0x8b5cf6;
      const linePts = curve.getPoints(44);
      const traceLine = new THREE.Line(
        new THREE.BufferGeometry().setFromPoints(linePts),
        new THREE.LineBasicMaterial({
          color: traceColor,
          transparent: true,
          opacity: 0.45,
        })
      );
      harnessRoot.add(traceLine);

      const spec: SignalPathSpec = {
        id,
        fromPartId,
        toPartId,
        type,
        cylinderIndex,
        curve,
        color: traceColor,
        speed: type === 'sensor' ? 0.55 : type === 'inject' ? 1.45 : 1.75,
      };
      this.paths.push(spec);
    };

    // -----------------------------------------------------------------------
    // A. SENSOR INPUT ROUTES (Sensor -> ECU)
    // -----------------------------------------------------------------------
    // 1. CKP -> ECU (runs neatly along lower front block rail)
    addRoute(
      'sig_ckp',
      'ckp',
      'ecu',
      'sensor',
      [
        anchors.ckp.clone(),
        new THREE.Vector3(-2.3, -0.15, 1.15),
        new THREE.Vector3(-0.6, -0.25, 1.12),
        new THREE.Vector3(1.5, 0.15, 1.05),
        trunkHub.clone(),
        ecuIn.clone(),
      ],
      0.028
    );

    // 2. CMP -> ECU (drops down rear right corner of cylinder head)
    addRoute(
      'sig_cmp',
      'cmp',
      'ecu',
      'sensor',
      [
        anchors.cmp.clone(),
        new THREE.Vector3(2.62, 2.7, 0.45),
        new THREE.Vector3(2.45, 1.75, 0.55),
        trunkHub.clone(),
        ecuIn.clone(),
      ],
      0.025
    );

    // 3. MAF -> ECU
    addRoute(
      'sig_maf',
      'maf',
      'ecu',
      'sensor',
      [
        anchors.maf.clone(),
        new THREE.Vector3(2.96, 1.72, 1.18),
        new THREE.Vector3(2.65, 1.28, 0.92),
        trunkHub.clone(),
        ecuIn.clone(),
      ],
      0.026
    );

    // 4. TPS / ETC -> ECU
    addRoute(
      'sig_tps',
      'tps',
      'ecu',
      'sensor',
      [
        anchors.tps.clone(),
        new THREE.Vector3(2.55, 1.48, 1.62),
        new THREE.Vector3(2.48, 1.18, 1.02),
        trunkHub.clone(),
        ecuIn.clone(),
      ],
      0.028
    );

    // 5. O2 Sensor -> ECU (routed around rear side of engine block away from hot manifold)
    addRoute(
      'sig_o2',
      'o2',
      'ecu',
      'sensor',
      [
        anchors.o2.clone(),
        new THREE.Vector3(0.85, 1.68, -1.72),
        new THREE.Vector3(2.25, 1.55, -1.25),
        new THREE.Vector3(2.52, 1.05, -0.45),
        ecuIn.clone(),
      ],
      0.026
    );

    // -----------------------------------------------------------------------
    // B. ACTUATOR OUTPUT ROUTES (ECU -> 4x Injectors & 4x Ignition Coils)
    // -----------------------------------------------------------------------
    for (let i = 0; i < 4; i++) {
      // ECU -> Injector i (amber 12V PWM pulses)
      const injA = anchors.injectors[i];
      addRoute(
        `sig_inj_${i}`,
        'ecu',
        'injectors',
        'inject',
        [
          ecuIn.clone(),
          trunkHub.clone(),
          upperRailHub.clone(),
          new THREE.Vector3(injA.x + 0.18, 2.78, 1.38),
          injA.clone(),
        ],
        0.02,
        i
      );

      // ECU -> Ignition Coil i (violet-blue IGT trigger pulses)
      const coilA = anchors.coils[i];
      addRoute(
        `sig_ign_${i}`,
        'ecu',
        'coils',
        'ignite',
        [
          ecuIn.clone(),
          trunkHub.clone(),
          new THREE.Vector3(2.24, 3.32, 0.36),
          new THREE.Vector3(coilA.x + 0.12, 3.42, 0.36),
          coilA.clone(),
        ],
        0.02,
        i
      );
    }

    // Thick main harness trunk sleeve entering the ECU connector
    const mainTrunkCurve = new THREE.CatmullRomCurve3([
      ecuIn.clone(),
      trunkHub.clone(),
      upperRailHub.clone(),
    ]);
    const mainTrunk = new THREE.Mesh(
      new THREE.TubeGeometry(mainTrunkCurve, 24, 0.062, 12, false),
      mats.harnessConduit
    );
    harnessRoot.add(mainTrunk);

    // Harness retaining clips along engine block
    for (const clipPos of [trunkHub, upperRailHub, new THREE.Vector3(2.24, 3.32, 0.36)]) {
      const clip = new THREE.Mesh(
        new THREE.TorusGeometry(0.068, 0.015, 8, 18),
        mats.connectorGray
      );
      clip.position.copy(clipPos);
      harnessRoot.add(clip);
    }

    // Instantiate glowing pulse beads for each route
    const beadGeom = new THREE.SphereGeometry(0.044, 12, 12);
    const haloGeom = new THREE.SphereGeometry(0.082, 10, 10);

    for (const spec of this.paths) {
      const count = spec.type === 'sensor' ? 3 : 2;
      const mat =
        spec.type === 'sensor'
          ? this.sensorPulseMat
          : spec.type === 'inject'
            ? this.injectPulseMat
            : this.ignitePulseMat;

      const haloMat = mat.clone();
      haloMat.opacity = 0.28;
      haloMat.depthWrite = false;
      haloMat.blending = THREE.AdditiveBlending;

      for (let k = 0; k < count; k++) {
        const mesh = new THREE.Mesh(beadGeom, mat);
        const halo = new THREE.Mesh(haloGeom, haloMat);
        mesh.add(halo);
        mesh.visible = false;
        this.pulseGroup.add(mesh);

        this.pulses.push({
          spec,
          mesh,
          t: k / count,
          active: spec.type === 'sensor',
        });
      }
    }

    enableShadows(harnessRoot, true, true);
    tagPartId(harnessRoot, meta.id);

    this.harnessHandle = {
      id: meta.id,
      meta,
      root: harnessRoot,
      shellMeshes: [],
      labelAnchor: new THREE.Vector3(2.18, 1.9, 0.72),
      assemblyBasePos: harnessRoot.position.clone(),
      assemblyExplodeOffset: new THREE.Vector3(0.45, 0.15, 0.25),
      subExplodes: [],
      visible: true,
      xray: false,
      localExplode: 0,
    };
  }

  public setEnabled(enabled: boolean): void {
    this.flowEnabled = enabled;
    if (!enabled) {
      this.pulseGroup.visible = false;
    }
  }

  /** Fires a burst of actuator drive pulses from ECU to a specific cylinder */
  public triggerActuatorBurst(type: 'inject' | 'ignite', cylinderIndex: number): void {
    if (!this.flowEnabled) return;
    let idx = 0;
    for (const p of this.pulses) {
      if (p.spec.type === type && p.spec.cylinderIndex === cylinderIndex) {
        p.active = true;
        p.t = idx === 0 ? 0.0 : -0.14;
        idx++;
      }
    }
  }

  public update(dt: number, simSpeedScale: number, harnessVisible: boolean): void {
    const show = this.flowEnabled && harnessVisible;
    this.pulseGroup.visible = show;
    if (!show) return;

    const speedFactor = THREE.MathUtils.clamp(0.65 + simSpeedScale * 0.55, 0.45, 2.4);

    for (const p of this.pulses) {
      if (!p.active) {
        p.mesh.visible = false;
        continue;
      }

      p.t += dt * p.spec.speed * speedFactor;

      if (p.spec.type === 'sensor') {
        if (p.t > 1) p.t -= 1;
        p.mesh.visible = true;
        p.spec.curve.getPointAt(THREE.MathUtils.clamp(p.t, 0, 1), p.mesh.position);
      } else {
        // One-shot burst from ECU -> Actuator
        if (p.t >= 1) {
          p.active = false;
          p.mesh.visible = false;
        } else if (p.t < 0) {
          p.mesh.visible = false;
        } else {
          p.mesh.visible = true;
          p.spec.curve.getPointAt(p.t, p.mesh.position);
        }
      }
    }
  }
}
