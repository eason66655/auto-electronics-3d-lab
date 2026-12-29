import { ANALOG_EXPERIMENTS_CATALOG } from './analogExperimentsCatalog';
import { EXPERIMENTS_CATALOG } from './experimentsCatalog';
import type { ExperimentSpec } from '../types';

/** Complete 28-experiment catalog (01–14 Core & Automotive + 15–28 Analog & Digital Electronics) */
export const ALL_EXPERIMENTS: ExperimentSpec[] = [
  ...EXPERIMENTS_CATALOG,
  ...ANALOG_EXPERIMENTS_CATALOG,
];

export const EXPERIMENT_CATEGORIES = [
  '全部',
  '基础直流电路',
  '动态暂态电路',
  '半导体器件',
  '功率驱动',
  '集成电路与运放',
  '汽车电子专项',
  '模拟电子技术',
  '电源与整流滤波',
  '数字电子技术',
] as const;
