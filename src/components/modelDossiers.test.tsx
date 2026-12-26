import * as cheerio from 'cheerio';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { App, parseHashChange, readInitialHashState } from '../App';
import { cardHref } from '../cardLink';
import { loadCard } from '../data/cards';
import {
  MODEL_DOSSIERS,
  loadModelDossierMarkdown,
  type ModelDossierMeta,
} from '../data/modelReportsLoader';
import { DOSSIER_COUNT } from '../data/dossierCount';
import { LOADED_REPORTS } from '../data/reportsLoader';
import { MODELS } from '../data/ssot';
import { dossierHref, parseDossierHash } from '../dossierLink';
import { DEFAULT_CONFIG } from '../engine/presets';
import { encodeConfigToHash } from '../engine/urlState';
import { ModelCardBody } from './card/ModelCardBody';
import { HARNESS_STYLES } from './harnessStyles';
import { KnowledgeBaseTab } from './KnowledgeBaseTab';

afterEach(() => vi.unstubAllGlobals());

function renderAppAt(hash: string) {
  vi.stubGlobal('window', { location: { hash } });
  return renderToStaticMarkup(<App />);
}

const SIMULATED_DOSSIERS: readonly ModelDossierMeta[] = [
  {
    id: 'gpt-6.2-sol',
    title: 'Audit complet GPT-6.2 Sol',
    sourceFile: 'gpt-6.2-sol.zip',
    researchedAt: '2026-12-24',
    releaseDate: '2026-11-17',
    lineCount: 40,
    wordCount: 320,
    tableCount: 1,
    imageCount: 1,
    images: [
      {
        fileName: 'chart1.png',
        publicPath: '/reports/modeles/gpt-6.2-sol/chart1.png',
        bytes: 12000,
      },
    ],
  },
  {
    id: 'deepseek-v4.1-flash-1214',
    title: 'Analyse DeepSeek V4.1 Flash 1214',
    sourceFile: 'deepseek-v4.1-flash-1214.zip',
    researchedAt: '2026-12-23',
    releaseDate: '2026-12-14',
    lineCount: 25,
    wordCount: 180,
    tableCount: 0,
    imageCount: 0,
    images: [],
  },
  {
    id: 'mai-code-2.1',
    title: 'Note exploratoire MAI-Code 2.1',
    sourceFile: 'mai-code-2.1.zip',
    researchedAt: '2026-12-22',
    releaseDate: null,
    lineCount: 15,
    wordCount: 95,
    tableCount: 0,
    imageCount: 0,
    images: [],
  },
];

const SIMULATED_MARKDOWN: Record<string, string> = {
  'gpt-6.2-sol': [
    '# Audit complet GPT-6.2 Sol',
    '',
    '## Synthèse terrain',
    '',
    'Mesure indépendante confirmée[1](#source-1).',
    '',
    '![Courbe latence](/reports/modeles/gpt-6.2-sol/chart1.png)',
    '',
    '| Benchmark | Score |',
    '| --- | --- |',
    '| Terminal-Bench | 61,5 % |',
    '',
    '### Points de vigilance',
    '',
    'Falaise tarifaire à 272K tokens.',
    '',
    '#### Sources des citations',
    '',
    '1. Artificial Analysis, [https://artificialanalysis.ai/models/gpt-6-2-sol](https://artificialanalysis.ai/models/gpt-6-2-sol)',
  ].join('\n'),
  'deepseek-v4.1-flash-1214': [
    '# Analyse DeepSeek V4.1 Flash 1214',
    '',
    '## Contexte et latence',
    '',
    'Débit élevé constaté.',
  ].join('\n'),
  'mai-code-2.1': '# Note exploratoire MAI-Code 2.1\n\n## Aperçu\n\nModèle backlog.',
};

describe('lien profond #dossier=<id>', () => {
  it('fait l’aller-retour (y compris ids à points) et reste ignoré par le chargeur #config=', () => {
    for (const id of ['gpt-6.2-sol', 'deepseek-v4.1-flash-1214', 'claude-opus-5-6']) {
      const href = dossierHref(id);
      expect(href).toBe(`#dossier=${id}`);
      expect(parseDossierHash(href)).toBe(id);
      expect(parseHashChange(href)).toEqual({ kind: 'ignore' });
    }
  });

  it('renvoie null sans dossier ou sur un encodage invalide', () => {
    for (const hash of ['', '#', '#config=abc', '#fiche=gpt-6.2-sol', '#dossier=', '#dossier=%E0%A4%A']) {
      expect(parseDossierHash(hash)).toBeNull();
    }
  });

  it('ouvre le Répertoire sur la section Dossiers de fond, tout en laissant la priorité à #config= et #fiche=', () => {
    const direct = readInitialHashState('#dossier=gpt-6.2-sol');
    expect(direct.initialTab).toBe('models');
    expect(direct.initialSection).toBe('reports');
    expect(direct.dossierId).toBe('gpt-6.2-sol');
    expect(direct.cardId).toBeNull();

    const withConfig = readInitialHashState(`${encodeConfigToHash(DEFAULT_CONFIG)}&dossier=gpt-6.2-sol`);
    expect(withConfig.initialTab).toBe('configurator');
    expect(withConfig.dossierId).toBeNull();

    const withCard = readInitialHashState(`${cardHref('gpt-6.3-astra')}&dossier=gpt-6.2-sol`);
    expect(withCard.initialTab).toBe('models');
    expect(withCard.initialSection).toBe('models');
    expect(withCard.cardId).toBe('gpt-6.3-astra');
    expect(withCard.dossierId).toBeNull();
  });

  it('rend App sans plantage sur #dossier=<id> connu ou inconnu', () => {
    for (const hash of ['#dossier=gpt-6.2-sol', '#dossier=id-inexistant']) {
      const html = renderAppAt(hash);
      expect(html).toContain('id="takt-panel-models"');
      expect(html).toContain('id="encyclopedia-tab-reports" aria-selected="true"');
    }
  });
});

