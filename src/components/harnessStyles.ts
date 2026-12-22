import type { HarnessId, Severity } from '../types/schema';

export interface HarnessBadgeStyle {
  pill: string;
  dot: string;
  activeCard: string;
}

export const HARNESS_STYLES: Record<HarnessId, HarnessBadgeStyle> = {
  claude: {
    pill: 'text-[#e8ece9] bg-white/[0.06] border-white/[0.16]',
    dot: 'bg-[#fcbb00]',
    activeCard: 'border-[#fcbb00]/45 bg-[#fcbb00]/[0.07]',
  },
  antigravity: {
    pill: 'text-[#e8ece9] bg-white/[0.06] border-white/[0.16]',
    dot: 'bg-[#00c37b]',
    activeCard: 'border-[#00c37b]/50 bg-[#0f301f]/65',
  },
  codex: {
    pill: 'text-[#e8ece9] bg-white/[0.06] border-white/[0.16]',
    dot: 'bg-[#7d87ff]',
    activeCard: 'border-[#625fff]/50 bg-[#625fff]/[0.08]',
  },
  muse: {
    pill: 'text-[#e8ece9] bg-white/[0.06] border-white/[0.16]',
    dot: 'bg-[#a685ff]',
    activeCard: 'border-[#a685ff]/45 bg-[#a685ff]/[0.08]',
  },
  kimi: {
    pill: 'text-[#e8ece9] bg-white/[0.06] border-white/[0.16]',
    dot: 'bg-[#00d294]',
    activeCard: 'border-[#00d294]/45 bg-[#00d294]/[0.08]',
  },
  deepseek: {
    pill: 'text-[#e8ece9] bg-white/[0.06] border-white/[0.16]',
    dot: 'bg-[#00bcfe]',
    activeCard: 'border-[#00bcfe]/45 bg-[#00bcfe]/[0.08]',
  },
  grok: {
    pill: 'text-[#e8ece9] bg-white/[0.06] border-white/[0.16]',
    dot: 'bg-[#ff6568]',
    activeCard: 'border-[#ff6568]/45 bg-[#ff6568]/[0.08]',
  },
  mistral: {
    pill: 'text-[#e8ece9] bg-white/[0.06] border-white/[0.16]',
    dot: 'bg-orange-400',
    activeCard: 'border-orange-500/45 bg-orange-500/[0.08]',
  },
  opencode: {
    pill: 'text-[#e8ece9] bg-white/[0.06] border-white/[0.16]',
    dot: 'bg-[#a0a7a2]',
    activeCard: 'border-white/30 bg-white/[0.06]',
  },
  copilot: {
    pill: 'text-[#e8ece9] bg-white/[0.06] border-white/[0.16]',
    dot: 'bg-sky-400',
    activeCard: 'border-sky-500/45 bg-sky-500/[0.08]',
  },
};

export const SEVERITY_STYLES: Record<Severity, string> = {
  critical: 'text-[#ff8f91] bg-[#ff6568]/15 border-[#ff6568]/35',
  high: 'text-[#ffd236] bg-[#fcbb00]/15 border-[#fcbb00]/35',
  medium: 'text-[#7dd3fc] bg-[#00bcfe]/15 border-[#00bcfe]/35',
};

export const SEVERITY_LABELS: Record<Severity, string> = {
  critical: 'Critique',
  high: 'Élevé',
  medium: 'Modéré',
};
