import { LabAudioEngine } from '../audio/LabAudioEngine';
import { renderAnalysisPanelHtml } from '../analysis/AnalysisPanelRenderer';
import {
  analyzeOpAmps,
  computePowerHeatRanking,
  findComponentPrimaryNode,
  findEndpointNode,
  inspectElectricalNode,
  solveACSmallSignal,
  type ACSmallSignalReport,
  type AnalysisViewMode,
} from '../analysis/CircuitAnalysisEngine';
import { garageCareer } from '../../game/GarageCareer';
import { learningProfile } from '../../game/LearningProfile';
import {
  generateRandomExamPaper,
  gradeExamPaper,
  type ExamGradeResult,
  type ExamPaper,
} from './ExamModeEngine';
import { LearningProfileModal } from './LearningProfileModal';
import {
  CHALLENGES_CATALOG,
  type LabChallenge,
  type VerificationResult,
} from '../catalog/challengesCatalog';
import {
  COMPONENT_CATALOG,
  COMPONENT_LIST,
  WIRE_COLORS,
} from '../catalog/componentCatalog';
import { ALL_EXPERIMENTS } from '../catalog/allExperiments';
import {
  EXPERIMENT_ANSWERS,
  gradeExperimentWork,
} from '../catalog/experimentGrading';
import { evaluateDedicatedTheory } from '../catalog/experimentTheoryEngine';
import { Schematic2DEditor } from '../schematic/Schematic2DEditor';
import { renderCircuitSvgPreview } from '../schematic/CircuitSvgPreview';
import { icon } from '../../ui/icons';
import { renderFormulaHtml } from '../../ui/mathFormat';
import { attachPanelResizer } from '../../ui/PanelResizer';
import { workspaceSettings } from '../../ui/WorkspaceSettings';
import { renderCircuitRightInspector, renderWireInspector } from './CircuitInspectorRenderer';
import type { WireDisplayMode } from '../scene/WireVisualManager';
import {
  exportExperimentReportPdf,
  exportMeasurementCsv,
  type MeasurementRecordRow,
} from './ExperimentReportExporter';
import { InstrumentWindowManager } from './InstrumentWindowManager';
import { RotaryKnob } from './RotaryKnob';
import {
  CircuitLabEngine,
  type ProbeTargetSlot,
  type RepairActionKind,
} from '../scene/CircuitLabEngine';
import { CircuitSolver, SOLVER_MODEL_ASSUMPTIONS } from '../solver/CircuitSolver';
import { buildNetlist, endpointKey } from '../solver/NetlistBuilder';
import type {
  BenchPSUState,
  CircuitDocument,
  ComponentCategory,
  ComponentType,
  CurrentFlowMode,
  ExperimentSpec,
  MultimeterConfig,
  MultimeterMode,
  OscilloscopeConfig,
  SignalGenState,
  SimulationSnapshot,
  WaveformType,
  WireEndpoint,
} from '../types';
import { ComponentKnowledgeModal } from '../knowledge/ComponentKnowledgeModal';
import {
  CircuitBenchOscilloscope,
  type ScopeCursorConfig,
  type ScopeTriggerConfig,
} from './CircuitOscilloscope';
import { getComponentSvgIcon } from './ComponentIcons';

const STORAGE_KEY = 'autolab_3d_circuit_saved_v1';
const CHALLENGE_STARS_KEY = 'autolab_3d_challenge_stars_v1';

const REPLACEABLE_TYPES = new Set<ComponentType>([
  'fuse',
  'resistor',
  'relay',
  'diode',
  'bulb',
  'buzzer',
  'switch',
  'led',
  'npn',
  'pnp',
  'nmos',
  'pmos',
  'capacitor',
  'electrolytic_cap',
]);

type FloatingToolId = 'dmm' | 'scope' | 'psu' | 'gen' | 'diag' | 'manual' | 'analysis' | 'free' | 'exam';
type TeachingMode = 'study' | 'free' | 'exam';
type ChallengeFilter = 'all' | '排故工单' | '动手搭线' | '综合挑战';

/**
 * 90%-Canvas Maker Studio Circuit Lab Controller (CRUMB 3D + Tinkercad + EveryCircuit UX):
 * - Left compact floating drawer: Illustrated SVG Component Grid / 14 Experiments / 5 Challenges
 * - Top-right on-demand Instrument Launcher Bar (floats ONLY the tool you open — no permanent wall!)
 * - Contextual Floating Quick-Play Bar when clicking any 3D component or wire
 * - Live Web Audio feedback (switch clicks, relay clacks, continuity beep, piezo buzzer, sparks)
 */
export class CircuitLabController {
  private readonly rootEl: HTMLElement;
  private readonly engine: CircuitLabEngine;
  private readonly solver = new CircuitSolver();
  private readonly scope: CircuitBenchOscilloscope;
  private readonly audio = new LabAudioEngine();
  private readonly knowledgeModal: ComponentKnowledgeModal;
  private readonly profileModal: LearningProfileModal;
  private readonly winMgr: InstrumentWindowManager;
  private readonly schematic2d: Schematic2DEditor;

  // V3.2 Hardware Rotary Knobs (2-way synced with DSO / DMM state)
  private dmmModeKnob?: RotaryKnob<MultimeterMode>;
  private scopeTbKnob?: RotaryKnob<number>;
  private scopeV1Knob?: RotaryKnob<number>;
  private scopeV2Knob?: RotaryKnob<number>;
  private scopeO1Knob?: RotaryKnob<number>;
  private scopeO2Knob?: RotaryKnob<number>;
  private scopeOhKnob?: RotaryKnob<number>;
  private scopeTrigKnob?: RotaryKnob<number>;

  private teachingMode: TeachingMode = 'study';
  private viewMode: '3d' | '2d' = '3d';
  private simSpeed = 1.0;
  private activeExamPaper: ExamPaper | null = null;
  private examAnswers: Record<string, number> = {};
  private examResult: ExamGradeResult | null = null;
  private examBodyEl!: HTMLElement;
  private freeBodyEl!: HTMLElement;
  private rightInspTitleEl!: HTMLElement;
  private rightInspBodyEl!: HTMLElement;
  private readonly measurementLogs = new Map<string, MeasurementRecordRow[]>();
  private lastDmmReadingText = '0.00 V';
  private lastScopeSummaryText = '--';

  private running = true;
  private voltageHeatmap = false;
  private labelsOn = true;
  private lastSnap: SimulationSnapshot | null = null;
  private activeExperiment: ExperimentSpec = ALL_EXPERIMENTS[0];
  private activeExpCategoryFilter = 'all';
  private activeChallenge: LabChallenge | null = null;
  private challengeSolved = false;
  private challengeAlreadyCelebrated = false;
  private challengeHintsRevealed = 0;
  private challengeHintsOpen = false;
  private challengeHudCollapsed = false;
  private challengeStartMs = 0;
  private challengeElapsedSec = 0;
  private challengeRepairCount = 0;
  private challengeVerifyResult: VerificationResult | null = null;
  private challengeFilter: ChallengeFilter = 'all';
  private challengeStars: Record<string, number> = {};

  private activeCategoryFilter: ComponentCategory | 'all' | 'favorites' | 'recent' = 'all';
  private searchQuery = '';
  private analysisMode: AnalysisViewMode = 'normal';
  private acAnalysisFreqHz = 10;
  private inspectedNodeId: number | null = 1;
  private lastAcReport: ACSmallSignalReport | null = null;
  private lastDcSnap: SimulationSnapshot | null = null;
  private analysisBodyEl!: HTMLElement;

  // Track previous relay states & hazard state for real audio SFX triggers
  private readonly prevRelayStates = new Map<string, boolean>();
  private readonly dmmHistory: number[] = [];
  private dmmFuseBlown = false;
  private readonly scopeTrigger: ScopeTriggerConfig = {
    enabled: true,
    source: 'ch1',
    levelV: 0.5,
    slope: 'rising',
  };
  private readonly scopeCursor: ScopeCursorConfig = {
    enabled: false,
    t1Norm: 0.25,
    t2Norm: 0.65,
    v1Norm: 0.3,
    v2Norm: 0.7,
  };

  private readonly psu: BenchPSUState = {
    enabled: true,
    targetVoltage: 12.0,
    currentLimit: 1.0,
    actualVoltage: 0,
    actualCurrent: 0,
    inCurrentLimit: false,
  };

  private readonly sigGen: SignalGenState = {
    enabled: true,
    waveform: 'sine',
    frequency: 2.0,
    amplitude: 5.0,
    dcOffset: 0.0,
    dutyCycle: 50,
  };

  private readonly dmm: MultimeterConfig = {
    mode: 'dcv',
    redProbe: null,
    blackProbe: null,
    rangeMode: 'auto',
    manualRangeMax: 20,
    activeJack: 'vohm',
  };

  private readonly scopeCfg: OscilloscopeConfig = {
    running: true,
    timebaseMsPerDiv: 100,
    ch1VPerDiv: 5,
    ch2VPerDiv: 5,
    ch1OffsetDiv: 0,
    ch2OffsetDiv: 0,
    hOffsetDiv: 0,
    ch1Probe: null,
    ch2Probe: null,
  };

  private uiRefreshAccum = 0;

  // DOM References
  private readonly libListEl: HTMLElement;
  private readonly expListEl: HTMLElement;
  private readonly challengeListEl: HTMLElement;
  private readonly quickBarEl: HTMLElement;
  private readonly diagListEl: HTMLElement;
  private readonly diagBadgeEl: HTMLElement;
  private readonly manualBodyEl: HTMLElement;
  private readonly hoverHintEl: HTMLElement;
  private readonly challengeHudEl: HTMLElement;

  private readonly dmmReadoutEl: HTMLElement;
  private readonly dmmSubEl: HTMLElement;
  private readonly dmmBeepEl: HTMLElement;
  private readonly scopeStatsEl: HTMLElement;
  private readonly psuReadoutEl: HTMLElement;
  private readonly psuModeEl: HTMLElement;
  private readonly probeBannerEl: HTMLElement;
  private readonly wireBannerEl: HTMLElement;

  constructor(rootEl: HTMLElement) {
    this.rootEl = rootEl;
    this.rootEl.innerHTML = this.buildMarkup();

    const viewport = rootEl.querySelector<HTMLElement>('#circuit-viewport')!;
    const labelLayer = rootEl.querySelector<HTMLElement>('#circuit-label-layer')!;

    this.libListEl = rootEl.querySelector('#cl-library-list')!;
    this.expListEl = rootEl.querySelector('#cl-exp-list')!;
    this.challengeListEl = rootEl.querySelector('#cl-challenge-list')!;
    this.quickBarEl = rootEl.querySelector('#cl-quick-bar')!;
    this.diagListEl = rootEl.querySelector('#cl-diag-list')!;
    this.diagBadgeEl = rootEl.querySelector('#cl-diag-count')!;
    this.manualBodyEl = rootEl.querySelector('#cl-manual-body')!;
    this.analysisBodyEl = rootEl.querySelector('#cl-analysis-body')!;
    this.freeBodyEl = rootEl.querySelector('#cl-free-body')!;
    this.examBodyEl = rootEl.querySelector('#cl-exam-body')!;
    this.rightInspTitleEl = rootEl.querySelector('#cl-insp-title')!;
    this.rightInspBodyEl = rootEl.querySelector('#cl-insp-body')!;
    this.hoverHintEl = rootEl.querySelector('#cl-hover-hint')!;
    this.challengeHudEl = rootEl.querySelector('#cl-challenge-hud')!;

    this.dmmReadoutEl = rootEl.querySelector('#cl-dmm-readout')!;
    this.dmmSubEl = rootEl.querySelector('#cl-dmm-sub')!;
    this.dmmBeepEl = rootEl.querySelector('#cl-dmm-beep')!;
    this.scopeStatsEl = rootEl.querySelector('#cl-scope-stats')!;
    this.psuReadoutEl = rootEl.querySelector('#cl-psu-readout')!;
    this.psuModeEl = rootEl.querySelector('#cl-psu-mode')!;
    this.probeBannerEl = rootEl.querySelector('#cl-probe-banner')!;
    this.wireBannerEl = rootEl.querySelector('#cl-wire-banner')!;

    this.scope = new CircuitBenchOscilloscope(
      rootEl.querySelector<HTMLCanvasElement>('#cl-scope-canvas')!
    );

    this.challengeStars = this.loadSavedStars();
    this.knowledgeModal = new ComponentKnowledgeModal({
      onAddToBench: (type) => {
        this.engine.addComponent(type);
        this.audio.playWireSnap();
      },
      onLaunchExperiment: (expId) => {
        const exp = ALL_EXPERIMENTS.find((e) => e.id === expId);
        if (exp) {
          this.setTeachingMode('study');
          this.loadExperiment(exp, true);
          this.setOpenTool('manual');
        }
      },
    });
    this.profileModal = new LearningProfileModal({
      onJumpToExperiment: (expId) => {
        const exp = ALL_EXPERIMENTS.find((e) => e.id === expId);
        if (exp) {
          this.setTeachingMode('study');
          this.loadExperiment(exp, true);
          this.setOpenTool('manual');
        }
      },
      onStartExam: () => this.setTeachingMode('exam'),
    });

    this.engine = new CircuitLabEngine(viewport, labelLayer, {
      onDocumentChanged: () => this.onDocumentChanged(),
      onSelectionChanged: (cId, wId) => {
        this.schematic2d?.setSelectionFromExternal(cId, wId);
        this.renderQuickBar();
        this.refreshRightInspector();
      },
      onProbeAttached: (slot, ep) => this.attachProbe(slot, ep),
      onHoverHint: (text, x, y) => this.showHoverHint(text, x, y),
      onQuickToggleComponent: (compId, forceState) => this.quickToggleComponent(compId, forceState),
      onWireConnected: () => this.audio.playWireSnap(),
      onTickSimulation: (dt) => this.tickSimulation(dt),
      onHistoryChanged: (canUndo, canRedo) => this.syncUndoButtons(canUndo, canRedo),
      onRepairAction: (kind) => this.recordRepairAction(kind),
      onViewModeChanged: (isTopDown) => this.syncViewModeButton(isTopDown),
      onWireModeChanged: (wireMode) => this.syncWireModeUi(wireMode),
      onWiringStateChanged: (active, startLabel) => this.updateWiringBanner(active, startLabel),
      onEndpointInspected: (ep) => {
        const nId = findEndpointNode(this.engine.getDocument(), ep);
        if (nId !== null) {
          this.inspectedNodeId = nId;
          this.setOpenTool('analysis');
          this.refreshAnalysisPanel();
        }
      },
    });

    // V3.2 Multi-Window Draggable/Resizable Instruments + 2D Schematic Editor + Resizable Panels
    this.winMgr = new InstrumentWindowManager(this.rootEl, () => {
      this.syncLauncherActiveStates();
      if (this.viewMode === '2d') this.schematic2d?.scheduleFitToContent();
    });
    this.mountFloatingToolWindows();
    this.mountHardwareKnobs();

    this.schematic2d = new Schematic2DEditor(viewport, {
      getDocument: () => this.engine.getDocument(),
      getSnapshot: () => this.lastSnap,
      getFlowMode: () => this.engine.getFlowMode(),
      getAnalysisMode: () => this.analysisMode,
      getActiveWireColor: () => this.engine.getActiveWireColor(),
      onSelectComponent: (cid) => {
        this.engine.selectComponent(cid);
        this.refreshRightInspector();
      },
      onSelectWire: (wid) => {
        this.engine.selectWire(wid);
        this.refreshRightInspector();
      },
      onFocusIn3D: (cid) => {
        this.engine.selectComponent(cid);
        this.setViewMode('3d');
        this.engine.focusComponentIn3D(cid);
        this.refreshRightInspector();
      },
      onDocumentMutated: (recordUndo) => {
        if (recordUndo) this.engine.recordUndoSnapshot();
        else this.engine.sync3DFromDocumentPositions();
      },
      onConnectWire: (from, to) => this.engine.connectWireExternal(from, to),
      onDeleteItems: (cIds, wIds) => this.engine.deleteItemsExternal(cIds, wIds),
      onRotateSelected: (cIds) => this.engine.rotateItemsExternal(cIds),
      onPasteComponents: (clones) => this.engine.pasteComponentsExternal(clones),
      onProbeAttach: (ep) => {
        const slot = this.engine.getPendingProbeSlot();
        if (!slot) return false;
        this.engine.setPendingProbeSlot(null);
        this.attachProbe(slot, ep);
        return true;
      },
    });

    const leftDrawerEl = rootEl.querySelector<HTMLElement>('#cl-panel-left');
    const rightInspEl = rootEl.querySelector<HTMLElement>('#cl-inspector-right');
    if (leftDrawerEl) attachPanelResizer(leftDrawerEl, 'left');
    if (rightInspEl) attachPanelResizer(rightInspEl, 'right');

    workspaceSettings.subscribe(() => {
      this.refreshRightInspector();
      this.renderLibrary();
    });

    this.renderLibrary();
    this.renderExperimentList();
    this.renderChallengeList();
    this.bindUiEvents();

    // Start on Experiment 01 with unobstructed industrial bench
    this.loadExperiment(ALL_EXPERIMENTS[0], true);
    this.winMgr.closeAll();
    this.syncLauncherActiveStates();
    const syncResponsiveDrawers = () => {
      const compact = window.matchMedia('(max-width: 1080px)').matches;
      const lay = workspaceSettings.get().workspaceLayout;
      if (compact) {
        rightInspEl?.classList.add('collapsed');
        leftDrawerEl?.classList.add('collapsed');
      } else {
        leftDrawerEl?.classList.remove('collapsed');
        // Keep right inspector collapsed when idle unless Teaching layout or something is selected!
        const hasSel = Boolean(this.engine.getSelectedCompId() || this.engine.getSelectedWireId());
        if (lay === 'teaching' || hasSel) rightInspEl?.classList.remove('collapsed');
        else rightInspEl?.classList.add('collapsed');
      }
    };
    syncResponsiveDrawers();
    window.matchMedia('(max-width: 1080px)').addEventListener('change', syncResponsiveDrawers);
    workspaceSettings.subscribe(() => {
      syncResponsiveDrawers();
    });
  }

  public setActive(active: boolean): void {
    this.rootEl.classList.toggle('hidden', !active);
    this.engine.setActive(active);
    if (!active) {
      this.engine.cancelWiring();
      this.engine.setPendingProbeSlot(null);
      this.probeBannerEl.classList.add('hidden');
      this.hoverHintEl.classList.add('hidden');
      this.audio.setContinuityBeep(false);
      this.audio.setPiezoBuzzer(0, 2200);
      this.knowledgeModal.close();
      this.profileModal.close();
    }
  }

  public launchChallengeById(chId: string): void {
    const ch = CHALLENGES_CATALOG.find((x) => x.id === chId);
    if (ch) {
      this.startChallenge(ch);
      if (window.matchMedia('(max-width: 860px)').matches) {
        this.rootEl.querySelector('#cl-panel-left')?.classList.add('collapsed');
      }
    }
  }

