import type { HarnessId, Severity } from '../types/schema';

export interface HarnessBadgeStyle {
  pill: string;
  dot: string;
  activeCard: string;
}

export const HARNESS_STYLES: Record<HarnessId, HarnessBadgeStyle> = {
  claude: {
    pill: 'text-[#ffd236] bg-[#fcbb00]/12 border-[#fcbb00]/30',
    dot: 'bg-[#fcbb00]',
    activeCard: 'border-[#fcbb00]/45 bg-[#fcbb00]/[0.07]',
  },
  antigravity: {
    pill: 'text-[#5ee9b5] bg-[#00c37b]/14 border-[#00c37b]/35',
    dot: 'bg-[#00c37b]',
    activeCard: 'border-[#00c37b]/50 bg-[#0f301f]/65',
  },
  codex: {
    pill: 'text-[#9fa6ff] bg-[#625fff]/15 border-[#625fff]/35',
    dot: 'bg-[#7d87ff]',
    activeCard: 'border-[#625fff]/50 bg-[#625fff]/[0.08]',
  },
  muse: {
    pill: 'text-[#c4b5fd] bg-[#a685ff]/14 border-[#a685ff]/35',
    dot: 'bg-[#a685ff]',
    activeCard: 'border-[#a685ff]/45 bg-[#a685ff]/[0.08]',
  },
  kimi: {
    pill: 'text-[#a4f4cf] bg-[#00d294]/14 border-[#00d294]/35',
    dot: 'bg-[#00d294]',
    activeCard: 'border-[#00d294]/45 bg-[#00d294]/[0.08]',
  },
  deepseek: {
    pill: 'text-[#7dd3fc] bg-[#00bcfe]/14 border-[#00bcfe]/35',
    dot: 'bg-[#00bcfe]',
    activeCard: 'border-[#00bcfe]/45 bg-[#00bcfe]/[0.08]',
  },
  grok: {
    pill: 'text-[#ff8f91] bg-[#ff6568]/14 border-[#ff6568]/35',
    dot: 'bg-[#ff6568]',
    activeCard: 'border-[#ff6568]/45 bg-[#ff6568]/[0.08]',
  },
  mistral: {
    pill: 'text-orange-300 bg-orange-500/14 border-orange-500/35',
    dot: 'bg-orange-400',
    activeCard: 'border-orange-500/45 bg-orange-500/[0.08]',
  },
  opencode: {
    pill: 'text-[#d6dbd7] bg-white/[0.08] border-white/20',
    dot: 'bg-[#a0a7a2]',
    activeCard: 'border-white/30 bg-white/[0.06]',
  },
  copilot: {
    pill: 'text-sky-300 bg-sky-500/14 border-sky-500/35',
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
