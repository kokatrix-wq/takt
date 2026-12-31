import orchestratorsRaw from './orchestrators.json';
import modelsRaw from './models.json';
import governanceRaw from './governance.json';
import standaloneRaw from './standalone.json';
import {
  GovernanceDataSchema,
  ModelsDataSchema,
  OrchestratorsDataSchema,
  StandaloneDataSchema,
  type GovernanceData,
  type ModelSpec,
  type ModelsData,
  type Orchestrator,
  type OrchestratorsData,
  type StandaloneData,
  type StandaloneTarget,
} from '../types/schema';

export const orchestratorsData: OrchestratorsData = OrchestratorsDataSchema.parse(orchestratorsRaw);
export const modelsData: ModelsData = ModelsDataSchema.parse(modelsRaw);
export const standaloneData: StandaloneData = StandaloneDataSchema.parse(standaloneRaw);

/** Liens saisis dans governance.json, complétés par les issues des fiches (`harnessBugs`). */
function withCardIssueUrls(governance: GovernanceData): GovernanceData {
  const issueUrls = { ...governance.issueUrls };
  for (const model of modelsData.models) {
    for (const bug of model.harnessBugs ?? []) {
      const [repo, number] = bug.ref.slice(bug.ref.indexOf('/') + 1).split('#');
      issueUrls[`${repo}#${number}`] ??= [{ label: `${repo} #${number}`, url: bug.url }];
    }
    for (const { issueRef } of model.pitfalls) {
      if (!issueRef || issueUrls[issueRef]) continue;
      // `depot#1 / #2` : le second numéro hérite du dépôt du premier.
      let repo = '';
      const links = issueRef.split(' / ').flatMap((atom) => {
        const [name, number] = atom.split('#');
        repo = name || repo;
        return issueUrls[`${repo}#${number}`] ?? [];
      });
      if (links.length > 0) issueUrls[issueRef] = links;
    }
  }
  return { ...governance, issueUrls };
}

export const governanceData: GovernanceData = withCardIssueUrls(GovernanceDataSchema.parse(governanceRaw));

/** Date ISO la plus récente parmi les données qui font les guides : modèles, règles, orchestrateurs, outils seuls. */
export function latestDataDate(): string {
  return [modelsData, governanceData, orchestratorsData, standaloneData].map((data) => data.updatedAt).sort().at(-1)!;
}

export const ORCHESTRATORS: readonly Orchestrator[] = orchestratorsData.orchestrators;
export const MODELS: readonly ModelSpec[] = modelsData.models;
/** Outils utilisés seuls, sans orchestrateur. */
export const STANDALONE_TARGETS: readonly StandaloneTarget[] = standaloneData.targets;
/** Toutes les cibles : les orchestrateurs, puis les outils seuls. */
export const TARGETS: readonly Orchestrator[] = [...ORCHESTRATORS, ...STANDALONE_TARGETS];

export function getOrchestratorById(id: string): Orchestrator | undefined {
  return ORCHESTRATORS.find((o) => o.id === id);
}

export function getModelById(id: string): ModelSpec | undefined {
  return MODELS.find((m) => m.id === id);
}

export function getTargetById(id: string): Orchestrator | undefined {
  return TARGETS.find((t) => t.id === id);
}
