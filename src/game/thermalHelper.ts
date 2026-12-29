import * as THREE from 'three';
import { garageCareer } from './GarageCareer';

/**
 * Reusable 3D FLIR Thermal Camera emissive highlighter for any modular 3D test bench.
 * Safely stores original material emissives and restores them when FLIR is turned off or fault fixed!
 */
export class BenchThermalHighlighter<PartId extends string> {
  private readonly saved = new Map<THREE.MeshStandardMaterial, { hex: number; intensity: number }>();

  public sync(
    parts: Map<PartId, { root: THREE.Group }>,
    faultyPartIds: Set<PartId>
  ): void {
    for (const [mat, prev] of this.saved) {
      mat.emissive.setHex(prev.hex);
      mat.emissiveIntensity = prev.intensity;
    }
    this.saved.clear();

    if (!garageCareer.isThermalOn() || faultyPartIds.size === 0) return;

    for (const pid of faultyPartIds) {
      const entry = parts.get(pid);
      if (!entry) continue;
      entry.root.traverse((obj) => {
        const mat = (obj as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined;
        if (mat && mat.isMeshStandardMaterial && !this.saved.has(mat)) {
          this.saved.set(mat, { hex: mat.emissive.getHex(), intensity: mat.emissiveIntensity });
          mat.emissive.setHex(0xff4500);
          mat.emissiveIntensity = 1.45;
        }
      });
    }
  }
}
