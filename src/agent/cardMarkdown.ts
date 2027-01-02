import { cardHref } from '../cardLink';
import {
  BUG_SEVERITY, BUG_STATUS, CARD_HARNESS, CONFIDENCE_LABELS, EFFORT_PITFALL_LABELS, LIMIT_LABELS, SOURCE_LABELS,
  SURFACE_LABELS, TASK_LABELS, sortBugs,
} from '../components/card/labels';
import { UNDOCUMENTED, formatDate, formatUsd } from '../components/catalog/format';
import { CAPABILITY_BADGES, HARNESS_META, ROLE_COLUMNS } from '../components/catalog/roles';
import { UNMEASURED_LABEL, borderlineLabel } from '../components/catalog/ScoreCell';
import { SEVERITY_LABELS } from '../components/harnessStyles';
import { hasModelDossier } from '../data/modelReportsLoader';
import { dossierHref } from '../dossierLink';
import type { ModelCard } from '../types/model-card.schema';

/**
 * Ce que Markdown lirait comme une mise en forme : gras, liens, `_` hors d'un mot, balises, entités, `~` fermant.
 * Le reste (`#12`, `R&D`, `~10 %`) n'est pas échappé, pour que le `.md` reste lisible tel quel.
 */
const SYNTAX = /[\\`*[\]]|(?<![\p{L}\p{N}])_|_(?![\p{L}\p{N}])|<(?=[\p{L}/!?])|&(?=#?\w+;)|(?<=\S)~/gu;

/** Échappe un texte de fiche : le Markdown rendu montre exactement ce texte. Le code entre accents graves est gardé. */
export function escapeMarkdown(text: string): string {
  return text
    .split(/(`[^`]+`)/)
    .map((part, i) => (i % 2 ? part : part.replace(SYNTAX, '\\$&')))
    .join('')
    .replace(/^(?=#{1,6}\s|[-+]\s|>)/, '\\')
    .replace(/^(\d+)([.)]\s)/, '$1\\$2');
}
const t = escapeMarkdown;

const link = (label: string, url: string) => `[${t(label)}](${/[()\s]/.test(url) ? `<${url}>` : url})`;
const source = (url: string | null) =>
  url ? link(new URL(url).hostname.replace(/^www\./, ''), url) : 'Source non documentée';
const list = (items: string[]) => (items.length ? items.map((item) => `- ${item}`).join('\n') : UNDOCUMENTED);
const claims = (items: { tag?: string | null; text: string; sourceUrl: string | null }[]) =>
  list(items.map(({ tag, text, sourceUrl }) => `${tag ? `**${t(tag)}** : ` : ''}${t(text)} (${source(sourceUrl)})`));
const evidenceDate = (date: string | null) => (date ? formatDate(date) : 'Date non documentée');

function roleLines({ roleScores, recommendedEffortByRole }: ModelCard): string {
  if (!roleScores) return UNDOCUMENTED;
  return list(
    ROLE_COLUMNS.map(({ id, fullLabel }) => {
      const { score, justification, unmeasured, confidence, borderlineWith } = roleScores[id];
      const effort = recommendedEffortByRole[id];
      const facts = [
        unmeasured ? UNMEASURED_LABEL : `${score}/5`,
        unmeasured && id === 'auditor' && 'Exclu de la relecture',
        confidence && `Confiance ${CONFIDENCE_LABELS[confidence]}`,
        borderlineWith && borderlineLabel(borderlineWith),
        effort && `effort ${t(effort)}`,
      ].filter(Boolean);
      return `**${t(fullLabel)}** : ${facts.join(' · ')}. ${t(justification)}`;
    }),
  );
}

const benchmarks = (items: ModelCard['benchmarks']['independent']) =>
  list(
    items.map(
      (b) => `**${t(b.metric)}** : ${t(b.score)}. ${t(b.context)} (${evidenceDate(b.date)} · ${source(b.sourceUrl)})`,
    ),
  );

