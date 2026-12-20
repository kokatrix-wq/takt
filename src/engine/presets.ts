import type { GeneratorConfig } from '../types/schema';

export interface ConfigPreset {
  id: string;
  name: string;
  shortLabel: string;
  description: string;
  config: GeneratorConfig;
}

export const REFERENCE_TRAYCER_MODEL_IDS: string[] = [
  'claude-opus-5-5',
  'claude-sonnet-5-5',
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
      'Reproduit le guide de référence Token-Golf : Traycer, trio Claude + Codex + Antigravity, Lead unique Opus 5.5 (med), revue croisée sur accord explicite.',
    config: {
      version: '1.0',
      orchestratorId: 'traycer',
      enabledHarnesses: ['claude', 'codex', 'antigravity'],
      enabledModelIds: [...REFERENCE_TRAYCER_MODEL_IDS],
      leadModelId: 'claude-opus-5-5',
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
        'claude-opus-5-5',
        'claude-sonnet-5-5',
        'claude-haiku-5-5',
        'gpt-6.3-astra',
        'gpt-6.2-sol',
        'gpt-6-luna',
        'gemini-4-neon',
        'gemini-4-carbon',
        'gemini-helium',
        'kimi-k3.1-pro',
      ],
      leadModelId: 'claude-opus-5-5',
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
        'claude-opus-5-5',
        'claude-sonnet-5-5',
        'claude-haiku-5-5',
        'gpt-6.3-astra',
        'gpt-6.2-sol',
        'gpt-6-luna',
        'gemini-4-neon',
        'gemini-4-carbon',
        'gemini-helium',
      ],
      leadModelId: 'claude-opus-5-5',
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
        'claude-opus-5-5',
        'claude-sonnet-5-5',
        'claude-haiku-5-5',
        'gpt-6.3-astra',
        'gpt-6.2-sol',
        'gpt-6-luna',
      ],
      leadModelId: 'claude-opus-5-5',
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
];

export const DEFAULT_CONFIG: GeneratorConfig = structuredClone(CONFIG_PRESETS[0]!.config);

export function getPresetById(id: string): ConfigPreset | undefined {
  return CONFIG_PRESETS.find((p) => p.id === id);
}
