import './styles/main.css';
import { CircuitLabController } from './circuits/ui/CircuitLabController';
import { LabEngine } from './engine/LabEngine';
import { CanLabController } from './systems/canbus/CanLabController';
import { ChassisLabController } from './systems/chassis/ChassisLabController';
import { EMSSystem } from './systems/ems/EMSSystem';
import { PowerLabController } from './systems/power/PowerLabController';
import { UIController } from './ui/UIController';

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

  let ui: UIController | null = null;
  let powerLab: PowerLabController | null = null;
  let chassisLab: ChassisLabController | null = null;
  let circuitLab: CircuitLabController | null = null;
  let canLab: CanLabController | null = null;

  const engine = new LabEngine(viewport, labelLayer, {
    onSelectPart: (partId) => ui?.handlePartSelected(partId),
    onHoverPart: (partId, x, y) => ui?.handlePartHovered(partId, x, y),
  });

  // Load Module 1: Engine Electronic Control System (EMS)
  const ems = new EMSSystem(engine);
  ui = new UIController(engine, ems, (sysId) => {
    engine.setPaused(sysId !== 'ems');
    powerLab?.setActive(false);
    chassisLab?.setActive(false);
    circuitLab?.setActive(false);
    canLab?.setActive(false);

    if (sysId === 'power') {
      if (!powerLab) powerLab = new PowerLabController(powerRoot);
      powerLab.setActive(true);
    } else if (sysId === 'chassis') {
      if (!chassisLab) chassisLab = new ChassisLabController(chassisRoot);
      chassisLab.setActive(true);
    } else if (sysId === 'circuits') {
      if (!circuitLab) circuitLab = new CircuitLabController(circuitRoot);
      circuitLab.setActive(true);
    } else if (sysId === 'canbus') {
      if (!canLab) canLab = new CanLabController(canRoot);
      canLab.setActive(true);
    }
  });

  engine.start();
}

bootstrap();
