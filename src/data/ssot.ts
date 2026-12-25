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

export const ORCHESTRATORS: readonly Orchestrator[] = orchestratorsData.orchestrators;
export const MODELS: readonly ModelSpec[] = modelsData.models;

export function getOrchestratorById(id: string): Orchestrator | undefined {
  return ORCHESTRATORS.find((o) => o.id === id);
}

export function getModelById(id: string): ModelSpec | undefined {
  return MODELS.find((m) => m.id === id);
}
