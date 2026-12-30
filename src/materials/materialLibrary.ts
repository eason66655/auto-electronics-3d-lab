import * as THREE from 'three';
import {
  createBrushedMetalTexture,
  createCastMetalBumpTexture,
  createCopperWindingTextures,
  createCorrugatedBumpTexture,
  createEcuCoverLabelTexture,
  createEcuPcbTexture,
  createSparkCeramicTexture,
} from './textures';

/**
 * Centralized industrial automotive PBR Material Library.
 * Every material shares the active clippingPlanes reference so real-time
 * cross-section slicing works uniformly across all parts and sub-assemblies.
 */
export class MaterialLibrary {
  public readonly clippingPlanes: THREE.Plane[];

  // Cast & Machined Metals
  public readonly castAluminum: THREE.MeshStandardMaterial;
  public readonly darkCastAluminum: THREE.MeshStandardMaterial;
  public readonly engineBlockMetal: THREE.MeshStandardMaterial;
  public readonly machinedSteel: THREE.MeshStandardMaterial;
  public readonly stainlessSteel: THREE.MeshStandardMaterial;
  public readonly chromePlated: THREE.MeshStandardMaterial;
  public readonly castIronExhaust: THREE.MeshStandardMaterial;
  public readonly brass: THREE.MeshStandardMaterial;
  public readonly laminatedSteel: THREE.MeshStandardMaterial;
  public readonly anodizedDarkGray: THREE.MeshStandardMaterial;
  public readonly fuelRailAluminum: THREE.MeshStandardMaterial;
  public readonly benchFrameSteel: THREE.MeshStandardMaterial;
  public readonly cutawaySectionRed: THREE.MeshStandardMaterial;
  public readonly oilFilterBlue: THREE.MeshStandardMaterial;
  public readonly valveCoverAnodized: THREE.MeshStandardMaterial;

  // Copper & Electronics
  public readonly copperPrimary: THREE.MeshStandardMaterial;
  public readonly copperSecondary: THREE.MeshStandardMaterial;
  public readonly copperSolid: THREE.MeshStandardMaterial;
  public readonly ecuPcb: THREE.MeshStandardMaterial;
  public readonly ecuCoverPlate: THREE.MeshStandardMaterial;
  public readonly icPackage: THREE.MeshStandardMaterial;
  public readonly goldContact: THREE.MeshStandardMaterial;
  public readonly solderSilver: THREE.MeshStandardMaterial;

  // Ceramics, Plastics & Elastomers
  public readonly sparkCeramic: THREE.MeshStandardMaterial;
  public readonly zirconiaCeramic: THREE.MeshStandardMaterial;
  public readonly nylonBlack: THREE.MeshStandardMaterial;
  public readonly connectorGray: THREE.MeshStandardMaterial;
  public readonly connectorBlue: THREE.MeshStandardMaterial;
  public readonly connectorRed: THREE.MeshStandardMaterial;
  public readonly connectorYellow: THREE.MeshStandardMaterial;
  public readonly siliconeBoot: THREE.MeshStandardMaterial;
  public readonly siliconeCouplerBlue: THREE.MeshStandardMaterial;
  public readonly vitonOringOrange: THREE.MeshStandardMaterial;
  public readonly vitonOringGreen: THREE.MeshStandardMaterial;
  public readonly harnessConduit: THREE.MeshStandardMaterial;
  public readonly epoxyPotting: THREE.MeshStandardMaterial;
  public readonly magnetDark: THREE.MeshStandardMaterial;
  public readonly timingBeltRubber: THREE.MeshStandardMaterial;
  public readonly translucentGearCover: THREE.MeshPhysicalMaterial;

  // Emissive / Visual FX
  public readonly fuelSprayMat: THREE.MeshBasicMaterial;
  public readonly sparkArcMat: THREE.MeshBasicMaterial;

  private readonly allClipMaterials: THREE.Material[] = [];

