import { cardHref } from '../cardLink';
import { formatDate } from '../components/catalog/format';
import { CATALOG_UPDATED_AT, TOP_MODELS, getCardMeta } from '../data/cards';
import changelogLatest from '../data/changelog-latest.json';
import { MODEL_DOSSIERS } from '../data/modelReportsLoader';
import reportsManifest from '../data/reports/manifest.json';
import { ORCHESTRATORS, governanceData, orchestratorsData } from '../data/ssot';
import { dossierHref, reportHref } from '../dossierLink';
import {
  CHANGELOG_PAGE, CONFIGURATOR, HOME, NOTATION_PAGE, ORCHESTRATORS_PAGE, PITFALLS_PAGE, parseView,
} from '../navigation';
import { viewTitle } from '../pageTitle';
import { latestDataDate } from './agentMd';

export interface SitePage {
  /** Adresse sur le site (`/modeles/<id>`). */
  path: string;
  title: string;
  /** `null` : garder la description d'index.html. */
  description: string | null;
  /** Date ISO des données de la page. */
  date: string;
}

/** Toutes les pages produites au build et listées dans `sitemap.xml`. */
export function listSitePages(): SitePage[] {
  const page = (path: string, description: string | null, date: string): SitePage => ({
    path, title: viewTitle(parseView(path)!), description, date,
  });
  return [
    page(HOME, null, CATALOG_UPDATED_AT),
    page(
      ORCHESTRATORS_PAGE,
      `Une fiche pour chacun des ${ORCHESTRATORS.length} orchestrateurs suivis : ${ORCHESTRATORS.map((o) => o.name).join(', ')}. Fichiers attendus, worktrees, limites et pièges.`,
      orchestratorsData.updatedAt,
    ),
    page(
      NOTATION_PAGE,
      'D’où viennent les notes de Takt : les 7 rôles, les tests retenus, les seuils, un exemple complet et les limites de la méthode.',
      latestDataDate(),
    ),
    page(
      PITFALLS_PAGE,
      `${governanceData.pitfallsRegistry.length} pièges connus des modèles et des outils d’IA pour le code : déclencheur, impact et contournement.`,
      governanceData.updatedAt,
    ),
    page(
      CHANGELOG_PAGE,
      'Journal des nouveautés du catalogue Takt : nouveaux modèles, notes modifiées, bugs corrigés et changements de statut.',
      changelogLatest.updatedAt,
    ),
    page(
      CONFIGURATOR,
      'Choisissez votre orchestrateur ou votre outil, vos abonnements et vos préférences : Takt écrit les guides .md de vos agents. Gratuit, sans compte.',
      latestDataDate(),
    ),
    ...TOP_MODELS.map((model) => {
      const { name, lastVerifiedAt } = getCardMeta(model.id)!;
      return page(
        cardHref(model.id),
        `${name} (${model.provider}) : une note par rôle avec sa justification, mesures sourcées, prix API, limites et bugs suivis.${
          lastVerifiedAt ? ` Fiche vérifiée le ${formatDate(lastVerifiedAt)}.` : ''
        }`,
        lastVerifiedAt ?? CATALOG_UPDATED_AT,
      );
    }),
    ...MODEL_DOSSIERS.map(({ id, researchedAt }) =>
      page(
        dossierHref(id),
        `Dossier de recherche sur ${getCardMeta(id)?.name ?? id} : mesures, coûts, limites et retours de terrain, avec leurs sources. Recherche du ${formatDate(researchedAt)}.`,
        researchedAt,
      ),
    ),
    ...reportsManifest.reports.map(({ id, title, updatedAt }) =>
      page(reportHref(id), governanceData.reportMeta.find((r) => r.id === id)?.summary ?? title, updatedAt),
    ),
  ];
}

const escapeXml = (text: string) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** `sitemap.xml` : toutes les pages du site, avec la date de leurs données. */
export function renderSitemapXml(origin: string): string {
  return `${[
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...listSitePages().flatMap(({ path, date }) => [
      '  <url>',
      `    <loc>${escapeXml(origin + path)}</loc>`,
      `    <lastmod>${date}</lastmod>`,
      '  </url>',
    ]),
    '</urlset>',
  ].join('\n')}\n`;
}
