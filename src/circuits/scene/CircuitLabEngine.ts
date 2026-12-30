import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { CSS2DRenderer } from 'three/examples/jsm/renderers/CSS2DRenderer.js';
import { createBeveledBlock } from '../../geometry/primitives';
import { COMPONENT_CATALOG } from '../catalog/componentCatalog';
import { endpointKey } from '../solver/NetlistBuilder';
import type {
  CircuitDocument,
  ComponentType,
  CurrentFlowMode,
  PlacedComponent,
  SimulationSnapshot,
  WireEndpoint,
  WireSegment,
} from '../types';
import {
  type ACSmallSignalReport,
  type AnalysisViewMode,
} from '../analysis/CircuitAnalysisEngine';
import { Breadboard3D } from './BreadboardBuilder';
import {
  buildComponentVisual,
  CircuitMaterials,
  type BuiltComponentVisual,
} from './ComponentMeshFactory';
import {
  createEsdMatBumpTexture,
  createRefinedEsdMatTexture,
  createWoodBenchTexture,
  createWoodBumpTexture,
} from './circuitTextures';
import { CircuitEffectsManager } from './EffectsManager';
import { WireVisualManager, type WireDisplayMode } from './WireVisualManager';
import { StudioSceneController } from '../../ui/StudioSceneHelper';
import { workspaceSettings } from '../../ui/WorkspaceSettings';

export type ProbeTargetSlot = 'dmmRed' | 'dmmBlack' | 'scopeCh1' | 'scopeCh2' | null;

export type RepairActionKind = 'replace_part' | 'snip_wire' | 'add_wire' | 'add_part' | 'edit_param';

export interface CircuitEngineCallbacks {
  onDocumentChanged: () => void;
  onSelectionChanged: (compId: string | null, wireId: string | null) => void;
  onProbeAttached: (slot: Exclude<ProbeTargetSlot, null>, ep: WireEndpoint) => void;
  onHoverHint: (text: string | null, x: number, y: number) => void;
  onQuickToggleComponent: (compId: string, forceState?: boolean) => void;
  onWireConnected: () => void;
  onTickSimulation: (dt: number) => SimulationSnapshot | null;
  onHistoryChanged?: (canUndo: boolean, canRedo: boolean) => void;
  onRepairAction?: (kind: RepairActionKind, targetId?: string) => void;
  onViewModeChanged?: (isTopDown: boolean) => void;
  onWireModeChanged?: (wireMode: boolean) => void;
  onWiringStateChanged?: (active: boolean, startLabel?: string) => void;
  onEndpointInspected?: (ep: WireEndpoint) => void;
}

/**
 * Interactive 3D Electronic Circuit Workbench Engine.
 * Handles drag-and-drop placement, component dragging & breadboard snapping,
 * pin-to-pin / hole-to-hole 3D wiring, wire selection/editing, instrument probes,
 * and real-time dynamic visuals synced to CircuitSolver snapshots.
 */
export class CircuitLabEngine {
  public readonly scene = new THREE.Scene();
  public readonly camera: THREE.PerspectiveCamera;
  public readonly renderer: THREE.WebGLRenderer;
  public readonly labelRenderer: CSS2DRenderer;
  public readonly controls: OrbitControls;
  public readonly breadboard = new Breadboard3D();
  public readonly wiresVisual = new WireVisualManager();
  public readonly effects = new CircuitEffectsManager();

  private readonly container: HTMLElement;
  private readonly callbacks: CircuitEngineCallbacks;
  private readonly mats = new CircuitMaterials();
  private studioCtrl!: StudioSceneController;
  private keyLightRef?: THREE.DirectionalLight;

  private readonly componentGroup = new THREE.Group();
  private readonly visuals = new Map<string, BuiltComponentVisual>();
  private readonly groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  private readonly raycaster = new THREE.Raycaster();
  private readonly pointerNDC = new THREE.Vector2();

  // Selection ring & breadboard hole hover marker
  private readonly selectionRing: THREE.Mesh;
  private readonly holeHighlightRing: THREE.Mesh;

  private doc: CircuitDocument = {
    version: 1,
    name: '未命名实验电路',
    breadboardEnabled: false,
    components: [],
    wires: [],
  };

  private selectedCompId: string | null = null;
  private selectedWireId: string | null = null;
  private activeWireColor = '#ef4444';
  private wireMode = false;
  private pendingWireStart: WireEndpoint | null = null;
  private pendingProbeSlot: ProbeTargetSlot = null;
  private hoveredCompId: string | null = null;
  private hoveredPinEp: WireEndpoint | null = null;

  // Component drag, drag-to-wire, right-click & undo/redo state
  private draggingCompId: string | null = null;
  private dragStartDocSnapshot: string | null = null;
  private heldPushbuttonId: string | null = null;
  private dragOffset = new THREE.Vector3();
  private pointerDownClient = { x: 0, y: 0 };
  private rightDownClient = { x: 0, y: 0 };
  private wireStartDownClient = { x: 0, y: 0 };
  private labelsVisible = true;
  private analysisMode: AnalysisViewMode = 'normal';
  private activeAcReport: ACSmallSignalReport | null = null;
  private readonly heatHalos = new Map<string, { mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial }>();
  private readonly heatGroup = new THREE.Group();
  private topDownMode = false;
  private camAnim: {
    startPos: THREE.Vector3;
    endPos: THREE.Vector3;
    startTarget: THREE.Vector3;
    endTarget: THREE.Vector3;
    t: number;
    duration: number;
  } | null = null;

  private undoStack: string[] = [];
  private redoStack: string[] = [];
  private lastSnapshot: SimulationSnapshot | null = null;

  private active = false;
  private simRunning = true;
  private rafId = 0;
  private lastTime = performance.now();
  private nextIdCounter = 100;

