import type { HarnessId, Severity } from '../types/schema';

export interface HarnessBadgeStyle {
  pill: string;
  dot: string;
  activeCard: string;
}

export const HARNESS_STYLES: Record<HarnessId, HarnessBadgeStyle> = {
  claude: {
    pill: 'text-ink-strong bg-surface-active border-border',
    dot: 'bg-harness-claude',
    activeCard: 'border-harness-claude/45 bg-harness-claude/10',
  },
  antigravity: {
    pill: 'text-ink-strong bg-surface-active border-border',
    dot: 'bg-harness-antigravity',
    activeCard: 'border-harness-antigravity/45 bg-harness-antigravity/10',
  },
  codex: {
    pill: 'text-ink-strong bg-surface-active border-border',
    dot: 'bg-harness-codex',
    activeCard: 'border-harness-codex/45 bg-harness-codex/10',
  },
  muse: {
    pill: 'text-ink-strong bg-surface-active border-border',
    dot: 'bg-harness-muse',
    activeCard: 'border-harness-muse/45 bg-harness-muse/10',
  },
  kimi: {
    pill: 'text-ink-strong bg-surface-active border-border',
    dot: 'bg-harness-kimi',
    activeCard: 'border-harness-kimi/45 bg-harness-kimi/10',
  },
  deepseek: {
    pill: 'text-ink-strong bg-surface-active border-border',
    dot: 'bg-harness-deepseek',
    activeCard: 'border-harness-deepseek/45 bg-harness-deepseek/10',
  },
  grok: {
    pill: 'text-ink-strong bg-surface-active border-border',
    dot: 'bg-harness-grok',
    activeCard: 'border-harness-grok/45 bg-harness-grok/10',
  },
  mistral: {
    pill: 'text-ink-strong bg-surface-active border-border',
    dot: 'bg-harness-mistral',
    activeCard: 'border-harness-mistral/45 bg-harness-mistral/10',
  },
  qwen: {
    pill: 'text-ink-strong bg-surface-active border-border',
    dot: 'bg-harness-qwen',
    activeCard: 'border-harness-qwen/45 bg-harness-qwen/10',
  },
  opencode: {
    pill: 'text-ink-strong bg-surface-active border-border',
    dot: 'bg-harness-opencode',
    activeCard: 'border-border-strong bg-surface-active',
  },
  copilot: {
    pill: 'text-ink-strong bg-surface-active border-border',
    dot: 'bg-harness-copilot',
    activeCard: 'border-harness-copilot/45 bg-harness-copilot/10',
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