  private buildMarkup(): string {
    const wireSwatches = WIRE_COLORS.map(
      (c, i) =>
        `<button class="wire-swatch ${i === 0 ? 'active' : ''}" data-wire-color="${c.hex}" title="${c.name}" style="background:${c.hex}"></button>`
    ).join('');

    return `
      <!-- FULL-BLEED 3D MAKER WORKBENCH CANVAS -->
      <div class="cl-viewport-wrap" id="circuit-viewport">
        <div class="label-layer" id="circuit-label-layer"></div>
        <div class="hover-tooltip hidden" id="cl-hover-hint"></div>

        <!-- Probe Attach Banner -->
        <div class="isolate-banner hidden" id="cl-probe-banner">
          <span id="cl-probe-banner-text">点击工作台引脚或面包板孔位放置探针</span>
          <button class="banner-btn" id="cl-cancel-probe">取消 (ESC)</button>
        </div>

        <!-- Live Interactive Challenge Progress Banner -->
        <div class="challenge-hud hidden" id="cl-challenge-hud"></div>
      </div>

      <!-- LEFT DOCKED RESIZABLE PANEL: Teaching Modes + Components (Favorites/Recent) / 28 Labs / 12 Challenges -->
      <aside class="panel cl-drawer-left" id="cl-panel-left">
        <div class="cl-mode-strip" id="cl-teaching-modes" title="切换教学实训模式">
          <button class="mode-pill active" data-tmode="study">${icon('bookOpen', 12)} 学习</button>
          <button class="mode-pill" data-tmode="free">${icon('sliders', 12)} 自由</button>
          <button class="mode-pill" data-tmode="exam">${icon('clipboardCheck', 12)} 考试</button>
        </div>
        <div class="cl-tab-bar" id="cl-left-tabs">
          <button class="cl-tab active" data-left-tab="library">元件库</button>
          <button class="cl-tab" data-left-tab="experiments">28实训</button>
          <button class="cl-tab" data-left-tab="challenges">12排故</button>
          <button class="panel-collapse-btn" id="cl-collapse-left" title="收起/展开左侧面板">
            ${icon('chevronLeft', 13)}
          </button>
        </div>

        <div class="cl-tab-pane active" data-left-pane="library">
          <div class="cl-search-wrap">
            ${icon('search', 13, 'search-icon')}
            <input type="text" id="cl-lib-search" placeholder="搜索电阻、LM358、LM393、NTC..." />
          </div>
          <div class="quick-filter-row" id="cl-cat-filters">
            <button class="chip-btn active" data-cat="all">全部</button>
            <button class="chip-btn" data-cat="favorites" title="收藏元件">${icon('star', 11)} 收藏</button>
            <button class="chip-btn" data-cat="recent" title="最近使用">${icon('clock', 11)} 最近</button>
            <button class="chip-btn" data-cat="basic">基础</button>
            <button class="chip-btn" data-cat="semiconductor">半导</button>
            <button class="chip-btn" data-cat="ic">IC</button>
            <button class="chip-btn" data-cat="power">电源</button>
          </div>
          <div class="cl-scroll-list lib-tile-grid" id="cl-library-list"></div>
        </div>

        <div class="cl-tab-pane" data-left-pane="experiments">
          <div class="quick-filter-row" id="cl-exp-filters">
            <button class="chip-btn active" data-exp-cat="all">全部28</button>
            <button class="chip-btn" data-exp-cat="基础">基础直流</button>
            <button class="chip-btn" data-exp-cat="模拟电子技术">模电15-24</button>
            <button class="chip-btn" data-exp-cat="整流">整流/数字</button>
            <button class="chip-btn" data-exp-cat="汽车电子专项">汽车专项</button>
          </div>
          <div class="cl-scroll-list" id="cl-exp-list"></div>
        </div>

        <div class="cl-tab-pane" data-left-pane="challenges">
          <div class="cl-hint-strip" id="cl-ch-summary-strip">12道汽车电子排故工单与搭线任务 · 提示默认隐藏</div>
          <div class="quick-filter-row" id="cl-ch-filters">
            <button class="chip-btn active" data-ch-filter="all">全部</button>
            <button class="chip-btn" data-ch-filter="排故工单">排故</button>
            <button class="chip-btn" data-ch-filter="动手搭线">搭线</button>
            <button class="chip-btn" data-ch-filter="综合挑战">综合</button>
          </div>
          <div class="cl-scroll-list" id="cl-challenge-list"></div>
        </div>
      </aside>

      <!-- RIGHT DOCKED RESIZABLE INSPECTOR PANEL (V3.1 Dynamic Component & Experiment Inspector) -->
      <aside class="cl-inspector-right" id="cl-inspector-right">
        <div class="cl-insp-head">
          <span class="cl-insp-title-text" id="cl-insp-title">属性检查器</span>
          <button type="button" class="ind-icon-btn" id="cl-collapse-right" title="收起/展开属性栏">${icon('chevronRight', 13)}</button>
        </div>
        <div class="cl-insp-body" id="cl-insp-body"></div>
      </aside>

      <!-- VIEWPORT TOP INDUSTRIAL TOOL BAR (Dual 3D/2D View + Multi-Window Instruments) -->
      <div class="cl-inst-launcher" id="cl-inst-launcher">
        <button class="inst-pill active" id="cl-btn-view-3d" title="真实 3D 实验台视角">${icon('cube3d', 12)} 3D</button>
        <button class="inst-pill" id="cl-btn-view-2d" title="标准 2D 电路原理图（共享同一拓扑与仿真）">${icon('schematic2d', 12)} 2D原理图</button>
        <div class="hdr-divider"></div>
        <button class="inst-pill" data-open-tool="dmm">${icon('dmm', 12)} 万用表</button>
        <button class="inst-pill" data-open-tool="scope">${icon('oscilloscope', 12)} 示波器</button>
        <button class="inst-pill" data-open-tool="psu">${icon('powerSupply', 12)} 稳压电源</button>
        <button class="inst-pill" data-open-tool="gen">${icon('signalGen', 12)} 信号源</button>
        <button class="inst-pill hidden" id="cl-btn-close-all-inst" title="一键关闭全部浮动仪器窗口">${icon('x', 11)} 关仪器</button>
        <div class="hdr-divider"></div>
        <button class="inst-pill" data-open-tool="diag">${icon('alertTriangle', 12)} 诊断 <span class="diag-mini-badge hidden" id="cl-diag-count">0</span></button>
        <button class="inst-pill" data-open-tool="analysis">${icon('activity', 12)} 分析</button>
        <button class="inst-pill" data-open-tool="manual">${icon('fileText', 12)} 手册</button>
        <button class="inst-pill hidden" id="cl-pill-exam" data-open-tool="exam">${icon('clipboardCheck', 12)} 考卷</button>
        <button class="inst-pill" id="cl-btn-knowledge" title="36 种电子元件知识百科">${icon('bookOpen', 12)} 百科</button>
        <button class="inst-pill" id="cl-btn-profile" title="本地学习档案、成绩与错题本">${icon('barChart', 12)} 档案</button>
        <button class="inst-pill icon-pill active" id="cl-btn-sound" title="开关实验台音效">${icon('volume2', 12)}</button>
      </div>

      <!-- FLOATING WINDOW CONTENT TEMPLATES (Mounted dynamically into draggable InstrumentWindowManager) -->
      <div class="cl-floating-tool hidden" id="cl-floating-tool">
        <!-- 1. V3.2 Realistic Industrial Handheld DMM (Protective Holster + Backlit LCD + Rotary Selector Dial + 4 Shrouded Banana Jacks) -->
        <section class="tool-sheet" data-tool-sheet="dmm">
          <div class="dmm-realistic-face dmm-hw-holster">
            <div class="dmm-hw-brand-bar">
              <span class="dmm-hw-model">AL-87V TRUE RMS</span>
              <span class="dmm-hw-cat">CAT III 600V</span>
            </div>
            <div class="dmm-lcd">
              <div class="dmm-top-bar">
                <span id="cl-dmm-range-badge">AUTO RANGE</span>
                <span id="cl-dmm-fuse-badge">FUSE 500mA OK</span>
              </div>
              <div class="dmm-value" id="cl-dmm-readout">0.00 V</div>
              <div class="dmm-sub" id="cl-dmm-sub">挂载红 (+) / 黑 (-) 表笔实时测量</div>
            </div>
            <div class="dmm-func-strip">
              <span class="inst-beep hidden" id="cl-dmm-beep">导通 BEEP</span>
              <div style="display:flex;gap:4px;margin-left:auto">
                <button type="button" class="seg-btn active" id="cl-dmm-auto-range" title="切换自动 / 手动量程">自动量程</button>
                <select id="cl-dmm-man-range" class="hidden" style="font-family:var(--font-mono);font-size:11px;padding:2px 4px;border-radius:4px">
                  <option value="2">2 V / 2 kΩ</option>
                  <option value="20" selected>20 V / 20 kΩ</option>
                  <option value="200">200 V / 200 kΩ</option>
                </select>
              </div>
            </div>
            <div class="dmm-warn-strip hidden" id="cl-dmm-warn"></div>
            <button class="action-btn danger hidden" id="cl-dmm-reset-fuse" style="width:100%">${icon('wrench', 12)} 更换 500mA 内部陶瓷保险丝</button>
            <div class="dmm-rotary-deck" id="cl-dmm-rotary-mount"></div>
            <div class="mini-seg cl-full-seg dmm-mode-buttons" id="cl-dmm-modes">
              <button class="seg-btn active" data-dmm-mode="dcv">DC V</button>
              <button class="seg-btn" data-dmm-mode="acv">AC V</button>
              <button class="seg-btn" data-dmm-mode="dca">DC A</button>
              <button class="seg-btn" data-dmm-mode="ohm">Ω 电阻</button>
              <button class="seg-btn" data-dmm-mode="diode">▶| 管压</button>
              <button class="seg-btn" data-dmm-mode="continuity">通断</button>
            </div>
            <div class="dmm-jacks-row" id="cl-dmm-jacks" title="点击切换红表笔香蕉插孔（验证 10A/mA/VΩ 正确插孔）">
              <button type="button" class="dmm-jack jack-red" data-dmm-jack="10a"><span class="dmm-jack-hole"></span><span>10A MAX</span></button>
              <button type="button" class="dmm-jack jack-red" data-dmm-jack="ma"><span class="dmm-jack-hole"></span><span>mA (500)</span></button>
              <button type="button" class="dmm-jack jack-com active-jack" data-dmm-jack="com"><span class="dmm-jack-hole"></span><span>COM (−)</span></button>
              <button type="button" class="dmm-jack jack-red active-jack" data-dmm-jack="vohm"><span class="dmm-jack-hole"></span><span>V Ω ▶|</span></button>
            </div>
            <div class="inst-btn-row">
              <button class="action-btn probe-red" data-place-probe="dmmRed"><i class="jack-dot red"></i>红表笔</button>
              <button class="action-btn probe-blk" data-place-probe="dmmBlack"><i class="jack-dot blk"></i>黑表笔</button>
              <button class="action-btn" id="cl-dmm-gnd" title="黑表笔自动搭铁至 GND">搭铁</button>
              <button class="action-btn" id="cl-dmm-clear">清除</button>
            </div>
          </div>
        </section>

        <!-- 2. V3.2 Realistic Dual-Channel Bench DSO (Recessed TFT + Hardware Rotary Knob Bay + BNC Connector Strip + Compact Mode) -->
        <section class="tool-sheet" data-tool-sheet="scope">
          <div class="dso-chassis">
            <div class="dso-screen-col">
              <div class="dso-top-keys">
                <div class="dock-row">
                  <button class="seg-btn active" id="cl-scope-run">RUN</button>
                  <button class="seg-btn" id="cl-scope-snap" title="保存当前波形至历史">${icon('camera', 12)} 存历史</button>
                  <button class="seg-btn" id="cl-scope-cursor-btn" title="开启 T1/T2 与 V1/V2 游标">游标</button>
                  <button class="seg-btn active dso-ch1-btn" id="cl-scope-ch1-on" title="开关 CH1 通道显示">CH1</button>
                  <button class="seg-btn active dso-ch2-btn" id="cl-scope-ch2-on" title="开关 CH2 通道显示">CH2</button>
                </div>
                <div class="dock-row">
                  <button class="action-btn" id="cl-scope-clear">清屏</button>
                </div>
              </div>
              <div class="scope-bezel dso-crt-frame">
                <canvas id="cl-scope-canvas" width="368" height="186"></canvas>
              </div>
              <div class="scope-stats" id="cl-scope-stats">CH1: 未接入 · CH2: 未接入</div>
              <div class="scope-auto-grid" id="cl-scope-auto-grid"></div>
              <div class="scope-cursor-box hidden" id="cl-scope-cursor-box">
                <div class="scope-cur-readout" id="cl-scope-cur-readout">Δt = -- ms · 1/Δt = -- Hz · ΔV = -- V</div>
                <div class="scope-cur-sliders">
                  <label>T1<input type="range" id="cl-cur-t1" min="0.05" max="0.95" step="0.01" value="0.25" /></label>
                  <label>T2<input type="range" id="cl-cur-t2" min="0.05" max="0.95" step="0.01" value="0.65" /></label>
                  <label>V1<input type="range" id="cl-cur-v1" min="0.06" max="0.94" step="0.01" value="0.30" /></label>
                  <label>V2<input type="range" id="cl-cur-v2" min="0.06" max="0.94" step="0.01" value="0.70" /></label>
                </div>
              </div>
              <!-- Compact-Mode Selectors & Sliders (always 2-way synced with Hardware Knobs!) -->
              <div class="dso-compact-controls">
                <div class="inst-grid-3">
                  <label>时基
                    <select id="cl-scope-tb">
                      <option value="2">2 ms/div</option>
                      <option value="5">5 ms/div</option>
                      <option value="20">20 ms/div</option>
                      <option value="50">50 ms/div</option>
                      <option value="100" selected>100 ms/div</option>
                      <option value="200">200 ms/div</option>
                      <option value="500">500 ms/div</option>
                    </select>
                  </label>
                  <label>CH1 垂直档
                    <select id="cl-scope-v1">
                      <option value="0.1">0.1 V/div</option>
                      <option value="0.5">0.5 V/div</option>
                      <option value="1">1 V/div</option>
                      <option value="2">2 V/div</option>
                      <option value="5" selected>5 V/div</option>
                      <option value="10">10 V/div</option>
                    </select>
                  </label>
                  <label>CH2 垂直档
                    <select id="cl-scope-v2">
                      <option value="0.1">0.1 V/div</option>
                      <option value="0.5">0.5 V/div</option>
                      <option value="1">1 V/div</option>
                      <option value="2">2 V/div</option>
                      <option value="5" selected>5 V/div</option>
                      <option value="10">10 V/div</option>
                    </select>
                  </label>
                </div>
                <div class="inst-grid-3 scope-ch-knobs">
                  <label>CH1 垂移 <span id="cl-scope-o1-lbl">0.0</span>
                    <input type="range" id="cl-scope-o1" min="-3" max="3" step="0.2" value="0" />
                  </label>
                  <label>CH2 垂移 <span id="cl-scope-o2-lbl">0.0</span>
                    <input type="range" id="cl-scope-o2" min="-3" max="3" step="0.2" value="0" />
                  </label>
                  <label>水平位移 <span id="cl-scope-oh-lbl">0.0</span>
                    <input type="range" id="cl-scope-oh" min="-4" max="4" step="0.2" value="0" />
                  </label>
                </div>
                <div class="scope-trig-row">
                  <span class="trig-lbl">触发电平 <b id="cl-trig-lbl">0.5V</b></span>
                  <input type="range" id="cl-trig-lvl" min="-8" max="10" step="0.1" value="0.5" />
                </div>
              </div>
              <!-- Physical Recessed BNC Input Jacks Strip -->
              <div class="dso-bnc-strip">
                <button type="button" class="dso-bnc-jack ch1" data-place-probe="scopeCh1" title="点击将 CH1 黄色示波器探针接入电路节点">
                  <span class="bnc-ring"><i></i></span>
                  <span class="bnc-txt"><strong>CH1</strong><small>1MΩ 15pF</small></span>
                </button>
                <button type="button" class="dso-bnc-jack ch2" data-place-probe="scopeCh2" title="点击将 CH2 青色示波器探针接入电路节点">
                  <span class="bnc-ring"><i></i></span>
                  <span class="bnc-txt"><strong>CH2</strong><small>1MΩ 15pF</small></span>
                </button>
                <div class="dso-trig-keys">
                  <button class="seg-btn active" id="cl-trig-on" title="边沿触发锁定">触发ON</button>
                  <button class="seg-btn" id="cl-trig-src" title="切换触发源 CH1 / CH2">CH1</button>
                  <button class="seg-btn" id="cl-trig-slope" title="上升沿/下降沿">↑上升</button>
                </div>
              </div>
              <div class="scope-hist-bar hidden" id="cl-scope-hist"></div>
            </div>

            <!-- Right Hardware Rotary Knob Bay (Visible in Realistic Mode, collapsed cleanly in Compact Mode) -->
            <div class="dso-knob-bay">
              <div class="dso-zone">
                <div class="dso-zone-head">VERTICAL · 垂直</div>
                <div class="dso-knob-pair">
                  <div id="cl-dso-knob-v1"></div>
                  <div id="cl-dso-knob-o1"></div>
                </div>
                <div class="dso-knob-pair">
                  <div id="cl-dso-knob-v2"></div>
                  <div id="cl-dso-knob-o2"></div>
                </div>
              </div>
              <div class="dso-zone">
                <div class="dso-zone-head">HORIZONTAL · 水平</div>
                <div class="dso-knob-pair">
                  <div id="cl-dso-knob-tb"></div>
                  <div id="cl-dso-knob-oh"></div>
                </div>
              </div>
              <div class="dso-zone">
                <div class="dso-zone-head">TRIGGER · 触发</div>
                <div class="dso-knob-single">
                  <div id="cl-dso-knob-trig"></div>
                </div>
              </div>
            </div>
          </div>
        </section>

        <!-- 3. Adjustable DC PSU -->
        <section class="tool-sheet" data-tool-sheet="psu">
          <div style="display:flex;align-items:center;justify-content:space-between">
            <span class="psu-badge cv" id="cl-psu-mode">CV 恒压</span>
            <button class="play-btn active" id="cl-psu-power">输出 ON</button>
          </div>
          <div class="psu-readout" id="cl-psu-readout">12.00 V  ·  0.000 A  ·  0.00 W</div>
          <div class="inst-slider-row">
            <span>电压 <strong id="cl-psu-v-label">12.0 V</strong></span>
            <input type="range" id="cl-psu-v" min="0" max="24" step="0.2" value="12" />
          </div>
          <div class="inst-slider-row">
            <span>限流 <strong id="cl-psu-i-label">1.00 A</strong></span>
            <input type="range" id="cl-psu-i" min="0.05" max="5.0" step="0.05" value="1.0" />
          </div>
        </section>

        <!-- 4. Signal Generator -->
        <section class="tool-sheet" data-tool-sheet="gen">
          <div style="display:flex;justify-content:flex-end">
            <button class="play-btn active" id="cl-gen-power">输出 ON</button>
          </div>
          <div class="mini-seg cl-full-seg" id="cl-gen-waves">
            <button class="seg-btn active" data-wave="sine">正弦</button>
            <button class="seg-btn" data-wave="square">方波</button>
            <button class="seg-btn" data-wave="triangle">三角</button>
            <button class="seg-btn" data-wave="pwm">PWM</button>
          </div>
          <div class="inst-slider-row">
            <span>频率 <strong id="cl-gen-f-label">2.0 Hz</strong></span>
            <input type="range" id="cl-gen-f" min="0.5" max="50" step="0.5" value="2" />
          </div>
          <div class="inst-slider-row">
            <span>幅值 <strong id="cl-gen-a-label">5.0 V</strong></span>
            <input type="range" id="cl-gen-a" min="0.01" max="12" step="0.01" value="5" />
          </div>
          <div class="mini-seg cl-full-seg" id="cl-gen-amp-presets">
            <button class="seg-btn" data-gen-amp="0.02">20mV</button>
            <button class="seg-btn" data-gen-amp="0.08">80mV</button>
            <button class="seg-btn" data-gen-amp="1">1V</button>
            <button class="seg-btn" data-gen-amp="2">2V</button>
            <button class="seg-btn" data-gen-amp="5">5V</button>
          </div>
          <div class="inst-slider-row">
            <span>偏置 <strong id="cl-gen-o-label">0.0 V</strong></span>
            <input type="range" id="cl-gen-o" min="-5" max="10" step="0.5" value="0" />
          </div>
          <div class="inst-slider-row">
            <span>占空比 <strong id="cl-gen-d-label">50%</strong></span>
            <input type="range" id="cl-gen-d" min="5" max="95" step="5" value="50" />
          </div>
        </section>

        <!-- 5. Diagnostics -->
        <section class="tool-sheet" data-tool-sheet="diag">
          <div id="cl-diag-list"></div>
        </section>

        <!-- 6. Lab Manual + Theory + Measurement Log + CSV/PDF Export -->
        <section class="tool-sheet" data-tool-sheet="manual">
          <div id="cl-manual-body"></div>
        </section>

        <!-- 7. Visual Circuit Analysis -->
        <section class="tool-sheet" data-tool-sheet="analysis">
          <div id="cl-analysis-body"></div>
        </section>

        <!-- 8. Free Lab Sandbox -->
        <section class="tool-sheet" data-tool-sheet="free">
          <div id="cl-free-body"></div>
        </section>

        <!-- 9. Timed Randomized Exam -->
        <section class="tool-sheet" data-tool-sheet="exam">
          <div id="cl-exam-body"></div>
        </section>
      </div>

      <!-- ACTIVE WIRE MODE / DRAWING BANNER -->
      <div class="cl-wire-banner hidden" id="cl-wire-banner"></div>

      <!-- CONTEXTUAL QUICK-PLAY BAR -->
      <div class="cl-quick-bar hidden" id="cl-quick-bar"></div>

      <!-- BOTTOM INDUSTRIAL STATUS & PLAYBACK BAR -->
      <section class="control-dock cl-dock">
        <div class="dock-row">
          <button class="play-btn active" id="cl-btn-run" title="运行 / 暂停仿真">${icon('pause', 11)} 运行</button>
          <button class="seg-btn" id="cl-btn-stop" title="停止并归零时间轴">${icon('stop', 11)}</button>
          <button class="seg-btn" id="cl-btn-reset-sim" title="重置瞬态状态">${icon('reset', 11)}</button>
          <select id="cl-sim-speed" title="仿真倍速 / 慢动作" style="height:24px;padding:0 4px;border-radius:4px;font-family:var(--font-mono);font-size:10.5px;border:1px solid var(--ind-border);background:var(--ind-bg-2);color:var(--ind-text-1)">
            <option value="0.25">0.25×</option>
            <option value="0.5">0.5×</option>
            <option value="1" selected>1.0×</option>
            <option value="2">2.0×</option>
          </select>
          <span id="cl-sim-time" style="font-family:var(--font-mono);font-variant-numeric:tabular-nums;font-size:10.5px;color:var(--ind-text-2);min-width:48px">t=0.00s</span>
          <button class="seg-btn" id="cl-btn-undo" disabled title="撤销 (Ctrl+Z)">${icon('undo', 11)}</button>
          <button class="seg-btn" id="cl-btn-redo" disabled title="重做 (Ctrl+Y)">${icon('redo', 11)}</button>
        </div>

        <div class="dock-divider"></div>

        <div class="dock-row">
          <button class="seg-btn wire-mode-btn" id="cl-btn-wire-mode" title="连线模式 (W)">${icon('wire', 11)} 连线</button>
          <select id="cl-wire-style" title="3D 导线显示模式（柔性 / 规整 / 半透 / 仅选中回路）" style="height:26px;padding:0 6px;border-radius:4px;font-size:12px;border:1px solid var(--ind-border);background:var(--ind-bg-2);color:var(--ind-text-1)">
            <option value="flexible" selected>柔性线</option>
            <option value="orthogonal">规整线</option>
            <option value="translucent">半透明</option>
            <option value="selected_net">选中回路</option>
          </select>
          <div class="wire-swatch-row" id="cl-wire-colors">${wireSwatches}</div>
        </div>

        <div class="dock-divider"></div>

        <div class="dock-row">
          <div class="mini-seg" id="cl-flow-mode" title="切换约定电流与物理电子漂移方向">
            <button class="seg-btn active" data-flow="conventional">约定I</button>
            <button class="seg-btn" data-flow="electron">电子e⁻</button>
            <button class="seg-btn" data-flow="both">双流</button>
          </div>
          <button class="seg-btn" id="cl-btn-heatmap" title="节点电压色阶">电压色</button>
          <button class="seg-btn" id="cl-btn-breadboard" title="切换 830 孔 3D 面包板">${icon('breadboard', 11)} 面包板</button>
          <button class="seg-btn" id="cl-btn-bb-xray" disabled title="透视内部铜条">铜条</button>
          <button class="seg-btn active" id="cl-btn-tags" title="显示/隐藏 3D 标注">标签</button>
          <button class="seg-btn" id="cl-btn-viewmode" title="俯视搭线 (V)">俯视</button>
          <button class="seg-btn" id="cl-btn-cam-reset" title="视角复位">居中</button>
        </div>

        <div class="dock-divider"></div>

        <div class="dock-row">
          <button class="seg-btn" id="cl-btn-rotate" title="旋转 90° (R)">${icon('rotateCw', 11)}</button>
          <button class="seg-btn" id="cl-btn-dup" title="复制 (Ctrl+D)">${icon('copy', 11)}</button>
          <button class="seg-btn" id="cl-btn-del" title="删除 (Del)">${icon('trash', 11)}</button>
          <button class="seg-btn" id="cl-btn-save" title="保存 JSON">${icon('save', 11)}</button>
          <button class="seg-btn" id="cl-btn-load" title="导入 JSON">${icon('upload', 11)}</button>
          <button class="seg-btn danger" id="cl-btn-clear" title="清空工作台">清空</button>
          <span id="cl-footer-power" style="font-family:var(--font-mono);font-variant-numeric:tabular-nums;font-size:10.5px;color:var(--ind-text-2);padding-left:4px">0.0mW</span>
          <input type="file" id="cl-file-input" accept=".json" class="hidden" />
        </div>
      </section>
    `;
  }

