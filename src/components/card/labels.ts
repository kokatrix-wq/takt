import type { CardHarnessId, HarnessBug, ModelCard } from '../../types/model-card.schema';
import type { HarnessId, RoleId } from '../../types/schema';

/** Harnais d'une fiche -> harnais du Configurateur (même table que `CARD_TO_ENGINE_HARNESS`, sans charger Zod). */
export const CARD_HARNESS: Record<CardHarnessId, HarnessId | null> = {
  claude: 'claude',
  codex: 'codex',
  antigravity: 'antigravity',
  'muse-code': 'muse',
  kimi: 'kimi',
  deepseek: 'deepseek',
  'grok-build': 'grok',
  'mistral-vibe': 'mistral',
  'qwen-code': 'qwen',
  opencode: 'opencode',
  copilot: 'copilot',
  api: null,
};

export const BUG_STATUS: Record<HarnessBug['status'], { label: string; dot: string; text: string }> = {
  open: { label: 'Ouvert', dot: 'bg-danger', text: 'text-danger-text' },
  mitigated: { label: 'Atténué', dot: 'bg-warning', text: 'text-warning-text' },
  fixed: { label: 'Corrigé', dot: 'bg-action', text: 'text-action-text' },
};

export const BUG_SEVERITY: Record<HarnessBug['severity'], string> = {
  critical: 'Critique',
  high: 'Élevé',
  medium: 'Modéré',
  low: 'Faible',
};

export const TASK_LABELS: Record<RoleId | 'general', string> = {
  lead: 'Lead',
  builders: 'Bâtisseurs',
  ui_systems: 'UI & Systèmes',
  surgeons: 'Chirurgiens',
  data_scouts: 'Data & Éclaireurs',
  joker: 'Joker',
  auditor: 'Auditeurs',
  general: 'Général',
};

export const EFFORT_PITFALL_LABELS: Record<ModelCard['effortPitfalls'][number]['kind'], string> = {
  unsupported: 'Non supporté',
  overthinking: 'Surréflexion',
  non_monotonic: 'Gain non régulier',
  cost: 'Coût',
  other: 'Autre',
};

export const LIMIT_LABELS: Record<ModelCard['intrinsicLimits'][number]['category'], string> = {
  sql: 'SQL',
  rust: 'Rust',
  brownfield: 'Code existant',
  ui_capture: 'Captures d’écran',
  scope_creep: 'Débordement de périmètre',
  hallucination: 'Hallucination',
  latency: 'Latence',
  context: 'Contexte',
  security: 'Sécurité',
  tooling: 'Outils',
  other: 'Autre',
};

export const SURFACE_LABELS: Record<ModelCard['subscriptionConstraints'][number]['surface'], string> = {
  cli: 'CLI',
  app: 'Application',
  api: 'API',
  subscription: 'Abonnement',
  all: 'Toutes surfaces',
};

export const SOURCE_LABELS: Record<ModelCard['sources'][number]['type'], string> = {
  official_doc: 'Documentation officielle',
  system_card: 'System cards',
  benchmark: 'Benchmarks',
  github_issue: 'Issues GitHub',
  field_report: 'Retours de terrain',
};

export const CONFIDENCE_LABELS = { high: 'forte', medium: 'moyenne', low: 'faible' } as const;

const BUG_ORDER = { open: 0, mitigated: 1, fixed: 2 };
const SEVERITY_ORDER = { critical: 0, high: 1, medium: 2, low: 3 };

/** Bugs ouverts d'abord, puis du plus grave au moins grave. */
export function sortBugs(bugs: readonly HarnessBug[]): HarnessBug[] {
  return [...bugs].sort(
    (a, b) =>
      BUG_ORDER[a.status] - BUG_ORDER[b.status] || SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity],
  );
}
