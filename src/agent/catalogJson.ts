import { cardHref } from '../cardLink';
import { sortBugs } from '../components/card/labels';
import { ROLE_COLUMNS } from '../components/catalog/roles';
import catalogMeta from '../data/catalog-meta.json';
import { CATALOG_UPDATED_AT, getCardMeta } from '../data/cards';
import { hasModelDossier } from '../data/modelReportsLoader';
import { dossierHref } from '../dossierLink';
import type { ModelCard } from '../types/model-card.schema';

/** À augmenter dès qu'un champ change de nom, de type ou de sens. */
export const CATALOG_JSON_VERSION = 1;

function catalogModel(card: ModelCard, origin: string) {
  const { economics: e, contextWindow: ctx, roleScores } = card;
  const page = origin + cardHref(card.id);
  return {
    id: card.id,
    name: card.name,
    provider: card.provider,
    status: card.status,
    crossReviewed: Boolean(getCardMeta(card.id)?.reviewedAt),
    releaseDate: card.releaseDate,
    lastVerifiedAt: card.lastVerifiedAt,
    roles: Object.fromEntries(
      ROLE_COLUMNS.map(({ id }) => {
        const entry = roleScores?.[id];
        const measured = entry !== undefined && !entry.unmeasured;
        return [
          id,
          {
            // Une note non mesurée ne sert qu'au moteur : elle ne sort pas.
            score: measured ? entry.score : null,
            measured,
            confidence: (measured && entry.confidence) || null,
            borderlineWith: (measured && entry.borderlineWith) || [],
            recommendedEffort: card.recommendedEffortByRole[id] ?? null,
          },
        ];
      }),
    ),
    context: {
      advertisedTokensK: ctx.advertised.tokensK,
      advertisedLabel: ctx.advertised.label,
      reliableTokensK: ctx.reliableThreshold.tokensK,
      reliableLabel: ctx.reliableThreshold.label,
    },
    apiPriceUsdPerMTokens: {
      input: e.apiInputPerM,
      output: e.apiOutputPerM,
      cacheRead: e.apiCacheReadPerM,
      sourceUrl: e.priceSourceUrl,
    },
    speed: e.speedTokPerSec && {
      tokensPerSecond: e.speedTokPerSec.value,
      context: e.speedTokPerSec.context,
      sourceUrl: e.speedTokPerSec.sourceUrl,
    },
    // Fiche non enquêtée : l'absence de bug listé ne veut rien dire.
    openBugs:
      card.enrichment === 'skeleton'
        ? null
        : sortBugs(card.harnessBugs)
            .filter((bug) => bug.status === 'open')
            .map((bug) => ({
              ref: `${bug.repo}#${bug.issueNumber}`,
              url: bug.url,
              harness: bug.harness,
              severity: bug.severity,
              symptom: bug.symptom,
              workaround: bug.workaround,
              lastCheckedAt: bug.lastCheckedAt,
            })),
    urls: {
      page,
      markdown: `${page}.md`,
      dossier: hasModelDossier(card.id) ? origin + dossierHref(card.id) : null,
    },
  };
}

/** Contenu de `/catalog.json`. `null` veut toujours dire « non documenté » ou « non mesuré », jamais zéro. */
export function buildCatalogJson(cards: readonly ModelCard[], origin: string) {
  return {
    version: CATALOG_JSON_VERSION,
    updatedAt: CATALOG_UPDATED_AT,
    lastRadarAt: catalogMeta.lastRadarAt,
    site: `${origin}/`,
    method: `${origin}/notation`,
    notes:
      'Notes de 1 (à éviter) à 5 (premier choix), par rôle, à l’effort conseillé. measured=false : aucun test ne couvre ce rôle, score vaut null. borderlineWith : notes voisines possibles. crossReviewed=false : notes provisoires. Prix en USD par million de tokens. null : non documenté.',
    roles: Object.fromEntries(ROLE_COLUMNS.map((r) => [r.id, { label: r.fullLabel, description: r.description }])),
    models: cards.map((card) => catalogModel(card, origin)),
  };
}
