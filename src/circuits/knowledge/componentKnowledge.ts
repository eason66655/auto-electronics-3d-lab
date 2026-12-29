import type { ComponentType } from '../types';
import { BASIC_KNOWLEDGE } from './knowledgeBasic';
import { SEMI_IC_POWER_KNOWLEDGE } from './knowledgeSemiIcPower';
import type { ComponentKnowledgeEntry } from './knowledgeTypes';

export type {
  CommonModelSpec,
  ComponentKnowledgeEntry,
  DynamicDemoKind,
  FailureModeItem,
  PinFunctionItem,
  VerifiedPhotoInfo,
} from './knowledgeTypes';

export { getInternalStructureSvg, getStandardSchematicSvg } from './componentDiagrams';

/**
 * Complete 36-component interactive knowledge catalog covering every electronic
 * component in AutoLab 3D (14 basic + 9 semiconductor + 7 IC + 6 power/ref).
 */
export const COMPONENT_KNOWLEDGE: Record<ComponentType, ComponentKnowledgeEntry> = {
  ...(BASIC_KNOWLEDGE as Record<ComponentType, ComponentKnowledgeEntry>),
  ...(SEMI_IC_POWER_KNOWLEDGE as Record<ComponentType, ComponentKnowledgeEntry>),
};

export function getComponentKnowledge(type: ComponentType): ComponentKnowledgeEntry {
  return COMPONENT_KNOWLEDGE[type];
}
