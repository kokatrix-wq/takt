/**
 * Pages HTML du build : le contenu du site, lisible sans JavaScript, dans `#root`. React le remplace à son
 * démarrage. Les vues viennent des composants du site, les fiches du même texte que `/modeles/<id>.md`.
 */
import type { ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { ChangelogTab } from '../components/ChangelogTab';
import DocumentLinks from '../components/DocumentLinks';
import { Header } from '../components/Header';
import { KnowledgeBaseTab } from '../components/KnowledgeBaseTab';
import { MarkdownView } from '../components/MarkdownView';
import { ModelsCatalogTab } from '../components/ModelsCatalogTab';
import { OrchestratorsTab } from '../components/OrchestratorsTab';
import { loadCard } from '../data/cards';
import { loadModelDossierMarkdown } from '../data/modelReportsLoader';
import { TARGETS } from '../data/ssot';
import { CONFIG_PRESETS, DEFAULT_CONFIG } from '../engine/presets';
import {
  CHANGELOG_PAGE, CONFIGURATOR, HOME, NOTATION_PAGE, ORCHESTRATORS_PAGE, PITFALLS_PAGE, parseView,
} from '../navigation';
import { cardMarkdown, escapeMarkdown } from './cardMarkdown';
import type { SitePage } from './sitePages';

/** Le Configurateur est un formulaire : sans JavaScript, la page dit ce qu'il produit. */
function configuratorMarkdown(): string {
  return [
    'Choisissez votre orchestrateur ou votre outil, vos abonnements et vos préférences : Takt écrit les guides `.md` de vos agents. Les réglages demandent JavaScript.',
    '## Outils pris en charge',
    TARGETS.map((target) => `- ${escapeMarkdown(target.name)}`).join('\n'),
    '## Profils prêts',
    CONFIG_PRESETS.map((p) => `- **${escapeMarkdown(p.name)}** : ${escapeMarkdown(p.description)}`).join('\n'),
  ].join('\n\n');
}

async function pageContent(path: string): Promise<ReactNode> {
  const { cardId, dossierId, reportId } = parseView(path)!;
  if (cardId) return <MarkdownView markdown={cardMarkdown(await loadCard(cardId))} />;
  if (dossierId) {
    const markdown = await loadModelDossierMarkdown(dossierId);
    return <KnowledgeBaseTab initialDossierId={dossierId} initialDossierMarkdownById={{ [dossierId]: markdown }} />;
  }
  if (reportId) return <KnowledgeBaseTab reportId={reportId} />;
  switch (path) {
    case HOME: return <ModelsCatalogTab enabledModelIds={DEFAULT_CONFIG.enabledModelIds} activePresetLabel={CONFIG_PRESETS[0]!.shortLabel} onToggleModelInConfig={() => undefined} />;
    case ORCHESTRATORS_PAGE: return <OrchestratorsTab />;
    case PITFALLS_PAGE: return <KnowledgeBaseTab initialSubView="pitfalls" />;
    case NOTATION_PAGE: return <KnowledgeBaseTab initialSubView="notation" />;
    case CHANGELOG_PAGE: return <ChangelogTab />;
    case CONFIGURATOR: return <MarkdownView markdown={configuratorMarkdown()} />;
    default: throw new Error(`Page sans contenu : ${path}`);
  }
}

/**
 * Au build, `Header` se rend toujours en version large. Sous `lg`, on ne garde que la hauteur de sa version
 * étroite en attendant React ; sans JavaScript, tous ses liens restent visibles et passent à la ligne.
 */
const NARROW_HEADER = [
  'max-lg:[&>header>div]:flex-wrap max-lg:[&>header_nav]:flex-wrap',
  'max-lg:[@media(scripting:none)]:[&>header]:static',
  'max-lg:[@media(scripting:enabled)]:[&>header>div+div+div]:hidden',
  'max-lg:[@media(scripting:enabled)]:[&>header>div>div+div]:hidden',
].join(' ');

const escapeHtml = (text: string) =>
  text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

function replaceOnce(html: string, pattern: RegExp, value: string): string {
  if (!pattern.test(html)) throw new Error(`index.html : balise attendue introuvable (${pattern}).`);
  return html.replace(pattern, (_, before: string, after: string) => before + value + after);
}

/** Remplit le modèle `dist/index.html` pour une page : titre, description, partage, adresse canonique, contenu. */
export async function renderPage(template: string, page: SitePage, origin: string): Promise<string> {
  const { path, title, description } = page;
  const url = origin + path;
  const view = parseView(path)!;
  const content = renderToStaticMarkup(await pageContent(path));
  // Le `h1` de l'en-tête (le logo) devient un `div` : celui de la page est son titre.
  const header = renderToStaticMarkup(<Header view={view} />).replace(/<h1[^>]*>([\s\S]*?)<\/h1>/, '<div>$1</div>');
  // Mêmes conteneurs qu'`App` et `EncyclopediaTab` : rien ne bouge quand React prend le relais.
  const body = `<div class="relative isolate flex min-h-screen flex-col text-ink ${escapeHtml(NARROW_HEADER)}">${header}${renderToStaticMarkup(
    <main className="flex-1">
      <div className="mx-auto max-w-[1520px] px-4 py-5 sm:px-6">
        {!content.includes('<h1') && <h1 className="sr-only">{title.replace(/ — Takt$/, '')}</h1>}
        <div dangerouslySetInnerHTML={{ __html: content }} />
        <nav aria-label="Dossiers de fond" className="mt-8 text-sm text-ink-secondary">
          <DocumentLinks href={path} />
        </nav>
      </div>
    </main>,
  )}</div>`
    // Le lecteur du site suit `#ancre=` en JavaScript ; ici, l'ancre native suffit.
    .replace(/href="#ancre=/g, 'href="#');

  const meta = (html: string, key: string, value: string) =>
    replaceOnce(html, new RegExp(`(<meta\\s+(?:name|property)="${key}"\\s+content=")[^"]*(")`), escapeHtml(value));
  let html = replaceOnce(template, /(<title>)[^<]*(<\/title>)/, escapeHtml(title));
  html = replaceOnce(html, /(<link rel="canonical" href=")[^"]*(")/, escapeHtml(url));
  html = meta(html, 'og:url', url);
  for (const key of ['og:title', 'twitter:title']) html = meta(html, key, title);
  if (description) {
    for (const key of ['description', 'og:description', 'twitter:description']) html = meta(html, key, description);
  }
  if (view.cardId) {
    html = replaceOnce(html, /()(<\/head>)/, `  <link rel="alternate" type="text/markdown" href="${escapeHtml(path)}.md" title="Cette fiche en Markdown" />\n  `);
  }
  return replaceOnce(html, /(<div id="root">)[\s\S]*?(<\/div>\s*<noscript>)/, body);
}
