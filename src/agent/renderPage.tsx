/**
 * Pages HTML du build : le contenu du site, lisible sans JavaScript, dans `#root`. React le remplace à son
 * démarrage. Les vues viennent des composants du site, les fiches du même texte que `/modeles/<id>.md`.
 */
import type { ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import DocumentLinks from '../components/DocumentLinks';
import { KnowledgeBaseTab } from '../components/KnowledgeBaseTab';
import { MarkdownView } from '../components/MarkdownView';
import { ModelsCatalogTab } from '../components/ModelsCatalogTab';
import { OrchestratorsTab } from '../components/OrchestratorsTab';
import { loadCard } from '../data/cards';
import { loadModelDossierMarkdown } from '../data/modelReportsLoader';
import { TARGETS } from '../data/ssot';
import { CONFIG_PRESETS } from '../engine/presets';
import { CONFIGURATOR, HOME, NOTATION_PAGE, ORCHESTRATORS_PAGE, PITFALLS_PAGE, parseView } from '../navigation';
import { cardMarkdown, escapeMarkdown } from './cardMarkdown';
import type { SitePage } from './sitePages';

const NAV = [
  { href: HOME, label: 'Modèles' },
  { href: ORCHESTRATORS_PAGE, label: 'Orchestrateurs' },
  { href: PITFALLS_PAGE, label: 'Registre des pièges' },
  { href: NOTATION_PAGE, label: 'Notation' },
  { href: CONFIGURATOR, label: 'Configurateur .md' },
];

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
    case HOME: return <ModelsCatalogTab enabledModelIds={[]} onToggleModelInConfig={() => undefined} />;
    case ORCHESTRATORS_PAGE: return <OrchestratorsTab />;
    case PITFALLS_PAGE: return <KnowledgeBaseTab initialSubView="pitfalls" />;
    case NOTATION_PAGE: return <KnowledgeBaseTab initialSubView="notation" />;
    case CONFIGURATOR: return <MarkdownView markdown={configuratorMarkdown()} />;
    default: throw new Error(`Page sans contenu : ${path}`);
  }
}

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
  const content = renderToStaticMarkup(await pageContent(path));
  const body = renderToStaticMarkup(
    <div className="mx-auto max-w-[1520px] px-4 py-5 text-ink sm:px-6">
      <nav aria-label="Pages de Takt" className="mb-4 flex flex-wrap gap-3 text-sm text-ink-secondary">
        {NAV.map(({ href, label }) => (
          <a key={href} href={href} aria-current={href === path ? 'page' : undefined}>{label}</a>
        ))}
      </nav>
      {!content.includes('<h1') && <h1 className="mb-4 text-2xl font-semibold">{title.replace(/ — Takt$/, '')}</h1>}
      <main dangerouslySetInnerHTML={{ __html: content }} />
      <nav aria-label="Dossiers de fond" className="mt-8 text-sm text-ink-secondary">
        <DocumentLinks href={path} />
      </nav>
    </div>,
    // Le lecteur du site suit `#ancre=` en JavaScript ; ici, l'ancre native suffit.
  ).replace(/href="#ancre=/g, 'href="#');

  const meta = (html: string, key: string, value: string) =>
    replaceOnce(html, new RegExp(`(<meta\\s+(?:name|property)="${key}"\\s+content=")[^"]*(")`), escapeHtml(value));
  let html = replaceOnce(template, /(<title>)[^<]*(<\/title>)/, escapeHtml(title));
  html = replaceOnce(html, /(<link rel="canonical" href=")[^"]*(")/, escapeHtml(url));
  html = meta(html, 'og:url', url);
  for (const key of ['og:title', 'twitter:title']) html = meta(html, key, title);
  if (description) {
    for (const key of ['description', 'og:description', 'twitter:description']) html = meta(html, key, description);
  }
  if (parseView(path)!.cardId) {
    html = replaceOnce(html, /()(<\/head>)/, `  <link rel="alternate" type="text/markdown" href="${escapeHtml(path)}.md" title="Cette fiche en Markdown" />\n  `);
  }
  return replaceOnce(html, /(<div id="root">)[\s\S]*?(<\/div>\s*<noscript>)/, body);
}
