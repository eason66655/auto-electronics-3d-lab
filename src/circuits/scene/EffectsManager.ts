import * as THREE from 'three';

interface SmokePuff {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  vel: THREE.Vector3;
  life: number;
  maxLife: number;
}

interface SparkDot {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  vel: THREE.Vector3;
  life: number;
  maxLife: number;
}

/**
 * Tactile 3D Fault & Overheat Particle System (Tinkercad / PhET inspired!):
 * Emits rising grey-charcoal smoke puffs & crackling orange-white electrical sparks
 * directly from any component experiencing real overcurrent, overpower, reverse
 * electrolytic polarity, blown fuse, or power-rail short circuit!
 */
export class CircuitEffectsManager {
  public readonly group = new THREE.Group();

  private readonly smokeGeom = new THREE.SphereGeometry(0.11, 10, 8);
  private readonly sparkGeom = new THREE.SphereGeometry(0.028, 6, 6);
  private readonly smokes: SmokePuff[] = [];
  private readonly sparks: SparkDot[] = [];
  private emitTimer = 0;

  constructor() {
    this.group.name = 'circuit_fault_fx';
  }

  public emitHazard(worldPos: THREE.Vector3, severe: boolean): void {
    // Emit smoke puff
    if (this.smokes.length < 48) {
      const mat = new THREE.MeshBasicMaterial({
        color: severe ? 0x334155 : 0x94a3b8,
        transparent: true,
        opacity: 0.65,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(this.smokeGeom, mat);
      mesh.position.set(
        worldPos.x + (Math.random() - 0.5) * 0.16,
        worldPos.y + 0.45,
        worldPos.z + (Math.random() - 0.5) * 0.16
      );
      mesh.scale.setScalar(0.55 + Math.random() * 0.3);
      this.group.add(mesh);
      this.smokes.push({
        mesh,
        mat,
        vel: new THREE.Vector3((Math.random() - 0.5) * 0.28, 0.85 + Math.random() * 0.45, (Math.random() - 0.5) * 0.28),
        life: 0,
        maxLife: 1.1 + Math.random() * 0.6,
      });
    }

    // Emit crackling sparks for shorts / blown fuses / severe overcurrent
    const sparkCount = severe ? 4 : 2;
    for (let i = 0; i < sparkCount && this.sparks.length < 40; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: Math.random() > 0.35 ? 0xfbbf24 : 0xffffff,
        transparent: true,
        opacity: 1,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(this.sparkGeom, mat);
      mesh.position.set(worldPos.x, worldPos.y + 0.38, worldPos.z);
      this.group.add(mesh);
      const ang = Math.random() * Math.PI * 2;
      const spd = 1.4 + Math.random() * 2.2;
      this.sparks.push({
        mesh,
        mat,
        vel: new THREE.Vector3(Math.cos(ang) * spd, 1.8 + Math.random() * 1.8, Math.sin(ang) * spd),
        life: 0,
        maxLife: 0.22 + Math.random() * 0.18,
      });
    }
  }

  public update(dt: number, hazardSources: { pos: THREE.Vector3; severe: boolean }[]): void {
    this.emitTimer += dt;
    if (this.emitTimer >= 0.14 && hazardSources.length > 0) {
      this.emitTimer = 0;
      for (const h of hazardSources) {
        this.emitHazard(h.pos, h.severe);
      }
    }

    // Advance smoke puffs
    for (let i = this.smokes.length - 1; i >= 0; i--) {
      const s = this.smokes[i];
      s.life += dt;
      if (s.life >= s.maxLife) {
        this.group.remove(s.mesh);
        s.mat.dispose();
        this.smokes.splice(i, 1);
        continue;
      }
      const u = s.life / s.maxLife;
      s.mesh.position.addScaledVector(s.vel, dt);
      s.mesh.scale.setScalar(0.6 + u * 2.1);
      s.mat.opacity = 0.62 * (1 - u);
    }

    // Advance gravity sparks
    for (let i = this.sparks.length - 1; i >= 0; i--) {
      const sp = this.sparks[i];
      sp.life += dt;
      if (sp.life >= sp.maxLife) {
        this.group.remove(sp.mesh);
        sp.mat.dispose();
        this.sparks.splice(i, 1);
        continue;
      }
      const u = sp.life / sp.maxLife;
      sp.vel.y -= 9.8 * dt;
      sp.mesh.position.addScaledVector(sp.vel, dt);
      sp.mat.opacity = 1 - u;
    }
  }

  public clear(): void {
    for (const s of this.smokes) {
      this.group.remove(s.mesh);
      s.mat.dispose();
    }
    for (const sp of this.sparks) {
      this.group.remove(sp.mesh);
      sp.mat.dispose();
    }
    this.smokes.length = 0;
    this.sparks.length = 0;
  }
}
