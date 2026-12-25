import type { HarnessId, Severity } from '../types/schema';

export interface HarnessBadgeStyle {
  pill: string;
  dot: string;
  activeCard: string;
  /** Teinte discrète de fond et de bordure pour les cartes modèles de l'Encyclopédie. */
  catalogCard: string;
  /** Contour d'une carte sélectionnée, ajouté à `catalogCard`. */
  selectedCard: string;
}

export const HARNESS_STYLES: Record<HarnessId, HarnessBadgeStyle> = {
  claude: {
    pill: 'text-ink-strong bg-surface-active border-border',
    dot: 'bg-harness-claude',
    activeCard: 'border-harness-claude/45 bg-harness-claude/10',
    catalogCard:
      'border-harness-claude/35 bg-linear-to-br from-harness-claude/[0.135] via-harness-claude/[0.06] to-harness-claude/[0.02] hover:border-harness-claude/50',
    selectedCard: 'ring-2 ring-harness-claude/70 shadow-md',
  },
  antigravity: {
    pill: 'text-ink-strong bg-surface-active border-border',
    dot: 'bg-harness-antigravity',
    activeCard: 'border-harness-antigravity/45 bg-harness-antigravity/10',
    catalogCard:
      'border-harness-antigravity/35 bg-linear-to-br from-harness-antigravity/[0.135] via-harness-antigravity/[0.06] to-harness-antigravity/[0.02] hover:border-harness-antigravity/50',
    selectedCard: 'ring-2 ring-harness-antigravity/70 shadow-md',
  },
  codex: {
    pill: 'text-ink-strong bg-surface-active border-border',
    dot: 'bg-harness-codex',
    activeCard: 'border-harness-codex/45 bg-harness-codex/10',
    catalogCard:
      'border-harness-codex/35 bg-linear-to-br from-harness-codex/[0.135] via-harness-codex/[0.06] to-harness-codex/[0.02] hover:border-harness-codex/50',
    selectedCard: 'ring-2 ring-harness-codex/70 shadow-md',
  },
  muse: {
    pill: 'text-ink-strong bg-surface-active border-border',
    dot: 'bg-harness-muse',
    activeCard: 'border-harness-muse/45 bg-harness-muse/10',
    catalogCard:
      'border-harness-muse/35 bg-linear-to-br from-harness-muse/[0.135] via-harness-muse/[0.06] to-harness-muse/[0.02] hover:border-harness-muse/50',
    selectedCard: 'ring-2 ring-harness-muse/70 shadow-md',
  },
  kimi: {
    pill: 'text-ink-strong bg-surface-active border-border',
    dot: 'bg-harness-kimi',
    activeCard: 'border-harness-kimi/45 bg-harness-kimi/10',
    catalogCard:
      'border-harness-kimi/35 bg-linear-to-br from-harness-kimi/[0.135] via-harness-kimi/[0.06] to-harness-kimi/[0.02] hover:border-harness-kimi/50',
    selectedCard: 'ring-2 ring-harness-kimi/70 shadow-md',
  },
  deepseek: {
    pill: 'text-ink-strong bg-surface-active border-border',
    dot: 'bg-harness-deepseek',
    activeCard: 'border-harness-deepseek/45 bg-harness-deepseek/10',
    catalogCard:
      'border-harness-deepseek/35 bg-linear-to-br from-harness-deepseek/[0.135] via-harness-deepseek/[0.06] to-harness-deepseek/[0.02] hover:border-harness-deepseek/50',
    selectedCard: 'ring-2 ring-harness-deepseek/70 shadow-md',
  },
  grok: {
    pill: 'text-ink-strong bg-surface-active border-border',
    dot: 'bg-harness-grok',
    activeCard: 'border-harness-grok/45 bg-harness-grok/10',
    catalogCard:
      'border-harness-grok/35 bg-linear-to-br from-harness-grok/[0.135] via-harness-grok/[0.06] to-harness-grok/[0.02] hover:border-harness-grok/50',
    selectedCard: 'ring-2 ring-harness-grok/70 shadow-md',
  },
  mistral: {
    pill: 'text-ink-strong bg-surface-active border-border',
    dot: 'bg-harness-mistral',
    activeCard: 'border-harness-mistral/45 bg-harness-mistral/10',
    catalogCard:
      'border-harness-mistral/35 bg-linear-to-br from-harness-mistral/[0.135] via-harness-mistral/[0.06] to-harness-mistral/[0.02] hover:border-harness-mistral/50',
    selectedCard: 'ring-2 ring-harness-mistral/70 shadow-md',
  },
  qwen: {
    pill: 'text-ink-strong bg-surface-active border-border',
    dot: 'bg-harness-qwen',
    activeCard: 'border-harness-qwen/45 bg-harness-qwen/10',
    catalogCard:
      'border-harness-qwen/35 bg-linear-to-br from-harness-qwen/[0.135] via-harness-qwen/[0.06] to-harness-qwen/[0.02] hover:border-harness-qwen/50',
    selectedCard: 'ring-2 ring-harness-qwen/70 shadow-md',
  },
  opencode: {
    pill: 'text-ink-strong bg-surface-active border-border',
    dot: 'bg-harness-opencode',
    activeCard: 'border-border-strong bg-surface-active',
    catalogCard:
      'border-harness-opencode/25 bg-linear-to-br from-harness-opencode/[0.08] via-harness-opencode/[0.025] to-transparent hover:border-harness-opencode/40',
    selectedCard: 'ring-2 ring-harness-opencode/70 shadow-md',
  },
  copilot: {
    pill: 'text-ink-strong bg-surface-active border-border',
    dot: 'bg-harness-copilot',
    activeCard: 'border-harness-copilot/45 bg-harness-copilot/10',
    catalogCard:
      'border-harness-copilot/35 bg-linear-to-br from-harness-copilot/[0.135] via-harness-copilot/[0.06] to-harness-copilot/[0.02] hover:border-harness-copilot/50',
    selectedCard: 'ring-2 ring-harness-copilot/70 shadow-md',
  },
};

export const SEVERITY_STYLES: Record<Severity, string> = {
  critical: 'text-danger-text bg-danger/15 border-danger/35',
  high: 'text-warning-text bg-warning/15 border-warning/35',
  medium: 'text-info-text bg-info/15 border-info/35',
};

export const SEVERITY_LABELS: Record<Severity, string> = {
  critical: 'Critique',
  high: 'Élevé',
  medium: 'Modéré',
};
