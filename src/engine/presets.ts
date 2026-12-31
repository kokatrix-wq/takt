import type { GeneratorConfig } from '../types/schema';

export interface ConfigPreset {
  id: string;
  name: string;
  shortLabel: string;
  description: string;
  config: GeneratorConfig;
}

export const REFERENCE_TRAYCER_MODEL_IDS: string[] = [
  'claude-opus-5-6',
  'claude-sonnet-5-6',
  'claude-haiku-5-5',
  'gpt-6.3-astra',
  'gpt-6.2-sol',
  'gpt-6.1-terra',
  'gpt-6-luna',
  'gemini-4-neon',
  'gemini-4-carbon',
  'gemini-helium',
  'gemini-4-hydrogen',
];

export const CONFIG_PRESETS: readonly ConfigPreset[] = [
  {
    id: 'traycer-reference',
    name: 'Config Référence Traycer',
    shortLabel: 'Référence Traycer',
    description:
      'Reproduit le guide de référence Token-Golf : Traycer, trio Claude + Codex + Antigravity, Lead unique Opus 5.6 (med), revue croisée sur accord explicite.',
    config: {
      version: '1.0',
      orchestratorId: 'traycer',
      enabledHarnesses: ['claude', 'codex', 'antigravity'],
      enabledModelIds: [...REFERENCE_TRAYCER_MODEL_IDS],
      leadModelId: 'claude-opus-5-6',
      leadEffort: 'medium',
      singleLeadStrict: true,
      includeUpstreamFlow: true,
      density: 'token-golf',
      includeWorktreeIsolation: true,
      includeRetryLadder: true,
      includeCrossReview: true,
      requireExplicitReviewApproval: true,
      selectiveLimitsOnly: true,
      includeAutoModelsBlock: true,
      customDoneChecksCmd: 'npm run lint && npm run typecheck && npm run test && npm run build',
    },
  },
  {
    id: 'paseo-team-documented',
    name: 'Paseo Local-First (Équipe)',
    shortLabel: 'Paseo Équipe',
    description:
      'Profil Documenté pour Paseo avec repli Lead autorisé, revue /paseo-advisor et 4 harnais (Claude, Codex, Antigravity, Kimi).',
    config: {
      version: '1.0',
      orchestratorId: 'paseo',
      enabledHarnesses: ['claude', 'codex', 'antigravity', 'kimi'],
      enabledModelIds: [
        'claude-opus-5-6',
        'claude-sonnet-5-6',
        'claude-haiku-5-5',
        'gpt-6.3-astra',
        'gpt-6.2-sol',
        'gpt-6-luna',
        'gemini-4-neon',
        'gemini-4-carbon',
        'gemini-helium',
        'kimi-k3.1-pro',
      ],
      leadModelId: 'claude-opus-5-6',
      leadEffort: 'medium',
      singleLeadStrict: false,
      includeUpstreamFlow: true,
      density: 'documented',
      includeWorktreeIsolation: true,
      includeRetryLadder: true,
      includeCrossReview: true,
      requireExplicitReviewApproval: false,
      selectiveLimitsOnly: true,
      includeAutoModelsBlock: true,
      customDoneChecksCmd: 'npm run lint && npm run typecheck && npm run test && npm run build',
    },
  },
  {
    id: 'ao-ci-pipeline',
    name: 'Agent Orchestrator (ao)',
    shortLabel: 'Agent Orchestrator',
    description:
      'Séparation tripartite native (--orchestrator-rules / reviewers isolés ao review trigger), mode Token-Golf.',
    config: {
      version: '1.0',
      orchestratorId: 'agent-orchestrator',
      enabledHarnesses: ['claude', 'codex', 'antigravity'],
      enabledModelIds: [
        'claude-opus-5-6',
        'claude-sonnet-5-6',
        'claude-haiku-5-5',
        'gpt-6.3-astra',
        'gpt-6.2-sol',
        'gpt-6-luna',
        'gemini-4-neon',
        'gemini-4-carbon',
        'gemini-helium',
      ],
      leadModelId: 'claude-opus-5-6',
      leadEffort: 'medium',
      singleLeadStrict: true,
      includeUpstreamFlow: true,
      density: 'token-golf',
      includeWorktreeIsolation: true,
      includeRetryLadder: true,
      includeCrossReview: true,
      requireExplicitReviewApproval: false,
      selectiveLimitsOnly: true,
      includeAutoModelsBlock: true,
      customDoneChecksCmd: 'npm run lint && npm run typecheck && npm run test && npm run build',
    },
  },
  {
    id: 'duo-claude-codex',
    name: 'Duo Claude + Codex (Compact)',
    shortLabel: 'Duo Claude + Codex',
    description:
      'Pile binaire sans Antigravity : revue croisée Claude <-> Codex garantie, alerte d’angle mort >250K visible.',
    config: {
      version: '1.0',
      orchestratorId: 't3code',
      enabledHarnesses: ['claude', 'codex'],
      enabledModelIds: [
        'claude-opus-5-6',
        'claude-sonnet-5-6',
        'claude-haiku-5-5',
        'gpt-6.3-astra',
        'gpt-6.2-sol',
        'gpt-6-luna',
      ],
      leadModelId: 'claude-opus-5-6',
      leadEffort: 'medium',
      singleLeadStrict: true,
      includeUpstreamFlow: false,
      density: 'token-golf',
      includeWorktreeIsolation: true,
      includeRetryLadder: true,
      includeCrossReview: true,
      requireExplicitReviewApproval: true,
      selectiveLimitsOnly: true,
      includeAutoModelsBlock: true,
      customDoneChecksCmd: 'npm run typecheck && npm run test && npm run build',
    },
  },
  {
    id: 'claude-code-seul',
    name: 'Claude Code seul',
    shortLabel: 'Claude Code seul',
    description:
      'Claude Code sans orchestrateur : un seul fournisseur (Opus 5.6, Sonnet 5.6, Haiku 5.5), Lead Opus 5.6 (med), sans revue croisée (impossible avec un seul fournisseur).',
    config: {
      version: '1.0',
      orchestratorId: 'claude-code',
      enabledHarnesses: ['claude'],
      enabledModelIds: [
        'claude-opus-5-6',
        'claude-sonnet-5-6',
        'claude-haiku-5-5',
      ],
      leadModelId: 'claude-opus-5-6',
      leadEffort: 'medium',
      singleLeadStrict: true,
      includeUpstreamFlow: true,
      density: 'token-golf',
      includeWorktreeIsolation: true,
      includeRetryLadder: true,
      includeCrossReview: false,
      requireExplicitReviewApproval: true,
      selectiveLimitsOnly: true,
      includeAutoModelsBlock: true,
      customDoneChecksCmd: 'npm run lint && npm run typecheck && npm run test && npm run build',
    },
  },
  {
    id: 'petit-budget',
    name: 'Petit budget',
    shortLabel: 'Petit budget',
    description:
      'Orca économique : le Lead reste un modèle bien noté (Sonnet 5.6, high) et l’exécution va aux modèles peu chers (DeepSeek, Mistral). DeepSeek et Mistral sont notés 2 en Lead : ils ne dirigent pas. Revue croisée sur accord explicite.',
    config: {
      version: '1.0',
      orchestratorId: 'orca',
      enabledHarnesses: ['claude', 'deepseek', 'mistral'],
      enabledModelIds: [
        'claude-sonnet-5-6',
        'deepseek-v4.1-flash-1214',
        'mistral-5-flash',
      ],
      leadModelId: 'claude-sonnet-5-6',
      leadEffort: 'high',
      singleLeadStrict: true,
      includeUpstreamFlow: true,
      density: 'token-golf',
      includeWorktreeIsolation: true,
      includeRetryLadder: true,
      includeCrossReview: true,
      requireExplicitReviewApproval: true,
      selectiveLimitsOnly: true,
      includeAutoModelsBlock: true,
      customDoneChecksCmd: 'npm run lint && npm run typecheck && npm run test && npm run build',
    },
  },
];

export const DEFAULT_CONFIG: GeneratorConfig = structuredClone(CONFIG_PRESETS[0]!.config);

export function getPresetById(id: string): ConfigPreset | undefined {
  return CONFIG_PRESETS.find((p) => p.id === id);
}