  constructor(
    container: HTMLElement,
    labelLayer: HTMLElement,
    callbacks: CircuitEngineCallbacks
  ) {
    this.container = container;
    this.callbacks = callbacks;

    this.scene.background = new THREE.Color(0x161d27);
    this.scene.fog = new THREE.FogExp2(0x161d27, 0.016);

    const w = Math.max(container.clientWidth, 1);
    const h = Math.max(container.clientHeight, 1);
    this.camera = new THREE.PerspectiveCamera(40, w / h, 0.08, 100);
    this.camera.position.set(0.0, 9.6, 8.6);

    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    this.renderer.setSize(w, h);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.15;
    this.renderer.domElement.style.touchAction = 'none';
    container.insertBefore(this.renderer.domElement, labelLayer);

    this.labelRenderer = new CSS2DRenderer({ element: labelLayer });
    this.labelRenderer.setSize(w, h);

    // Studio IBL environment
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environmentIntensity = 0.68;
    pmrem.dispose();

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;
    this.controls.screenSpacePanning = true;
    // CAD / Tinkercad-grade ergonomics: Left mouse focuses purely on wiring & component editing (zero accidental spin!);
    // Right-drag orbits smoothly, Middle-drag / Shift+Right pans smoothly!
    this.controls.mouseButtons = {
      LEFT: null as unknown as THREE.MOUSE,
      MIDDLE: THREE.MOUSE.PAN,
      RIGHT: THREE.MOUSE.ROTATE,
    };
    this.controls.minDistance = 2.4;
    this.controls.maxDistance = 26;
    this.controls.maxPolarAngle = Math.PI * 0.47;
    this.controls.target.set(0.0, 0.2, 0.25);
    this.controls.update();

    this.setupLightingAndBench();
    this.studioCtrl = new StudioSceneController({
      container,
      scene: this.scene,
      renderer: this.renderer,
      labelLayer,
      camera: this.camera,
      controls: this.controls,
      defaultPos: new THREE.Vector3(0.0, 9.6, 8.6),
      defaultTarget: new THREE.Vector3(0.0, 0.2, 0.25),
      gridY: -0.09,
      gridSize: 24,
      keyLight: this.keyLightRef,
    });

    this.scene.add(this.breadboard.root);
    this.scene.add(this.componentGroup);
    this.scene.add(this.wiresVisual.wireGroup);
    this.scene.add(this.wiresVisual.flowGroup);
    this.scene.add(this.wiresVisual.probeGroup);
    this.scene.add(this.effects.group);
    this.scene.add(this.heatGroup);

    // Selection halo ring around selected component
    this.selectionRing = new THREE.Mesh(
      new THREE.RingGeometry(0.58, 0.66, 36),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8, side: THREE.DoubleSide, transparent: true, opacity: 0.85 })
    );
    this.selectionRing.rotation.x = -Math.PI / 2;
    this.selectionRing.visible = false;
    this.scene.add(this.selectionRing);

    // Breadboard hole / pin magnetic lock-on reticle
    this.holeHighlightRing = new THREE.Mesh(
      new THREE.RingGeometry(0.085, 0.145, 22),
      new THREE.MeshBasicMaterial({ color: 0x22c55e, side: THREE.DoubleSide, depthTest: false })
    );
    this.holeHighlightRing.rotation.x = -Math.PI / 2;
    this.holeHighlightRing.renderOrder = 15;
    this.holeHighlightRing.visible = false;
    this.scene.add(this.holeHighlightRing);

    this.bindEvents();
  }

  private setupLightingAndBench(): void {
    // Bright, crisp daylight-studio electronics lab lighting (CRUMB 3D style!)
    this.scene.add(new THREE.HemisphereLight(0xf8fafc, 0x3a2d24, 0.95));

    const key = new THREE.DirectionalLight(0xfff9ee, 2.35);
    key.position.set(4.5, 13.5, 6.2);
    key.castShadow = true;
    this.keyLightRef = key;
    key.shadow.mapSize.set(1536, 1536);
    key.shadow.camera.left = -9;
    key.shadow.camera.right = 9;
    key.shadow.camera.top = 7;
    key.shadow.camera.bottom = -7;
    key.shadow.bias = -0.0004;
    key.shadow.normalBias = 0.02;
    this.scene.add(key);

    // Warm desk bounce / rim light
    const rim = new THREE.DirectionalLight(0xffdfa8, 0.95);
    rim.position.set(-7.0, 6.5, -5.5);
    this.scene.add(rim);

    // Cool overhead studio softbox fill
    const fill = new THREE.DirectionalLight(0xbbe1ff, 0.65);
    fill.position.set(6.5, 5.5, -4.5);
    this.scene.add(fill);

    // Warm Natural Walnut/Oak Maker Studio Workbench Tabletop with tactile grain bump
    const woodDesk = new THREE.Mesh(
      new THREE.BoxGeometry(26, 0.45, 16),
      new THREE.MeshStandardMaterial({
        map: createWoodBenchTexture(),
        bumpMap: createWoodBumpTexture(),
        bumpScale: 0.014,
        roughness: 0.72,
        metalness: 0.03,
      })
    );
    woodDesk.position.set(0, -0.34, 0);
    woodDesk.receiveShadow = true;
    this.scene.add(woodDesk);

    // Tactile Matte ESD Silicone Soldering Mat with micro-pebble bump & cm/mm graduations
    const esdMat = new THREE.Mesh(
      new THREE.BoxGeometry(12.2, 0.1, 6.8),
      new THREE.MeshStandardMaterial({
        map: createRefinedEsdMatTexture(),
        bumpMap: createEsdMatBumpTexture(),
        bumpScale: 0.008,
        roughness: 0.90,
        metalness: 0.02,
      })
    );
    esdMat.position.y = -0.05;
    esdMat.receiveShadow = true;
    this.scene.add(esdMat);

    // Molded raised teal silicone perimeter lip + top magnetic screw-tray organizer pockets!
    const siliconeLipMat = new THREE.MeshStandardMaterial({ color: 0x164a44, roughness: 0.82, metalness: 0.04 });
    const lipN = new THREE.Mesh(createBeveledBlock(12.48, 0.15, 0.18, 0.04, 0.015), siliconeLipMat);
    lipN.position.set(0, -0.02, -3.48);
    const lipS = lipN.clone();
    lipS.position.z = 3.48;
    const lipW = new THREE.Mesh(createBeveledBlock(0.18, 0.15, 7.12, 0.04, 0.015), siliconeLipMat);
    lipW.position.set(-6.18, -0.02, 0);
    const lipE = lipW.clone();
    lipE.position.x = 6.18;
    this.scene.add(lipN, lipS, lipW, lipE);

    // Molded upper organizer tray ribs on rear silicone strip (-Z = -3.95)
    const trayDeck = new THREE.Mesh(createBeveledBlock(12.48, 0.12, 0.86, 0.06, 0.015), siliconeLipMat);
    trayDeck.position.set(0, -0.04, -3.96);
    trayDeck.receiveShadow = true;
    this.scene.add(trayDeck);

    const pocketMat = new THREE.MeshStandardMaterial({ color: 0x0f3632, roughness: 0.88 });
    for (let i = 0; i < 6; i++) {
      const px = -4.6 + i * 1.84;
      const pocket = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.02, 0.56), pocketMat);
      pocket.position.set(px, 0.022, -3.96);
      this.scene.add(pocket);
    }

    // Brass ESD grounding snap button on bottom-left silicone mat corner
    const snapMat = new THREE.MeshStandardMaterial({ color: 0xdca944, metalness: 0.9, roughness: 0.22 });
    const esdSnap = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, 0.05, 20), snapMat);
    esdSnap.position.set(-5.68, 0.025, 3.04);
    this.scene.add(esdSnap);

    // =========================================================================
    // ARCHITECTURAL ELECTRONICS LAB REAR BACKSPLASH, SHELF & TASK LED BAR
    // (Eliminates empty floating-plank horizon; gives authentic studio depth!)
    // =========================================================================
    const wallMat = new THREE.MeshStandardMaterial({ color: 0x18202c, roughness: 0.85, metalness: 0.12 });
    const railMetal = new THREE.MeshStandardMaterial({ color: 0x26303f, metalness: 0.72, roughness: 0.34 });
    const shelfWood = new THREE.MeshStandardMaterial({ map: createWoodBenchTexture(), roughness: 0.62, metalness: 0.05 });

    // Subtle dark architectural studio wall behind workbench
    const backWall = new THREE.Mesh(new THREE.BoxGeometry(28, 10, 0.3), wallMat);
    backWall.position.set(0, 4.2, -6.2);
    backWall.receiveShadow = true;
    this.scene.add(backWall);

    // Brushed aluminum horizontal tool-rail & power-strip backsplash along rear desk edge
    const powerStrip = new THREE.Mesh(createBeveledBlock(14.5, 0.42, 0.36, 0.05, 0.015), railMetal);
    powerStrip.position.set(0, 0.12, -5.82);
    this.scene.add(powerStrip);

    // Subtle glowing green power rocker indicator + 4 AC lab outlets along rear power bar
    const pwrDot = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.1, 0.04), new THREE.MeshBasicMaterial({ color: 0x22c55e }));
    pwrDot.position.set(-6.4, 0.15, -5.62);
    this.scene.add(pwrDot);

    // Elevated overhead wooden instrument riser shelf + twin vertical anodized steel uprights
    for (const ux of [-5.8, 5.8]) {
      const upright = new THREE.Mesh(createBeveledBlock(0.24, 3.4, 0.24, 0.03, 0.01), railMetal);
      upright.position.set(ux, 1.5, -5.7);
      this.scene.add(upright);
    }
    const upperShelf = new THREE.Mesh(createBeveledBlock(14.8, 0.18, 1.65, 0.05, 0.015), shelfWood);
    upperShelf.position.set(0, 2.75, -5.15);
    upperShelf.castShadow = true;
    upperShelf.receiveShadow = true;
    this.scene.add(upperShelf);

    // Warm architectural LED task-light diffuser strip mounted under the shelf!
    const ledStrip = new THREE.Mesh(
      new THREE.BoxGeometry(11.6, 0.05, 0.12),
      new THREE.MeshBasicMaterial({ color: 0xfff4dd })
    );
    ledStrip.position.set(0, 2.64, -4.55);
    this.scene.add(ledStrip);

    const taskWash = new THREE.PointLight(0xfff1d6, 2.4, 15, 1.5);
    taskWash.position.set(0, 2.55, -3.9);
    this.scene.add(taskWash);

    // Subtle decorative benchtop equipment silhouettes resting on the upper shelf (Scope + PSU)
    const shelfChassisMat = new THREE.MeshStandardMaterial({ color: 0x202938, metalness: 0.45, roughness: 0.42 });
    const bgScope = new THREE.Mesh(createBeveledBlock(2.2, 1.1, 0.9, 0.06, 0.015), shelfChassisMat);
    bgScope.position.set(-3.2, 3.38, -5.15);
    const bgScopeScreen = new THREE.Mesh(new THREE.PlaneGeometry(1.15, 0.72), new THREE.MeshBasicMaterial({ color: 0x0b2236 }));
    bgScopeScreen.position.set(-3.55, 3.42, -4.69);
    const bgPsu = new THREE.Mesh(createBeveledBlock(1.8, 0.95, 0.9, 0.06, 0.015), shelfChassisMat);
    bgPsu.position.set(3.4, 3.32, -5.15);
    const bgPsuScreen = new THREE.Mesh(new THREE.PlaneGeometry(0.95, 0.34), new THREE.MeshBasicMaterial({ color: 0x09241e }));
    bgPsuScreen.position.set(3.4, 3.48, -4.69);
    this.scene.add(bgScope, bgScopeScreen, bgPsu, bgPsuScreen);
  }

  public setActive(active: boolean): void {
    if (this.active === active) return;
    this.active = active;
    if (active) {
      this.onResize();
      this.lastTime = performance.now();
      this.loop();
    } else {
      cancelAnimationFrame(this.rafId);
    }
  }

  public setSimRunning(running: boolean): void {
    this.simRunning = running;
  }

  public setFlowMode(mode: CurrentFlowMode): void {
    this.wiresVisual.setFlowMode(mode);
  }

  public setWireDisplayMode(mode: WireDisplayMode): void {
    this.wiresVisual.setDisplayMode(mode);
    this.rebuildWires();
  }

  public getWireDisplayMode(): WireDisplayMode {
    return this.wiresVisual.getDisplayMode();
  }

  public setSelectedNetHighlight(netId: number | null, snap: SimulationSnapshot | null): void {
    this.wiresVisual.setActiveNetFilter(netId, snap);
  }

  public recolorWireExternal(wireId: string, colorHex: string): void {
    const w = this.doc.wires.find((x) => x.id === wireId);
    if (!w) return;
    this.recordUndoSnapshot();
    w.color = colorHex;
    this.rebuildWires();
    this.callbacks.onDocumentChanged();
  }

  public focusComponentIn3D(compId: string): void {
    const vis = this.visuals.get(compId);
    if (!vis) return;
    const p = vis.root.position;
    this.controls.target.set(p.x, 0.25, p.z);
    this.camera.position.set(p.x + 1.8, 3.8, p.z + 3.4);
    this.controls.update();
  }

  public setVoltageHeatmap(enabled: boolean): void {
    this.wiresVisual.setVoltageHeatmap(enabled);
  }

  public setAnalysisMode(mode: AnalysisViewMode, acReport?: ACSmallSignalReport | null): void {
    this.analysisMode = mode;
    this.activeAcReport = acReport ?? null;
    const acMags = acReport ? new Map<number, number>(Array.from(acReport.nodes.entries()).map(([k, v]) => [k, v.mag])) : null;
    this.wiresVisual.setAnalysisMode(mode, acMags);
    if (mode !== 'power_heat') {
      for (const h of this.heatHalos.values()) h.mesh.visible = false;
    }
    if (mode !== 'dc_path') {
      for (const vis of this.visuals.values()) vis.root.scale.setScalar(1.0);
    }
    this.refreshPinOverlays();
  }

  public setLabelsVisible(visible: boolean): void {
    this.labelsVisible = visible;
    for (const vis of this.visuals.values()) {
      vis.labelObj.visible = visible;
      vis.labelEl.style.display = visible ? '' : 'none';
    }
  }

  public setActiveWireColor(hex: string): void {
    this.activeWireColor = hex;
  }

  public setWireMode(enabled: boolean): void {
    this.wireMode = enabled;
    if (enabled) {
      this.selectComponent(null);
    } else {
      this.cancelWiring();
    }
    this.renderer.domElement.style.cursor = enabled || this.pendingProbeSlot ? 'crosshair' : 'default';
    this.refreshPinOverlays();
    this.callbacks.onWireModeChanged?.(enabled);
  }

  public isWireMode(): boolean {
    return this.wireMode;
  }

  public setPendingProbeSlot(slot: ProbeTargetSlot): void {
    this.pendingProbeSlot = slot;
    this.pendingWireStart = null;
    this.wiresVisual.updatePreviewWire(null, null, this.activeWireColor);
    this.callbacks.onWiringStateChanged?.(false);
    this.renderer.domElement.style.cursor = slot || this.wireMode ? 'crosshair' : 'default';
    this.refreshPinOverlays();
  }

  public getDocument(): CircuitDocument {
    return this.doc;
  }

  public getSelectedCompId(): string | null {
    return this.selectedCompId;
  }

  public getSelectedWireId(): string | null {
    return this.selectedWireId;
  }

  public setBreadboardEnabled(enabled: boolean): void {
    this.doc.breadboardEnabled = enabled;
    this.breadboard.setVisible(enabled);
    for (const c of this.doc.components) {
      this.breadboard.trySnapComponent(c);
      const vis = this.visuals.get(c.id);
      if (vis) vis.root.position.set(c.position[0], c.position[1], c.position[2]);
    }
    this.rebuildWires();
    this.callbacks.onDocumentChanged();
  }

  public setBreadboardXray(xray: boolean): void {
    this.breadboard.setXray(xray);
  }

  public recordUndoSnapshot(): void {
    this.undoStack.push(JSON.stringify(this.doc));
    if (this.undoStack.length > 40) this.undoStack.shift();
    this.redoStack.length = 0;
    this.callbacks.onHistoryChanged?.(this.undoStack.length > 0, false);
  }

  public canUndo(): boolean {
    return this.undoStack.length > 0;
  }

  public canRedo(): boolean {
    return this.redoStack.length > 0;
  }

  public undo(): boolean {
    const prev = this.undoStack.pop();
    if (!prev) return false;
    this.redoStack.push(JSON.stringify(this.doc));
    this.restoreDocumentSnapshot(JSON.parse(prev) as CircuitDocument);
    this.callbacks.onHistoryChanged?.(this.undoStack.length > 0, this.redoStack.length > 0);
    return true;
  }

  public redo(): boolean {
    const next = this.redoStack.pop();
    if (!next) return false;
    this.undoStack.push(JSON.stringify(this.doc));
    this.restoreDocumentSnapshot(JSON.parse(next) as CircuitDocument);
    this.callbacks.onHistoryChanged?.(this.undoStack.length > 0, this.redoStack.length > 0);
    return true;
  }

  private restoreDocumentSnapshot(snapshotDoc: CircuitDocument): void {
    this.doc = snapshotDoc;
    this.pendingWireStart = null;
    this.wiresVisual.updatePreviewWire(null, null, this.activeWireColor);
    this.selectedCompId = null;
    this.selectedWireId = null;
    this.breadboard.setVisible(this.doc.breadboardEnabled);
    this.breadboard.highlightSnapHoles([]);
    this.rebuildAllVisuals();
    this.callbacks.onSelectionChanged(null, null);
    this.callbacks.onDocumentChanged();
  }

  public loadDocument(doc: CircuitDocument, clearHistory = true): void {
    this.doc = JSON.parse(JSON.stringify(doc));
    this.pendingWireStart = null;
    this.wiresVisual.updatePreviewWire(null, null, this.activeWireColor);
    this.selectedCompId = null;
    this.selectedWireId = null;
    this.callbacks.onHoverHint(null, 0, 0);
    if (clearHistory) {
      this.undoStack.length = 0;
      this.redoStack.length = 0;
      this.callbacks.onHistoryChanged?.(false, false);
    }

    this.breadboard.setVisible(this.doc.breadboardEnabled);
    this.breadboard.highlightSnapHoles([]);
    this.rebuildAllVisuals();
    this.callbacks.onSelectionChanged(null, null);
    this.callbacks.onDocumentChanged();
  }

  public clearWorkbench(): void {
    this.recordUndoSnapshot();
    this.loadDocument(
      {
        version: 1,
        name: '空白自由搭建实验',
        breadboardEnabled: this.doc.breadboardEnabled,
        components: [],
        wires: [],
      },
      false
    );
  }

  public addComponent(type: ComponentType, worldX?: number, worldZ?: number): PlacedComponent {
    this.recordUndoSnapshot();
    const def = COMPONENT_CATALOG[type];
    const id = `${def.shortCode.toLowerCase().replace(/[^a-z0-9]/g, '')}_${++this.nextIdCounter}`;
    const existingOfType = this.doc.components.filter((c) => c.type === type).length;
    const label = `${def.shortCode}${existingOfType + 1}`;

    const x = worldX !== undefined ? Math.round(worldX / 0.25) * 0.25 : ((existingOfType % 5) - 2) * 1.1;
    const z = worldZ !== undefined ? Math.round(worldZ / 0.25) * 0.25 : (Math.floor(existingOfType / 5) - 1) * 1.0;

    const comp: PlacedComponent = {
      id,
      type,
      label,
      position: [THREE.MathUtils.clamp(x, -5.4, 5.4), 0, THREE.MathUtils.clamp(z, -2.8, 2.8)],
      rotationY: 0,
      params: { ...def.defaultParams },
    };

    if (this.doc.breadboardEnabled) {
      this.breadboard.trySnapComponent(comp);
    }

    this.doc.components.push(comp);
    const vis = buildComponentVisual(comp, this.mats);
    vis.labelObj.visible = this.labelsVisible;
    vis.labelEl.style.display = this.labelsVisible ? '' : 'none';
    this.visuals.set(comp.id, vis);
    this.componentGroup.add(vis.root);

    this.selectComponent(comp.id);
    this.callbacks.onRepairAction?.('add_part', comp.id);
    this.callbacks.onDocumentChanged();
    return comp;
  }

  public rotateSelected(): void {
    if (!this.selectedCompId) return;
    const comp = this.doc.components.find((c) => c.id === this.selectedCompId);
    const vis = this.visuals.get(this.selectedCompId);
    if (!comp || !vis) return;
    this.recordUndoSnapshot();
    comp.rotationY = (comp.rotationY + Math.PI / 2) % (Math.PI * 2);
    vis.root.rotation.y = comp.rotationY;
    if (this.doc.breadboardEnabled) {
      this.breadboard.trySnapComponent(comp);
      vis.root.position.set(comp.position[0], comp.position[1], comp.position[2]);
    }
    this.rebuildWires();
    this.callbacks.onDocumentChanged();
  }

  public duplicateSelected(): void {
    if (!this.selectedCompId) return;
    const src = this.doc.components.find((c) => c.id === this.selectedCompId);
    if (!src) return;
    const copy = this.addComponent(src.type, src.position[0] + 0.75, src.position[2] + 0.75);
    copy.rotationY = src.rotationY;
    copy.params = { ...src.params };
    const vis = this.visuals.get(copy.id);
    if (vis) {
      vis.root.rotation.y = copy.rotationY;
      vis.updateDynamic(copy, undefined);
    }
    this.callbacks.onDocumentChanged();
  }

  /** Electude-style in-place part swap: replaces a suspect/faulty part with a brand-new healthy component! */
  public replaceComponentWithNew(compId: string): boolean {
    const comp = this.doc.components.find((c) => c.id === compId);
    if (!comp) return false;
    this.recordUndoSnapshot();
    comp.hiddenFault = 'none';
    delete comp.faultResistanceOhm;
    if (comp.type === 'fuse') {
      comp.params.blown = false;
    }
    this.callbacks.onRepairAction?.('replace_part', compId);
    this.callbacks.onDocumentChanged();
    return true;
  }

  public snipWire(wireId: string): boolean {
    const exists = this.doc.wires.some((w) => w.id === wireId);
    if (!exists) return false;
    this.recordUndoSnapshot();
    this.doc.wires = this.doc.wires.filter((w) => w.id !== wireId);
    if (this.selectedWireId === wireId) {
      this.selectedWireId = null;
      this.wiresVisual.setSelectedWire(null);
      this.callbacks.onSelectionChanged(null, null);
    }
    this.rebuildWires();
    this.callbacks.onRepairAction?.('snip_wire', wireId);
    this.callbacks.onDocumentChanged();
    return true;
  }

  public deleteSelected(): void {
    if (this.selectedWireId) {
      this.snipWire(this.selectedWireId);
      return;
    }

    if (this.selectedCompId) {
      this.recordUndoSnapshot();
      const id = this.selectedCompId;
      this.doc.components = this.doc.components.filter((c) => c.id !== id);
      this.doc.wires = this.doc.wires.filter(
        (w) => w.from.componentId !== id && w.to.componentId !== id
      );
      const vis = this.visuals.get(id);
      if (vis) {
        this.componentGroup.remove(vis.root);
        vis.cleanupOverlays();
        this.visuals.delete(id);
      }
      this.selectedCompId = null;
      this.selectionRing.visible = false;
      this.rebuildWires();
      this.callbacks.onSelectionChanged(null, null);
      this.callbacks.onDocumentChanged();
    }
  }

  public updateSelectedWireColor(hex: string): void {
    if (!this.selectedWireId) return;
    const wire = this.doc.wires.find((w) => w.id === this.selectedWireId);
    if (!wire) return;
    this.recordUndoSnapshot();
    wire.color = hex;
    this.rebuildWires();
    this.callbacks.onDocumentChanged();
  }

  /** Syncs 3D meshes & wires after an external 2D Schematic drag/move */
  public sync3DFromDocumentPositions(): void {
    for (const comp of this.doc.components) {
      const vis = this.visuals.get(comp.id);
      if (vis) {
        vis.root.position.set(comp.position[0], comp.position[1], comp.position[2]);
        vis.root.rotation.y = comp.rotationY;
      }
    }
    this.updateSelectionRing();
    this.rebuildWires();
    this.callbacks.onDocumentChanged();
  }

  public connectWireExternal(from: WireEndpoint, to: WireEndpoint): void {
    this.commitWire(from, to);
  }

  public deleteItemsExternal(compIds: string[], wireIds: string[]): void {
    if (compIds.length === 0 && wireIds.length === 0) return;
    this.recordUndoSnapshot();
    const compSet = new Set(compIds);
    const wireSet = new Set(wireIds);
    this.doc.components = this.doc.components.filter((c) => !compSet.has(c.id));
    this.doc.wires = this.doc.wires.filter(
      (w) =>
        !wireSet.has(w.id) &&
        !(w.from.componentId && compSet.has(w.from.componentId)) &&
        !(w.to.componentId && compSet.has(w.to.componentId))
    );
    for (const id of compSet) {
      const vis = this.visuals.get(id);
      if (vis) {
        this.componentGroup.remove(vis.root);
        vis.cleanupOverlays();
        this.visuals.delete(id);
      }
    }
    this.selectedCompId = null;
    this.selectedWireId = null;
    this.selectionRing.visible = false;
    this.rebuildWires();
    this.callbacks.onSelectionChanged(null, null);
    this.callbacks.onDocumentChanged();
  }

  public rotateItemsExternal(compIds: string[]): void {
    if (compIds.length === 0) return;
    this.recordUndoSnapshot();
    for (const id of compIds) {
      const comp = this.doc.components.find((c) => c.id === id);
      const vis = this.visuals.get(id);
      if (comp && vis) {
        comp.rotationY = (comp.rotationY + Math.PI / 2) % (Math.PI * 2);
        vis.root.rotation.y = comp.rotationY;
      }
    }
    this.rebuildWires();
    this.callbacks.onDocumentChanged();
  }

  public pasteComponentsExternal(clones: PlacedComponent[]): void {
    if (clones.length === 0) return;
    this.recordUndoSnapshot();
    for (const comp of clones) {
      this.doc.components.push(comp);
      const vis = buildComponentVisual(comp, this.mats);
      vis.labelObj.visible = this.labelsVisible;
      vis.labelEl.style.display = this.labelsVisible ? '' : 'none';
      this.visuals.set(comp.id, vis);
      this.componentGroup.add(vis.root);
    }
    this.selectComponent(clones[0].id);
    this.callbacks.onDocumentChanged();
  }

  public getPendingProbeSlot(): ProbeTargetSlot {
    return this.pendingProbeSlot;
  }

  public getActiveWireColor(): string {
    return this.activeWireColor;
  }

  public getFlowMode(): CurrentFlowMode {
    return this.wiresVisual.getFlowMode ? this.wiresVisual.getFlowMode() : 'conventional';
  }

  public selectComponent(compId: string | null): void {
    this.selectedCompId = compId;
    this.selectedWireId = null;
    this.wiresVisual.setSelectedWire(null);
    this.updateSelectionRing();
    this.refreshPinOverlays();
    this.callbacks.onSelectionChanged(compId, null);
  }

  public selectWire(wireId: string | null): void {
    this.selectedWireId = wireId;
    this.selectedCompId = null;
    this.selectionRing.visible = false;
    this.wiresVisual.setSelectedWire(wireId);
    this.refreshPinOverlays();
    this.callbacks.onSelectionChanged(null, wireId);
  }

  public isTopDownMode(): boolean {
    return this.topDownMode;
  }

  public setTopDownMode(topDown: boolean): void {
    this.topDownMode = topDown;
    const endPos = topDown ? new THREE.Vector3(0.0, 12.6, 0.08) : new THREE.Vector3(0.0, 9.6, 8.6);
    const endTarget = topDown ? new THREE.Vector3(0.0, 0.2, 0.05) : new THREE.Vector3(0.0, 0.2, 0.25);
    this.camAnim = {
      startPos: this.camera.position.clone(),
      endPos,
      startTarget: this.controls.target.clone(),
      endTarget,
      t: 0,
      duration: 0.3,
    };
    this.callbacks.onViewModeChanged?.(topDown);
  }

  public resetCamera(): void {
    this.setTopDownMode(this.topDownMode);
  }

  public zoomCamera(factor: number): void {
    const dir = this.camera.position.clone().sub(this.controls.target);
    const nextLen = THREE.MathUtils.clamp(dir.length() * factor, 2.6, 18.5);
    dir.setLength(nextLen);
    this.camera.position.copy(this.controls.target).add(dir);
    this.controls.update();
  }

  public resolveEndpointWorldPos = (ep: WireEndpoint): THREE.Vector3 | null => {
    if (ep.kind === 'hole' && ep.holeId) {
      const h = this.breadboard.getHole(ep.holeId);
      return h ? h.worldPos.clone() : null;
    }
    if (ep.kind === 'pin' && ep.componentId && ep.pinId) {
      const vis = this.visuals.get(ep.componentId);
      const pinMesh = vis?.pinMeshes.get(ep.pinId);
      if (!vis || !pinMesh) return null;
      vis.root.updateMatrixWorld(true);
      return new THREE.Vector3().setFromMatrixPosition(pinMesh.matrixWorld);
    }
    return null;
  };

  public syncProbes(probes: {
    dmmRed: WireEndpoint | null;
    dmmBlack: WireEndpoint | null;
    scopeCh1: WireEndpoint | null;
    scopeCh2: WireEndpoint | null;
  }): void {
    this.wiresVisual.updateProbes(probes, this.resolveEndpointWorldPos);
  }

  private rebuildAllVisuals(): void {
    for (const vis of this.visuals.values()) {
      this.componentGroup.remove(vis.root);
      vis.cleanupOverlays();
    }
    this.visuals.clear();

    for (const comp of this.doc.components) {
      if (this.doc.breadboardEnabled) {
        this.breadboard.trySnapComponent(comp);
      }
      const vis = buildComponentVisual(comp, this.mats);
      vis.labelObj.visible = this.labelsVisible;
      vis.labelEl.style.display = this.labelsVisible ? '' : 'none';
      this.visuals.set(comp.id, vis);
      this.componentGroup.add(vis.root);
    }
    this.effects.clear();
    for (const h of this.heatHalos.values()) {
      this.heatGroup.remove(h.mesh);
      h.mesh.geometry.dispose();
      h.mat.dispose();
    }
    this.heatHalos.clear();
    this.rebuildWires();
    this.refreshPinOverlays();
  }

  private refreshPinOverlays(): void {
    const showAll = this.wireMode || this.pendingWireStart !== null || this.pendingProbeSlot !== null;
    const hotComp = this.hoveredPinEp?.kind === 'pin' ? this.hoveredPinEp.componentId : null;
    const hotPin = this.hoveredPinEp?.kind === 'pin' ? this.hoveredPinEp.pinId : null;
    for (const [cid, vis] of this.visuals) {
      const showThis = showAll || cid === this.hoveredCompId || cid === hotComp || cid === this.selectedCompId;
      vis.setPinOverlayVisible(showThis, cid === hotComp ? hotPin : null);
    }
  }

  public rebuildWires(): void {
    this.wiresVisual.syncWires(this.doc.wires, this.resolveEndpointWorldPos);
  }

  private updateSelectionRing(): void {
    if (!this.selectedCompId) {
      this.selectionRing.visible = false;
      return;
    }
    const vis = this.visuals.get(this.selectedCompId);
    if (!vis) {
      this.selectionRing.visible = false;
      return;
    }
    this.selectionRing.visible = true;
    this.selectionRing.position.set(vis.root.position.x, vis.root.position.y + 0.03, vis.root.position.z);
  }

  private setPointerNDC(clientX: number, clientY: number): void {
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointerNDC.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this.pointerNDC.y = -((clientY - rect.top) / rect.height) * 2 + 1;
  }

  private raycastBenchPlane(clientX: number, clientY: number): THREE.Vector3 | null {
    this.setPointerNDC(clientX, clientY);
    this.raycaster.setFromCamera(this.pointerNDC, this.camera);
    const out = new THREE.Vector3();
    return this.raycaster.ray.intersectPlane(this.groundPlane, out);
  }

  /**
   * High-ergonomics screen-space magnetic endpoint picker!
   * Projects every component pin into 2D screen pixels so even crowded pins covered by DuPont boots
   * snap effortlessly from 26–38 CSS pixels away without pixel-hunting!
   */
  private pickEndpoint(
    clientX: number,
    clientY: number,
    yieldToComponentBody = false
  ): { ep: WireEndpoint; worldPos: THREE.Vector3; label: string } | null {
    const rect = this.renderer.domElement.getBoundingClientRect();
    const mx = clientX - rect.left;
    const my = clientY - rect.top;
    const strongMagnet = this.wireMode || this.pendingWireStart !== null || this.pendingProbeSlot !== null;

    this.setPointerNDC(clientX, clientY);
    this.raycaster.setFromCamera(this.pointerNDC, this.camera);

    // Check if pointer is currently over a solid component body (for smart select-vs-wire tie-breaking)
    let hitBodyCompId: string | null = null;
    if (!strongMagnet && yieldToComponentBody) {
      const bodyHits = this.raycaster.intersectObjects(this.componentGroup.children, true);
      if (bodyHits.length > 0 && bodyHits[0].object.userData.componentId) {
        hitBodyCompId = String(bodyHits[0].object.userData.componentId);
      }
    }

    // 1. Screen-space magnetic proximity search across ALL component pins (never occluded by wire boots!)
    const maxPinPx = strongMagnet ? 38 : hitBodyCompId ? 18 : 26;
    let bestPin: { ep: WireEndpoint; worldPos: THREE.Vector3; label: string; distPx: number } | null = null;
    const tmpWorld = new THREE.Vector3();
    const tmpProj = new THREE.Vector3();

    this.camera.updateMatrixWorld();
    for (const [cid, vis] of this.visuals) {
      vis.root.updateMatrixWorld(false);
      const comp = this.doc.components.find((c) => c.id === cid);
      for (const [pid, m] of vis.pinMeshes) {
        tmpWorld.setFromMatrixPosition(m.matrixWorld);
        tmpProj.copy(tmpWorld).project(this.camera);
        if (tmpProj.z > 1) continue;
        const sx = (tmpProj.x * 0.5 + 0.5) * rect.width;
        const sy = (-tmpProj.y * 0.5 + 0.5) * rect.height;
        const dPx = Math.hypot(sx - mx, sy - my);
        if (dPx <= maxPinPx && (!bestPin || dPx < bestPin.distPx)) {
          bestPin = {
            ep: { kind: 'pin', componentId: cid, pinId: pid },
            worldPos: tmpWorld.clone(),
            label: `${comp?.label ?? cid} · 引脚 ${m.userData.pinLabel}`,
            distPx: dPx,
          };
        }
      }
    }
    if (bestPin) {
      return { ep: bestPin.ep, worldPos: bestPin.worldPos, label: bestPin.label };
    }

    // 2. When not actively wiring/probing, let solid component bodies win over occluded breadboard holes underneath them!
    if (hitBodyCompId) {
      return null;
    }

    // 3. Check breadboard holes when breadboard mode is active (generous magnetic snap while wiring!)
    if (this.doc.breadboardEnabled) {
      const bbHits = this.raycaster.intersectObjects(this.breadboard.holeHitMeshes, false);
      if (bbHits.length > 0) {
        const pt = bbHits[0].point;
        const hole = this.breadboard.findNearestHole(pt.x, pt.z, strongMagnet ? 0.22 : 0.16);
        if (hole) {
          return {
            ep: { kind: 'hole', holeId: hole.holeId },
            worldPos: hole.worldPos.clone(),
            label: `面包板孔 ${hole.holeId.replace('bb_', '').replace('rail_', '')}`,
          };
        }
      }
    }
    return null;
  }

  public cancelWiring(): boolean {
    if (this.pendingWireStart) {
      this.pendingWireStart = null;
      this.wiresVisual.updatePreviewWire(null, null, this.activeWireColor);
      this.callbacks.onWiringStateChanged?.(false);
      this.refreshPinOverlays();
      return true;
    }
    return false;
  }

  private commitWire(from: WireEndpoint, to: WireEndpoint): void {
    const kA = endpointKey(from);
    const kB = endpointKey(to);
    if (kA === kB) return;
    // Prevent exact duplicate wire between same pair
    const dup = this.doc.wires.some((w) => {
      const a = endpointKey(w.from);
      const b = endpointKey(w.to);
      return (a === kA && b === kB) || (a === kB && b === kA);
    });
    if (dup) return;

    this.recordUndoSnapshot();
    const wire: WireSegment = {
      id: `wire_${++this.nextIdCounter}`,
      from,
      to,
      color: this.activeWireColor,
    };
    this.doc.wires.push(wire);
    this.rebuildWires();
    if (!this.wireMode) {
      this.selectWire(wire.id);
    }
    this.callbacks.onHoverHint(null, 0, 0);
    this.callbacks.onRepairAction?.('add_wire', wire.id);
    this.callbacks.onWireConnected();
    this.callbacks.onDocumentChanged();
  }

  private bindEvents(): void {
    const dom = this.renderer.domElement;

    // Suppress native right-click menu so Right-Drag orbits & quick Right-Click snips wires seamlessly
    dom.addEventListener('contextmenu', (e) => e.preventDefault());

    // Double-click any wire to snip it cleanly (PhET / Tinkercad feel!)
    dom.addEventListener('dblclick', (e) => {
      if (this.pendingWireStart || this.pendingProbeSlot) return;
      this.setPointerNDC(e.clientX, e.clientY);
      this.raycaster.setFromCamera(this.pointerNDC, this.camera);
      const wireHits = this.raycaster.intersectObjects(this.wiresVisual.wireGroup.children, true);
      if (wireHits.length > 0) {
        const wId = String(wireHits[0].object.userData.wireId ?? '');
        if (wId) {
          this.snipWire(wId);
          this.callbacks.onWireConnected();
        }
      }
    });

    // HTML5 Drag & Drop from Left Component Library onto 3D Workbench!
    dom.addEventListener('dragover', (e) => {
      e.preventDefault();
      if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy';
    });

    dom.addEventListener('drop', (e) => {
      e.preventDefault();
      const compType = e.dataTransfer?.getData('text/circuit-component') as ComponentType | undefined;
      if (!compType || !COMPONENT_CATALOG[compType]) return;
      const hit = this.raycastBenchPlane(e.clientX, e.clientY);
      if (hit) {
        this.addComponent(compType, hit.x, hit.z);
      } else {
        this.addComponent(compType);
      }
    });

    dom.addEventListener('pointerdown', (e) => {
      this.camAnim = null;
      if (e.button === 2) {
        this.rightDownClient = { x: e.clientX, y: e.clientY };
        return;
      }
      if (e.button !== 0) return;

      this.pointerDownClient = { x: e.clientX, y: e.clientY };

      // 1. Check magnetic pin / breadboard hole click first!
      const epHit = this.pickEndpoint(
        e.clientX,
        e.clientY,
        !this.wireMode && !this.pendingWireStart && !this.pendingProbeSlot
      );
      if (epHit) {
        if (this.pendingProbeSlot) {
          const slot = this.pendingProbeSlot;
          this.setPendingProbeSlot(null);
          this.callbacks.onProbeAttached(slot, epHit.ep);
          return;
        }
        if (this.analysisMode === 'node_voltage' && !this.wireMode && !this.pendingWireStart) {
          this.callbacks.onEndpointInspected?.(epHit.ep);
          return;
        }
        if (!this.pendingWireStart) {
          this.pendingWireStart = epHit.ep;
          this.wireStartDownClient = { x: e.clientX, y: e.clientY };
          this.wiresVisual.updatePreviewWire(epHit.worldPos, epHit.worldPos, this.activeWireColor, false);
          this.callbacks.onWiringStateChanged?.(true, epHit.label);
          this.refreshPinOverlays();
          return;
        } else {
          this.commitWire(this.pendingWireStart, epHit.ep);
          this.pendingWireStart = null;
          this.wiresVisual.updatePreviewWire(null, null, this.activeWireColor);
          this.callbacks.onWiringStateChanged?.(false);
          this.refreshPinOverlays();
          return;
        }
      }

      // If wiring was active and user clicked empty space, cancel current wire cleanly
      if (this.pendingWireStart) {
        this.cancelWiring();
        return;
      }

      // In dedicated Wire Mode, lock component dragging so you NEVER bump parts while wiring!
      if (this.wireMode) {
        return;
      }

      // 2. Check component body press -> select & start smooth workbench drag!
      this.setPointerNDC(e.clientX, e.clientY);
      this.raycaster.setFromCamera(this.pointerNDC, this.camera);
      const compHits = this.raycaster.intersectObjects(this.componentGroup.children, true);
      if (compHits.length > 0) {
        const compId = String(compHits[0].object.userData.componentId ?? '');
        if (compId && this.visuals.has(compId)) {
          this.selectComponent(compId);
          const comp = this.doc.components.find((c) => c.id === compId);
          // Tactile press-and-hold directly on 3D pushbutton!
          if (comp?.type === 'pushbutton') {
            this.heldPushbuttonId = compId;
            this.callbacks.onQuickToggleComponent(compId, true);
            return;
          }
          const vis = this.visuals.get(compId)!;
          const planePt = this.raycastBenchPlane(e.clientX, e.clientY);
          if (planePt) {
            this.draggingCompId = compId;
            this.dragStartDocSnapshot = JSON.stringify(this.doc);
            this.dragOffset.set(vis.root.position.x - planePt.x, 0, vis.root.position.z - planePt.z);
          }
          return;
        }
      }

      // 3. Check wire click -> select wire!
      const wireHits = this.raycaster.intersectObjects(this.wiresVisual.wireGroup.children, true);
      if (wireHits.length > 0) {
        const wId = String(wireHits[0].object.userData.wireId ?? '');
        if (wId) {
          this.selectWire(wId);
          return;
        }
      }

      // 4. Clicked empty bench -> clear selection cleanly without spinning camera!
      this.selectComponent(null);
    });

    dom.addEventListener('pointermove', (e) => {
      // A. Dragging a component on the ESD workbench
      if (this.draggingCompId) {
        const planePt = this.raycastBenchPlane(e.clientX, e.clientY);
        const comp = this.doc.components.find((c) => c.id === this.draggingCompId);
        const vis = this.visuals.get(this.draggingCompId);
        if (planePt && comp && vis) {
          const nx = THREE.MathUtils.clamp(Math.round((planePt.x + this.dragOffset.x) / 0.25) * 0.25, -5.6, 5.6);
          const nz = THREE.MathUtils.clamp(Math.round((planePt.z + this.dragOffset.z) / 0.25) * 0.25, -2.9, 2.9);
          comp.position[0] = nx;
          comp.position[2] = nz;
          this.breadboard.trySnapComponent(comp);
          this.breadboard.highlightSnapHoles(Object.values(comp.breadboardHoles ?? {}));
          vis.root.position.set(comp.position[0], comp.position[1], comp.position[2]);
          this.updateSelectionRing();
          this.rebuildWires();
        }
        return;
      }

      // B. Magnetic Hover highlight on pins / breadboard holes (with live node voltage probe & pin badges!)
      const epHit = this.pickEndpoint(
        e.clientX,
        e.clientY,
        !this.wireMode && !this.pendingWireStart && !this.pendingProbeSlot
      );
      if (epHit) {
        this.hoveredPinEp = epHit.ep;
        this.hoveredCompId = epHit.ep.kind === 'pin' ? (epHit.ep.componentId ?? null) : null;
        this.holeHighlightRing.visible = true;
        this.holeHighlightRing.position.copy(epHit.worldPos).add(new THREE.Vector3(0, 0.055, 0));
        (this.holeHighlightRing.material as THREE.MeshBasicMaterial).color.setHex(
          this.pendingWireStart ? 0x22c55e : 0xfacc15
        );
        if (epHit.ep.kind === 'hole' && epHit.ep.holeId) {
          const hInfo = this.breadboard.getHole(epHit.ep.holeId);
          this.breadboard.highlightStrip(hInfo?.stripId ?? null);
        } else {
          this.breadboard.highlightStrip(null);
        }
        const nId = this.lastSnapshot?.endpointToNode.get(endpointKey(epHit.ep));
        const liveV =
          nId !== undefined && this.lastSnapshot
            ? ` · ⚡ ${(this.lastSnapshot.nodeVoltages.get(nId) ?? 0).toFixed(2)}V`
            : '';
        const actionHint = this.pendingProbeSlot
          ? '点击接入探针'
          : this.pendingWireStart
            ? '✓ 已磁吸锁定！点击或松手接通'
            : '点击或按住拖动连线';
        this.callbacks.onHoverHint(`${epHit.label}${liveV} · ${actionHint}`, e.clientX, e.clientY);
        dom.style.cursor = 'crosshair';
        this.refreshPinOverlays();
      } else {
        this.hoveredPinEp = null;
        this.holeHighlightRing.visible = false;
        this.breadboard.highlightStrip(null);
        // Show quick live probe info & illuminate hovered component's pin badges!
        if (!this.pendingProbeSlot && !this.pendingWireStart && !this.wireMode) {
          this.setPointerNDC(e.clientX, e.clientY);
          this.raycaster.setFromCamera(this.pointerNDC, this.camera);
          const wireHits = this.raycaster.intersectObjects(this.wiresVisual.wireGroup.children, true);
          if (wireHits.length > 0) {
            this.hoveredCompId = null;
            const wId = String(wireHits[0].object.userData.wireId ?? '');
            const ws = this.lastSnapshot?.wires.get(wId);
            const vTxt = ws ? `⚡ ${ws.nodeVoltage.toFixed(2)}V · ${(Math.abs(ws.current) * 1000).toFixed(1)}mA` : '';
            this.callbacks.onHoverHint(`导线 ${wId}${vTxt ? ` · ${vTxt}` : ''} · 双击/右键剪断`, e.clientX, e.clientY);
            dom.style.cursor = 'pointer';
          } else {
            const compHits = this.raycaster.intersectObjects(this.componentGroup.children, true);
            if (compHits.length > 0 && compHits[0].object.userData.componentId) {
              const cid = String(compHits[0].object.userData.componentId);
              this.hoveredCompId = cid;
              const comp = this.doc.components.find((c) => c.id === cid);
              const rt = this.lastSnapshot?.components.get(cid);
              this.callbacks.onHoverHint(
                comp ? `${comp.label}${rt ? ` · ${rt.statusText}` : ''} · 点击选中 / 靠近金脚连线` : null,
                e.clientX,
                e.clientY
              );
              dom.style.cursor = 'grab';
            } else {
              this.hoveredCompId = null;
              this.callbacks.onHoverHint(null, 0, 0);
              dom.style.cursor = 'default';
            }
          }
          this.refreshPinOverlays();
        } else {
          this.hoveredCompId = null;
          this.callbacks.onHoverHint(null, 0, 0);
          dom.style.cursor = 'crosshair';
          this.refreshPinOverlays();
        }
      }

      if (this.pendingWireStart) {
        const startPos = this.resolveEndpointWorldPos(this.pendingWireStart);
        const endPos = epHit ? epHit.worldPos : this.raycastBenchPlane(e.clientX, e.clientY);
        const isLocked = Boolean(epHit && endpointKey(epHit.ep) !== endpointKey(this.pendingWireStart));
        this.wiresVisual.updatePreviewWire(startPos, endPos, this.activeWireColor, isLocked);
      }
    });

    window.addEventListener('pointerup', (e) => {
      // Quick Right-Click (<5px movement) cancels active wiring OR snips hovered wire!
      if (e.button === 2) {
        const movedR = Math.hypot(e.clientX - this.rightDownClient.x, e.clientY - this.rightDownClient.y);
        if (movedR < 5) {
          if (this.pendingWireStart) {
            this.cancelWiring();
            return;
          }
          this.setPointerNDC(e.clientX, e.clientY);
          this.raycaster.setFromCamera(this.pointerNDC, this.camera);
          const wireHits = this.raycaster.intersectObjects(this.wiresVisual.wireGroup.children, true);
          if (wireHits.length > 0) {
            const wId = String(wireHits[0].object.userData.wireId ?? '');
            if (wId) {
              this.snipWire(wId);
              this.callbacks.onWireConnected();
              return;
            }
          }
        }
        return;
      }

      // Press-Drag-Release fluid wire completion (also keeps click-click working seamlessly!)
      if (e.button === 0 && this.pendingWireStart) {
        const dragDist = Math.hypot(e.clientX - this.wireStartDownClient.x, e.clientY - this.wireStartDownClient.y);
        if (dragDist > 14) {
          const dropEp = this.pickEndpoint(e.clientX, e.clientY, false);
          if (dropEp && endpointKey(dropEp.ep) !== endpointKey(this.pendingWireStart)) {
            this.commitWire(this.pendingWireStart, dropEp.ep);
            this.pendingWireStart = null;
            this.wiresVisual.updatePreviewWire(null, null, this.activeWireColor);
            this.callbacks.onWiringStateChanged?.(false);
            this.refreshPinOverlays();
            return;
          }
          // Dragged away and missed all targets -> cleanly cancel instead of leaving a sticky ghost wire!
          this.cancelWiring();
          return;
        }
      }

      if (this.heldPushbuttonId) {
        const pbId = this.heldPushbuttonId;
        this.heldPushbuttonId = null;
        this.callbacks.onQuickToggleComponent(pbId, false);
        return;
      }
      if (this.draggingCompId) {
        const moved = Math.hypot(e.clientX - this.pointerDownClient.x, e.clientY - this.pointerDownClient.y);
        const clickedId = this.draggingCompId;
        const beforeSnap = this.dragStartDocSnapshot;
        this.draggingCompId = null;
        this.dragStartDocSnapshot = null;
        this.breadboard.highlightSnapHoles([]);
        if (moved > 5) {
          if (beforeSnap) {
            this.undoStack.push(beforeSnap);
            if (this.undoStack.length > 40) this.undoStack.shift();
            this.redoStack.length = 0;
            this.callbacks.onHistoryChanged?.(true, false);
          }
          this.callbacks.onDocumentChanged();
        } else {
          // Single-click directly flips a 3D Toggle Switch immediately (zero friction!)
          const comp = this.doc.components.find((c) => c.id === clickedId);
          if (comp?.type === 'switch') {
            this.callbacks.onQuickToggleComponent(clickedId);
          }
        }
      }
    });

    window.addEventListener('resize', this.onResize);
  }

  private readonly onResize = (): void => {
    if (!this.active) return;
    const w = Math.max(this.container.clientWidth, 1);
    const h = Math.max(this.container.clientHeight, 1);
    const aspect = w / h;
    this.camera.aspect = aspect;
    this.camera.fov = aspect < 1 ? Math.min(68, 42 / Math.max(0.6, aspect)) : 42;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    this.labelRenderer.setSize(w, h);
  };

  private readonly loop = (): void => {
    if (!this.active) return;
    this.rafId = requestAnimationFrame(this.loop);

    const now = performance.now();
    const dt = Math.min((now - this.lastTime) / 1000, 0.05);
    this.lastTime = now;

    if (this.camAnim) {
      if (!workspaceSettings.get().smoothCamera) {
        this.camera.position.copy(this.camAnim.endPos);
        this.controls.target.copy(this.camAnim.endTarget);
        this.camAnim = null;
      } else {
        this.camAnim.t += dt;
        const u = Math.min(1, this.camAnim.t / this.camAnim.duration);
        const ease = 1 - Math.pow(1 - u, 3);
        this.camera.position.lerpVectors(this.camAnim.startPos, this.camAnim.endPos, ease);
        this.controls.target.lerpVectors(this.camAnim.startTarget, this.camAnim.endTarget, ease);
        if (u >= 1) this.camAnim = null;
      }
    }

    this.controls.update();

    const snap = this.callbacks.onTickSimulation(dt);
    if (snap) this.lastSnapshot = snap;
    const hazardSources: { pos: THREE.Vector3; severe: boolean }[] = [];
    if (snap) {
      for (const comp of this.doc.components) {
        const vis = this.visuals.get(comp.id);
        const rt = snap.components.get(comp.id);
        if (vis) {
          vis.updateDynamic(comp, rt);
          // Apply Stage 4 3D Analysis Visual Overlays cleanly without breaking normal PBR mode
          const valEl = vis.labelEl.querySelector('.cpt-val');
          if (this.analysisMode === 'dc_path') {
            const isCap = comp.type === 'capacitor' || comp.type === 'electrolytic_cap';
            const isAc = comp.type === 'ac_source';
            vis.root.scale.setScalar(isCap || isAc ? 0.84 : 1.0);
            if (valEl && isCap) valEl.textContent = '直流开路';
            else if (valEl && isAc) valEl.textContent = 'AC=0V';
          } else if (this.analysisMode === 'ac_small_signal' && this.activeAcReport) {
            const role = this.activeAcReport.roles.get(comp.id);
            if (valEl && role && role.visualKind !== 'normal') {
              valEl.textContent = role.roleTag.slice(0, 14);
            }
          } else if (this.analysisMode === 'power_heat' && rt) {
            if (valEl) {
              valEl.textContent = rt.power >= 1 ? `${rt.power.toFixed(2)}W` : `${(rt.power * 1000).toFixed(1)}mW`;
            }
            const rated = comp.type === 'resistor' ? Number(comp.params.powerRating ?? 0.5) : comp.type === 'dc_motor' || comp.type === 'bulb' ? 12 : 0.6;
            const ratio = Math.min(1.5, rt.power / Math.max(0.05, rated));
            let halo = this.heatHalos.get(comp.id);
            if (!halo) {
              const mat = new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.45, side: THREE.DoubleSide, depthWrite: false });
              const mesh = new THREE.Mesh(new THREE.RingGeometry(0.28, 0.62, 24), mat);
              mesh.rotation.x = -Math.PI / 2;
              this.heatGroup.add(mesh);
              halo = { mesh, mat };
              this.heatHalos.set(comp.id, halo);
            }
            halo.mesh.visible = rt.power > 0.002 && comp.type !== 'ground';
            if (halo.mesh.visible) {
              halo.mesh.position.set(vis.root.position.x, vis.root.position.y + 0.04, vis.root.position.z);
              const pulse = 1 + Math.sin(now * 0.006) * 0.06 * Math.min(1, ratio);
              halo.mesh.scale.setScalar((0.75 + Math.min(0.85, ratio * 0.7)) * pulse);
              if (ratio > 1.0) halo.mat.color.setHex(0xff1e2d);
              else if (ratio > 0.45) halo.mat.color.setHex(0xf97316);
              else if (ratio > 0.12) halo.mat.color.setHex(0xfacc15);
              else halo.mat.color.setHex(0x38bdf8);
              halo.mat.opacity = 0.28 + Math.min(0.55, ratio * 0.45);
            }
          }
        }
      }
      // Feed real electrical faults & overlimits into 3D smoke/spark particle emitter!
      for (const diag of snap.diagnostics) {
        if ((diag.severity === 'fault' || diag.severity === 'overlimit') && diag.componentId) {
          const vis = this.visuals.get(diag.componentId);
          if (vis) {
            hazardSources.push({
              pos: vis.root.position.clone(),
              severe: diag.severity === 'fault',
            });
          }
        }
      }
    }
    this.effects.update(this.simRunning ? dt : 0, hazardSources);
    this.wiresVisual.updateCurrentAnimation(dt, snap, this.simRunning);

    this.renderer.render(this.scene, this.camera);
    this.labelRenderer.render(this.scene, this.camera);
    this.studioCtrl.tick(dt, this.labelsVisible);
  };
}