  private mountFloatingToolWindows(): void {
    const specs: { id: FloatingToolId; title: string; sub?: string; x: number; y: number; w: number; align?: 'left' | 'right'; compact?: boolean }[] = [
      { id: 'dmm', title: '数字万用表', sub: 'AL-87V DMM', x: 266, y: 48, w: 304, align: 'left', compact: true },
      { id: 'scope', title: '双通道数字示波器', sub: 'DSO-2100', x: 740, y: 48, w: 544, align: 'right', compact: true },
      { id: 'psu', title: '直流稳压电源', sub: 'DC PSU', x: 266, y: 392, w: 296, align: 'left', compact: true },
      { id: 'gen', title: '函数信号发生器', sub: 'FUNC GEN', x: 740, y: 392, w: 312, align: 'right', compact: true },
      { id: 'diag', title: '实时电路诊断', x: 266, y: 48, w: 356, align: 'left' },
      { id: 'manual', title: '实验指导手册与误差对照', x: 266, y: 48, w: 436, align: 'left' },
      { id: 'analysis', title: '可视化电路分析与节点 KCL', x: 266, y: 48, w: 396, align: 'left' },
      { id: 'free', title: '自由实验工作台方案库', x: 266, y: 48, w: 356, align: 'left' },
      { id: 'exam', title: '随机实训考核试卷', x: 266, y: 48, w: 408, align: 'left' },
    ];
    for (const sp of specs) {
      const sheet = this.rootEl.querySelector<HTMLElement>(`[data-tool-sheet="${sp.id}"]`);
      if (!sheet) continue;
      sheet.classList.add('active');
      this.winMgr.register(
        {
          id: sp.id,
          title: sp.title,
          subtitle: sp.sub,
          defaultLeft: sp.x,
          defaultTop: sp.y,
          defaultWidth: sp.w,
          align: sp.align,
          supportsCompact: sp.compact,
          onResize: sp.id === 'scope' ? () => this.scope.render(this.scopeCfg, this.scopeTrigger, this.scopeCursor) : undefined,
          onClose: () => this.syncLauncherActiveStates(),
        },
        sheet
      );
    }
  }

  private mountHardwareKnobs(): void {
    const detent = () => this.audio.playSwitchClick(true);

    // 1. DMM 6-Position Mechanical Rotary Selector Dial
    const dmmMount = this.rootEl.querySelector<HTMLElement>('#cl-dmm-rotary-mount');
    if (dmmMount) {
      this.dmmModeKnob = new RotaryKnob<MultimeterMode>({
        label: '量程功能旋钮',
        accent: '#E5A54B',
        size: 62,
        steps: [
          { value: 'dcv', label: 'DC V 直流电压' },
          { value: 'acv', label: 'AC V 交流电压' },
          { value: 'dca', label: 'DC mA 电流' },
          { value: 'ohm', label: 'Ω 电阻' },
          { value: 'diode', label: '▶| 二极管' },
          { value: 'continuity', label: '🔊 蜂鸣通断' },
        ],
        initialValue: this.dmm.mode,
        onChange: (mode) => this.setDmmMode(mode),
        onDetentClick: detent,
      });
      dmmMount.appendChild(this.dmmModeKnob.el);
    }

    // 2. DSO Hardware Rotary Knobs (Vertical CH1/CH2, Horizontal Timebase/Pos, Trigger Level)
    const vSteps = [
      { value: 0.1, label: '0.1V' },
      { value: 0.5, label: '0.5V' },
      { value: 1, label: '1V' },
      { value: 2, label: '2V' },
      { value: 5, label: '5V' },
      { value: 10, label: '10V' },
    ];
    const tbSteps = [
      { value: 2, label: '2ms' },
      { value: 5, label: '5ms' },
      { value: 20, label: '20ms' },
      { value: 50, label: '50ms' },
      { value: 100, label: '100ms' },
      { value: 200, label: '200ms' },
      { value: 500, label: '500ms' },
    ];

    const mount = (id: string, el: HTMLElement) => {
      const host = this.rootEl.querySelector<HTMLElement>(id);
      if (host) host.appendChild(el);
    };

    this.scopeV1Knob = new RotaryKnob<number>({
      label: 'CH1 V/div',
      accent: '#facc15',
      size: 40,
      steps: vSteps,
      initialValue: this.scopeCfg.ch1VPerDiv,
      onChange: (v) => {
        this.scopeCfg.ch1VPerDiv = v;
        const sel = this.rootEl.querySelector<HTMLSelectElement>('#cl-scope-v1');
        if (sel) sel.value = String(v);
        this.scope.render(this.scopeCfg, this.scopeTrigger, this.scopeCursor);
      },
      onDetentClick: detent,
    });
    mount('#cl-dso-knob-v1', this.scopeV1Knob.el);

    this.scopeO1Knob = new RotaryKnob<number>({
      label: 'CH1 POS',
      accent: '#facc15',
      size: 36,
      min: -3,
      max: 3,
      step: 0.2,
      initialValue: this.scopeCfg.ch1OffsetDiv ?? 0,
      formatValue: (v) => `${v >= 0 ? '+' : ''}${v.toFixed(1)}d`,
      onChange: (v) => {
        this.scopeCfg.ch1OffsetDiv = v;
        const inp = this.rootEl.querySelector<HTMLInputElement>('#cl-scope-o1');
        const lbl = this.rootEl.querySelector('#cl-scope-o1-lbl');
        if (inp) inp.value = String(v);
        if (lbl) lbl.textContent = v.toFixed(1);
        this.scope.render(this.scopeCfg, this.scopeTrigger, this.scopeCursor);
      },
    });
    mount('#cl-dso-knob-o1', this.scopeO1Knob.el);

    this.scopeV2Knob = new RotaryKnob<number>({
      label: 'CH2 V/div',
      accent: '#22d3ee',
      size: 40,
      steps: vSteps,
      initialValue: this.scopeCfg.ch2VPerDiv,
      onChange: (v) => {
        this.scopeCfg.ch2VPerDiv = v;
        const sel = this.rootEl.querySelector<HTMLSelectElement>('#cl-scope-v2');
        if (sel) sel.value = String(v);
        this.scope.render(this.scopeCfg, this.scopeTrigger, this.scopeCursor);
      },
      onDetentClick: detent,
    });
    mount('#cl-dso-knob-v2', this.scopeV2Knob.el);

    this.scopeO2Knob = new RotaryKnob<number>({
      label: 'CH2 POS',
      accent: '#22d3ee',
      size: 36,
      min: -3,
      max: 3,
      step: 0.2,
      initialValue: this.scopeCfg.ch2OffsetDiv ?? 0,
      formatValue: (v) => `${v >= 0 ? '+' : ''}${v.toFixed(1)}d`,
      onChange: (v) => {
        this.scopeCfg.ch2OffsetDiv = v;
        const inp = this.rootEl.querySelector<HTMLInputElement>('#cl-scope-o2');
        const lbl = this.rootEl.querySelector('#cl-scope-o2-lbl');
        if (inp) inp.value = String(v);
        if (lbl) lbl.textContent = v.toFixed(1);
        this.scope.render(this.scopeCfg, this.scopeTrigger, this.scopeCursor);
      },
    });
    mount('#cl-dso-knob-o2', this.scopeO2Knob.el);

    this.scopeTbKnob = new RotaryKnob<number>({
      label: 'TIME/DIV',
      accent: '#56A8F5',
      size: 42,
      steps: tbSteps,
      initialValue: this.scopeCfg.timebaseMsPerDiv,
      onChange: (v) => {
        this.scopeCfg.timebaseMsPerDiv = v;
        const sel = this.rootEl.querySelector<HTMLSelectElement>('#cl-scope-tb');
        if (sel) sel.value = String(v);
        this.scope.render(this.scopeCfg, this.scopeTrigger, this.scopeCursor);
      },
      onDetentClick: detent,
    });
    mount('#cl-dso-knob-tb', this.scopeTbKnob.el);

    this.scopeOhKnob = new RotaryKnob<number>({
      label: 'H-POS',
      accent: '#56A8F5',
      size: 36,
      min: -4,
      max: 4,
      step: 0.2,
      initialValue: this.scopeCfg.hOffsetDiv ?? 0,
      formatValue: (v) => `${v >= 0 ? '+' : ''}${v.toFixed(1)}d`,
      onChange: (v) => {
        this.scopeCfg.hOffsetDiv = v;
        const inp = this.rootEl.querySelector<HTMLInputElement>('#cl-scope-oh');
        const lbl = this.rootEl.querySelector('#cl-scope-oh-lbl');
        if (inp) inp.value = String(v);
        if (lbl) lbl.textContent = v.toFixed(1);
        this.scope.render(this.scopeCfg, this.scopeTrigger, this.scopeCursor);
      },
    });
    mount('#cl-dso-knob-oh', this.scopeOhKnob.el);

    this.scopeTrigKnob = new RotaryKnob<number>({
      label: 'TRIG LVL',
      accent: '#fb923c',
      size: 40,
      min: -8,
      max: 10,
      step: 0.1,
      initialValue: this.scopeTrigger.levelV,
      formatValue: (v) => `${v.toFixed(1)}V`,
      onChange: (v) => {
        this.scopeTrigger.levelV = v;
        const inp = this.rootEl.querySelector<HTMLInputElement>('#cl-trig-lvl');
        const lbl = this.rootEl.querySelector('#cl-trig-lbl');
        if (inp) inp.value = String(v);
        if (lbl) lbl.textContent = `${v.toFixed(1)}V`;
        this.scope.render(this.scopeCfg, this.scopeTrigger, this.scopeCursor);
      },
    });
    mount('#cl-dso-knob-trig', this.scopeTrigKnob.el);
  }

  private syncLauncherActiveStates(): void {
    this.rootEl.querySelectorAll<HTMLButtonElement>('[data-open-tool]').forEach((b) => {
      const id = b.dataset.openTool!;
      b.classList.toggle('active', this.winMgr.isOpen(id));
    });
    const closeAllBtn = this.rootEl.querySelector<HTMLButtonElement>('#cl-btn-close-all-inst');
    if (closeAllBtn) {
      closeAllBtn.classList.toggle('hidden', this.winMgr.getOpenCount() === 0);
    }
  }

  private setOpenTool(tool: FloatingToolId | null): void {
    if (tool === null) {
      this.winMgr.closeAll();
    } else {
      this.winMgr.open(tool);
    }
    this.syncLauncherActiveStates();
    if (this.viewMode === '2d') this.schematic2d.scheduleFitToContent();
  }

  private setViewMode(mode: '3d' | '2d'): void {
    this.viewMode = mode;
    this.rootEl.classList.toggle('view-2d-active', mode === '2d');
    this.schematic2d.setActive(mode === '2d');
    this.rootEl.querySelector('#cl-btn-view-3d')?.classList.toggle('active', mode === '3d');
    this.rootEl.querySelector('#cl-btn-view-2d')?.classList.toggle('active', mode === '2d');
  }

  private refreshRightInspector(): void {
    if (!this.rightInspTitleEl || !this.rightInspBodyEl) return;
    const doc = this.engine.getDocument();
    const selId = this.engine.getSelectedCompId();
    const selWireId = this.engine.getSelectedWireId();
    const rightEl = this.rootEl.querySelector<HTMLElement>('#cl-inspector-right');
    if (rightEl && !window.matchMedia('(max-width: 1080px)').matches) {
      if (selId || selWireId) {
        rightEl.classList.remove('collapsed');
      } else if (workspaceSettings.get().workspaceLayout !== 'teaching') {
        rightEl.classList.add('collapsed');
      }
    }
    const comp = selId ? doc.components.find((c) => c.id === selId) ?? null : null;
    const selWire = !comp && selWireId ? doc.wires.find((w) => w.id === selWireId) ?? null : null;
    const rt = comp ? this.lastSnap?.components.get(comp.id) : undefined;

    // Sync selected_net highlight filter in 3D WireVisualManager
    if (this.lastSnap) {
      let activeNet: number | null = null;
      if (selWire) {
        const k = selWire.from.kind === 'hole' ? `hole:${selWire.from.holeId}` : `pin:${selWire.from.componentId}:${selWire.from.pinId}`;
        activeNet = this.lastSnap.endpointToNode.get(k) ?? null;
      } else if (comp) {
        const firstPin = COMPONENT_CATALOG[comp.type]?.pins[0];
        if (firstPin) activeNet = this.lastSnap.endpointToNode.get(`pin:${comp.id}:${firstPin.id}`) ?? null;
      }
      this.engine.setSelectedNetHighlight(activeNet, this.lastSnap);
    }

    if (selWire) {
      renderWireInspector(this.rightInspTitleEl, this.rightInspBodyEl, selWire, doc, this.lastSnap, {
        onParamChange: () => {},
        onOpenKnowledge: (t) => this.knowledgeModal.open(t),
        onInspectNode: () => {},
        onRotate: () => {},
        onDuplicate: () => {},
        onDelete: () => {},
        onReplace: () => {},
        onOpenManual: () => this.winMgr.open('manual'),
        onSwitchView2D: () => this.setViewMode(this.viewMode === '2d' ? '3d' : '2d'),
        onRecolorWire: (wid, col) => {
          this.engine.recolorWireExternal(wid, col);
          this.refreshRightInspector();
        },
        onDeleteWire: (wid) => {
          this.engine.deleteItemsExternal([], [wid]);
          this.refreshRightInspector();
        },
      });
      return;
    }

    renderCircuitRightInspector(
      this.rightInspTitleEl,
      this.rightInspBodyEl,
      comp,
      rt,
      doc,
      this.lastSnap,
      this.activeExperiment,
      Boolean(comp && REPLACEABLE_TYPES.has(comp.type)),
      {
        onParamChange: (c, key, val) => {
          this.engine.recordUndoSnapshot();
          c.params[key] = val;
          this.recordRepairAction('edit_param');
          this.onDocumentChanged();
          this.renderQuickBar();
          this.refreshRightInspector();
        },
        onOpenKnowledge: (t) => this.knowledgeModal.open(t),
        onInspectNode: (c) => {
          this.inspectedNodeId = findComponentPrimaryNode(c, this.engine.getDocument());
          this.setOpenTool('analysis');
          this.refreshAnalysisPanel();
        },
        onRotate: () => this.engine.rotateSelected(),
        onDuplicate: () => this.engine.duplicateSelected(),
        onDelete: () => this.engine.deleteSelected(),
        onReplace: (cid) => {
          this.engine.replaceComponentWithNew(cid);
          this.solver.reset();
          this.audio.playSwitchClick(true);
          this.refreshRightInspector();
        },
        onOpenManual: () => this.setOpenTool('manual'),
        onSwitchView2D: () => this.setViewMode(this.viewMode === '2d' ? '3d' : '2d'),
      }
    );
  }

  private renderLibrary(): void {
    const q = this.searchQuery.trim().toLowerCase();
    const prefs = workspaceSettings.get();
    const favSet = new Set(prefs.favorites);
    const recSet = new Set(prefs.recent);
    const filtered = COMPONENT_LIST.filter((def) => {
      if (this.activeCategoryFilter === 'favorites' && !favSet.has(def.type)) return false;
      if (this.activeCategoryFilter === 'recent' && !recSet.has(def.type)) return false;
      if (
        this.activeCategoryFilter !== 'all' &&
        this.activeCategoryFilter !== 'favorites' &&
        this.activeCategoryFilter !== 'recent' &&
        def.category !== this.activeCategoryFilter
      ) {
        return false;
      }
      if (!q) return true;
      return (
        def.name.toLowerCase().includes(q) ||
        def.enName.toLowerCase().includes(q) ||
        def.shortCode.toLowerCase().includes(q) ||
        def.type.toLowerCase().includes(q)
      );
    });

    this.libListEl.innerHTML = '';
    for (const def of filtered) {
      const isFav = favSet.has(def.type);
      const tile = document.createElement('div');
      tile.className = `lib-tile cat-${def.category}`;
      tile.draggable = true;
      tile.title = `${def.name} (${def.enName}) — 拖动到工作台或点击放置`;
      tile.innerHTML = `
        <button class="tile-fav-btn ${isFav ? 'active' : ''}" type="button" title="${isFav ? '取消收藏' : '收藏常用元件'}" style="position:absolute;top:3px;left:3px;width:18px;height:18px;border:none;background:transparent;color:${isFav ? 'var(--ind-warn)' : 'var(--ind-text-3)'};cursor:pointer;display:grid;place-items:center">${icon('star', 11)}</button>
        <button class="tile-kn-btn" type="button" title="查看 ${def.name} 交互知识卡片">${icon('info', 11)}</button>
        <div class="tile-svg">${getComponentSvgIcon(def.type)}</div>
        <div class="tile-name">${def.name}</div>
      `;

      tile.querySelector('.tile-fav-btn')!.addEventListener('click', (e) => {
        e.stopPropagation();
        workspaceSettings.toggleFavorite(def.type);
      });
      tile.querySelector('.tile-kn-btn')!.addEventListener('click', (e) => {
        e.stopPropagation();
        this.knowledgeModal.open(def.type as ComponentType);
      });

      tile.addEventListener('dragstart', (e) => {
        e.dataTransfer?.setData('text/circuit-component', def.type);
        if (e.dataTransfer) e.dataTransfer.effectAllowed = 'copy';
      });
      tile.addEventListener('click', () => {
        this.engine.addComponent(def.type as ComponentType);
        workspaceSettings.pushRecent(def.type);
        this.audio.playWireSnap();
      });
      this.libListEl.appendChild(tile);
    }
  }

  private renderExperimentList(): void {
    this.expListEl.innerHTML = '';
    const f = this.activeExpCategoryFilter;
    const list = ALL_EXPERIMENTS.filter((exp) => {
      if (f === 'all') return true;
      if (f === '基础') return exp.index <= 10;
      if (f === '模拟电子技术') return exp.category === '模拟电子技术';
      if (f === '整流') return exp.category === '电源与整流滤波' || exp.category === '数字电子技术';
      return exp.category === f;
    });
    const profData = learningProfile.getData();
    for (const exp of list) {
      const item = document.createElement('div');
      const rec = profData.completedExperiments[exp.id];
      const scoreBadge = rec ? `<span class="exp-done-pill ${rec.passed ? 'ok' : 'low'}">${rec.bestScore}分</span>` : '';
      item.className = `exp-card ${!this.activeChallenge && exp.id === this.activeExperiment.id ? 'active' : ''}`;
      item.innerHTML = `
        <div class="exp-top">
          <span class="exp-num">${String(exp.index).padStart(2, '0')}</span>
          <span class="exp-title">${exp.title}</span>
          ${scoreBadge}
          <span class="exp-diff diff-${exp.difficulty}">${exp.difficulty}</span>
        </div>
        <div class="exp-btns">
          <button class="seg-btn active" data-load-exp="${exp.id}">完整演示</button>
          <button class="seg-btn" data-practice-exp="${exp.id}" title="保留全部器件但拆空导线，自己动手练习接线">去线接线</button>
          <button class="seg-btn" data-blank-exp="${exp.id}" title="清空工作台，对照步骤从零搭建电路">空白搭建</button>
        </div>
      `;
      item.querySelector(`[data-load-exp="${exp.id}"]`)!.addEventListener('click', () => {
        this.loadExperiment(exp, true);
      });
      item.querySelector(`[data-practice-exp="${exp.id}"]`)!.addEventListener('click', () => {
        this.loadExperimentPractice(exp);
      });
      item.querySelector(`[data-blank-exp="${exp.id}"]`)!.addEventListener('click', () => {
        this.loadExperiment(exp, false);
      });
      this.expListEl.appendChild(item);
    }
  }

  private loadExperimentPractice(exp: ExperimentSpec): void {
    this.loadExperiment(exp, true);
    const doc = JSON.parse(JSON.stringify(exp.circuit)) as CircuitDocument;
    doc.name = `${exp.title}（去线实操）`;
    doc.wires = [];
    this.solver.reset();
    this.engine.loadDocument(doc);
    this.setOpenTool('manual');
  }

  private loadSavedStars(): Record<string, number> {
    try {
      const raw = localStorage.getItem(CHALLENGE_STARS_KEY);
      if (raw) return JSON.parse(raw) as Record<string, number>;
    } catch { /* ignore */ }
    return {};
  }

  private saveChallengeStars(id: string, stars: number): void {
    const prev = this.challengeStars[id] ?? 0;
    if (stars > prev) {
      this.challengeStars[id] = stars;
      try {
        localStorage.setItem(CHALLENGE_STARS_KEY, JSON.stringify(this.challengeStars));
      } catch { /* ignore */ }
    }
  }

  private computeStars(ch: LabChallenge): { stars: number; rank: string } {
    if (this.challengeHintsRevealed >= 3) return { stars: 1, rank: '合格技师' };
    if (this.challengeHintsRevealed >= 1 || this.challengeRepairCount > ch.parRepairs + 2) {
      return { stars: 2, rank: '熟练技师' };
    }
    return { stars: 3, rank: '金牌技师' };
  }

  private formatElapsed(sec: number): string {
    const s = Math.max(0, Math.floor(sec));
    const m = Math.floor(s / 60);
    const r = s % 60;
    return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
  }

  private recordRepairAction(_kind: RepairActionKind): void {
    if (!this.activeChallenge || this.challengeSolved) return;
    this.challengeRepairCount++;
    const metaEl = this.challengeHudEl.querySelector('#cl-ch-meta');
    if (metaEl) {
      metaEl.textContent = `⏱ ${this.formatElapsed(this.challengeElapsedSec)} · 操作 ${this.challengeRepairCount}/${this.activeChallenge.parRepairs}`;
    }
  }

  private syncUndoButtons(canUndo: boolean, canRedo: boolean): void {
    const u = this.rootEl.querySelector<HTMLButtonElement>('#cl-btn-undo');
    const r = this.rootEl.querySelector<HTMLButtonElement>('#cl-btn-redo');
    if (u) u.disabled = !canUndo;
    if (r) r.disabled = !canRedo;
  }

  private syncViewModeButton(isTopDown: boolean): void {
    const b = this.rootEl.querySelector<HTMLButtonElement>('#cl-btn-viewmode');
    if (!b) return;
    b.classList.toggle('active', isTopDown);
    b.textContent = isTopDown ? '3D' : '2D';
  }

  private syncWireModeUi(wireMode: boolean): void {
    const b = this.rootEl.querySelector<HTMLButtonElement>('#cl-btn-wire-mode');
    if (b) {
      b.classList.toggle('active', wireMode);
      b.textContent = wireMode ? '⚡ 连线中' : '⚡ 连线';
    }
    this.updateWiringBanner(false);
  }

  private updateWiringBanner(isDrawing: boolean, startLabel?: string): void {
    const wireMode = this.engine.isWireMode();
    const hintPill = this.rootEl.querySelector<HTMLElement>('.cl-controls-hint');
    if (!isDrawing && !wireMode) {
      this.wireBannerEl.classList.add('hidden');
      hintPill?.classList.remove('hidden');
      return;
    }
    this.wireBannerEl.classList.remove('hidden');
    hintPill?.classList.add('hidden');
    if (isDrawing) {
      this.wireBannerEl.innerHTML = `
        <span class="wb-dot drawing"></span>
        <span>正在连线：<b>${startLabel ?? '起点'}</b> → 移近目标引脚自动绿环磁吸，点击或松手即接通</span>
        <button class="seg-btn" id="cl-wb-cancel">取消线 (Esc)</button>
      `;
      this.wireBannerEl.querySelector('#cl-wb-cancel')?.addEventListener('click', () => {
        this.engine.cancelWiring();
      });
    } else {
      this.wireBannerEl.innerHTML = `
        <span class="wb-dot"></span>
        <span><b>连线模式 (W)</b>：所有引脚已高亮+强磁吸、元件已锁防误拖 · 点/拖两引脚连线</span>
        <button class="seg-btn" id="cl-wb-exit">退出连线 (Esc)</button>
      `;
      this.wireBannerEl.querySelector('#cl-wb-exit')?.addEventListener('click', () => {
        this.engine.setWireMode(false);
      });
    }
  }

