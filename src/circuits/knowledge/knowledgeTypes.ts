import type { ComponentType } from '../types';

export interface VerifiedPhotoInfo {
  /** Direct Wikimedia Commons thumbnail URL verified via MediaWiki API */
  imageUrl: string;
  /** Wikimedia Commons File description page URL */
  pageUrl: string;
  /** Explicit open license string (CC0 / Public domain / CC BY-SA ...) */
  license: string;
  /** Author / attribution recorded from Commons metadata */
  attribution: string;
  /** Caption describing the physical photo */
  caption: string;
}

export interface PinFunctionItem {
  pinId: string;
  name: string;
  role: string;
  desc: string;
}

export interface CommonModelSpec {
  model: string;
  manufacturer: string;
  specs: string;
  datasheetUrl?: string;
}

export interface FailureModeItem {
  cause: string;
  symptom: string;
}

export type DynamicDemoKind =
  | 'ohms_law'
  | 'rc_charge'
  | 'ecap_polarity'
  | 'rl_choke'
  | 'pot_divider'
  | 'ntc_curve'
  | 'ldr_curve'
  | 'switch_loop'
  | 'fuse_trip'
  | 'relay_coil'
  | 'motor_pwm'
  | 'bulb_glow'
  | 'buzzer_tone'
  | 'diode_iv'
  | 'zener_reg'
  | 'led_limit'
  | 'photodiode_lux'
  | 'bjt_switch'
  | 'mosfet_vgs'
  | 'bridge_wave'
  | 'opamp_gain'
  | 'ne555_astable'
  | 'comp_thresh'
  | 'logic_truth'
  | 'reg_7805'
  | 'mcu_pwm'
  | 'can_diff'
  | 'source_vi'
  | 'ground_ref';

export interface ComponentKnowledgeEntry {
  type: ComponentType;
  cnName: string;
  enName: string;
  categoryLabel: string;
  /** Verified licensed real physical photo; null means honestly marked 待补充 (NEVER AI-generated) */
  realPhoto: VerifiedPhotoInfo | null;
  photoPendingReason?: string;
  pinGuide: PinFunctionItem[];
  internalStructureNote: string;
  plainPrinciple: string;
  keyFormula: string;
  demoKind: DynamicDemoKind;
  demoTitle: string;
  commonModels: CommonModelSpec[];
  autoApplications: string[];
  dmmTestSteps: string[];
  failureModes: FailureModeItem[];
}
