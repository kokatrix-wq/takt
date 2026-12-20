import orchestratorsRaw from './orchestrators.json';
import modelsRaw from './models.json';
import governanceRaw from './governance.json';
import {
  GovernanceDataSchema,
  ModelsDataSchema,
  OrchestratorsDataSchema,
  type GovernanceData,
  type ModelSpec,
  type ModelsData,
  type Orchestrator,
  type OrchestratorsData,
} from '../types/schema';

export const orchestratorsData: OrchestratorsData = OrchestratorsDataSchema.parse(orchestratorsRaw);
export const modelsData: ModelsData = ModelsDataSchema.parse(modelsRaw);
export const governanceData: GovernanceData = GovernanceDataSchema.parse(governanceRaw);

export const ORCHESTRATORS: readonly Orchestrator[] = orchestratorsData.orchestrators;
export const MODELS: readonly ModelSpec[] = modelsData.models;

export function getOrchestratorById(id: string): Orchestrator | undefined {
  return ORCHESTRATORS.find((o) => o.id === id);
}

export function getModelById(id: string): ModelSpec | undefined {
  return MODELS.find((m) => m.id === id);
}