  constructor(clippingPlanes: THREE.Plane[]) {
    this.clippingPlanes = clippingPlanes;

    const castBump = createCastMetalBumpTexture();
    const brushedBump = createBrushedMetalTexture();
    const corrugatedBump = createCorrugatedBumpTexture();
    const copperPrimTex = createCopperWindingTextures(38);
    const copperSecTex = createCopperWindingTextures(96);
    const ecuPcbTex = createEcuPcbTexture();
    const ecuCoverTex = createEcuCoverLabelTexture();
    const sparkCeramicTex = createSparkCeramicTexture();

    const reg = <T extends THREE.Material>(m: T): T => {
      m.clippingPlanes = this.clippingPlanes;
      m.clipShadows = true;
      this.allClipMaterials.push(m);
      return m;
    };

    this.castAluminum = reg(new THREE.MeshStandardMaterial({
      color: 0xbac4cf,
      metalness: 0.84,
      roughness: 0.42,
      roughnessMap: castBump,
      bumpMap: castBump,
      bumpScale: 0.011,
      side: THREE.DoubleSide,
    }));

    this.darkCastAluminum = reg(new THREE.MeshStandardMaterial({
      color: 0x677280,
      metalness: 0.80,
      roughness: 0.48,
      roughnessMap: castBump,
      bumpMap: castBump,
      bumpScale: 0.012,
      side: THREE.DoubleSide,
    }));

    this.engineBlockMetal = reg(new THREE.MeshStandardMaterial({
      color: 0x525c68,
      metalness: 0.82,
      roughness: 0.50,
      roughnessMap: castBump,
      bumpMap: castBump,
      bumpScale: 0.014,
      side: THREE.DoubleSide,
    }));

    this.machinedSteel = reg(new THREE.MeshStandardMaterial({
      color: 0xcbd4de,
      metalness: 0.94,
      roughness: 0.20,
      roughnessMap: brushedBump,
      bumpMap: brushedBump,
      bumpScale: 0.004,
      side: THREE.DoubleSide,
    }));

    this.stainlessSteel = reg(new THREE.MeshStandardMaterial({
      color: 0xdce4ec,
      metalness: 0.95,
      roughness: 0.16,
      roughnessMap: brushedBump,
      bumpMap: brushedBump,
      bumpScale: 0.003,
      side: THREE.DoubleSide,
    }));

    this.chromePlated = reg(new THREE.MeshStandardMaterial({
      color: 0xf1f5f9,
      metalness: 0.98,
      roughness: 0.08,
      side: THREE.DoubleSide,
    }));

    this.castIronExhaust = reg(new THREE.MeshStandardMaterial({
      color: 0x594840,
      metalness: 0.68,
      roughness: 0.68,
      roughnessMap: castBump,
      bumpMap: castBump,
      bumpScale: 0.02,
      side: THREE.DoubleSide,
    }));

    this.brass = reg(new THREE.MeshStandardMaterial({
      color: 0xd4a94d,
      metalness: 0.92,
      roughness: 0.24,
      roughnessMap: brushedBump,
      bumpMap: brushedBump,
      bumpScale: 0.003,
      side: THREE.DoubleSide,
    }));

    this.laminatedSteel = reg(new THREE.MeshStandardMaterial({
      color: 0x485463,
      metalness: 0.85,
      roughness: 0.34,
      bumpMap: brushedBump,
      bumpScale: 0.015,
      side: THREE.DoubleSide,
    }));

    this.anodizedDarkGray = reg(new THREE.MeshStandardMaterial({
      color: 0x2a3340,
      metalness: 0.68,
      roughness: 0.36,
      side: THREE.DoubleSide,
    }));

    this.fuelRailAluminum = reg(new THREE.MeshStandardMaterial({
      color: 0xd0d8e0,
      metalness: 0.88,
      roughness: 0.24,
      bumpMap: brushedBump,
      bumpScale: 0.004,
      side: THREE.DoubleSide,
    }));

    this.benchFrameSteel = reg(new THREE.MeshStandardMaterial({
      color: 0x1c2532,
      metalness: 0.55,
      roughness: 0.52,
      side: THREE.DoubleSide,
    }));

    this.cutawaySectionRed = reg(new THREE.MeshStandardMaterial({
      color: 0x99262c,
      metalness: 0.22,
      roughness: 0.42,
      side: THREE.DoubleSide,
    }));

    this.oilFilterBlue = reg(new THREE.MeshStandardMaterial({
      color: 0x164e7a,
      metalness: 0.42,
      roughness: 0.28,
      side: THREE.DoubleSide,
    }));

    this.valveCoverAnodized = reg(new THREE.MeshStandardMaterial({
      color: 0x252b34,
      metalness: 0.72,
      roughness: 0.36,
      roughnessMap: castBump,
      bumpMap: castBump,
      bumpScale: 0.007,
      side: THREE.DoubleSide,
    }));

    this.copperPrimary = reg(new THREE.MeshStandardMaterial({
      map: copperPrimTex.map,
      bumpMap: copperPrimTex.bumpMap,
      bumpScale: 0.014,
      metalness: 0.86,
      roughness: 0.28,
      side: THREE.DoubleSide,
    }));

    this.copperSecondary = reg(new THREE.MeshStandardMaterial({
      map: copperSecTex.map,
      bumpMap: copperSecTex.bumpMap,
      bumpScale: 0.01,
      metalness: 0.88,
      roughness: 0.25,
      side: THREE.DoubleSide,
    }));

    this.copperSolid = reg(new THREE.MeshStandardMaterial({
      color: 0xd6743b,
      metalness: 0.9,
      roughness: 0.24,
      side: THREE.DoubleSide,
    }));

    this.ecuPcb = reg(new THREE.MeshStandardMaterial({
      map: ecuPcbTex,
      metalness: 0.25,
      roughness: 0.42,
      side: THREE.DoubleSide,
    }));

    this.ecuCoverPlate = reg(new THREE.MeshStandardMaterial({
      map: ecuCoverTex,
      metalness: 0.62,
      roughness: 0.34,
      side: THREE.DoubleSide,
    }));

    this.icPackage = reg(new THREE.MeshStandardMaterial({
      color: 0x1a1e26,
      metalness: 0.15,
      roughness: 0.5,
      side: THREE.DoubleSide,
    }));

    this.goldContact = reg(new THREE.MeshStandardMaterial({
      color: 0xe6be54,
      metalness: 0.94,
      roughness: 0.18,
      side: THREE.DoubleSide,
    }));

    this.solderSilver = reg(new THREE.MeshStandardMaterial({
      color: 0xcbd5e1,
      metalness: 0.92,
      roughness: 0.2,
      side: THREE.DoubleSide,
    }));

    this.sparkCeramic = reg(new THREE.MeshStandardMaterial({
      map: sparkCeramicTex,
      metalness: 0.04,
      roughness: 0.14,
      side: THREE.DoubleSide,
    }));

    this.zirconiaCeramic = reg(new THREE.MeshStandardMaterial({
      color: 0xedeae0,
      metalness: 0.05,
      roughness: 0.28,
      side: THREE.DoubleSide,
    }));

    this.nylonBlack = reg(new THREE.MeshStandardMaterial({
      color: 0x1d2128,
      metalness: 0.03,
      roughness: 0.68,
      bumpMap: castBump,
      bumpScale: 0.0045,
      side: THREE.DoubleSide,
    }));

    this.connectorGray = reg(new THREE.MeshStandardMaterial({
      color: 0x3b4554,
      metalness: 0.08,
      roughness: 0.5,
      side: THREE.DoubleSide,
    }));

    this.connectorBlue = reg(new THREE.MeshStandardMaterial({
      color: 0x1d6fa5,
      metalness: 0.1,
      roughness: 0.45,
      side: THREE.DoubleSide,
    }));

    this.connectorRed = reg(new THREE.MeshStandardMaterial({
      color: 0xb83232,
      metalness: 0.1,
      roughness: 0.45,
      side: THREE.DoubleSide,
    }));

    this.connectorYellow = reg(new THREE.MeshStandardMaterial({
      color: 0xd99b1e,
      metalness: 0.1,
      roughness: 0.44,
      side: THREE.DoubleSide,
    }));

    this.siliconeBoot = reg(new THREE.MeshStandardMaterial({
      color: 0x22262e,
      metalness: 0.0,
      roughness: 0.86,
      bumpMap: corrugatedBump,
      bumpScale: 0.008,
      side: THREE.DoubleSide,
    }));

    this.siliconeCouplerBlue = reg(new THREE.MeshStandardMaterial({
      color: 0x155e8a,
      metalness: 0.05,
      roughness: 0.42,
      side: THREE.DoubleSide,
    }));

    this.vitonOringOrange = reg(new THREE.MeshStandardMaterial({
      color: 0xd96126,
      metalness: 0.04,
      roughness: 0.56,
      side: THREE.DoubleSide,
    }));

    this.vitonOringGreen = reg(new THREE.MeshStandardMaterial({
      color: 0x1e8a5c,
      metalness: 0.04,
      roughness: 0.56,
      side: THREE.DoubleSide,
    }));

    this.harnessConduit = reg(new THREE.MeshStandardMaterial({
      color: 0x191d24,
      metalness: 0.02,
      roughness: 0.84,
      bumpMap: corrugatedBump,
      bumpScale: 0.013,
      side: THREE.DoubleSide,
    }));

    this.epoxyPotting = reg(new THREE.MeshStandardMaterial({
      color: 0x141921,
      metalness: 0.12,
      roughness: 0.25,
      side: THREE.DoubleSide,
    }));

    this.magnetDark = reg(new THREE.MeshStandardMaterial({
      color: 0x353b45,
      metalness: 0.55,
      roughness: 0.42,
      side: THREE.DoubleSide,
    }));

    this.timingBeltRubber = reg(new THREE.MeshStandardMaterial({
      color: 0x171a20,
      metalness: 0.0,
      roughness: 0.92,
      side: THREE.DoubleSide,
    }));

    this.translucentGearCover = reg(new THREE.MeshPhysicalMaterial({
      color: 0x263242,
      metalness: 0.08,
      roughness: 0.24,
      transmission: 0.35,
      transparent: true,
      opacity: 0.82,
      side: THREE.DoubleSide,
    }));

    this.fuelSprayMat = new THREE.MeshBasicMaterial({
      color: 0xffb347,
      transparent: true,
      opacity: 0.0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    });

    this.sparkArcMat = new THREE.MeshBasicMaterial({
      color: 0x7dd3fc,
      transparent: true,
      opacity: 0.0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
  }

  /** Creates a translucent X-Ray clone of a material preserving its hue */
  public makeXrayVariant(original: THREE.Material): THREE.Material {
    const color =
      original instanceof THREE.MeshStandardMaterial ||
      original instanceof THREE.MeshPhysicalMaterial
        ? original.color.clone().lerp(new THREE.Color(0x38bdf8), 0.25)
        : new THREE.Color(0x64748b);

    return new THREE.MeshPhysicalMaterial({
      color,
      metalness: 0.15,
      roughness: 0.2,
      transparent: true,
      opacity: 0.18,
      depthWrite: false,
      side: THREE.DoubleSide,
      clippingPlanes: this.clippingPlanes,
    });
  }

  public dispose(): void {
    for (const m of this.allClipMaterials) {
      m.dispose();
    }
    this.fuelSprayMat.dispose();
    this.sparkArcMat.dispose();
  }
}