describe('Dossiers de fond — sous-onglet Modèles', () => {
  it('affiche les sous-onglets et l’état vide clair tant qu’aucun dossier n’est publié', () => {
    const html = renderToStaticMarkup(<KnowledgeBaseTab initialSubView="models" dossiers={[]} />);
    expect(html).toContain('Rapports sources (4)');
    expect(html).toContain('Modèles (0)');
    expect(html).toContain('Registre des pièges');

    expect(html).toContain('Aucun dossier modèle publié pour le moment.');
    expect(html).toContain('Les recherches approfondies par modèle apparaîtront ici');

    // Modèles pas encore documentés : mention compacte et repliée (pas d'attribut open)
    const $ = cheerio.load(html);
    const details = $('details');
    expect(details).toHaveLength(1);
    expect(details.attr('open')).toBeUndefined();
    expect(details.find('summary').text()).toContain(`Modèles sans dossier pour le moment (${MODELS.length})`);
  });

  it('compte les rapports sources et les dossiers par modèle dans le total', () => {
    expect(DOSSIER_COUNT).toBe(LOADED_REPORTS.length + MODEL_DOSSIERS.length);
  });

  it('conserve le rendu et les contrôles des 4 rapports sources via le lecteur commun', () => {
    const html = renderToStaticMarkup(<KnowledgeBaseTab />);
    expect(html).toContain('Rapports sources (4)');
    expect(html).toContain(`Modèles (${MODEL_DOSSIERS.length})`);
    expect(html).toContain(`Recherche dans ${LOADED_REPORTS[0]!.code}`);
    expect(html).toContain('aria-label="Sommaire du rapport"');
    expect(html).toContain('01-orchestrateurs-a2a.zip');
  });

  it('affiche les dossiers publiés groupés par fournisseur, avec couleur famille, dates et lecteur complet', () => {
    const html = renderToStaticMarkup(
      <KnowledgeBaseTab
        initialSubView="models"
        dossiers={SIMULATED_DOSSIERS}
        initialDossierMarkdownById={SIMULATED_MARKDOWN}
      />,
    );

    expect(html).toContain('Modèles (3)');
    expect(html).toContain('Modèles documentés (3)');
    expect(html).toContain('OpenAI');
    expect(html).toContain('DeepSeek');
    expect(html).toContain('Microsoft');

    // Couleur de famille (harnais) présente sur les pastilles et cartes
    expect(html).toContain(HARNESS_STYLES.codex.dot);
    expect(html).toContain(HARNESS_STYLES.deepseek.dot);
    expect(html).toContain(HARNESS_STYLES.deepseek.catalogCard);
    // Le bloc sélectionné garde la couleur de son modèle
    expect(html).toContain(`${HARNESS_STYLES.codex.catalogCard} ${HARNESS_STYLES.codex.selectedCard}`);

    // Mêmes informations que les blocs des rapports sources
    const stats = cheerio.load(html)('[aria-label="Dossiers modèles publiés"] [role="tab"]').first().text();
    expect(stats).toMatch(/\d mots·\d+ tableaux·\d+ graph\./);

    // Date de recherche et date de sortie (et « Non documenté » pour un modèle backlog sans date)
    expect(html).toContain('24 déc. 2026');
    expect(html).toContain('17 nov. 2026');
    expect(html).toContain('Non documenté');

    // Lecteur commun : sommaire, recherche, notes en marge, tableau, image locale non bloquée
    expect(html).toContain('Recherche dans GPT-6.2 Sol');
    expect(html).toContain('aria-label="Sommaire du dossier GPT-6.2 Sol"');
    expect(html).toContain('href="#ancre=synthese-terrain"');
    expect(html).toContain('href="#ancre=points-de-vigilance"');
    expect(html).toContain('class="takt-cite"');
    expect(html).toContain('id="source-1"');
    expect(html).toContain('Terminal-Bench');
    expect(html).toContain('src="/reports/modeles/gpt-6.2-sol/chart1.png"');
    expect(html).not.toContain('data-blocked-image');

    // Lien vers la fiche modèle dans l'en-tête du lecteur
    expect(html).toContain(`href="${cardHref('gpt-6.2-sol')}"`);

    // Les modèles sans dossier excluent les 3 documentés
    const $ = cheerio.load(html);
    expect($('details summary').text()).toContain(
      `Modèles sans dossier pour le moment (${MODELS.length - 3})`,
    );
  });

  it('sélectionne directement le dossier demandé par #dossier=<id> et gère les ids non documentés / inconnus', () => {
    const directHtml = renderToStaticMarkup(
      <KnowledgeBaseTab
        initialDossierId="deepseek-v4.1-flash-1214"
        dossiers={SIMULATED_DOSSIERS}
        initialDossierMarkdownById={SIMULATED_MARKDOWN}
      />,
    );
    expect(directHtml).not.toContain('role="alert"');
    expect(directHtml).toContain('Recherche dans DeepSeek V4.1 Flash 1214');
    expect(directHtml).toContain('Débit élevé constaté.');

    const undocumentedHtml = renderToStaticMarkup(
      <KnowledgeBaseTab
        initialDossierId="gpt-6.3-astra"
        dossiers={SIMULATED_DOSSIERS}
        initialDossierMarkdownById={SIMULATED_MARKDOWN}
      />,
    );
    expect(undocumentedHtml).toContain('role="alert"');
    expect(undocumentedHtml).toContain('Aucun dossier de fond publié pour « GPT-6.3 Astra »');
    expect(undocumentedHtml).toContain(`href="${cardHref('gpt-6.3-astra')}"`);

    const unknownHtml = renderToStaticMarkup(
      <KnowledgeBaseTab
        initialDossierId="modele-inconnu"
        dossiers={[]}
      />,
    );
    expect(unknownHtml).toContain('role="alert"');
    expect(unknownHtml).toContain('Aucun dossier « modele-inconnu »');
    expect(unknownHtml).toContain('Aucun dossier modèle publié pour le moment.');
  });

  it('affiche un état de chargement tant que le Markdown n’est pas chargé et rejette proprement un id absent', async () => {
    const loadingHtml = renderToStaticMarkup(
      <KnowledgeBaseTab
        initialSubView="models"
        dossiers={SIMULATED_DOSSIERS}
        loadDossierMarkdown={() => new Promise(() => undefined)}
      />,
    );
    expect(loadingHtml).toContain('role="status"');
    expect(loadingHtml).toContain('Chargement du dossier…');

    await expect(loadModelDossierMarkdown('inexistant')).rejects.toThrow(/Dossier introuvable/);
  });

  it('passe à l’échelle pour 20+ modèles (filtre rapide + sélecteur mobile par fournisseur)', () => {
    const manyDossiers: ModelDossierMeta[] = MODELS.map((m) => ({
      id: m.id,
      title: `Dossier ${m.id}`,
      sourceFile: `${m.id}.zip`,
      researchedAt: '2026-12-24',
      releaseDate: '2026-11-01',
      lineCount: 10,
      wordCount: 100,
      tableCount: 0,
      imageCount: 0,
      images: [],
    }));
    const html = renderToStaticMarkup(
      <KnowledgeBaseTab
        initialSubView="models"
        dossiers={manyDossiers}
        initialDossierMarkdownById={{ [manyDossiers[0]!.id]: '# Titre\n\n## Section\n\nContenu.' }}
      />,
    );
    expect(html).toContain(`Modèles (${MODELS.length})`);
    expect(html).toContain('aria-label="Filtrer les modèles documentés"');
    expect(html).toContain('<optgroup label="Anthropic">');
    expect(html).toContain('<optgroup label="OpenAI">');
    // Tous documentés : plus de section « Modèles sans dossier »
    expect(html).not.toContain('Modèles sans dossier pour le moment');
  });
});

describe('Fiche modèle — lien « Lire le dossier de fond »', () => {
  it('suit le manifeste par défaut et n’affiche le lien que si le dossier existe', async () => {
    const card = await loadCard('gpt-6.2-sol');

    const defaultHtml = renderToStaticMarkup(<ModelCardBody card={card} />);
    const published = MODEL_DOSSIERS.some((d) => d.id === card.id);
    expect(defaultHtml.includes('Lire le dossier de fond')).toBe(published);
    expect(defaultHtml.includes('#dossier=')).toBe(published);

    const absentHtml = renderToStaticMarkup(<ModelCardBody card={card} hasDossier={false} />);
    expect(absentHtml).not.toContain('Lire le dossier de fond');

    const presentHtml = renderToStaticMarkup(<ModelCardBody card={card} hasDossier />);
    expect(presentHtml).toContain('Lire le dossier de fond');
    expect(presentHtml).toContain(`href="${dossierHref('gpt-6.2-sol')}"`);
  });
});
