import * as THREE from 'three';

export type PartCategory = 'ecu' | 'sensor' | 'actuator' | 'mechanical' | 'harness';

export type SystemId = 'ems' | 'power' | 'chassis' | 'circuits' | 'canbus';

export type ClipAxis = 'off' | 'x' | 'y' | 'z';

export type RpmPreset = 'slow' | 'idle' | 'cruise' | 'wot';

export type CameraPreset = 'iso' | 'intake' | 'exhaust' | 'top' | 'timing';

export interface ElectricalSpec {
  label: string;
  value: string;
}

export interface InternalStructureItem {
  name: string;
  desc: string;
}

export interface PartMetadata {
  id: string;
  code: string;
  name: string;
  shortLabel?: string;
  enName: string;
  category: PartCategory;
  categoryLabel: string;
  summary: string;
  purpose: string;
  principle: string;
  specs: ElectricalSpec[];
  internalStructures: InternalStructureItem[];
  faultTips: string[];
  signalType?: 'sensor' | 'inject' | 'ignite' | 'control';
  /** Default camera offset relative to part world center when focused/isolated */
  inspectOffset: [number, number, number];
  /** Whether this part supports rich internal sub-assembly explode */
  hasInternalDetail: boolean;
}

export interface SubExplodeBinding {
  object: THREE.Object3D;
  basePos: THREE.Vector3;
  offset: THREE.Vector3;
  /** Optional rotation delta in radians when exploded */
  rotOffset?: THREE.Euler;
  baseRot?: THREE.Euler;
  /** Start/end threshold in [0, 1] for choreographed staging */
  startT?: number;
  endT?: number;
}

export interface LabPartHandle {
  id: string;
  meta: PartMetadata;
  root: THREE.Group;
  /** Meshes marked as outer shells that become translucent in X-Ray mode */
  shellMeshes: THREE.Mesh[];
  /** Anchor position (local to root) for 3D CSS2D annotation pin */
  labelAnchor: THREE.Vector3;
  /** Assembly-level explode vector applied to root (in parent space) */
  assemblyBasePos: THREE.Vector3;
  assemblyExplodeOffset: THREE.Vector3;
  /** Internal sub-assembly explode bindings */
  subExplodes: SubExplodeBinding[];
  visible: boolean;
  xray: boolean;
  localExplode: number;
}

export interface SignalPathSpec {
  id: string;
  fromPartId: string;
  toPartId: string;
  type: 'sensor' | 'inject' | 'ignite';
  cylinderIndex?: number; // 0..3 for injector / ignition firing sync
  curve: THREE.CatmullRomCurve3;
  color: number;
  speed: number;
}

export interface EngineTelemetry {
  rpm: number;
  crankAngleDeg: number; // 0..720 (full 4-stroke cycle)
  camAngleDeg: number;   // 0..360
  throttlePct: number;   // 0..100
  cylinderStrokes: [string, string, string, string];
  activeInjectCyl: number; // -1 or 0..3
  activeIgniteCyl: number; // -1 or 0..3
  injectorPulseMs: number;
  sparkAdvanceDeg: number;
  mafGramsPerSec: number;
  lambdaValue: number;
  misfiring?: boolean;
  ckpSignalAlive?: boolean;
  o2ClosedLoop?: boolean;
  ignCyl1Dead?: boolean;
  injCyl3Dead?: boolean;
}

export interface PlannedModuleInfo {
  id: SystemId;
  code: string;
  title: string;
  enTitle: string;
  description: string;
  parts: { name: string; en: string; role: string }[];
}