  private renderChallengeList(): void {
    const totalStars = Object.values(this.challengeStars).reduce((a, b) => a + b, 0);
    const maxStars = CHALLENGES_CATALOG.length * 3;
    const summaryEl = this.rootEl.querySelector('#cl-ch-summary-strip');
    if (summaryEl) {
      summaryEl.textContent = `12道汽修排故与搭线工单 · 总星级 ★ ${totalStars}/${maxStars} · 提示默认隐藏`;
    }

    this.challengeListEl.innerHTML = '';
    const list = CHALLENGES_CATALOG.filter(
      (c) => this.challengeFilter === 'all' || c.category === this.challengeFilter
    );
    for (const ch of list) {
      const earned = this.challengeStars[ch.id] ?? 0;
      const starStr = earned > 0 ? '★'.repeat(earned) + '☆'.repeat(3 - earned) : '';
      const card = document.createElement('div');
      card.className = `exp-card ${this.activeChallenge?.id === ch.id ? 'active' : ''}`;
      card.innerHTML = `
        <div class="exp-top">
          <span class="exp-num">${ch.workOrderNo}</span>
          <span class="exp-title">${ch.title}</span>
          <span class="exp-diff diff-ch-${ch.difficulty}">${ch.difficulty}</span>
        </div>
        <div class="exp-cat" style="line-height:1.45">${ch.symptom}</div>
        <div class="exp-btns">
          <button class="seg-btn active" data-start-ch="${ch.id}">${earned > 0 ? '再次挑战' : '接单排故'}</button>
          <span class="ch-card-cat">${ch.category}${ch.requiresVerifyClick ? ' · 多工况' : ''}</span>
          ${starStr ? `<span class="ch-card-stars">${starStr}</span>` : ''}
        </div>
      `;
      card.querySelector(`[data-start-ch="${ch.id}"]`)!.addEventListener('click', () => {
        this.startChallenge(ch);
      });
      this.challengeListEl.appendChild(card);
    }
  }

  private startChallenge(ch: LabChallenge): void {
    this.activeChallenge = ch;
    this.challengeSolved = false;
    this.challengeAlreadyCelebrated = false;
    this.challengeHintsRevealed = 0; // ALWAYS hidden by default!
    this.challengeHintsOpen = false;
    this.challengeHudCollapsed = false;
    this.challengeStartMs = performance.now();
    this.challengeElapsedSec = 0;
    this.challengeRepairCount = 0;
    this.challengeVerifyResult = null;
    this.solver.reset();
    this.scope.clear();
    this.dmmHistory.length = 0;
    this.engine.loadDocument(ch.circuit, true);
    this.syncBreadboardButtons(ch.circuit.breadboardEnabled);
    this.dmm.redProbe = null;
    this.dmm.blackProbe = null;
    this.scopeCfg.ch1Probe = null;
    this.scopeCfg.ch2Probe = null;
    this.syncProbesTo3D();
    this.setOpenTool(null);
    this.renderChallengeList();
    this.renderExperimentList();
    this.renderChallengeHudShell('等待检测与修复...');
  }

  private runActiveChallengeVerification(): void {
    const ch = this.activeChallenge;
    if (!ch || !ch.runVerification) return;
    const res = ch.runVerification(this.engine.getDocument(), this.psu, this.sigGen);
    this.challengeVerifyResult = res;
    if (res.passed) {
      this.markChallengeSolved(res.summary);
    } else {
      this.audio.playSparkPop();
      this.renderChallengeHudShell(res.summary);
    }
  }

  private markChallengeSolved(summaryText: string): void {
    const ch = this.activeChallenge;
    if (!ch) return;
    this.challengeSolved = true;
    this.challengeElapsedSec = (performance.now() - this.challengeStartMs) / 1000;
    const { stars } = this.computeStars(ch);
    this.saveChallengeStars(ch.id, stars);
    if (!this.challengeAlreadyCelebrated) {
      this.challengeAlreadyCelebrated = true;
      this.audio.playSuccessChime();
      garageCareer.recordWorkOrderWin({
        id: ch.id,
        bay: 'circuits',
        stars,
        hintsUsed: this.challengeHintsRevealed,
      });
      learningProfile.recordChallengeClear(ch.id, ch.title, stars, summaryText);
    }
    this.renderChallengeList();
    this.renderChallengeHudShell(summaryText);
  }

  /** Renders static interactive shell of Challenge HUD (never wiped on 10Hz telemetry ticks!) */
  private renderChallengeHudShell(progressText: string): void {
    const ch = this.activeChallenge;
    if (!ch) {
      this.challengeHudEl.classList.add('hidden');
      return;
    }
    this.challengeHudEl.classList.remove('hidden');
    this.challengeHudEl.classList.toggle('solved', this.challengeSolved);

    const hintBtnLabel = this.challengeHintsOpen
      ? `隐藏提示 (${this.challengeHintsRevealed}/3)`
      : this.challengeHintsRevealed === 0
        ? '💡 提示 (0/3)'
        : `💡 显示提示 (${this.challengeHintsRevealed}/3)`;

    const tierNames = ['1级 · 排查思路', '2级 · 测点/公式', '3级 · 精确解法'];
    const hintsHtml =
      this.challengeHintsOpen && this.challengeHintsRevealed > 0
        ? `
          <div class="ch-hint-drawer">
            ${ch.hints
              .slice(0, this.challengeHintsRevealed)
              .map(
                (h, i) =>
                  `<div class="ch-hint-item"><span class="ch-hint-lvl">${tierNames[i]}</span><span>${h}</span></div>`
              )
              .join('')}
            ${
              this.challengeHintsRevealed < 3 && !this.challengeSolved
                ? `<button class="ch-next-hint-btn" id="cl-ch-unlock-hint">解锁 ${tierNames[this.challengeHintsRevealed]}</button>`
                : ''
            }
          </div>
        `
        : '';

    const verifyCasesHtml =
      this.challengeVerifyResult
        ? `
          <div class="ch-verify-list">
            ${this.challengeVerifyResult.cases
              .map(
                (c) =>
                  `<div class="ch-verify-row ${c.ok ? 'ok' : 'fail'}"><span>${c.ok ? '✓' : '✗'} ${c.label}</span><small>${c.detail}</small></div>`
              )
              .join('')}
          </div>
        `
        : '';

    const nextIdx = CHALLENGES_CATALOG.findIndex((x) => x.id === ch.id) + 1;
    const nextCh = nextIdx < CHALLENGES_CATALOG.length ? CHALLENGES_CATALOG[nextIdx] : null;
    const rating = this.computeStars(ch);
    const scorecardHtml = this.challengeSolved
      ? `
        <div class="ch-scorecard">
          <div class="ch-stars-row">
            <span class="ch-stars">${'★'.repeat(rating.stars)}${'☆'.repeat(3 - rating.stars)}</span>
            <span class="ch-rank">${rating.rank}</span>
            <span class="ch-score-meta">耗时 ${this.formatElapsed(this.challengeElapsedSec)} · 操作 ${this.challengeRepairCount}/${ch.parRepairs} · 提示 ${this.challengeHintsRevealed}/3</span>
          </div>
          <div class="ch-score-actions">
            ${nextCh ? `<button class="play-btn active" id="cl-ch-next">下一关 (${nextCh.workOrderNo}) →</button>` : ''}
            <button class="seg-btn" id="cl-ch-retry-done">重做刷满星</button>
          </div>
        </div>
      `
      : '';

    this.challengeHudEl.innerHTML = `
      <div class="ch-hud-top">
        <span class="ch-tag">${this.challengeSolved ? '🎉 验收通过' : `${ch.workOrderNo} · ${ch.difficulty}`}</span>
        <strong>${ch.title}</strong>
        <span class="ch-meta" id="cl-ch-meta">⏱ ${this.formatElapsed(this.challengeElapsedSec)} · 操作 ${this.challengeRepairCount}/${ch.parRepairs}</span>
        <button class="ch-close" id="cl-ch-fold" title="收起/展开工单详情">${this.challengeHudCollapsed ? '展开' : '收起'}</button>
        <button class="ch-close" id="cl-ch-reset" title="恢复本关初始状态">重置</button>
        <button class="ch-close" id="cl-exit-ch">退出</button>
      </div>
      ${
        this.challengeHudCollapsed && !this.challengeSolved
          ? `
        <div class="ch-status-bar">
          <span class="ch-progress" id="cl-ch-progress">${progressText}</span>
          <div class="ch-hud-actions">
            <button class="seg-btn ch-hint-toggle ${this.challengeHintsOpen ? 'active' : ''}" id="cl-ch-hint-btn">${hintBtnLabel}</button>
            ${ch.requiresVerifyClick ? `<button class="play-btn active ch-verify-btn" id="cl-ch-verify-btn">▶ 验收</button>` : ''}
          </div>
        </div>
        ${hintsHtml}
      `
          : `
        <div class="ch-symptom"><b>报修现象：</b>${ch.symptom}</div>
        <div class="ch-brief">${ch.brief}</div>
        <div class="ch-status-bar">
          <span class="ch-progress" id="cl-ch-progress">${progressText}</span>
          <div class="ch-hud-actions">
            ${!this.challengeSolved ? `<button class="seg-btn ch-hint-toggle ${this.challengeHintsOpen ? 'active' : ''}" id="cl-ch-hint-btn">${hintBtnLabel}</button>` : ''}
            ${ch.requiresVerifyClick && !this.challengeSolved ? `<button class="play-btn active ch-verify-btn" id="cl-ch-verify-btn">▶ 提交多工况验收</button>` : ''}
          </div>
        </div>
        ${hintsHtml}
        ${verifyCasesHtml}
        ${scorecardHtml}
      `
      }
    `;

    this.challengeHudEl.querySelector('#cl-exit-ch')!.addEventListener('click', () => {
      this.activeChallenge = null;
      this.challengeSolved = false;
      this.challengeHudEl.classList.add('hidden');
      this.renderChallengeList();
    });
    this.challengeHudEl.querySelector('#cl-ch-fold')!.addEventListener('click', () => {
      this.challengeHudCollapsed = !this.challengeHudCollapsed;
      this.renderChallengeHudShell(this.challengeHudEl.querySelector('#cl-ch-progress')?.textContent ?? progressText);
    });
    this.challengeHudEl.querySelector('#cl-ch-reset')!.addEventListener('click', () => {
      this.startChallenge(ch);
    });
    this.challengeHudEl.querySelector('#cl-ch-hint-btn')?.addEventListener('click', () => {
      if (this.challengeHintsRevealed === 0) {
        this.challengeHintsRevealed = 1;
        this.challengeHintsOpen = true;
      } else {
        this.challengeHintsOpen = !this.challengeHintsOpen;
      }
      this.renderChallengeHudShell(this.challengeHudEl.querySelector('#cl-ch-progress')?.textContent ?? progressText);
    });
    this.challengeHudEl.querySelector('#cl-ch-unlock-hint')?.addEventListener('click', () => {
      this.challengeHintsRevealed = Math.min(3, this.challengeHintsRevealed + 1);
      this.challengeHintsOpen = true;
      this.renderChallengeHudShell(this.challengeHudEl.querySelector('#cl-ch-progress')?.textContent ?? progressText);
    });
    this.challengeHudEl.querySelector('#cl-ch-verify-btn')?.addEventListener('click', () => {
      this.runActiveChallengeVerification();
    });
    this.challengeHudEl.querySelector('#cl-ch-next')?.addEventListener('click', () => {
      if (nextCh) this.startChallenge(nextCh);
    });
    this.challengeHudEl.querySelector('#cl-ch-retry-done')?.addEventListener('click', () => {
      this.startChallenge(ch);
    });
  }

  /** Lightweight 10Hz telemetry update inside Challenge HUD (zero innerHTML wiping!) */
  private updateChallengeHudTelemetry(progressText: string): void {
    const ch = this.activeChallenge;
    if (!ch || this.challengeSolved) return;
    this.challengeElapsedSec = (performance.now() - this.challengeStartMs) / 1000;
    const pEl = this.challengeHudEl.querySelector('#cl-ch-progress');
    if (pEl) pEl.textContent = progressText;
    const mEl = this.challengeHudEl.querySelector('#cl-ch-meta');
    if (mEl) {
      mEl.textContent = `⏱ ${this.formatElapsed(this.challengeElapsedSec)} · 操作 ${this.challengeRepairCount}/${ch.parRepairs}`;
    }
  }

  private syncBreadboardButtons(enabled: boolean): void {
    const bbBtn = this.rootEl.querySelector<HTMLButtonElement>('#cl-btn-breadboard')!;
    const bbXrayBtn = this.rootEl.querySelector<HTMLButtonElement>('#cl-btn-bb-xray')!;
    bbBtn.classList.toggle('active', enabled);
    bbXrayBtn.disabled = !enabled;
    if (!enabled) {
      bbXrayBtn.classList.remove('active');
      this.engine.setBreadboardXray(false);
    }
  }

  private loadExperiment(exp: ExperimentSpec, loadPresetCircuit: boolean): void {
    this.activeExperiment = exp;
    this.activeChallenge = null;
    this.challengeHudEl.classList.add('hidden');
    this.solver.reset();
    this.scope.clear();
    this.dmmHistory.length = 0;

    // Cleanly reset stale windows, scope offsets, and probe states when switching experiments!
    this.winMgr.closeAll();
    this.scopeCfg.ch1OffsetDiv = 0;
    this.scopeCfg.ch2OffsetDiv = 0;
    this.scopeCfg.hOffsetDiv = 0;
    this.scope.setChannelEnabled(1, true);
    this.scope.setChannelEnabled(2, true);
    this.rootEl.querySelector('#cl-scope-ch1-on')?.classList.add('active');
    this.rootEl.querySelector('#cl-scope-ch2-on')?.classList.add('active');
    this.scopeO1Knob?.setValue(0, false);
    this.scopeO2Knob?.setValue(0, false);
    this.scopeOhKnob?.setValue(0, false);

    if (loadPresetCircuit) {
      this.engine.loadDocument(exp.circuit);
      this.syncBreadboardButtons(exp.circuit.breadboardEnabled);
      const rec = exp.recommendedInstruments;
      if (rec?.psu) {
        Object.assign(this.psu, rec.psu);
        this.syncPsuInputs();
      }
      if (rec?.sigGen) {
        Object.assign(this.sigGen, rec.sigGen);
        this.syncSigGenInputs();
      }
      this.dmm.redProbe = rec?.dmmRed ?? null;
      this.dmm.blackProbe = rec?.dmmBlack ?? null;
      if (rec?.dmmMode) this.setDmmMode(rec.dmmMode);

      this.scopeCfg.ch1Probe = rec?.scopeCh1 ?? null;
      this.scopeCfg.ch2Probe = rec?.scopeCh2 ?? null;
      if (rec?.scopeTimebaseMs) {
        this.scopeCfg.timebaseMsPerDiv = rec.scopeTimebaseMs;
        (this.rootEl.querySelector('#cl-scope-tb') as HTMLSelectElement).value = String(rec.scopeTimebaseMs);
        this.scopeTbKnob?.setValue(rec.scopeTimebaseMs, false);
      }
      if (rec?.scopeCh1VDiv) {
        this.scopeCfg.ch1VPerDiv = rec.scopeCh1VDiv;
        (this.rootEl.querySelector('#cl-scope-v1') as HTMLSelectElement).value = String(rec.scopeCh1VDiv);
        this.scopeV1Knob?.setValue(rec.scopeCh1VDiv, false);
      }
      if (rec?.scopeCh2VDiv) {
        this.scopeCfg.ch2VPerDiv = rec.scopeCh2VDiv;
        (this.rootEl.querySelector('#cl-scope-v2') as HTMLSelectElement).value = String(rec.scopeCh2VDiv);
        this.scopeV2Knob?.setValue(rec.scopeCh2VDiv, false);
      }
      if (exp.prechargeDC) {
        this.solver.prechargeCapacitorsToDC(this.engine.getDocument(), this.psu, this.sigGen);
      }
      this.syncProbesTo3D();

      // Auto-open ONLY the most helpful single instrument so the bench & 2D schematic stay clean!
      if (rec?.scopeCh1 || rec?.scopeCh2) this.setOpenTool('scope');
      else if (rec?.dmmRed) this.setOpenTool('dmm');
      else this.setOpenTool(null);
    } else {
      this.engine.clearWorkbench();
      this.dmm.redProbe = null;
      this.dmm.blackProbe = null;
      this.scopeCfg.ch1Probe = null;
      this.scopeCfg.ch2Probe = null;
      this.syncProbesTo3D();
      this.setOpenTool('manual');
    }

    this.renderExperimentList();
    this.renderChallengeList();
    this.renderExperimentManual(exp);
    this.renderQuickBar();
    this.refreshRightInspector();
    if (this.viewMode === '2d') this.schematic2d.scheduleFitToContent();
  }

  private renderExperimentManual(exp: ExperimentSpec): void {
    const answers = EXPERIMENT_ANSWERS[exp.id] ?? [];
    const qaHtml = exp.questions
      .map((q, idx) => {
        const ans = answers[idx] ?? '结合电路基本定律（KCL/KVL/欧姆定律或运放虚短虚断）与实时示波器/万用表数据进行分析验证。';
        return `
          <li class="qa-item">
            <div class="qa-q">${q}</div>
            <details class="qa-ans-details">
              <summary>查看参考解析</summary>
              <p class="qa-a">${ans}</p>
            </details>
          </li>`;
      })
      .join('');

    const modelNotesHtml = SOLVER_MODEL_ASSUMPTIONS.map(
      (m) => `<li><strong>${m.title}：</strong>${m.detail}</li>`
    ).join('');

    this.manualBodyEl.innerHTML = `
      <div class="manual-wrap">
        <div class="manual-head">
          <span class="cat-badge">${exp.category} · ${exp.difficulty}</span>
          <h3>实验 ${String(exp.index).padStart(2, '0')}：${exp.title}</h3>
          <div class="manual-quick-actions">
            <button class="seg-btn active" id="cl-man-load">完整演示</button>
            <button class="seg-btn" id="cl-man-practice">去线接线</button>
            <button class="seg-btn" id="cl-man-blank">空白搭建</button>
            <button class="action-btn primary" id="cl-man-grade">${icon('clipboardCheck', 12)} 自动评分</button>
          </div>
        </div>

        <div id="cl-grade-box" class="grade-box hidden"></div>

        <div class="info-block">
          <h4>专属理论公式代入与实时误差分析</h4>
          <div id="cl-formula-compare" class="formula-compare-box">等待实时 MNA 求解数据...</div>
        </div>

        <div class="info-block">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;margin-bottom:6px">
            <h4 style="margin:0">实验测量记录表</h4>
            <div style="display:flex;gap:4px">
              <button type="button" class="seg-btn" id="cl-rec-auto" title="自动采集当前万用表、示波器与理论值">${icon('plus', 11)} 自动记录</button>
              <button type="button" class="seg-btn" id="cl-rec-csv" title="导出 CSV 测量数据">${icon('download', 11)} CSV</button>
              <button type="button" class="seg-btn active" id="cl-rec-pdf" title="生成含 2D 原理图、波形与误差表的 PDF 实验报告">${icon('printer', 11)} PDF 报告</button>
            </div>
          </div>
          <div style="display:flex;gap:4px;margin-bottom:6px">
            <input type="text" id="cl-rec-cond" placeholder="工况说明（如 R1=510Ω / 95℃）" style="flex:1;font-size:11px;padding:4px 6px;border-radius:4px;border:1px solid var(--ind-border);background:var(--ind-bg-1);color:var(--ind-text-1)" />
            <input type="text" id="cl-rec-val" placeholder="手动实测值" style="width:92px;font-size:11px;padding:4px 6px;border-radius:4px;border:1px solid var(--ind-border);background:var(--ind-bg-1);color:var(--ind-text-1)" />
            <button type="button" class="seg-btn" id="cl-rec-manual">录入</button>
          </div>
          <div id="cl-meas-table-wrap"></div>
        </div>

        <div class="info-block"><h4>1. 实验目标与理论知识</h4><p class="body-text">${exp.purpose}</p><p class="body-text" style="margin-top:6px">${exp.principle}</p></div>
        <div class="info-block"><h4>2. 所需元器件</h4><div class="tag-cloud">${exp.requiredParts.map((p) => `<span class="part-pill">${p}</span>`).join('')}</div></div>
        <div class="info-block">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;margin-bottom:6px">
            <h4 style="margin:0">3. 标准 IEC 电路原理图</h4>
            <button type="button" class="seg-btn" id="cl-man-open-2d" title="切换至可交互 2D 原理图编辑模式">${icon('schematic2d', 11)} 打开 2D 编辑</button>
          </div>
          ${renderCircuitSvgPreview(exp.circuit)}
        </div>
        <div class="info-block">
          <h4>4. 分步骤接线清单（可勾选）</h4>
          <ul class="step-check-list">
            ${exp.steps.map((s, i) => `<li><label><input type="checkbox" /> <span><b>步骤${i + 1}：</b>${s}</span></label></li>`).join('')}
          </ul>
        </div>
        <div class="info-block"><h4>5. 通电操作、预期现象与总结</h4><p class="body-text">${exp.operationGuide}</p><p class="lead-text" style="margin-top:6px">${exp.expectedResult}</p></div>
        <div class="info-block"><h4>6. 思考题与参考解析</h4><ol class="qa-list">${qaHtml}</ol></div>
        <details class="info-block solver-scope-details">
          <summary>仿真引擎模型适用范围与简化假设说明</summary>
          <ul class="tip-list" style="margin-top:6px">${modelNotesHtml}</ul>
        </details>
      </div>
    `;

    this.manualBodyEl.querySelector('#cl-man-load')?.addEventListener('click', () => this.loadExperiment(exp, true));
    this.manualBodyEl.querySelector('#cl-man-practice')?.addEventListener('click', () => this.loadExperimentPractice(exp));
    this.manualBodyEl.querySelector('#cl-man-blank')?.addEventListener('click', () => this.loadExperiment(exp, false));
    this.manualBodyEl.querySelector('#cl-man-grade')?.addEventListener('click', () => this.runExperimentAutoGrade());
    this.manualBodyEl.querySelector('#cl-man-open-2d')?.addEventListener('click', () => this.setViewMode('2d'));

    this.manualBodyEl.querySelector('#cl-rec-auto')?.addEventListener('click', () => this.addMeasurementRecord('auto'));
    this.manualBodyEl.querySelector('#cl-rec-manual')?.addEventListener('click', () => this.addMeasurementRecord('manual'));
    this.manualBodyEl.querySelector('#cl-rec-csv')?.addEventListener('click', () => {
      exportMeasurementCsv(exp, this.measurementLogs.get(exp.id) ?? []);
    });
    this.manualBodyEl.querySelector('#cl-rec-pdf')?.addEventListener('click', () => {
      const theoryRows = evaluateDedicatedTheory(exp, this.engine.getDocument(), this.lastSnap, this.psu, this.sigGen);
      const paramsList = this.engine.getDocument().components.map((c) => ({
        label: c.label,
        spec: Object.entries(c.params).map(([k, v]) => `${k}=${v}`).join(', ') || COMPONENT_CATALOG[c.type]?.name || c.type,
      }));
      exportExperimentReportPdf({
        exp,
        schematicPng: this.schematic2d.exportPngDataUrl(),
        scopePng: this.scope.exportPngDataUrl(),
        theoryRows,
        records: this.measurementLogs.get(exp.id) ?? [],
        paramsList,
      });
    });

    this.refreshManualFormulaTable(this.lastSnap);
    this.renderMeasurementTable(exp.id);
  }

