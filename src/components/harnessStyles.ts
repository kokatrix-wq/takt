import type { HarnessId, Severity } from '../types/schema';

export interface HarnessBadgeStyle {
  pill: string;
  dot: string;
  activeCard: string;
}

export const HARNESS_STYLES: Record<HarnessId, HarnessBadgeStyle> = {
  claude: {
    pill: 'text-amber-300 bg-amber-500/12 border-amber-500/30',
    dot: 'bg-amber-400',
    activeCard: 'border-amber-500/45 bg-amber-500/[0.07]',
  },
  antigravity: {
    pill: 'text-cyan-300 bg-cyan-500/12 border-cyan-500/30',
    dot: 'bg-cyan-400',
    activeCard: 'border-cyan-500/45 bg-cyan-500/[0.07]',
  },
  codex: {
    pill: 'text-indigo-300 bg-indigo-500/12 border-indigo-500/30',
    dot: 'bg-indigo-400',
    activeCard: 'border-indigo-500/45 bg-indigo-500/[0.07]',
  },
  muse: {
    pill: 'text-violet-300 bg-violet-500/12 border-violet-500/30',
    dot: 'bg-violet-400',
    activeCard: 'border-violet-500/45 bg-violet-500/[0.07]',
  },
  kimi: {
    pill: 'text-emerald-300 bg-emerald-500/12 border-emerald-500/30',
    dot: 'bg-emerald-400',
    activeCard: 'border-emerald-500/45 bg-emerald-500/[0.07]',
  },
  deepseek: {
    pill: 'text-sky-300 bg-sky-500/12 border-sky-500/30',
    dot: 'bg-sky-400',
    activeCard: 'border-sky-500/45 bg-sky-500/[0.07]',
  },
  grok: {
    pill: 'text-rose-300 bg-rose-500/12 border-rose-500/30',
    dot: 'bg-rose-400',
    activeCard: 'border-rose-500/45 bg-rose-500/[0.07]',
  },
  mistral: {
    pill: 'text-orange-300 bg-orange-500/12 border-orange-500/30',
    dot: 'bg-orange-400',
    activeCard: 'border-orange-500/45 bg-orange-500/[0.07]',
  },
  opencode: {
    pill: 'text-slate-300 bg-slate-500/15 border-slate-500/35',
    dot: 'bg-slate-400',
    activeCard: 'border-slate-400/45 bg-slate-500/[0.08]',
  },
  copilot: {
    pill: 'text-blue-300 bg-blue-500/12 border-blue-500/30',
    dot: 'bg-blue-400',
    activeCard: 'border-blue-500/45 bg-blue-500/[0.07]',
  },
};

export const SEVERITY_STYLES: Record<Severity, string> = {
  critical: 'text-rose-300 bg-rose-500/15 border-rose-500/35',
  high: 'text-amber-300 bg-amber-500/15 border-amber-500/35',
  medium: 'text-sky-300 bg-sky-500/15 border-sky-500/30',
};

export const SEVERITY_LABELS: Record<Severity, string> = {
  critical: 'Critique',
  high: 'Élevé',
  medium: 'Modéré',
};