/** Valeur mesurée, son contexte et sa source, ou « Non documenté ». */
const measured = (label: string, entry: { value: string; context: string; sourceUrl: string } | null) =>
  `**${label}** : ${entry ? `${t(entry.value)}. ${t(entry.context)} (${source(entry.sourceUrl)})` : UNDOCUMENTED}`;
const claimed = (label: string, entry: { claim: string; sourceUrl: string | null } | null) =>
  `**${label}** : ${entry ? `${t(entry.claim)} (${source(entry.sourceUrl)})` : UNDOCUMENTED}`;

/**
 * Fiche complète en Markdown, même contenu que l'onglet « Tout afficher ». Sert à `/modeles/<id>.md` et à la
 * page HTML du build. `origin` rend les liens internes absolus.
 */
export function cardMarkdown(card: ModelCard, origin = ''): string {
  const { economics: e, contextWindow: ctx, engine } = card;
  const speed = e.speedTokPerSec;
  const capabilities = CAPABILITY_BADGES.filter((c) => engine?.capabilities[c.key]).map((c) => c.label);
  const access = card.harnesses.map((h) => {
    const harness = CARD_HARNESS[h];
    return harness ? (HARNESS_META.get(harness)?.name ?? harness) : 'API directe';
  });
  const sources = Object.entries(SOURCE_LABELS).flatMap(([type, label]) => {
    const items = card.sources.filter((s) => s.type === type);
    if (!items.length) return [];
    return [
      `#### ${label}`,
      list(items.map((s) => `${link(s.title, s.url)}, consulté le ${formatDate(s.accessedAt)}`)),
    ];
  });

  return `${[
    `# ${t(card.name)}`,
    `${t(card.provider)} · \`${card.id}\` · ${link('Fiche Takt', origin + cardHref(card.id))}${
      hasModelDossier(card.id) ? ` · ${link('Dossier de fond', origin + dossierHref(card.id))}` : ''
    }`,
    card.enrichment === 'skeleton' &&
      'Fiche pas encore enquêtée : seules les données du Rapport 02 sont présentes, le reste est « Non documenté ».',
    t(engine?.rationale || UNDOCUMENTED),

    '## Identité, accès et notes',
    list([
      ...(card.observation ? [`**En observation** : ${t(card.observation)}`] : []),
      `**Date de sortie** : ${formatDate(card.releaseDate)}`,
      `**Dernière vérification** : ${formatDate(card.lastVerifiedAt)}`,
      `**Vérifiée par** : ${t(card.verifiedBy.workerModel ?? UNDOCUMENTED)}${
        card.verifiedBy.auditorModel ? `. Contre-audit : ${t(card.verifiedBy.auditorModel)}` : ''
      }`,
      `**Efforts acceptés** : ${card.effortsSupported.join(', ') || UNDOCUMENTED}${
        engine ? `. Défaut : ${engine.defaultEffort}` : ''
      }`,
      `**Accès** : ${t(access.join(', ')) || UNDOCUMENTED}`,
      ...(capabilities.length ? [`**Capacités clés** : ${t(capabilities.join(', '))}`] : []),
    ]),
    '### Notes par rôle',
    roleLines(card),
    '### Variantes',
    ...(card.variants?.length
      ? card.variants.flatMap((v) => [
          `#### ${t(v.label)}`,
          claims(v.differences.map((d) => ({ text: d.claim, sourceUrl: d.sourceUrl }))),
        ])
      : [UNDOCUMENTED]),
    ...(engine?.uncertainFields.length ? ['### Points restés incertains', list(engine.uncertainFields.map(t))] : []),

    '## Points forts et mesures',
    `### Mesures indépendantes (${card.benchmarks.independent.length})`,
    benchmarks(card.benchmarks.independent),
    '### Points forts',
    claims(card.strengths.map((s) => ({ tag: TASK_LABELS[s.taskFamily], text: s.claim, sourceUrl: s.sourceUrl }))),
    `### Revendiqué par l’éditeur (${card.benchmarks.vendor.length})`,
    benchmarks(card.benchmarks.vendor),
    `### Notes de terrain (${card.fieldNotes.length})`,
    list(
      card.fieldNotes.map(
        (n) =>
          `${t(n.note)} (${n.origin === 'user' ? 'Utilisateur de Takt' : 'Communauté'} · ${evidenceDate(n.date)} · ${source(n.sourceUrl)})`,
      ),
    ),

    '## Économie réelle, contraintes et limites',
    '### Coût et vitesse constatés',
    list([
      measured('Coût réel par tâche', e.realCostPerTask),
      measured('Vitesse', speed && { ...speed, value: `${String(speed.value).replace('.', ',')} tokens/s` }),
      claimed('Verbosité', e.verbosityNote),
    ]),
    '### Fenêtre de contexte',
    list([
      claimed('Seuil fiable', { claim: ctx.reliableThreshold.label, sourceUrl: ctx.reliableThreshold.sourceUrl }),
      claimed('Annoncée', { claim: ctx.advertised.label, sourceUrl: ctx.advertised.sourceUrl }),
      claimed('Dégradation en contexte long', ctx.rotBehavior),
    ]),
    '### Prix facial (API, par million de tokens)',
    list([
      `**Entrée** : ${formatUsd(e.apiInputPerM)}`,
      `**Sortie** : ${formatUsd(e.apiOutputPerM)}`,
      `**Lecture du cache** : ${formatUsd(e.apiCacheReadPerM)}`,
      `**Source** : ${source(e.priceSourceUrl)}`,
    ]),
    '### Falaises tarifaires',
    claims(
      card.pricingCliffs.map((c) => ({
        tag: c.thresholdTokensK === null ? null : `${c.thresholdTokensK}K`, text: c.effect, sourceUrl: c.sourceUrl,
      })),
    ),
    '### Contraintes d’abonnement et de quota',
    claims(
      card.subscriptionConstraints.map((c) => ({ tag: SURFACE_LABELS[c.surface], text: c.claim, sourceUrl: c.sourceUrl })),
    ),
    '### Pièges d’effort',
    ...(engine?.avoidEfforts.length
      ? [list(engine.avoidEfforts.map((a) => `**Éviter ${a.effort}** : ${t(a.reason)}`))]
      : []),
    claims(
      card.effortPitfalls.map((p) => ({
        tag: [p.effort, EFFORT_PITFALL_LABELS[p.kind]].filter(Boolean).join(' · '), text: p.claim, sourceUrl: p.sourceUrl,
      })),
    ),
    '### Limites du modèle',
    claims(card.intrinsicLimits.map((l) => ({ tag: LIMIT_LABELS[l.category], text: l.claim, sourceUrl: l.sourceUrl }))),
    ...(engine?.pitfalls.length
      ? [
          '### Pièges opérationnels (repris par le Configurateur)',
          list(
            engine.pitfalls.map(
              (p) =>
                `**${t(p.summary)}** · ${SEVERITY_LABELS[p.severity]}${p.issueRef ? ` · ${t(p.issueRef)}` : ''}. ${t(p.impact)} **À faire :** ${t(p.rule)}`,
            ),
          ),
        ]
      : []),

    '## Bugs harnais × modèle',
    list(
      sortBugs(card.harnessBugs).map((bug) => {
        const harness = CARD_HARNESS[bug.harness] ?? 'API directe';
        return `**${BUG_STATUS[bug.status].label}** · ${BUG_SEVERITY[bug.severity]} · ${link(`${bug.repo}#${bug.issueNumber}`, bug.url)} · ${harness}. Symptôme : ${t(bug.symptom)} Contournement : ${t(bug.workaround)} (vérifié le ${formatDate(bug.lastCheckedAt)})`;
      }),
    ),

    '## Règle injectable et sources',
    '### Règle injectée dans le .md',
    t(card.injectableRule ?? UNDOCUMENTED),
    `### Sources (${card.sources.length})`,
    ...(sources.length ? sources : [UNDOCUMENTED]),
  ]
    .filter(Boolean)
    .join('\n\n')}\n`;
}
