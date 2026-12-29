import './styles/tokens.css';
import './styles/main.css';
import './styles/industrial-v31.css';
import type { CircuitLabController } from './circuits/ui/CircuitLabController';
import { LabEngine } from './engine/LabEngine';
import { autoSound } from './game/AutoSoundEngine';
import { CareerModal } from './game/CareerModal';
import { garageCareer } from './game/GarageCareer';
import { repairJuice } from './game/RepairJuiceFX';
import type { CanLabController } from './systems/canbus/CanLabController';
import type { ChassisLabController } from './systems/chassis/ChassisLabController';
import { EMSSystem } from './systems/ems/EMSSystem';
import type { PowerLabController } from './systems/power/PowerLabController';
import type { SystemId } from './types/lab';
import { icon } from './ui/icons';
import { attachPanelResizer } from './ui/PanelResizer';
import { SettingsModal } from './ui/SettingsModal';
import { UIController } from './ui/UIController';
import { workspaceSettings } from './ui/WorkspaceSettings';

function bootstrap(): void {
  const viewport = document.getElementById('viewport-container');
  const labelLayer = document.getElementById('label-layer');
  const powerRoot = document.getElementById('power-lab-workspace');
  const chassisRoot = document.getElementById('chassis-lab-workspace');
  const circuitRoot = document.getElementById('circuit-lab-workspace');
  const canRoot = document.getElementById('can-lab-workspace');
  if (!viewport || !labelLayer || !powerRoot || !chassisRoot || !circuitRoot || !canRoot) {
    throw new Error('Missing required viewport or lab DOM containers');
  }

  let currentSys: SystemId = 'ems';
  let ui: UIController | null = null;
  let powerLab: PowerLabController | null = null;
  let chassisLab: ChassisLabController | null = null;
  let circuitLab: CircuitLabController | null = null;
  let canLab: CanLabController | null = null;

  const engine = new LabEngine(viewport, labelLayer, {
    onSelectPart: (partId) => ui?.handlePartSelected(partId),
    onHoverPart: (partId, x, y) => ui?.handlePartHovered(partId, x, y),
  });

  // On-demand lazy module loaders (improves first-load speed & laptop memory usage)
  let powerInit: Promise<PowerLabController> | null = null;
  let chassisInit: Promise<ChassisLabController> | null = null;
  let circuitInit: Promise<CircuitLabController> | null = null;
  let canInit: Promise<CanLabController> | null = null;

  const ensurePowerLab = (): Promise<PowerLabController> => {
    if (powerLab) return Promise.resolve(powerLab);
    if (!powerInit) {
      powerInit = import('./systems/power/PowerLabController').then((m) => {
        powerLab = new m.PowerLabController(powerRoot);
        return powerLab;
      });
    }
    return powerInit;
  };
  const ensureChassisLab = (): Promise<ChassisLabController> => {
    if (chassisLab) return Promise.resolve(chassisLab);
    if (!chassisInit) {
      chassisInit = import('./systems/chassis/ChassisLabController').then((m) => {
        chassisLab = new m.ChassisLabController(chassisRoot);
        return chassisLab;
      });
    }
    return chassisInit;
  };
  const ensureCircuitLab = (): Promise<CircuitLabController> => {
    if (circuitLab) return Promise.resolve(circuitLab);
    if (!circuitInit) {
      circuitInit = import('./circuits/ui/CircuitLabController').then((m) => {
        circuitLab = new m.CircuitLabController(circuitRoot);
        return circuitLab;
      });
    }
    return circuitInit;
  };
  const ensureCanLab = (): Promise<CanLabController> => {
    if (canLab) return Promise.resolve(canLab);
    if (!canInit) {
      canInit = import('./systems/canbus/CanLabController').then((m) => {
        canLab = new m.CanLabController(canRoot);
        return canLab;
      });
    }
    return canInit;
  };

  // Load Module 1: Engine Electronic Control System (EMS)
  const ems = new EMSSystem(engine);
  ui = new UIController(engine, ems, (sysId) => {
    currentSys = sysId;
    engine.setPaused(sysId !== 'ems');
    ems.setSoundActive(sysId === 'ems');
    powerLab?.setActive(false);
    chassisLab?.setActive(false);
    circuitLab?.setActive(false);
    canLab?.setActive(false);

    if (sysId === 'power') {
      void ensurePowerLab().then((lab) => {
        if (currentSys !== 'power') return;
        lab.setActive(true);
        lab.syncThermal();
      });
    } else if (sysId === 'chassis') {
      void ensureChassisLab().then((lab) => {
        if (currentSys !== 'chassis') return;
        lab.setActive(true);
        lab.syncThermal();
      });
    } else if (sysId === 'circuits') {
      void ensureCircuitLab().then((lab) => {
        if (currentSys !== 'circuits') return;
        lab.setActive(true);
      });
    } else if (sysId === 'canbus') {
      void ensureCanLab().then((lab) => {
        if (currentSys !== 'canbus') return;
        lab.setActive(true);
        lab.syncThermal();
      });
    } else {
      ems.syncThermalGlow();
    }
  });

  // AutoShop Career Dispatch, Equipment Shop & Badges Modal
  const careerModal = new CareerModal({
    onAcceptTicket: (bay, orderId) => {
      ui?.switchToSystem(bay);
      if (bay === 'ems') ui?.launchWorkOrderById(orderId);
      else if (bay === 'power') void ensurePowerLab().then((l) => l.launchWorkOrderById(orderId));
      else if (bay === 'chassis') void ensureChassisLab().then((l) => l.launchWorkOrderById(orderId));
      else if (bay === 'circuits') void ensureCircuitLab().then((l) => l.launchChallengeById(orderId));
      else if (bay === 'canbus') void ensureCanLab().then((l) => l.launchWorkOrderById(orderId));
    },
  });

  // Sync Top-Header Career Pill, Sound Toggle, OBD Scanner & FLIR Thermal Controls
  const hdrCareerText = document.getElementById('hdr-career-text');
  const btnThermal = document.getElementById('btn-global-thermal');
  const btnObd = document.getElementById('btn-global-obd');
  const btnSound = document.getElementById('btn-global-sound');

  const syncHeaderCareerUi = () => {
    const r = garageCareer.getRank();
    const cash = garageCareer.getCash();
    const crown = garageCareer.hasUpgrade('master_bay') ? '👑' : '';
    if (hdrCareerText) hdrCareerText.textContent = `${crown}Lv.${r.lv} · ¥${cash} · 派单`;
    if (btnThermal) {
      btnThermal.dataset.active = String(garageCareer.isThermalOn());
      btnThermal.classList.toggle('locked-tool', !garageCareer.hasUpgrade('thermal_cam'));
    }
    if (btnObd) {
      btnObd.classList.toggle('locked-tool', !garageCareer.hasUpgrade('obd_pro'));
    }
    if (btnSound) {
      const muted = autoSound.isMuted();
      btnSound.innerHTML = icon(muted ? 'volumeX' : 'volume2', 13);
      btnSound.dataset.active = String(!muted);
    }
  };
  garageCareer.subscribe(syncHeaderCareerUi);
  syncHeaderCareerUi();

  document.getElementById('btn-open-career')?.addEventListener('click', () => careerModal.open('dispatch'));

  btnSound?.addEventListener('click', () => {
    autoSound.toggleMute();
    syncHeaderCareerUi();
  });

  btnThermal?.addEventListener('click', () => {
    if (!garageCareer.hasUpgrade('thermal_cam')) {
      garageCareer.toggleThermal();
      careerModal.open('shop');
      return;
    }
    garageCareer.toggleThermal();
    syncHeaderCareerUi();
  });

  btnObd?.addEventListener('click', () => {
    if (!garageCareer.hasUpgrade('obd_pro')) {
      autoSound.playWrongBuzz();
      repairJuice.toast('🔍 需要先解锁专业 OBD-II 故障扫描仪', '在「🛒 装备商店」花费 ¥500 即可解锁全工位一键读码', 'rose');
      careerModal.open('shop');
      return;
    }
    if (currentSys === 'ems') ui?.runObdScan();
    else if (currentSys === 'power') powerLab?.runObdScan();
    else if (currentSys === 'chassis') chassisLab?.runObdScan();
    else if (currentSys === 'canbus') canLab?.runObdScan();
    else {
      autoSound.playObdScan();
      repairJuice.toast('🔍 电路实验台提示', '请使用工作台右上角「诊断」或万用表进行电路排查', 'cyan');
    }
  });

  // Stage 7: Focus Experiment Mode & Fullscreen Lab View (auto-resizes all Three.js canvases)
  const btnFocus = document.getElementById('btn-focus-mode');
  const btnExitFocus = document.getElementById('btn-exit-focus');
  const focusPill = document.getElementById('focus-exit-pill');
  const btnFs = document.getElementById('btn-fullscreen');
  const btnFocusFs = document.getElementById('btn-focus-fullscreen');

  const setFocusMode = (enabled: boolean) => {
    document.body.classList.toggle('focus-lab-mode', enabled);
    if (btnFocus) btnFocus.dataset.active = String(enabled);
    focusPill?.classList.toggle('hidden', !enabled);
    requestAnimationFrame(() => window.dispatchEvent(new Event('resize')));
    setTimeout(() => window.dispatchEvent(new Event('resize')), 180);
  };

  btnFocus?.addEventListener('click', () => {
    setFocusMode(!document.body.classList.contains('focus-lab-mode'));
  });
  btnExitFocus?.addEventListener('click', () => setFocusMode(false));

  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen?.().catch(() => { /* ignore */ });
    } else {
      document.exitFullscreen?.().catch(() => { /* ignore */ });
    }
  };
  btnFs?.addEventListener('click', toggleFullscreen);
  btnFocusFs?.addEventListener('click', toggleFullscreen);
  document.addEventListener('fullscreenchange', () => {
    const isFs = Boolean(document.fullscreenElement);
    if (btnFs) btnFs.innerHTML = icon(isFs ? 'minimize' : 'maximize', 13);
    if (btnFocusFs) btnFocusFs.textContent = isFs ? '退出全屏' : '全屏';
    requestAnimationFrame(() => window.dispatchEvent(new Event('resize')));
  });

  // V3.1 Industrial Settings Modal, Quick Theme Switcher & Draggable Panel Splitters
  const settingsModal = new SettingsModal();
  document.getElementById('btn-open-settings')?.addEventListener('click', () => settingsModal.toggle());

  const btnTheme = document.getElementById('btn-theme-toggle');
  const syncThemeBtn = () => {
    const isDark = workspaceSettings.get().theme === 'dark';
    if (btnTheme) btnTheme.innerHTML = icon(isDark ? 'sun' : 'moon', 13);
  };
  workspaceSettings.subscribe(syncThemeBtn);
  syncThemeBtn();
  btnTheme?.addEventListener('click', () => {
    const cur = workspaceSettings.get();
    const nextTheme = cur.theme === 'dark' ? 'light' : 'dark';
    workspaceSettings.update({
      theme: nextTheme,
      studioBg: cur.studioBg === 'grid' ? 'grid' : nextTheme,
    });
  });

  const emsLeft = document.getElementById('panel-left');
  const emsRight = document.getElementById('panel-right');
  if (emsLeft) attachPanelResizer(emsLeft, 'left');
  if (emsRight) attachPanelResizer(emsRight, 'right');

  // Pause rendering cleanly when browser tab loses visibility to save laptop CPU/GPU
  document.addEventListener('visibilitychange', () => {
    const hidden = document.hidden;
    engine.setPaused(hidden || currentSys !== 'ems');
    if (hidden) {
      powerLab?.setActive(false);
      chassisLab?.setActive(false);
      circuitLab?.setActive(false);
      canLab?.setActive(false);
    } else {
      if (currentSys === 'power') powerLab?.setActive(true);
      else if (currentSys === 'chassis') chassisLab?.setActive(true);
      else if (currentSys === 'circuits') circuitLab?.setActive(true);
      else if (currentSys === 'canbus') canLab?.setActive(true);
    }
  });

  engine.start();
}

bootstrap();