  private addMeasurementRecord(source: 'auto' | 'manual'): void {
    const exp = this.activeExperiment;
    const list = this.measurementLogs.get(exp.id) ?? [];
    const now = new Date();
    const ts = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}:${String(now.getSeconds()).padStart(2, '0')}`;
    const condInp = this.manualBodyEl.querySelector<HTMLInputElement>('#cl-rec-cond');
    const valInp = this.manualBodyEl.querySelector<HTMLInputElement>('#cl-rec-val');
    const rows = evaluateDedicatedTheory(exp, this.engine.getDocument(), this.lastSnap, this.psu, this.sigGen);
    const r0 = rows[0];

    list.unshift({
      id: `m_${Date.now()}`,
      timestamp: ts,
      source,
      condition: condInp?.value.trim() || (r0?.paramsSummary ?? '默认参数'),
      dmmReading: source === 'manual' && valInp?.value.trim() ? valInp.value.trim() : this.lastDmmReadingText,
      scopeSummary: this.lastScopeSummaryText,
      theoryRef: r0 ? `${r0.theoretical} vs ${r0.measured} (${r0.relErrorPct})` : '—',
      note: r0 ? (r0.withinExpectation ? '符合预期' : '偏离/饱和') : '',
    });
    if (list.length > 30) list.length = 30;
    this.measurementLogs.set(exp.id, list);
    if (condInp) condInp.value = '';
    if (valInp) valInp.value = '';
    this.audio.playSwitchClick(true);
    this.renderMeasurementTable(exp.id);
  }

  private renderMeasurementTable(expId: string): void {
    const wrap = this.manualBodyEl.querySelector<HTMLElement>('#cl-meas-table-wrap');
    if (!wrap) return;
    const rows = this.measurementLogs.get(expId) ?? [];
    if (rows.length === 0) {
      wrap.innerHTML = `<div style="font-size:11px;color:var(--ind-text-3);padding:4px 0">点击【自动记录】采集实时仪表数据，或手动输入工况与读数后录入。</div>`;
      return;
    }
    wrap.innerHTML = `
      <table class="meas-table">
        <thead><tr><th>时间</th><th>工况</th><th>万用表</th><th>理论对照</th></tr></thead>
        <tbody>
          ${rows
            .slice(0, 8)
            .map((r) => `<tr><td>${r.timestamp}</td><td>${r.condition.slice(0, 24)}</td><td>${r.dmmReading}</td><td>${r.theoryRef}</td></tr>`)
            .join('')}
        </tbody>
      </table>
    `;
  }

  private refreshManualFormulaTable(snap: SimulationSnapshot | null): void {
    const box = this.manualBodyEl.querySelector<HTMLElement>('#cl-formula-compare');
    if (!box || !snap) return;
    const rows = evaluateDedicatedTheory(this.activeExperiment, this.engine.getDocument(), snap, this.psu, this.sigGen);
    if (rows.length === 0) return;
    box.innerHTML = rows
      .map(
        (r) => `
        <div class="theory-card st-${r.status}">
          <div class="theory-head">
            <strong>${r.metric}</strong>
            <span style="color:${r.withinExpectation ? 'var(--ind-ok)' : 'var(--ind-warn)'};font-weight:600;font-size:10.5px">${r.withinExpectation ? '符合预期' : '偏离/饱和'}</span>
          </div>
          <div class="theory-formula kn-katex-box">${renderFormulaHtml(r.formula)}</div>
          <div class="theory-sub-line">参数：${r.paramsSummary}</div>
          <div class="theory-sub-line">代入：${r.substitution}</div>
          <div class="theory-metrics">
            <span>理论值：<b>${r.theoretical}</b></span>
            <span>仿真值：<b>${r.measured}</b></span>
            <span>绝对误差：<b>${r.absError}</b></span>
            <span>相对误差：<b>${r.relErrorPct}</b></span>
          </div>
          <div class="theory-err-cause">误差原因：${r.errorCause}</div>
        </div>`
      )
      .join('');
  }

  private runExperimentAutoGrade(): void {
    const report = gradeExperimentWork(
      this.activeExperiment,
      this.engine.getDocument(),
      this.lastSnap,
      this.psu,
      this.sigGen
    );
    const box = this.manualBodyEl.querySelector<HTMLElement>('#cl-grade-box');
    if (!box) return;
    box.classList.remove('hidden');
    const cls = report.score >= 90 ? 'pass' : report.score >= 60 ? 'mid' : 'fail';
    box.innerHTML = `
      <div class="grade-top ${cls}">
        <strong>自动评分：${report.score} / ${report.maxScore} 分（${report.gradeLabel}）</strong>
      </div>
      <p class="grade-sum">${report.summary}</p>
      <div class="grade-items">
        ${report.items
          .map(
            (it) => `
            <div class="grade-row ${it.passed ? 'ok' : 'bad'}">
              <span>${it.passed ? '✅' : '⚠️'} ${it.label}</span>
              <b>${it.earned}/${it.max}</b>
              <small>${it.detail}</small>
            </div>`
          )
          .join('')}
      </div>
    `;
    if (report.score >= 60) this.audio.playSuccessChime();
    else this.audio.playSwitchClick(false);

    // Stage 6: Persist experiment score, progress & weak topics to local learning profile
    learningProfile.recordExperimentGrade(
      this.activeExperiment.id,
      this.activeExperiment.title,
      this.activeExperiment.category,
      report.score,
      report.summary
    );
    this.renderExperimentList();
  }

  private setTeachingMode(mode: TeachingMode): void {
    this.teachingMode = mode;
    this.rootEl.dataset.teachingMode = this.teachingMode;
    this.rootEl.querySelectorAll<HTMLButtonElement>('[data-tmode]').forEach((b) => {
      b.classList.toggle('active', b.dataset.tmode === mode);
    });
    if (mode === 'study') {
      this.activeExamPaper = null;
      this.examResult = null;
      this.rootEl.querySelector('#cl-pill-exam')?.classList.add('hidden');
      this.renderExperimentManual(this.activeExperiment);
      // Focus left drawer on 28 Experiments
      this.rootEl.querySelector<HTMLButtonElement>('[data-left-tab="experiments"]')?.click();
      this.setOpenTool('manual');
    } else if (mode === 'free') {
      this.activeExamPaper = null;
      this.examResult = null;
      this.rootEl.querySelector('#cl-pill-exam')?.classList.add('hidden');
      this.activeChallenge = null;
      this.challengeHudEl.classList.add('hidden');
      this.rootEl.querySelector<HTMLButtonElement>('[data-left-tab="library"]')?.click();
      this.renderFreeLabPanel();
      this.setOpenTool('free');
    } else {
      // Preserve in-progress exam when student returns from DMM/Scope/Manual!
      if (this.activeExamPaper && !this.examResult) {
        this.rootEl.querySelector('#cl-pill-exam')?.classList.remove('hidden');
        this.setOpenTool('exam');
      } else {
        this.startNewRandomExam();
      }
    }
  }

  private renderFreeLabPanel(): void {
    const slots = learningProfile.getData().savedSlots;
    const curDoc = this.engine.getDocument();
    this.freeBodyEl.innerHTML = `
      <div class="free-lab-box">
        <p class="body-text">自由实验模式支持从左侧元件库任意拖放全部 36 种元器件、自由改参、连线测量，并将方案持久化保存在本地槽位中。</p>
        <div class="free-save-row">
          <input type="text" id="cl-free-slot-name" value="${curDoc.name || '我的汽车电子方案'}" placeholder="输入电路方案名称..." />
          <button class="action-btn primary" id="cl-free-save-slot">💾 存入本地</button>
        </div>
        <div class="free-quick-row">
          <button class="seg-btn" id="cl-free-blank">📄 新建空白台面</button>
          <button class="seg-btn" id="cl-free-export">⬇️ 导出JSON</button>
          <button class="seg-btn" id="cl-free-import">⬆️ 导入JSON</button>
        </div>
        <div class="free-slots-head">已保存的本地实验方案（${slots.length} / 16）</div>
        <div class="free-slots-list">
          ${
            slots.length === 0
              ? `<div class="lp-empty">暂无保存方案。搭建好电路后点击上方【存入本地】即可随时重新加载。</div>`
              : slots
                  .map(
                    (s) => `
                  <div class="free-slot-row">
                    <div>
                      <strong>${s.name}</strong>
                      <small>${s.componentCount} 器件 · ${s.wireCount} 导线</small>
                    </div>
                    <div class="dock-row">
                      <button class="seg-btn active" data-free-load="${s.id}">加载</button>
                      <button class="seg-btn danger" data-free-del="${s.id}">删</button>
                    </div>
                  </div>`
                  )
                  .join('')
          }
        </div>
      </div>
    `;

    this.freeBodyEl.querySelector('#cl-free-save-slot')?.addEventListener('click', () => {
      const inp = this.freeBodyEl.querySelector<HTMLInputElement>('#cl-free-slot-name');
      const name = inp?.value.trim() || `自定义方案 ${new Date().toLocaleTimeString()}`;
      learningProfile.saveFreeCircuitSlot(name, this.engine.getDocument());
      this.audio.playSuccessChime();
      this.renderFreeLabPanel();
    });
    this.freeBodyEl.querySelector('#cl-free-blank')?.addEventListener('click', () => {
      this.solver.reset();
      this.scope.clear();
      this.engine.clearWorkbench();
      this.renderFreeLabPanel();
    });
    this.freeBodyEl.querySelector('#cl-free-export')?.addEventListener('click', () => {
      this.rootEl.querySelector<HTMLButtonElement>('#cl-btn-save')?.click();
    });
    this.freeBodyEl.querySelector('#cl-free-import')?.addEventListener('click', () => {
      this.rootEl.querySelector<HTMLButtonElement>('#cl-btn-load')?.click();
    });
    this.freeBodyEl.querySelectorAll<HTMLButtonElement>('[data-free-load]').forEach((b) => {
      b.addEventListener('click', () => {
        const slot = learningProfile.getData().savedSlots.find((s) => s.id === b.dataset.freeLoad);
        if (!slot) return;
        this.solver.reset();
        this.scope.clear();
        this.engine.loadDocument(slot.document);
        this.syncBreadboardButtons(Boolean(slot.document.breadboardEnabled));
        this.audio.playSwitchClick(true);
      });
    });
    this.freeBodyEl.querySelectorAll<HTMLButtonElement>('[data-free-del]').forEach((b) => {
      b.addEventListener('click', () => {
        learningProfile.deleteFreeCircuitSlot(b.dataset.freeDel!);
        this.renderFreeLabPanel();
      });
    });
  }

  private startNewRandomExam(): void {
    const paper = generateRandomExamPaper();
    this.activeExamPaper = paper;
    this.examAnswers = {};
    this.examResult = null;
    this.activeChallenge = null;
    this.challengeHudEl.classList.add('hidden');
    this.solver.reset();
    this.scope.clear();
    this.dmmHistory.length = 0;

    if (paper.expSpec?.recommendedInstruments?.psu) {
      Object.assign(this.psu, paper.expSpec.recommendedInstruments.psu);
      this.syncPsuInputs();
    }
    if (paper.expSpec?.recommendedInstruments?.sigGen) {
      Object.assign(this.sigGen, paper.expSpec.recommendedInstruments.sigGen);
      this.syncSigGenInputs();
    }

    this.engine.loadDocument(paper.initialDoc, paper.practicalKind === 'fault');
    this.syncBreadboardButtons(Boolean(paper.initialDoc.breadboardEnabled));
    if (paper.expSpec?.prechargeDC) {
      this.solver.prechargeCapacitorsToDC(this.engine.getDocument(), this.psu, this.sigGen);
    }
    this.dmm.redProbe = null;
    this.dmm.blackProbe = null;
    this.scopeCfg.ch1Probe = null;
    this.scopeCfg.ch2Probe = null;
    this.syncProbesTo3D();

    // Lock manual answers while exam is active
    this.manualBodyEl.innerHTML = `<div class="exam-lock-box">🔒 <b>考试进行中</b><p>为保证真实考核效果，实验步骤与思考题参考解析已在考试期间锁定。请独立使用万用表/示波器实测并完成操作，交卷后自动解锁解析！</p></div>`;
    this.renderExamPanel();
    this.rootEl.querySelector('#cl-pill-exam')?.classList.remove('hidden');
    this.setOpenTool('exam');
  }

  private renderExamPanel(): void {
    const paper = this.activeExamPaper;
    if (!paper) {
      this.examBodyEl.innerHTML = `<div class="lp-empty">点击下方按钮随机生成一套【实操电路/故障排故 + 理论单选】综合考卷。<div style="margin-top:8px"><button class="action-btn primary" id="cl-exam-new">🎲 抽取随机考卷</button></div></div>`;
      this.examBodyEl.querySelector('#cl-exam-new')?.addEventListener('click', () => this.startNewRandomExam());
      return;
    }

    const res = this.examResult;
    const kindLabel = paper.practicalKind === 'fault' ? '随机故障排故 (70分)' : paper.practicalKind === 'wiring' ? '去线实操搭接 (70分)' : '异常参数校准 (70分)';

    const qHtml = paper.questions
      .map((q, idx) => {
        const picked = this.examAnswers[q.id];
        const qRes = res?.questionResults[idx];
        return `
          <div class="exam-q-card ${qRes ? (qRes.isCorrect ? 'q-ok' : 'q-bad') : ''}">
            <div class="exam-q-title"><b>Q${idx + 1} (10分 · ${q.topic})</b> ${q.question}</div>
            <div class="exam-opts">
              ${q.options
                .map((opt, oi) => {
                  const letter = ['A', 'B', 'C', 'D'][oi];
                  const isSel = picked === oi;
                  const mark = res ? (oi === q.correctIndex ? ' ✅' : isSel && !qRes?.isCorrect ? ' ❌' : '') : '';
                  return `
                    <label class="exam-opt ${isSel ? 'selected' : ''}">
                      <input type="radio" name="exam_${q.id}" value="${oi}" ${isSel ? 'checked' : ''} ${res ? 'disabled' : ''} />
                      <span>${letter}. ${opt}${mark}</span>
                    </label>`;
                })
                .join('')}
            </div>
            ${res ? `<div class="exam-exp-note"><b>解析：</b>${q.explanation}</div>` : ''}
          </div>
        `;
      })
      .join('');

    const resultBanner = res
      ? `
        <div class="grade-top ${res.totalScore >= 90 ? 'pass' : res.passed ? 'mid' : 'fail'}">
          <strong>考卷总分：${res.totalScore} / 100（${res.gradeLabel}）</strong>
        </div>
        <div class="exam-score-sub">
          <span>3D实操/排故：<b>${res.practicalScore}/70</b></span>
          <span>理论测验：<b>${res.theoryScore}/30</b></span>
        </div>
        <p class="grade-sum">${res.practicalDetail}</p>
        ${res.weakTopics.length > 0 ? `<div class="exam-weak-note">⚠️ 已收录薄弱知识点至学习档案：${res.weakTopics.join('、')}</div>` : `<div class="diag-ok">🎉 零失误全项通过，已记入学习档案！</div>`}
      `
      : '';

    this.examBodyEl.innerHTML = `
      <div class="exam-wrap">
        <div class="exam-head-card">
          <span class="cat-badge">${kindLabel}</span>
          <h4>${paper.title}</h4>
          <p class="body-text">${paper.objective}</p>
          <p class="exam-tip-line">💡 ${paper.measurementTip}</p>
          <div class="free-quick-row">
            <button class="seg-btn" id="cl-exam-dmm">📟 用万用表</button>
            <button class="seg-btn" id="cl-exam-scope">📈 看示波器</button>
            <button class="seg-btn" id="cl-exam-new">🎲 换一套随机卷</button>
          </div>
        </div>
        ${resultBanner}
        <div class="exam-q-list">${qHtml}</div>
        <div class="exam-footer-btns">
          ${
            !res
              ? `<button class="action-btn primary" id="cl-exam-submit" style="width:100%">✅ 提交考卷并按实时仿真评分</button>`
              : `<button class="action-btn primary" id="cl-exam-next" style="width:100%">🎲 抽取下一套随机试卷</button>
                 <button class="action-btn" id="cl-exam-open-prof" style="width:100%">📊 查看学习档案与错题本</button>`
          }
        </div>
      </div>
    `;

    this.examBodyEl.querySelectorAll<HTMLInputElement>('input[type="radio"]').forEach((inp) => {
      inp.addEventListener('change', () => {
        const qid = inp.name.replace(/^exam_/, '');
        this.examAnswers[qid] = Number(inp.value);
      });
    });
    this.examBodyEl.querySelector('#cl-exam-dmm')?.addEventListener('click', () => this.setOpenTool('dmm'));
    this.examBodyEl.querySelector('#cl-exam-scope')?.addEventListener('click', () => this.setOpenTool('scope'));
    this.examBodyEl.querySelector('#cl-exam-new')?.addEventListener('click', () => this.startNewRandomExam());
    this.examBodyEl.querySelector('#cl-exam-next')?.addEventListener('click', () => this.startNewRandomExam());
    this.examBodyEl.querySelector('#cl-exam-open-prof')?.addEventListener('click', () => this.profileModal.open('wrong'));
    this.examBodyEl.querySelector('#cl-exam-submit')?.addEventListener('click', () => this.submitActiveExam());
  }

  private submitActiveExam(): void {
    const paper = this.activeExamPaper;
    if (!paper) return;
    const elapsedSec = Math.max(1, Math.round((Date.now() - paper.startedAt) / 1000));
    const res = gradeExamPaper(paper, this.engine.getDocument(), this.lastSnap, this.psu, this.sigGen, this.examAnswers);
    this.examResult = res;

    const wrongItems = res.questionResults
      .filter((r) => !r.isCorrect)
      .map((r) => ({
        sourceId: r.question.expId,
        sourceTitle: paper.title,
        topic: r.question.topic,
        question: r.question.question,
        userChoice: r.selectedIndex !== null ? r.question.options[r.selectedIndex] : '未作答',
        correctAnswer: r.question.options[r.question.correctIndex],
        explanation: r.question.explanation,
      }));

    learningProfile.recordExamAttempt(
      {
        paperTitle: paper.title,
        practicalKind: paper.practicalKind,
        practicalScore: res.practicalScore,
        theoryScore: res.theoryScore,
        totalScore: res.totalScore,
        passed: res.passed,
        durationSec: elapsedSec,
        weakTopics: res.weakTopics,
      },
      wrongItems
    );

    if (res.passed) this.audio.playSuccessChime();
    else this.audio.playSparkPop();

    // Unlock manual again after submission
    this.renderExperimentManual(this.activeExperiment);
    this.renderExamPanel();
  }

  /**
   * Contextual Floating Quick-Play Bar (Tinkercad / EveryCircuit style!):
   * Pops neatly right above the bottom dock whenever you select ANY 3D component or wire,
   * exposing instant 1-click presets (Ohms, Temp, Duty, Color, Switch) & live voltage/current!
   */
  private renderQuickBar(): void {
    const compId = this.engine.getSelectedCompId();
    const wireId = this.engine.getSelectedWireId();
    const doc = this.engine.getDocument();

    if (wireId) {
      const wire = doc.wires.find((w) => w.id === wireId);
      const ws = this.lastSnap?.wires.get(wireId);
      if (!wire) {
        this.quickBarEl.classList.add('hidden');
        return;
      }
      const swatches = WIRE_COLORS.map(
        (c) => `<button class="wire-swatch ${wire.color === c.hex ? 'active' : ''}" data-qb-wcol="${c.hex}" style="background:${c.hex}"></button>`
      ).join('');
      this.quickBarEl.classList.remove('hidden');
      this.quickBarEl.innerHTML = `
        <span class="qb-title">导线 ${wire.id}</span>
        <span class="qb-metric" id="cl-qb-metric">${(ws?.nodeVoltage ?? 0).toFixed(2)}V · ${((ws?.current ?? 0) * 1000).toFixed(1)}mA</span>
        <div class="wire-swatch-row">${swatches}</div>
        <button class="seg-btn" id="cl-qb-node" title="展开该节点电压与 KCL 支路计算过程">🔍 节点KCL</button>
        <button class="seg-btn danger" id="cl-qb-del">删除导线</button>
      `;
      const wireNodeId = findEndpointNode(doc, wire.from);
      if (wireNodeId !== null) this.inspectedNodeId = wireNodeId;
      this.quickBarEl.querySelector('#cl-qb-node')?.addEventListener('click', () => {
        if (wireNodeId !== null) this.inspectedNodeId = wireNodeId;
        this.setOpenTool('analysis');
        this.refreshAnalysisPanel();
      });
      this.quickBarEl.querySelectorAll<HTMLButtonElement>('[data-qb-wcol]').forEach((b) => {
        b.addEventListener('click', () => {
          this.engine.updateSelectedWireColor(b.dataset.qbWcol!);
          this.renderQuickBar();
        });
      });
      this.quickBarEl.querySelector('#cl-qb-del')!.addEventListener('click', () => this.engine.deleteSelected());
      return;
    }

    if (!compId) {
      this.quickBarEl.classList.add('hidden');
      return;
    }

    const comp = doc.components.find((c) => c.id === compId);
    if (!comp) {
      this.quickBarEl.classList.add('hidden');
      return;
    }
    const def = COMPONENT_CATALOG[comp.type];
    const rt = this.lastSnap?.components.get(compId);

    // Build tailored instant-play control for the selected component!
    let customControls = '';
    if (comp.type === 'resistor') {
      const r = Number(comp.params.resistance ?? 330);
      const presets = [100, 330, 510, 1000, 4700, 10000];
      customControls = `
        <div class="mini-seg">${presets.map((v) => `<button class="seg-btn ${r === v ? 'active' : ''}" data-qb-set="resistance:${v}">${v >= 1000 ? `${v / 1000}k` : `${v}Ω`}</button>`).join('')}</div>
        <input type="number" class="qb-num" data-qb-num="resistance" value="${r}" min="1" max="1000000" step="10" />Ω
      `;
    } else if (comp.type === 'potentiometer') {
      const pct = Number(comp.params.positionPct ?? 50);
      customControls = `<span>旋钮 <strong id="cl-qb-val">${pct}%</strong></span><input type="range" data-qb-range="positionPct" min="1" max="99" value="${pct}" />`;
    } else if (comp.type === 'thermistor') {
      const tc = Number(comp.params.temperatureC ?? 25);
      customControls = `
        <div class="mini-seg">
          <button class="seg-btn ${tc <= 10 ? 'active' : ''}" data-qb-set="temperatureC:0">❄️ 0℃</button>
          <button class="seg-btn ${tc > 10 && tc < 60 ? 'active' : ''}" data-qb-set="temperatureC:25">🌡️ 25℃</button>
          <button class="seg-btn ${tc >= 60 ? 'active' : ''}" data-qb-set="temperatureC:95">🔥 95℃</button>
        </div>
        <input type="range" data-qb-range="temperatureC" min="-20" max="130" step="5" value="${tc}" />
        <strong id="cl-qb-val">${tc}℃</strong>
      `;
    } else if (comp.type === 'ldr' || comp.type === 'photodiode') {
      const lux = Number(comp.params.lightPct ?? 50);
      customControls = `
        <div class="mini-seg">
          <button class="seg-btn" data-qb-set="lightPct:10">🌙 暗</button>
          <button class="seg-btn" data-qb-set="lightPct:50">⛅ 中</button>
          <button class="seg-btn" data-qb-set="lightPct:95">☀️ 亮</button>
        </div>
        <input type="range" data-qb-range="lightPct" min="0" max="100" step="5" value="${lux}" />
        <strong id="cl-qb-val">${lux}%</strong>
      `;
    } else if (comp.type === 'led') {
      const curCol = String(comp.params.color ?? 'red');
      customControls = `
        <div class="mini-seg">
          <button class="seg-btn ${curCol === 'red' ? 'active' : ''}" data-qb-str="color:red">红</button>
          <button class="seg-btn ${curCol === 'yellow' ? 'active' : ''}" data-qb-str="color:yellow">黄</button>
          <button class="seg-btn ${curCol === 'green' ? 'active' : ''}" data-qb-str="color:green">绿</button>
          <button class="seg-btn ${curCol === 'blue' ? 'active' : ''}" data-qb-str="color:blue">蓝</button>
        </div>
      `;
    } else if (comp.type === 'switch') {
      customControls = `<button class="play-btn ${comp.params.closed ? 'active' : ''}" id="cl-qb-toggle">${comp.params.closed ? '已闭合 (点击断开)' : '已断开 (点击闭合)'}</button>`;
    } else if (comp.type === 'mcu') {
      const duty = Number(comp.params.pwmDuty ?? 50);
      customControls = `
        <div class="mini-seg">
          <button class="seg-btn ${duty === 20 ? 'active' : ''}" data-qb-set="pwmDuty:20">20%</button>
          <button class="seg-btn ${duty === 50 ? 'active' : ''}" data-qb-set="pwmDuty:50">50%</button>
          <button class="seg-btn ${duty === 85 ? 'active' : ''}" data-qb-set="pwmDuty:85">85%</button>
        </div>
        <input type="range" data-qb-range="pwmDuty" min="5" max="95" step="5" value="${duty}" />
        <strong id="cl-qb-val">${duty}%</strong>
      `;
    } else if (comp.type === 'dc_source' || comp.type === 'battery') {
      const v = Number(comp.params.voltage ?? 12);
      customControls = `<span>电压 <strong id="cl-qb-val">${v}V</strong></span><input type="range" data-qb-range="voltage" min="1.5" max="24" step="0.5" value="${v}" />`;
    } else if (comp.type === 'fuse' && (comp.params.blown || rt?.fuseBlown)) {
      customControls = `<button class="action-btn primary" id="cl-qb-reset-fuse">更换新保险丝</button>`;
    } else if (comp.type === 'electrolytic_cap' || comp.type === 'capacitor') {
      const uf = Number(comp.params.capacitanceUf ?? 100);
      customControls = `<span>电容 <strong id="cl-qb-val">${uf}μF</strong></span><input type="number" class="qb-num" data-qb-num="capacitanceUf" value="${uf}" min="0.1" max="10000" step="10" />μF`;
    } else if (comp.type === 'buzzer') {
      const hz = Number(comp.params.frequencyHz ?? 2200);
      customControls = `<span>音调 <strong id="cl-qb-val">${hz}Hz</strong></span><input type="range" data-qb-range="frequencyHz" min="500" max="3600" step="100" value="${hz}" />`;
    } else if (comp.type === 'logic_gate') {
      const gt = String(comp.params.gateType ?? 'AND');
      customControls = `<div class="mini-seg">${['AND', 'OR', 'NAND', 'XOR'].map((g) => `<button class="seg-btn ${gt === g ? 'active' : ''}" data-qb-str="gateType:${g}">${g}</button>`).join('')}</div>`;
    }

    const canReplace = REPLACEABLE_TYPES.has(comp.type);
    this.quickBarEl.classList.remove('hidden');
    this.quickBarEl.innerHTML = `
      <span class="qb-title">${comp.label} · ${def.name}</span>
      <span class="qb-metric" id="cl-qb-metric">${rt?.statusText ?? '就绪'}</span>
      ${customControls ? `<div class="qb-controls">${customControls}</div>` : ''}
      <div class="qb-actions">
        <button class="seg-btn" id="cl-qb-kn" title="打开该元件的交互式知识卡片（实拍/3D/符号/万用表检测）">📖 知识卡</button>
        <button class="seg-btn" id="cl-qb-cnode" title="查看该元件主节点的 KCL 电流方程与推导过程">🔍 查节点</button>
        ${canReplace ? `<button class="seg-btn qb-replace-btn" id="cl-qb-replace" title="用全新完好备件原地替换该元件（排故工单专用）">🔧 更换新件</button>` : ''}
        <button class="seg-btn" id="cl-qb-rot" title="旋转 90° (R)">↻</button>
        <button class="seg-btn danger" id="cl-qb-del" title="删除 (Del)">✕</button>
      </div>
    `;

    // Bind quick controls
    this.quickBarEl.querySelectorAll<HTMLButtonElement>('[data-qb-set]').forEach((b) => {
      b.addEventListener('click', () => {
        this.engine.recordUndoSnapshot();
        const [k, raw] = b.dataset.qbSet!.split(':');
        comp.params[k] = Number(raw);
        this.recordRepairAction('edit_param');
        this.onDocumentChanged();
        this.renderQuickBar();
      });
    });
    this.quickBarEl.querySelectorAll<HTMLButtonElement>('[data-qb-str]').forEach((b) => {
      b.addEventListener('click', () => {
        this.engine.recordUndoSnapshot();
        const [k, raw] = b.dataset.qbStr!.split(':');
        comp.params[k] = raw;
        this.recordRepairAction('edit_param');
        this.onDocumentChanged();
        this.renderQuickBar();
      });
    });
    this.quickBarEl.querySelectorAll<HTMLInputElement>('[data-qb-range]').forEach((rng) => {
      rng.addEventListener('input', () => {
        const k = rng.dataset.qbRange!;
        comp.params[k] = Number(rng.value);
        const valEl = this.quickBarEl.querySelector('#cl-qb-val');
        if (valEl) {
          const unit = k === 'temperatureC' ? '℃' : k === 'voltage' ? 'V' : k === 'frequencyHz' ? 'Hz' : '%';
          valEl.textContent = `${rng.value}${unit}`;
        }
        this.onDocumentChanged();
      });
      rng.addEventListener('change', () => {
        this.recordRepairAction('edit_param');
      });
    });
    this.quickBarEl.querySelectorAll<HTMLInputElement>('[data-qb-num]').forEach((inp) => {
      inp.addEventListener('change', () => {
        const v = Number(inp.value);
        if (Number.isFinite(v) && v > 0) {
          this.engine.recordUndoSnapshot();
          comp.params[inp.dataset.qbNum!] = v;
          this.recordRepairAction('edit_param');
          this.onDocumentChanged();
          this.renderQuickBar();
        }
      });
    });
    this.quickBarEl.querySelector('#cl-qb-toggle')?.addEventListener('click', () => {
      this.quickToggleComponent(comp.id);
    });
    this.quickBarEl.querySelector('#cl-qb-reset-fuse')?.addEventListener('click', () => {
      this.engine.replaceComponentWithNew(comp.id);
      this.solver.reset();
      this.audio.playSwitchClick(true);
      this.renderQuickBar();
    });
    this.quickBarEl.querySelector('#cl-qb-replace')?.addEventListener('click', () => {
      this.engine.replaceComponentWithNew(comp.id);
      this.solver.reset();
      this.audio.playSwitchClick(true);
      this.renderQuickBar();
    });
    this.quickBarEl.querySelector('#cl-qb-kn')?.addEventListener('click', () => {
      this.knowledgeModal.open(comp.type);
    });
    this.quickBarEl.querySelector('#cl-qb-cnode')?.addEventListener('click', () => {
      this.inspectedNodeId = findComponentPrimaryNode(comp, doc);
      this.setOpenTool('analysis');
      this.refreshAnalysisPanel();
    });
    this.quickBarEl.querySelector('#cl-qb-rot')!.addEventListener('click', () => this.engine.rotateSelected());
    this.quickBarEl.querySelector('#cl-qb-del')!.addEventListener('click', () => this.engine.deleteSelected());
  }

  private renderDiagnostics(snap: SimulationSnapshot): void {
    const seriousCount = snap.diagnostics.filter((d) => d.severity !== 'tip').length;
    this.diagBadgeEl.textContent = String(seriousCount);
    this.diagBadgeEl.classList.toggle('hidden', seriousCount === 0);

    if (snap.diagnostics.length === 0) {
      this.diagListEl.innerHTML = `<div class="diag-ok">✔ 电路拓扑与电气参数正常，无短路、过流或接线冲突。</div>`;
      return;
    }

    this.diagListEl.innerHTML = snap.diagnostics
      .map((d) => {
        const tag = d.severity === 'fault' ? '电气故障' : d.severity === 'overlimit' ? '参数超限' : '教学建议';
        return `
          <div class="diag-item sev-${d.severity}">
            <div class="diag-top"><span class="diag-pill">${tag}</span><strong>${d.title}</strong></div>
            <div class="diag-reason">${d.reason}</div>
            <div class="diag-tip">建议：${d.suggestion}</div>
          </div>
        `;
      })
      .join('');
  }

  private tickSimulation(dt: number): SimulationSnapshot | null {
    const doc = this.engine.getDocument();
    if (!this.running) {
      this.audio.setPiezoBuzzer(0, 2200);
      return this.lastSnap;
    }

    const scaledDt = dt * this.simSpeed;
    const subSteps = 4;
    const subDt = Math.min(0.006, Math.max(0.00025, scaledDt / subSteps));
    let snap: SimulationSnapshot | null = null;

    for (let s = 0; s < subSteps; s++) {
      snap = this.solver.step(doc, subDt, this.psu, this.sigGen);

      const vCh1 = this.sampleEndpointVoltage(snap, this.scopeCfg.ch1Probe);
      const vCh2 = this.sampleEndpointVoltage(snap, this.scopeCfg.ch2Probe);
      if (this.scopeCfg.running) {
        this.scope.pushSample({ t: snap.time, ch1: vCh1, ch2: vCh2 });
      }

      const vRed = this.sampleEndpointVoltage(snap, this.dmm.redProbe);
      const vBlk = this.sampleEndpointVoltage(snap, this.dmm.blackProbe);
      if (vRed !== null && vBlk !== null) {
        this.dmmHistory.push(vRed - vBlk);
        if (this.dmmHistory.length > 240) this.dmmHistory.shift();
      }
    }

    if (!snap) return null;
    this.lastSnap = snap;
    this.psu.actualVoltage = snap.psuActualVoltage;
    this.psu.actualCurrent = snap.psuActualCurrent;
    this.psu.inCurrentLimit = snap.psuInCC;

    if (this.winMgr.isOpen('scope')) {
      this.scope.render(this.scopeCfg, this.scopeTrigger, this.scopeCursor);
    }

    // Live audio triggers: Relay mechanical clack, Piezo Buzzer tone, Overcurrent spark pop!
    let maxBuzVol = 0;
    let buzFreq = 2200;
    for (const comp of doc.components) {
      const rt = snap.components.get(comp.id);
      if (!rt) continue;
      if (comp.type === 'relay') {
        const en = Boolean(rt.relayEnergized);
        const prev = this.prevRelayStates.get(comp.id);
        if (prev !== undefined && prev !== en) {
          this.audio.playRelayClack(en);
        }
        this.prevRelayStates.set(comp.id, en);
      } else if (comp.type === 'buzzer' && (rt.buzzerVolume ?? 0) > maxBuzVol) {
        maxBuzVol = rt.buzzerVolume ?? 0;
        buzFreq = rt.buzzerFreq ?? 2200;
      }
    }
    this.audio.setPiezoBuzzer(maxBuzVol, buzFreq);

    if (snap.diagnostics.some((d) => d.severity === 'fault' || d.severity === 'overlimit')) {
      this.audio.playSparkPop();
    }

    this.uiRefreshAccum += dt;
    if (this.uiRefreshAccum >= 0.1) {
      this.uiRefreshAccum = 0;
      const tEl = this.rootEl.querySelector('#cl-sim-time');
      if (tEl) tEl.textContent = `t=${snap.time.toFixed(2)}s`;
      const pEl = this.rootEl.querySelector('#cl-footer-power');
      if (pEl) {
        let totW = 0;
        for (const rt of snap.components.values()) {
          if (Number.isFinite(rt.power) && rt.power > 0) totW += rt.power;
        }
        pEl.textContent = totW >= 1 ? `${totW.toFixed(2)}W` : `${(totW * 1000).toFixed(1)}mW`;
      }
      this.refreshInstrumentReadouts(snap);
      this.refreshQuickBarMetric(snap);
      this.renderDiagnostics(snap);
      if (this.winMgr.isOpen('manual')) {
        this.refreshManualFormulaTable(snap);
      }
      if (this.winMgr.isOpen('analysis')) {
        this.refreshAnalysisPanel();
      }
      // Refresh right inspector telemetry smoothly when no input is focused
      const activeTag = document.activeElement?.tagName;
      if (activeTag !== 'INPUT' && activeTag !== 'SELECT') {
        this.refreshRightInspector();
      }

      // Evaluate active interactive challenge live!
      if (this.activeChallenge && !this.challengeSolved) {
        const res = this.activeChallenge.checkSolved(doc, snap);
        this.updateChallengeHudTelemetry(res.progressText);
        if (!this.activeChallenge.requiresVerifyClick && res.solved) {
          this.markChallengeSolved(res.progressText);
        }
      }
    }

    return snap;
  }

  private sampleEndpointVoltage(snap: SimulationSnapshot, ep: WireEndpoint | null): number | null {
    if (!ep) return null;
    const nodeId = snap.endpointToNode.get(endpointKey(ep));
    if (nodeId === undefined) return null;
    return snap.nodeVoltages.get(nodeId) ?? 0;
  }

  private measurePassiveResistance(red: WireEndpoint, black: WireEndpoint): {
    liveWarning: boolean;
    ohms: number;
  } {
    const doc = this.engine.getDocument();
    const vLive =
      this.lastSnap
        ? Math.abs(
            (this.sampleEndpointVoltage(this.lastSnap, red) ?? 0) -
            (this.sampleEndpointVoltage(this.lastSnap, black) ?? 0)
          )
        : 0;
    if (vLive > 0.45) return { liveWarning: true, ohms: Infinity };

    const passiveDoc: CircuitDocument = JSON.parse(JSON.stringify(doc));
    for (const c of passiveDoc.components) {
      if (c.type === 'dc_source' || c.type === 'battery') c.params.voltage = 0;
      if (c.type === 'ac_source') c.params.amplitude = 0;
    }
    const meterId = '__dmm_test_src';
    passiveDoc.components.push({
      id: meterId,
      type: 'dc_source',
      label: 'DMM',
      position: [0, 0, 0],
      rotationY: 0,
      params: { voltage: 1.0 },
    });
    passiveDoc.wires.push(
      { id: '__dmm_w1', from: { kind: 'pin', componentId: meterId, pinId: 'pos' }, to: red, color: '#ef4444' },
      { id: '__dmm_w2', from: { kind: 'pin', componentId: meterId, pinId: 'neg' }, to: black, color: '#1e293b' }
    );

    const net = buildNetlist(passiveDoc);
    if (net.endpointToNode.get(endpointKey(red)) === net.endpointToNode.get(endpointKey(black))) {
      return { liveWarning: false, ohms: 0.05 };
    }
    const snap = new CircuitSolver().step(
      passiveDoc,
      0.01,
      { ...this.psu, enabled: false },
      { ...this.sigGen, enabled: false }
    );
    const iTest = Math.abs(snap.components.get(meterId)?.current ?? 0);
    if (iTest < 1e-8) return { liveWarning: false, ohms: Infinity };
    return { liveWarning: false, ohms: Math.max(0, 1.0 / iTest - 0.06) };
  }

  /** Real de-energized Diode Forward Drop measurement (injects ~1mA via 2.8V/2.2kΩ meter source) */
  private measurePassiveDiodeDrop(red: WireEndpoint, black: WireEndpoint): {
    liveWarning: boolean;
    vf: number | null;
  } {
    const doc = this.engine.getDocument();
    const vLive =
      this.lastSnap
        ? Math.abs(
            (this.sampleEndpointVoltage(this.lastSnap, red) ?? 0) -
            (this.sampleEndpointVoltage(this.lastSnap, black) ?? 0)
          )
        : 0;
    if (vLive > 0.45) return { liveWarning: true, vf: null };

    const passiveDoc: CircuitDocument = JSON.parse(JSON.stringify(doc));
    for (const c of passiveDoc.components) {
      if (c.type === 'dc_source' || c.type === 'battery') c.params.voltage = 0;
      if (c.type === 'ac_source') c.params.amplitude = 0;
    }
    const meterId = '__dmm_diode_src';
    const rId = '__dmm_diode_r';
    passiveDoc.components.push(
      { id: meterId, type: 'dc_source', label: 'DMM', position: [0, 0, 0], rotationY: 0, params: { voltage: 2.8 } },
      { id: rId, type: 'resistor', label: 'Rdmm', position: [0, 0, 0], rotationY: 0, params: { resistance: 1000 } }
    );
    passiveDoc.wires.push(
      { id: '__dw1', from: { kind: 'pin', componentId: meterId, pinId: 'pos' }, to: { kind: 'pin', componentId: rId, pinId: '1' }, color: '#ef4444' },
      { id: '__dw2', from: { kind: 'pin', componentId: rId, pinId: '2' }, to: red, color: '#ef4444' },
      { id: '__dw3', from: { kind: 'pin', componentId: meterId, pinId: 'neg' }, to: black, color: '#1e293b' }
    );
    const snap = new CircuitSolver().step(
      passiveDoc,
      0.01,
      { ...this.psu, enabled: false },
      { ...this.sigGen, enabled: false }
    );
    const vRed = this.sampleEndpointVoltage(snap, red) ?? 0;
    const vBlk = this.sampleEndpointVoltage(snap, black) ?? 0;
    const vf = vRed - vBlk;
    if (vf > 2.65) return { liveWarning: false, vf: null }; // Open / reverse-biased OL
    return { liveWarning: false, vf: Math.max(0, vf) };
  }

  private refreshInstrumentReadouts(snap: SimulationSnapshot): void {
    const pW = this.psu.actualVoltage * this.psu.actualCurrent;
    this.psuReadoutEl.textContent = `${this.psu.actualVoltage.toFixed(2)} V  ·  ${this.psu.actualCurrent.toFixed(3)} A  ·  ${pW.toFixed(2)} W`;
    this.psuModeEl.textContent = !this.psu.enabled ? 'OFF' : this.psu.inCurrentLimit ? 'CC 限流' : 'CV 恒压';
    this.psuModeEl.className = `psu-badge ${!this.psu.enabled ? 'off' : this.psu.inCurrentLimit ? 'cc' : 'cv'}`;

    const winSec = (this.scopeCfg.timebaseMsPerDiv * 10) / 1000;
    const stats = this.scope.getStats(winSec);
    const fmtFreq = (f: number | null) => (f ? `${f.toFixed(1)}Hz` : '--');
    const fmtT = (ms: number | null) => (ms ? `${ms.toFixed(1)}ms` : '--');
    const s1 =
      stats.ch1Avg !== null
        ? `CH1 Vpp:${stats.ch1Vpp!.toFixed(2)}V · RMS:${stats.ch1Rms!.toFixed(2)}V`
        : 'CH1: 未接入';
    const s2 =
      stats.ch2Avg !== null
        ? `CH2 Vpp:${stats.ch2Vpp!.toFixed(2)}V · RMS:${stats.ch2Rms!.toFixed(2)}V`
        : 'CH2: 未接入';
    this.scopeStatsEl.textContent = `${s1}  |  ${s2}`;

    const autoGrid = this.rootEl.querySelector<HTMLElement>('#cl-scope-auto-grid');
    if (autoGrid) {
      const phTxt = stats.phaseDiffDeg !== null ? `${stats.phaseDiffDeg >= 0 ? '+' : ''}${stats.phaseDiffDeg.toFixed(1)}°` : '--';
      autoGrid.innerHTML = `
        <span>f1: <b>${fmtFreq(stats.ch1Freq)}</b></span>
        <span>T1: <b>${fmtT(stats.ch1PeriodMs)}</b></span>
        <span>f2: <b>${fmtFreq(stats.ch2Freq)}</b></span>
        <span>相位差 Δφ: <b>${phTxt}</b></span>
      `;
      this.lastScopeSummaryText = `CH1:${stats.ch1Vpp?.toFixed(2) ?? '--'}Vpp(${fmtFreq(stats.ch1Freq)}) · CH2:${stats.ch2Vpp?.toFixed(2) ?? '--'}Vpp · Δφ=${phTxt}`;
    }
    if (this.scopeCursor.enabled) {
      const cur = this.scope.getCursorReadout(this.scopeCfg, this.scopeCursor);
      const curEl = this.rootEl.querySelector<HTMLElement>('#cl-scope-cur-readout');
      if (curEl) {
        curEl.textContent = `Δt=${cur.dtMs.toFixed(1)}ms (1/Δt=${cur.invDtHz.toFixed(1)}Hz) · ΔV1=${cur.dvCh1.toFixed(2)}V / ΔV2=${cur.dvCh2.toFixed(2)}V`;
      }
    }

    this.dmmBeepEl.classList.add('hidden');
    const warnEl = this.rootEl.querySelector<HTMLElement>('#cl-dmm-warn');
    const fuseBadgeEl = this.rootEl.querySelector<HTMLElement>('#cl-dmm-fuse-badge');
    const resetFuseBtn = this.rootEl.querySelector<HTMLButtonElement>('#cl-dmm-reset-fuse');
    const setDmmWarn = (msg: string | null) => {
      if (!warnEl) return;
      warnEl.classList.toggle('hidden', !msg);
      warnEl.textContent = msg ?? '';
    };
    if (fuseBadgeEl) {
      fuseBadgeEl.textContent = this.dmmFuseBlown ? '🔴 FUSE BLOWN' : 'FUSE 500mA OK';
      fuseBadgeEl.style.color = this.dmmFuseBlown ? '#fb7185' : '';
    }
    resetFuseBtn?.classList.toggle('hidden', !this.dmmFuseBlown);

    let beepOn = false;

    if (this.dmm.mode === 'dca') {
      if (this.dmmFuseBlown) {
        this.dmmReadoutEl.textContent = 'FUSE !';
        this.dmmSubEl.textContent = '500mA 内部陶瓷保险丝已熔断保护，请更换后再测电流';
        setDmmWarn('仪表过流保护触发：电流挡超 500mA 或误并联跨接电源！电流表必须【串联】入支路。');
        this.audio.setContinuityBeep(false);
        return;
      }
      // Detect dangerous parallel ammeter misconnection across live voltage > 1.5V!
      if (this.dmm.redProbe && this.dmm.blackProbe) {
        const vAcross = Math.abs(
          (this.sampleEndpointVoltage(snap, this.dmm.redProbe) ?? 0) -
          (this.sampleEndpointVoltage(snap, this.dmm.blackProbe) ?? 0)
        );
        if (vAcross > 1.5) {
          this.dmmFuseBlown = true;
          this.audio.playSparkPop();
          this.dmmReadoutEl.textContent = 'FUSE !';
          this.dmmSubEl.textContent = `错误并联带电节点 (${vAcross.toFixed(1)}V) → 500mA 保险丝瞬间熔断！`;
          setDmmWarn('禁止用电流挡 (DC A) 并联跨接电压源或带电两点！表内低阻分流器导致短路并熔断 500mA 保险丝。');
          resetFuseBtn?.classList.remove('hidden');
          this.audio.setContinuityBeep(false);
          return;
        }
      }
      const targetCompId = this.dmm.redProbe?.componentId ?? this.engine.getSelectedCompId();
      const rt = targetCompId ? snap.components.get(targetCompId) : undefined;
      const dcaJack = this.dmm.activeJack ?? 'vohm';
      if (!rt) {
        this.dmmReadoutEl.textContent = '--- mA';
        this.dmmSubEl.textContent = '挂载红表笔或点击元件测支路电流 (上限 500mA)';
        setDmmWarn(
          dcaJack === 'vohm' ? '插孔提示：测电流 (DC A) 时请将红表笔切换至【mA】或【10A】插孔。' : null
        );
      } else {
        const a = rt.current;
        if (Math.abs(a) > 0.55) {
          this.dmmFuseBlown = true;
          this.audio.playSparkPop();
          this.dmmReadoutEl.textContent = 'FUSE !';
          this.dmmSubEl.textContent = `支路电流 ${(Math.abs(a) * 1000).toFixed(0)}mA 超过 500mA 量程上限，保险丝已熔断保护！`;
          setDmmWarn('过流熔断：所测电流超出 500mA 档位保护熔丝，请先减小电流或更换保险丝。');
          resetFuseBtn?.classList.remove('hidden');
          this.audio.setContinuityBeep(false);
          return;
        }
        this.dmmReadoutEl.textContent = `${(a * 1000).toFixed(2)} mA`;
        this.dmmSubEl.textContent = `支路电流 (${targetCompId})`;
        setDmmWarn(
          dcaJack === 'vohm'
            ? '插孔提示：测电流 (DC A) 时请将红表笔切换至【mA】或【10A】插孔。'
            : Math.abs(a) > 0.4
              ? '警告：接近 500mA 保险丝熔断上限，请注意过流保护。'
              : null
        );
      }
      this.lastDmmReadingText = this.dmmReadoutEl.textContent ?? '0.00 mA';
      this.audio.setContinuityBeep(false);
      return;
    }

    if (!this.dmm.redProbe || !this.dmm.blackProbe) {
      this.dmmReadoutEl.textContent = 'OL / --';
      this.dmmSubEl.textContent = '请同时挂载红(+)与黑(-)表笔';
      setDmmWarn(null);
      this.audio.setContinuityBeep(false);
      return;
    }

    // Compute live DC mean & AC RMS across probes for intelligent wrong-range detection!
    let histMean = 0;
    let histAcRms = 0;
    if (this.dmmHistory.length >= 6) {
      histMean = this.dmmHistory.reduce((a, b) => a + b, 0) / this.dmmHistory.length;
      histAcRms = Math.sqrt(
        this.dmmHistory.reduce((acc, v) => acc + (v - histMean) * (v - histMean), 0) / this.dmmHistory.length
      );
    }

    if (this.dmm.mode === 'dcv') {
      const diff = (this.sampleEndpointVoltage(snap, this.dmm.redProbe) ?? 0) - (this.sampleEndpointVoltage(snap, this.dmm.blackProbe) ?? 0);
      this.dmmReadoutEl.textContent = `${diff >= 0 ? '+' : ''}${diff.toFixed(3)} V`;
      this.dmmSubEl.textContent = '直流电压 V(+) - V(-)';
      if (Math.abs(histMean) < 0.35 && histAcRms > 0.6) {
        setDmmWarn(`挡位提示：检测到纯交流波形 (AC≈${histAcRms.toFixed(2)}Vrms)，建议切换至【AC V 交流挡】测量有效值。`);
      } else {
        setDmmWarn(null);
      }
    } else if (this.dmm.mode === 'acv') {
      this.dmmReadoutEl.textContent = `${histAcRms.toFixed(3)} Vrms`;
      this.dmmSubEl.textContent = '交流有效值 (True RMS)';
      if (Math.abs(histMean) > 1.0 && histAcRms < 0.05) {
        setDmmWarn(`挡位提示：检测到平稳直流电位 (${histMean.toFixed(2)}V DC)，请切回【DC V 直流挡】读数。`);
      } else {
        setDmmWarn(null);
      }
    } else if (this.dmm.mode === 'diode') {
      const { liveWarning, vf } = this.measurePassiveDiodeDrop(this.dmm.redProbe, this.dmm.blackProbe);
      if (liveWarning) {
        this.dmmReadoutEl.textContent = 'LIVE !';
        this.dmmSubEl.textContent = '带电回路禁止测二极管压降';
        setDmmWarn('挡位保护：二极管挡需断电测量，请先暂停或断开电源。');
      } else if (vf === null) {
        this.dmmReadoutEl.textContent = 'OL';
        this.dmmSubEl.textContent = '反向截止或开路 (>2.65V)';
        setDmmWarn(null);
      } else {
        this.dmmReadoutEl.textContent = `${vf.toFixed(3)} V`;
        this.dmmSubEl.textContent = vf < 0.05 ? '短路/直通 (<0.05V)' : 'PN 结正向导通压降 Vf';
        setDmmWarn(null);
      }
    } else {
      const { liveWarning, ohms } = this.measurePassiveResistance(this.dmm.redProbe, this.dmm.blackProbe);
      if (liveWarning) {
        this.dmmReadoutEl.textContent = 'LIVE !';
        this.dmmSubEl.textContent = '检测到带电电位，已启动输入保护';
        setDmmWarn('挡位警告：严禁在通电状态下使用 Ω 电阻/通断挡！请先暂停或断开电源。');
      } else if (!Number.isFinite(ohms) || ohms > 9.9e6) {
        this.dmmReadoutEl.textContent = 'OL (开路)';
        this.dmmSubEl.textContent = this.dmm.mode === 'continuity' ? '未导通' : '等效电阻 > 10 MΩ';
        setDmmWarn(null);
      } else {
        const fmt = ohms >= 1e6 ? `${(ohms / 1e6).toFixed(2)} MΩ` : ohms >= 1e3 ? `${(ohms / 1e3).toFixed(2)} kΩ` : `${ohms.toFixed(1)} Ω`;
        this.dmmReadoutEl.textContent = fmt;
        setDmmWarn(null);
        if (this.dmm.mode === 'continuity' && ohms < 50) {
          this.dmmBeepEl.classList.remove('hidden');
          this.dmmSubEl.textContent = '低阻导通 (< 50 Ω)';
          beepOn = true;
        } else {
          this.dmmSubEl.textContent = '两点间等效阻值';
        }
      }
    }
    // Check physical banana jack mismatch (voltage/ohm/diode modes must use VΩ jack!)
    const jack = this.dmm.activeJack ?? 'vohm';
    if (jack === 'ma' || jack === '10a') {
      setDmmWarn('危险操作提示：红表笔当前位于电流插孔（mA/10A），测电压/电阻前请先切回【V Ω ▶|】插孔。');
    }
    // Manual range overflow indication
    if (this.dmm.rangeMode === 'manual' && this.dmm.mode === 'dcv' && this.dmm.manualRangeMax) {
      const diff = Math.abs((this.sampleEndpointVoltage(snap, this.dmm.redProbe) ?? 0) - (this.sampleEndpointVoltage(snap, this.dmm.blackProbe) ?? 0));
      if (diff > this.dmm.manualRangeMax) {
        this.dmmReadoutEl.textContent = 'OL (超量程)';
        this.dmmSubEl.textContent = `实测电压超出手动 ${this.dmm.manualRangeMax}V 量程，请调大挡位或切回自动量程`;
      }
    }
    this.lastDmmReadingText = this.dmmReadoutEl.textContent ?? '0.00 V';
    this.audio.setContinuityBeep(beepOn);
  }

  private refreshQuickBarMetric(snap: SimulationSnapshot): void {
    const metricEl = this.quickBarEl.querySelector('#cl-qb-metric');
    if (!metricEl) return;
    const compId = this.engine.getSelectedCompId();
    if (compId) {
      const rt = snap.components.get(compId);
      if (rt) metricEl.textContent = rt.statusText;
      return;
    }
    const wireId = this.engine.getSelectedWireId();
    if (wireId) {
      const ws = snap.wires.get(wireId);
      if (ws) metricEl.textContent = `${ws.nodeVoltage.toFixed(2)}V · ${(ws.current * 1000).toFixed(1)}mA`;
    }
  }

  private attachProbe(slot: Exclude<ProbeTargetSlot, null>, ep: WireEndpoint): void {
    if (slot === 'dmmRed') this.dmm.redProbe = ep;
    else if (slot === 'dmmBlack') this.dmm.blackProbe = ep;
    else if (slot === 'scopeCh1') this.scopeCfg.ch1Probe = ep;
    else if (slot === 'scopeCh2') this.scopeCfg.ch2Probe = ep;
    this.probeBannerEl.classList.add('hidden');
    this.audio.playWireSnap();
    this.syncProbesTo3D();
  }

  private syncProbesTo3D(): void {
    this.engine.syncProbes({
      dmmRed: this.dmm.redProbe,
      dmmBlack: this.dmm.blackProbe,
      scopeCh1: this.scopeCfg.ch1Probe,
      scopeCh2: this.scopeCfg.ch2Probe,
    });
  }

  private quickToggleComponent(compId: string, forceState?: boolean): void {
    const comp = this.engine.getDocument().components.find((c) => c.id === compId);
    if (!comp) return;
    if (comp.type === 'switch') {
      const next = forceState !== undefined ? forceState : !comp.params.closed;
      comp.params.closed = next;
      this.audio.playSwitchClick(next);
      this.onDocumentChanged();
      this.renderQuickBar();
    } else if (comp.type === 'pushbutton') {
      const next = forceState !== undefined ? forceState : !comp.params.pressed;
      comp.params.pressed = next;
      this.audio.playSwitchClick(next);
      this.onDocumentChanged();
      this.renderQuickBar();
    }
  }

  private onDocumentChanged(): void {
    this.syncProbesTo3D();
    if (!this.running) {
      const snap = this.solver.step(this.engine.getDocument(), 0.001, this.psu, this.sigGen);
      this.lastSnap = snap;
      this.renderDiagnostics(snap);
    }
  }

  private showHoverHint(text: string | null, x: number, y: number): void {
    if (!text) {
      this.hoverHintEl.classList.add('hidden');
      return;
    }
    this.hoverHintEl.textContent = text;
    this.hoverHintEl.style.left = `${x + 14}px`;
    this.hoverHintEl.style.top = `${y - 12}px`;
    this.hoverHintEl.classList.remove('hidden');
  }

  private setAnalysisMode(mode: AnalysisViewMode): void {
    this.analysisMode = mode;
    const doc = this.engine.getDocument();
    if (mode === 'dc_path' || mode === 'ac_small_signal') {
      this.lastDcSnap = this.solver.solveDCOperatingPoint(doc, this.psu, this.sigGen);
    }
    if (mode === 'ac_small_signal') {
      this.lastAcReport = solveACSmallSignal(doc, this.lastDcSnap!, this.acAnalysisFreqHz, this.psu, this.sigGen);
    } else {
      this.lastAcReport = null;
    }
    if (mode === 'node_voltage' && !this.voltageHeatmap) {
      this.voltageHeatmap = true;
      this.rootEl.querySelector('#cl-btn-heatmap')?.classList.add('active');
    } else if (mode === 'normal' && this.voltageHeatmap) {
      this.voltageHeatmap = false;
      this.rootEl.querySelector('#cl-btn-heatmap')?.classList.remove('active');
    }
    this.engine.setAnalysisMode(mode, this.lastAcReport);
    this.refreshAnalysisPanel();
  }

  private refreshAnalysisPanel(): void {
    if (!this.analysisBodyEl) return;
    const doc = this.engine.getDocument();
    const snap = this.lastSnap;
    if (!snap) return;

    if (this.analysisMode === 'dc_path' || this.analysisMode === 'ac_small_signal') {
      this.lastDcSnap = this.solver.solveDCOperatingPoint(doc, this.psu, this.sigGen);
    }
    if (this.analysisMode === 'ac_small_signal' && this.lastDcSnap) {
      this.lastAcReport = solveACSmallSignal(doc, this.lastDcSnap, this.acAnalysisFreqHz, this.psu, this.sigGen);
      this.engine.setAnalysisMode(this.analysisMode, this.lastAcReport);
    }

    const activeSnap = this.analysisMode === 'dc_path' && this.lastDcSnap ? this.lastDcSnap : snap;
    const allNodeIds = Array.from(activeSnap.nodeVoltages.keys()).sort((a, b) => a - b);
    if (this.inspectedNodeId === null || !activeSnap.nodeVoltages.has(this.inspectedNodeId)) {
      this.inspectedNodeId = allNodeIds.length > 1 ? allNodeIds[1] : 0;
    }

    const nodeReport = inspectElectricalNode(
      this.inspectedNodeId,
      doc,
      activeSnap,
      this.lastDcSnap,
      this.lastAcReport
    );
    const opAmps = analyzeOpAmps(doc, snap);
    const powerRanking = computePowerHeatRanking(doc, snap);

    // Avoid destroying active range drag while user slides frequency
    const activeEl = document.activeElement;
    if (activeEl && activeEl.id === 'cl-ac-freq-slider') return;

    this.analysisBodyEl.innerHTML = renderAnalysisPanelHtml({
      mode: this.analysisMode,
      acFreqHz: this.acAnalysisFreqHz,
      acReport: this.lastAcReport,
      opAmps,
      nodeReport,
      allNodeIds,
      powerRanking,
      dcNodeCount: allNodeIds.length,
    });

    this.analysisBodyEl.querySelectorAll<HTMLButtonElement>('[data-analysis-mode]').forEach((b) => {
      b.addEventListener('click', () => {
        this.setAnalysisMode(b.dataset.analysisMode as AnalysisViewMode);
      });
    });
    this.analysisBodyEl.querySelectorAll<HTMLButtonElement>('[data-ac-freq]').forEach((b) => {
      b.addEventListener('click', () => {
        this.acAnalysisFreqHz = Number(b.dataset.acFreq);
        this.setAnalysisMode('ac_small_signal');
      });
    });
    this.analysisBodyEl.querySelector<HTMLInputElement>('#cl-ac-freq-slider')?.addEventListener('change', (e) => {
      this.acAnalysisFreqHz = Number((e.target as HTMLInputElement).value);
      this.setAnalysisMode('ac_small_signal');
    });
    this.analysisBodyEl.querySelector<HTMLSelectElement>('#cl-node-select')?.addEventListener('change', (e) => {
      this.inspectedNodeId = Number((e.target as HTMLSelectElement).value);
      this.refreshAnalysisPanel();
    });
  }

  private renderScopeHistoryBar(): void {
    const bar = this.rootEl.querySelector<HTMLElement>('#cl-scope-hist');
    if (!bar) return;
    const list = this.scope.getHistory();
    bar.classList.toggle('hidden', list.length === 0);
    if (list.length === 0) return;
    const activeId = this.scope.getActiveHistoryId();
    bar.innerHTML = `
      <span class="hist-lbl">波形历史:</span>
      <button class="seg-btn ${activeId === null ? 'active' : ''}" data-hist-id="live">实时</button>
      ${list
        .map(
          (h) =>
            `<button class="seg-btn ${activeId === h.id ? 'active' : ''}" data-hist-id="${h.id}" title="捕获于 ${h.capturedAtLabel}">#${h.id} ${h.capturedAtLabel.slice(3)}</button>`
        )
        .join('')}
    `;
    bar.querySelectorAll<HTMLButtonElement>('[data-hist-id]').forEach((b) => {
      b.addEventListener('click', () => {
        const raw = b.dataset.histId!;
        if (raw === 'live') {
          this.scope.viewHistorySnapshot(null);
          this.scopeCfg.running = true;
        } else {
          this.scope.viewHistorySnapshot(Number(raw));
          this.scopeCfg.running = false;
        }
        const runBtn = this.rootEl.querySelector<HTMLButtonElement>('#cl-scope-run');
        if (runBtn) {
          runBtn.classList.toggle('active', this.scopeCfg.running);
          runBtn.textContent = this.scopeCfg.running ? 'RUN' : 'HOLD';
        }
        this.scope.render(this.scopeCfg, this.scopeTrigger, this.scopeCursor);
        this.renderScopeHistoryBar();
      });
    });
  }

  private setDmmMode(mode: MultimeterMode): void {
    this.dmm.mode = mode;
    this.dmmModeKnob?.setValue(mode, false);
    this.rootEl.querySelectorAll<HTMLButtonElement>('[data-dmm-mode]').forEach((b) => {
      b.classList.toggle('active', b.dataset.dmmMode === mode);
    });
  }

  private syncPsuInputs(): void {
    (this.rootEl.querySelector('#cl-psu-v') as HTMLInputElement).value = String(this.psu.targetVoltage);
    (this.rootEl.querySelector('#cl-psu-i') as HTMLInputElement).value = String(this.psu.currentLimit);
    this.rootEl.querySelector('#cl-psu-v-label')!.textContent = `${this.psu.targetVoltage.toFixed(1)} V`;
    this.rootEl.querySelector('#cl-psu-i-label')!.textContent = `${this.psu.currentLimit.toFixed(2)} A`;
    const btn = this.rootEl.querySelector<HTMLButtonElement>('#cl-psu-power')!;
    btn.classList.toggle('active', this.psu.enabled);
    btn.textContent = this.psu.enabled ? 'ON' : 'OFF';
  }

  private syncSigGenInputs(): void {
    (this.rootEl.querySelector('#cl-gen-f') as HTMLInputElement).value = String(this.sigGen.frequency);
    (this.rootEl.querySelector('#cl-gen-a') as HTMLInputElement).value = String(this.sigGen.amplitude);
    (this.rootEl.querySelector('#cl-gen-o') as HTMLInputElement).value = String(this.sigGen.dcOffset);
    (this.rootEl.querySelector('#cl-gen-d') as HTMLInputElement).value = String(this.sigGen.dutyCycle);
    this.rootEl.querySelector('#cl-gen-f-label')!.textContent = `${this.sigGen.frequency.toFixed(1)} Hz`;
    this.rootEl.querySelector('#cl-gen-a-label')!.textContent =
      this.sigGen.amplitude < 0.5
        ? `${Math.round(this.sigGen.amplitude * 1000)} mV`
        : `${this.sigGen.amplitude.toFixed(2)} V`;
    this.rootEl.querySelector('#cl-gen-o-label')!.textContent = `${this.sigGen.dcOffset.toFixed(1)} V`;
    this.rootEl.querySelector('#cl-gen-d-label')!.textContent = `${this.sigGen.dutyCycle}%`;
    this.rootEl.querySelectorAll<HTMLButtonElement>('[data-wave]').forEach((b) => {
      b.classList.toggle('active', b.dataset.wave === this.sigGen.waveform);
    });
    const btn = this.rootEl.querySelector<HTMLButtonElement>('#cl-gen-power')!;
    btn.classList.toggle('active', this.sigGen.enabled);
    btn.textContent = this.sigGen.enabled ? 'ON' : 'OFF';
  }

  private bindUiEvents(): void {
    const leftPanel = this.rootEl.querySelector<HTMLElement>('#cl-panel-left')!;
    this.rootEl.querySelector('#cl-collapse-left')!.addEventListener('click', () => {
      leftPanel.classList.toggle('collapsed');
      window.dispatchEvent(new Event('resize'));
    });

    const rightPanel = this.rootEl.querySelector<HTMLElement>('#cl-inspector-right')!;
    this.rootEl.querySelector('#cl-collapse-right')?.addEventListener('click', () => {
      rightPanel.classList.toggle('collapsed');
      window.dispatchEvent(new Event('resize'));
    });

    // Dual View Switcher (3D Workbench ⇄ 2D Standard Schematic sharing same document & solver)
    this.rootEl.querySelector('#cl-btn-view-3d')?.addEventListener('click', () => this.setViewMode('3d'));
    this.rootEl.querySelector('#cl-btn-view-2d')?.addEventListener('click', () => this.setViewMode('2d'));

    // Left drawer tabs
    this.rootEl.querySelectorAll<HTMLButtonElement>('[data-left-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const t = btn.dataset.leftTab!;
        this.rootEl.querySelectorAll('[data-left-tab]').forEach((b) => b.classList.toggle('active', b === btn));
        this.rootEl.querySelectorAll<HTMLElement>('[data-left-pane]').forEach((p) => {
          p.classList.toggle('active', p.dataset.leftPane === t);
        });
      });
    });

    // Multi-Window Floating Instrument Launcher (open multiple instruments simultaneously!)
    this.rootEl.querySelectorAll<HTMLButtonElement>('[data-open-tool]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.openTool as FloatingToolId;
        const opened = this.winMgr.toggle(id);
        this.syncLauncherActiveStates();
        if (opened && id === 'analysis') this.refreshAnalysisPanel();
        if (opened && id === 'manual') this.refreshManualFormulaTable(this.lastSnap);
      });
    });

    this.rootEl.querySelector('#cl-btn-close-all-inst')?.addEventListener('click', () => {
      this.winMgr.closeAll();
      this.syncLauncherActiveStates();
    });

    // Scope CH1 / CH2 Independent Enable Switches
    const ch1Btn = this.rootEl.querySelector<HTMLButtonElement>('#cl-scope-ch1-on');
    ch1Btn?.addEventListener('click', () => {
      const next = !this.scope.isChannelEnabled(1);
      this.scope.setChannelEnabled(1, next);
      ch1Btn.classList.toggle('active', next);
      this.scope.render(this.scopeCfg, this.scopeTrigger, this.scopeCursor);
    });
    const ch2Btn = this.rootEl.querySelector<HTMLButtonElement>('#cl-scope-ch2-on');
    ch2Btn?.addEventListener('click', () => {
      const next = !this.scope.isChannelEnabled(2);
      this.scope.setChannelEnabled(2, next);
      ch2Btn.classList.toggle('active', next);
      this.scope.render(this.scopeCfg, this.scopeTrigger, this.scopeCursor);
    });

    // DMM Auto/Manual Range & Physical Banana Jacks
    const autoRangeBtn = this.rootEl.querySelector<HTMLButtonElement>('#cl-dmm-auto-range');
    const manRangeSel = this.rootEl.querySelector<HTMLSelectElement>('#cl-dmm-man-range');
    autoRangeBtn?.addEventListener('click', () => {
      const nextMan = this.dmm.rangeMode !== 'manual';
      this.dmm.rangeMode = nextMan ? 'manual' : 'auto';
      autoRangeBtn.classList.toggle('active', !nextMan);
      autoRangeBtn.textContent = nextMan ? '手动量程' : '自动量程';
      manRangeSel?.classList.toggle('hidden', !nextMan);
      const rb = this.rootEl.querySelector('#cl-dmm-range-badge');
      if (rb) rb.textContent = nextMan ? `MANUAL ${this.dmm.manualRangeMax ?? 20}V` : 'AUTO RANGE';
    });
    manRangeSel?.addEventListener('change', () => {
      this.dmm.manualRangeMax = Number(manRangeSel.value);
      const rb = this.rootEl.querySelector('#cl-dmm-range-badge');
      if (rb) rb.textContent = `MANUAL ${this.dmm.manualRangeMax}V`;
    });
    this.rootEl.querySelectorAll<HTMLButtonElement>('[data-dmm-jack]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const j = btn.dataset.dmmJack!;
        if (j === 'com') return;
        this.dmm.activeJack = j as 'vohm' | 'ma' | '10a';
        this.rootEl.querySelectorAll<HTMLButtonElement>('[data-dmm-jack]').forEach((b) => {
          if (b.dataset.dmmJack === 'com') return;
          b.classList.toggle('active-jack', b.dataset.dmmJack === j);
        });
        this.audio.playSwitchClick(true);
      });
    });

    // Scope V-Pos / H-Pos / Trigger Source controls (2-way synced with Hardware Knobs)
    const bindScopeOffset = (sel: string, lblSel: string, key: 'ch1OffsetDiv' | 'ch2OffsetDiv' | 'hOffsetDiv') => {
      this.rootEl.querySelector<HTMLInputElement>(sel)?.addEventListener('input', (e) => {
        const val = Number((e.target as HTMLInputElement).value);
        this.scopeCfg[key] = val;
        const l = this.rootEl.querySelector(lblSel);
        if (l) l.textContent = val.toFixed(1);
        if (key === 'ch1OffsetDiv') this.scopeO1Knob?.setValue(val, false);
        else if (key === 'ch2OffsetDiv') this.scopeO2Knob?.setValue(val, false);
        else this.scopeOhKnob?.setValue(val, false);
        this.scope.render(this.scopeCfg, this.scopeTrigger, this.scopeCursor);
      });
    };
    bindScopeOffset('#cl-scope-o1', '#cl-scope-o1-lbl', 'ch1OffsetDiv');
    bindScopeOffset('#cl-scope-o2', '#cl-scope-o2-lbl', 'ch2OffsetDiv');
    bindScopeOffset('#cl-scope-oh', '#cl-scope-oh-lbl', 'hOffsetDiv');

    const trigSrcBtn = this.rootEl.querySelector<HTMLButtonElement>('#cl-trig-src');
    trigSrcBtn?.addEventListener('click', () => {
      this.scopeTrigger.source = this.scopeTrigger.source === 'ch1' ? 'ch2' : 'ch1';
      trigSrcBtn.textContent = this.scopeTrigger.source.toUpperCase();
    });

    // Stop & Slow-Motion Speed Selector
    this.rootEl.querySelector('#cl-btn-stop')?.addEventListener('click', () => {
      this.running = false;
      this.engine.setSimRunning(false);
      this.solver.reset();
      this.scope.clear();
      const rb = this.rootEl.querySelector<HTMLButtonElement>('#cl-btn-run');
      if (rb) {
        rb.classList.remove('active');
        rb.innerHTML = `${icon('play', 11)} 启动`;
      }
      const hdrBadge = document.getElementById('hdr-sim-status');
      const hdrTxt = document.getElementById('hdr-sim-text');
      hdrBadge?.classList.add('paused');
      if (hdrTxt) hdrTxt.textContent = '已停止';
    });
    this.rootEl.querySelector<HTMLSelectElement>('#cl-wire-style')?.addEventListener('change', (e) => {
      const mode = (e.target as HTMLSelectElement).value as WireDisplayMode;
      this.engine.setWireDisplayMode(mode);
      this.refreshRightInspector();
    });

    this.rootEl.querySelector<HTMLSelectElement>('#cl-sim-speed')?.addEventListener('change', (e) => {
      this.simSpeed = Number((e.target as HTMLSelectElement).value) || 1.0;
    });

    // Stage 6: Teaching Mode Switcher (Study / Free / Exam) + Local Learning Profile Modal
    this.rootEl.querySelectorAll<HTMLButtonElement>('[data-tmode]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.setTeachingMode(btn.dataset.tmode as TeachingMode);
      });
    });
    this.rootEl.querySelector('#cl-btn-profile')?.addEventListener('click', () => {
      this.profileModal.open('overview');
    });

    // Component Knowledge Encyclopedia Modal trigger
    this.rootEl.querySelector('#cl-btn-knowledge')?.addEventListener('click', () => {
      const selId = this.engine.getSelectedCompId();
      const selComp = selId ? this.engine.getDocument().components.find((c) => c.id === selId) : null;
      this.knowledgeModal.open(selComp?.type ?? 'resistor');
    });

    // Sound Mute Toggle
    const soundBtn = this.rootEl.querySelector<HTMLButtonElement>('#cl-btn-sound')!;
    soundBtn.addEventListener('click', () => {
      const nextMuted = !this.audio.isMuted();
      this.audio.setMuted(nextMuted);
      soundBtn.classList.toggle('active', !nextMuted);
    });

    // Library search & filters
    this.rootEl.querySelector<HTMLInputElement>('#cl-lib-search')!.addEventListener('input', (e) => {
      this.searchQuery = (e.target as HTMLInputElement).value;
      this.renderLibrary();
    });
    this.rootEl.querySelectorAll<HTMLButtonElement>('[data-cat]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.activeCategoryFilter = btn.dataset.cat as ComponentCategory | 'all' | 'favorites' | 'recent';
        this.rootEl.querySelectorAll('[data-cat]').forEach((b) => b.classList.toggle('active', b === btn));
        this.renderLibrary();
      });
    });

    // Probe placement
    this.rootEl.querySelectorAll<HTMLButtonElement>('[data-place-probe]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const slot = btn.dataset.placeProbe as Exclude<ProbeTargetSlot, null>;
        this.engine.setPendingProbeSlot(slot);
        this.probeBannerEl.classList.remove('hidden');
      });
    });
    this.rootEl.querySelector('#cl-cancel-probe')!.addEventListener('click', () => {
      this.engine.setPendingProbeSlot(null);
      this.probeBannerEl.classList.add('hidden');
    });

    // DMM / Scope / PSU / SigGen bindings
    this.rootEl.querySelectorAll<HTMLButtonElement>('[data-dmm-mode]').forEach((b) => {
      b.addEventListener('click', () => this.setDmmMode(b.dataset.dmmMode as MultimeterMode));
    });
    this.rootEl.querySelector('#cl-dmm-clear')!.addEventListener('click', () => {
      this.dmm.redProbe = null;
      this.dmm.blackProbe = null;
      this.dmmHistory.length = 0;
      this.syncProbesTo3D();
    });

    // Electude-style 1-Click Black Lead to Chassis Ground (GND)!
    this.rootEl.querySelector('#cl-dmm-gnd')!.addEventListener('click', () => {
      const doc = this.engine.getDocument();
      const gndComp = doc.components.find((c) => c.type === 'ground');
      const srcComp = doc.components.find(
        (c) => c.type === 'battery' || c.type === 'dc_source' || c.type === 'bench_psu'
      );
      if (gndComp) {
        this.dmm.blackProbe = { kind: 'pin', componentId: gndComp.id, pinId: 'gnd' };
      } else if (srcComp) {
        this.dmm.blackProbe = { kind: 'pin', componentId: srcComp.id, pinId: 'neg' };
      }
      this.syncProbesTo3D();
      this.audio.playWireSnap();
    });

    // Experiment category filters
    this.rootEl.querySelectorAll<HTMLButtonElement>('[data-exp-cat]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.activeExpCategoryFilter = btn.dataset.expCat ?? 'all';
        this.rootEl.querySelectorAll('[data-exp-cat]').forEach((b) => b.classList.toggle('active', b === btn));
        this.renderExperimentList();
      });
    });

    // Signal generator quick amplitude presets (supports 20mV small-signal BJT labs!)
    this.rootEl.querySelectorAll<HTMLButtonElement>('[data-gen-amp]').forEach((b) => {
      b.addEventListener('click', () => {
        this.sigGen.amplitude = Number(b.dataset.genAmp);
        this.syncSigGenInputs();
      });
    });

    // Challenge Category Filter Chips
    this.rootEl.querySelectorAll<HTMLButtonElement>('[data-ch-filter]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.challengeFilter = btn.dataset.chFilter as ChallengeFilter;
        this.rootEl.querySelectorAll('[data-ch-filter]').forEach((b) => b.classList.toggle('active', b === btn));
        this.renderChallengeList();
      });
    });

    this.rootEl.querySelector('#cl-dmm-reset-fuse')?.addEventListener('click', () => {
      this.dmmFuseBlown = false;
      this.audio.playSwitchClick(true);
      if (this.lastSnap) this.refreshInstrumentReadouts(this.lastSnap);
    });

    const scopeRunBtn = this.rootEl.querySelector<HTMLButtonElement>('#cl-scope-run')!;
    scopeRunBtn.addEventListener('click', () => {
      this.scopeCfg.running = !this.scopeCfg.running;
      if (this.scopeCfg.running) this.scope.viewHistorySnapshot(null);
      scopeRunBtn.classList.toggle('active', this.scopeCfg.running);
      scopeRunBtn.textContent = this.scopeCfg.running ? 'RUN' : 'HOLD';
      this.renderScopeHistoryBar();
    });
    this.rootEl.querySelector('#cl-scope-snap')?.addEventListener('click', () => {
      this.scope.captureHistory(this.scopeCfg);
      this.audio.playSwitchClick(true);
      this.renderScopeHistoryBar();
    });
    const curBtn = this.rootEl.querySelector<HTMLButtonElement>('#cl-scope-cursor-btn');
    const curBox = this.rootEl.querySelector<HTMLElement>('#cl-scope-cursor-box');
    curBtn?.addEventListener('click', () => {
      this.scopeCursor.enabled = !this.scopeCursor.enabled;
      curBtn.classList.toggle('active', this.scopeCursor.enabled);
      curBox?.classList.toggle('hidden', !this.scopeCursor.enabled);
      this.scope.render(this.scopeCfg, this.scopeTrigger, this.scopeCursor);
    });
    const bindCur = (id: string, key: 't1Norm' | 't2Norm' | 'v1Norm' | 'v2Norm') => {
      this.rootEl.querySelector<HTMLInputElement>(id)?.addEventListener('input', (e) => {
        this.scopeCursor[key] = Number((e.target as HTMLInputElement).value);
        this.scope.render(this.scopeCfg, this.scopeTrigger, this.scopeCursor);
      });
    };
    bindCur('#cl-cur-t1', 't1Norm');
    bindCur('#cl-cur-t2', 't2Norm');
    bindCur('#cl-cur-v1', 'v1Norm');
    bindCur('#cl-cur-v2', 'v2Norm');

    const trigOnBtn = this.rootEl.querySelector<HTMLButtonElement>('#cl-trig-on');
    trigOnBtn?.addEventListener('click', () => {
      this.scopeTrigger.enabled = !this.scopeTrigger.enabled;
      trigOnBtn.classList.toggle('active', this.scopeTrigger.enabled);
      trigOnBtn.textContent = this.scopeTrigger.enabled ? '触发ON' : '自由滚';
    });
    const trigSlopeBtn = this.rootEl.querySelector<HTMLButtonElement>('#cl-trig-slope');
    trigSlopeBtn?.addEventListener('click', () => {
      this.scopeTrigger.slope = this.scopeTrigger.slope === 'rising' ? 'falling' : 'rising';
      trigSlopeBtn.textContent = this.scopeTrigger.slope === 'rising' ? '↑上升' : '↓下降';
    });
    this.rootEl.querySelector<HTMLInputElement>('#cl-trig-lvl')?.addEventListener('input', (e) => {
      this.scopeTrigger.levelV = Number((e.target as HTMLInputElement).value);
      const lbl = this.rootEl.querySelector('#cl-trig-lbl');
      if (lbl) lbl.textContent = `${this.scopeTrigger.levelV.toFixed(1)}V`;
      this.scopeTrigKnob?.setValue(this.scopeTrigger.levelV, false);
      this.scope.render(this.scopeCfg, this.scopeTrigger, this.scopeCursor);
    });

    this.rootEl.querySelector<HTMLSelectElement>('#cl-scope-tb')!.addEventListener('change', (e) => {
      const v = Number((e.target as HTMLSelectElement).value);
      this.scopeCfg.timebaseMsPerDiv = v;
      this.scopeTbKnob?.setValue(v, false);
    });
    this.rootEl.querySelector<HTMLSelectElement>('#cl-scope-v1')!.addEventListener('change', (e) => {
      const v = Number((e.target as HTMLSelectElement).value);
      this.scopeCfg.ch1VPerDiv = v;
      this.scopeV1Knob?.setValue(v, false);
    });
    this.rootEl.querySelector<HTMLSelectElement>('#cl-scope-v2')!.addEventListener('change', (e) => {
      const v = Number((e.target as HTMLSelectElement).value);
      this.scopeCfg.ch2VPerDiv = v;
      this.scopeV2Knob?.setValue(v, false);
    });
    this.rootEl.querySelector('#cl-scope-clear')!.addEventListener('click', () => {
      this.scope.clear();
      this.renderScopeHistoryBar();
    });

    this.rootEl.querySelector('#cl-psu-power')!.addEventListener('click', () => {
      this.psu.enabled = !this.psu.enabled;
      this.syncPsuInputs();
    });
    this.rootEl.querySelector<HTMLInputElement>('#cl-psu-v')!.addEventListener('input', (e) => {
      this.psu.targetVoltage = Number((e.target as HTMLInputElement).value);
      this.syncPsuInputs();
    });
    this.rootEl.querySelector<HTMLInputElement>('#cl-psu-i')!.addEventListener('input', (e) => {
      this.psu.currentLimit = Number((e.target as HTMLInputElement).value);
      this.syncPsuInputs();
    });

    this.rootEl.querySelector('#cl-gen-power')!.addEventListener('click', () => {
      this.sigGen.enabled = !this.sigGen.enabled;
      this.syncSigGenInputs();
    });
    this.rootEl.querySelectorAll<HTMLButtonElement>('[data-wave]').forEach((b) => {
      b.addEventListener('click', () => {
        this.sigGen.waveform = b.dataset.wave as WaveformType;
        this.syncSigGenInputs();
      });
    });
    this.rootEl.querySelector<HTMLInputElement>('#cl-gen-f')!.addEventListener('input', (e) => {
      this.sigGen.frequency = Number((e.target as HTMLInputElement).value);
      this.syncSigGenInputs();
    });
    this.rootEl.querySelector<HTMLInputElement>('#cl-gen-a')!.addEventListener('input', (e) => {
      this.sigGen.amplitude = Number((e.target as HTMLInputElement).value);
      this.syncSigGenInputs();
    });
    this.rootEl.querySelector<HTMLInputElement>('#cl-gen-o')!.addEventListener('input', (e) => {
      this.sigGen.dcOffset = Number((e.target as HTMLInputElement).value);
      this.syncSigGenInputs();
    });
    this.rootEl.querySelector<HTMLInputElement>('#cl-gen-d')!.addEventListener('input', (e) => {
      this.sigGen.dutyCycle = Number((e.target as HTMLInputElement).value);
      this.syncSigGenInputs();
    });

    // Bottom Dock Controls
    const runBtn = this.rootEl.querySelector<HTMLButtonElement>('#cl-btn-run')!;
    runBtn.addEventListener('click', () => {
      this.running = !this.running;
      this.engine.setSimRunning(this.running);
      runBtn.classList.toggle('active', this.running);
      runBtn.innerHTML = this.running
        ? `${icon('pause', 11)} 运行`
        : `${icon('play', 11)} 暂停`;
      const hdrBadge = document.getElementById('hdr-sim-status');
      const hdrTxt = document.getElementById('hdr-sim-text');
      hdrBadge?.classList.toggle('paused', !this.running);
      if (hdrTxt) hdrTxt.textContent = this.running ? '仿真运行' : '已暂停';
    });
    this.rootEl.querySelector('#cl-btn-reset-sim')!.addEventListener('click', () => {
      this.solver.reset();
      if (this.activeExperiment.prechargeDC) {
        this.solver.prechargeCapacitorsToDC(this.engine.getDocument(), this.psu, this.sigGen);
      }
      this.scope.clear();
    });
    this.rootEl.querySelector('#cl-btn-undo')!.addEventListener('click', () => {
      if (this.engine.undo()) this.audio.playSwitchClick(false);
    });
    this.rootEl.querySelector('#cl-btn-redo')!.addEventListener('click', () => {
      if (this.engine.redo()) this.audio.playSwitchClick(true);
    });
    this.rootEl.querySelector('#cl-btn-viewmode')!.addEventListener('click', () => {
      this.engine.setTopDownMode(!this.engine.isTopDownMode());
    });
    this.rootEl.querySelector('#cl-btn-wire-mode')!.addEventListener('click', () => {
      this.engine.setWireMode(!this.engine.isWireMode());
      this.audio.playSwitchClick(this.engine.isWireMode());
    });
    this.rootEl.querySelector('#cl-btn-cam-reset')!.addEventListener('click', () => {
      this.engine.resetCamera();
    });

    this.rootEl.querySelectorAll<HTMLButtonElement>('[data-flow]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.engine.setFlowMode(btn.dataset.flow as CurrentFlowMode);
        this.rootEl.querySelectorAll('[data-flow]').forEach((b) => b.classList.toggle('active', b === btn));
      });
    });

    const heatBtn = this.rootEl.querySelector<HTMLButtonElement>('#cl-btn-heatmap')!;
    heatBtn.addEventListener('click', () => {
      this.voltageHeatmap = !this.voltageHeatmap;
      heatBtn.classList.toggle('active', this.voltageHeatmap);
      this.engine.setVoltageHeatmap(this.voltageHeatmap);
    });

    const tagsBtn = this.rootEl.querySelector<HTMLButtonElement>('#cl-btn-tags')!;
    tagsBtn.addEventListener('click', () => {
      this.labelsOn = !this.labelsOn;
      tagsBtn.classList.toggle('active', this.labelsOn);
      this.engine.setLabelsVisible(this.labelsOn);
    });

    this.rootEl.querySelectorAll<HTMLButtonElement>('[data-wire-color]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.engine.setActiveWireColor(btn.dataset.wireColor!);
        this.rootEl.querySelectorAll('[data-wire-color]').forEach((b) => b.classList.toggle('active', b === btn));
      });
    });

    const bbBtn = this.rootEl.querySelector<HTMLButtonElement>('#cl-btn-breadboard')!;
    const bbXrayBtn = this.rootEl.querySelector<HTMLButtonElement>('#cl-btn-bb-xray')!;
    bbBtn.addEventListener('click', () => {
      const next = !this.engine.getDocument().breadboardEnabled;
      this.engine.setBreadboardEnabled(next);
      this.syncBreadboardButtons(next);
    });
    bbXrayBtn.addEventListener('click', () => {
      const next = !this.engine.breadboard.isXray();
      this.engine.setBreadboardXray(next);
      bbXrayBtn.classList.toggle('active', next);
    });

    this.rootEl.querySelector('#cl-btn-rotate')!.addEventListener('click', () => this.engine.rotateSelected());
    this.rootEl.querySelector('#cl-btn-dup')!.addEventListener('click', () => this.engine.duplicateSelected());
    this.rootEl.querySelector('#cl-btn-del')!.addEventListener('click', () => this.engine.deleteSelected());
    this.rootEl.querySelector('#cl-btn-clear')!.addEventListener('click', () => {
      this.solver.reset();
      this.scope.clear();
      this.engine.clearWorkbench();
    });

    this.rootEl.querySelector('#cl-btn-save')!.addEventListener('click', () => {
      const doc = this.engine.getDocument();
      const json = JSON.stringify(doc, null, 2);
      try { localStorage.setItem(STORAGE_KEY, json); } catch { /* ignore */ }
      const blob = new Blob([json], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${doc.name || 'autolab-circuit'}.json`;
      a.click();
      URL.revokeObjectURL(url);
    });

    const fileInput = this.rootEl.querySelector<HTMLInputElement>('#cl-file-input')!;
    this.rootEl.querySelector('#cl-btn-load')!.addEventListener('click', () => fileInput.click());
    fileInput.addEventListener('change', async () => {
      const file = fileInput.files?.[0];
      if (!file) return;
      try {
        const parsed = JSON.parse(await file.text()) as CircuitDocument;
        if (parsed && Array.isArray(parsed.components) && Array.isArray(parsed.wires)) {
          this.solver.reset();
          this.scope.clear();
          this.engine.loadDocument(parsed);
          this.syncBreadboardButtons(Boolean(parsed.breadboardEnabled));
        }
      } catch { /* ignore */ }
      fileInput.value = '';
    });

    window.addEventListener('keydown', (e) => {
      if (this.rootEl.classList.contains('hidden')) return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) this.engine.redo();
        else this.engine.undo();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        this.engine.redo();
      } else if (e.key === 'r' || e.key === 'R') {
        this.engine.rotateSelected();
      } else if (e.key === 'w' || e.key === 'W') {
        this.engine.setWireMode(!this.engine.isWireMode());
        this.audio.playSwitchClick(this.engine.isWireMode());
      } else if (e.key === 'v' || e.key === 'V') {
        this.engine.setTopDownMode(!this.engine.isTopDownMode());
      } else if (e.key === 'Delete' || e.key === 'Backspace') {
        this.engine.deleteSelected();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'd') {
        e.preventDefault();
        this.engine.duplicateSelected();
      } else if (e.key === 'Escape') {
        const cancelledActive = this.engine.cancelWiring();
        if (!cancelledActive && this.engine.isWireMode()) {
          this.engine.setWireMode(false);
        }
        this.engine.setPendingProbeSlot(null);
        this.probeBannerEl.classList.add('hidden');
      }
    });
  }
}
