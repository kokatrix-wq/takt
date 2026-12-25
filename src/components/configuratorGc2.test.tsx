import * as cheerio from 'cheerio';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MODELS, ORCHESTRATORS, STANDALONE_TARGETS, getTargetById } from '../data/ssot';
import type { BlindSpotAlert, DocumentMetrics } from '../engine/analyzer';
import * as companionModule from '../engine/companion';
import type { CompanionDocument, CompanionDocumentId } from '../engine/companion';
import { compileGuide } from '../engine/compiler';
import { CONFIG_PRESETS, DEFAULT_CONFIG } from '../engine/presets';
import type { GeneratorConfig } from '../types/schema';
import { ConfiguratorTab } from './ConfiguratorTab';
import { RoutingSummary } from './RoutingSummary';
import {
  groupAlertsBySeverity,
  isAlertGroupExpanded,
  proposeToolFix,
  resolveActiveStudioDoc,
  resolveCompanionStudioDocs,
  resolveProjectScale,
  type OutputTab,
} from './configuratorHelpers';

const noop = () => undefined;

function makeMetrics(overrides: Partial<DocumentMetrics> = {}): DocumentMetrics {
  return {
    lineCount: 42,
    charCount: 1200,
    byteSize: 1280,
    estimatedTokensO200k: 310,
    estimatedTokensClaude: 418,
    healthLevel: 'green',
    healthPercent: 35,
    healthLabel: 'Optimal',
    healthReason: 'Document concis et actionnable.',
    ...overrides,
  };
}

function makeFakeDoc(
  id: CompanionDocumentId,
  fileName: string,
  pathHint: string,
  role: string,
  markdown: string,
  metrics?: Partial<DocumentMetrics>,
): CompanionDocument {
  return {
    id,
    fileName,
    bundlePath: pathHint,
    pathHint,
    role,
    markdown,
    metrics: makeMetrics(metrics),
  };
}

const FAKE_LARGE_DOCS: CompanionDocument[] = [
  makeFakeDoc(
    'sop',
    'AGENTS.md',
    'AGENTS.md',
    'Contrat commun des workers',
    '# AGENTS.md — Fake SOP\n\nCommandes et limites.',
    { lineCount: 28, estimatedTokensO200k: 180, healthLabel: 'Optimal' },
  ),
  makeFakeDoc(
    'chantier',
    'CHANTIER.md',
    'docs/CHANTIER.md',
    'Cadence du gros chantier et leads de chantier',
    '# CHANTIER.md — Cadence gros chantier\n\nBoucle de finition et leads de chantier.',
    { lineCount: 64, estimatedTokensO200k: 520, healthLabel: 'Optimal' },
  ),
  makeFakeDoc(
    'spec',
    'SPEC.md',
    'docs/SPEC.md',
    'Cadrage validé, invariants et hors-périmètre',
    '# SPEC.md — Cadrage validé\n\nPérimètre figé avant implémentation.',
    { lineCount: 95, estimatedTokensO200k: 890, healthLevel: 'amber', healthLabel: 'Surveillance' },
  ),
  makeFakeDoc(
    'state',
    'STATE.md',
    'docs/STATE.md',
    'Mémoire vivante du chantier (remplace HANDOFF.md)',
    '# STATE.md — Suivi dans la durée\n\nDécisions actées et prochaines tranches.',
    { lineCount: 51, estimatedTokensO200k: 410, healthLabel: 'Optimal' },
  ),
];

function renderTab(
  config: GeneratorConfig,
  options: {
    activePresetId?: string | null;
    onUndoPreset?: (() => void) | null;
    initialOutputTab?: OutputTab;
    initialChantierDocId?: CompanionDocumentId;
  } = {},
) {
  const html = renderToStaticMarkup(
    <ConfiguratorTab
      config={config}
      onChange={noop}
      projectContext={companionModule.DEFAULT_PROJECT_CONTEXT}
      onProjectContextChange={noop}
      activePresetId={options.activePresetId === undefined ? 'traycer-reference' : options.activePresetId}
      onApplyPreset={noop}
      onUndoPreset={options.onUndoPreset ?? null}
      onImportConfig={() => false}
      initialOutputTab={options.initialOutputTab}
      initialChantierDocId={options.initialChantierDocId}
    />,
  );
  return { html, $: cheerio.load(html) };
}

afterEach(() => {
  vi.restoreAllMocks();
});

// ---------------------------------------------------------------------------
// Partie A — Taille du chantier & Studio de sorties
// ---------------------------------------------------------------------------

describe('Partie A — Taille du chantier (section 04 & section 03)', () => {
  it('place les deux cartes « Taille du chantier » au-dessus de « Densité du guide » avec la même accessibilité', () => {
    const { html, $ } = renderTab(DEFAULT_CONFIG);

    const scalePos = html.indexOf('Taille du chantier');
    const densityPos = html.indexOf('Densité du guide');
    expect(scalePos).toBeGreaterThan(-1);
    expect(densityPos).toBeGreaterThan(scalePos);

    const scaleHeading = $('h3').filter((_, el) => $(el).text().trim() === 'Taille du chantier');
    const densityHeading = $('h3').filter((_, el) => $(el).text().trim() === 'Densité du guide');
    expect(scaleHeading.length).toBe(1);
    expect(densityHeading.length).toBe(1);

    const simpleBtn = $('button[type="button"]').filter((_, el) =>
      $(el).text().includes('Chantier simple'),
    );
    const largeBtn = $('button[type="button"]').filter((_, el) =>
      $(el).text().includes('Gros chantier'),
    );
    expect(simpleBtn.length).toBe(1);
    expect(largeBtn.length).toBe(1);
    expect(simpleBtn.text()).toContain(
      'Un Lead, des workers. AGENTS.md court : commandes, limites, preuves.',
    );
    expect(largeBtn.text()).toContain(
      'Cadrage validé, leads de chantier, boucle de finition et suivi dans la durée.',
    );
    // Absent = simple
    expect(simpleBtn.attr('aria-pressed')).toBe('true');
    expect(largeBtn.attr('aria-pressed')).toBe('false');
  });

  it('traite projectScale absent et "simple" de manière identique sans casser le preset actif ni l’annulation', () => {
    expect(resolveProjectScale(DEFAULT_CONFIG)).toBe('simple');
    expect(resolveProjectScale({ ...DEFAULT_CONFIG, projectScale: 'simple' })).toBe('simple');
    expect(resolveProjectScale({ ...DEFAULT_CONFIG, projectScale: 'large' })).toBe('large');

    const { html: htmlUndefined, $: $undef } = renderTab(DEFAULT_CONFIG, {
      activePresetId: 'traycer-reference',
      onUndoPreset: noop,
    });
    const { html: htmlSimple, $: $simple } = renderTab(
      { ...DEFAULT_CONFIG, projectScale: 'simple' },
      { activePresetId: 'traycer-reference', onUndoPreset: noop },
    );

    expect(htmlUndefined).toContain('Profil actif :');
    expect(htmlUndefined).toContain('Référence Traycer');
    expect(htmlUndefined).toContain('Annuler');
    expect(htmlSimple).toContain('Profil actif :');
    expect(htmlSimple).toContain('Référence Traycer');
    expect(htmlSimple).toContain('Annuler');

    expect(
      $undef('button[type="button"]')
        .filter((_, el) => $undef(el).text().includes('Chantier simple'))
        .attr('aria-pressed'),
    ).toBe('true');
    expect(
      $simple('button[type="button"]')
        .filter((_, el) => $simple(el).text().includes('Chantier simple'))
        .attr('aria-pressed'),
    ).toBe('true');
  });

  it('met à jour le texte de la carte « Lead unique (jamais délégué) » en mode gros chantier', () => {
    const simpleStrict = renderTab({ ...DEFAULT_CONFIG, projectScale: 'simple', singleLeadStrict: true });
    expect(simpleStrict.html).toContain('0 second orchestrateur A2A');
    expect(simpleStrict.html).toContain('HANDOFF.md');

    const largeStrict = renderTab({ ...DEFAULT_CONFIG, projectScale: 'large', singleLeadStrict: true });
    expect(largeStrict.html).toContain('Un seul Lead global, un niveau de leads de chantier autorisé');
    expect(largeStrict.html).toContain('STATE.md');
    expect(largeStrict.html).not.toContain('0 second orchestrateur A2A');

    const largeFallback = renderTab({
      ...DEFAULT_CONFIG,
      projectScale: 'large',
      singleLeadStrict: false,
    });
    expect(largeFallback.html).toContain('un niveau de leads de chantier autorisé');
    expect(largeFallback.html).toContain('STATE.md');
  });
});

describe('Partie A — Studio de sorties (onglet Chantier, sélecteur, données factices & retour en simple)', () => {
  it('en mode simple, l’onglet 4 reste HANDOFF.md sans sélecteur de chantier', () => {
    const { $ } = renderTab(
      { ...DEFAULT_CONFIG, projectScale: 'simple' },
      { initialOutputTab: 'handoff' },
    );

    const tabs = $('[role="tab"]')
      .map((_, el) => $(el).text().trim())
      .get();
    expect(tabs[3]).toBe('HANDOFF.md');
    expect($('[aria-label="Fichiers du gros chantier"]').length).toBe(0);
    expect($('pre').text()).toContain('HANDOFF');
  });

  it('en mode large avec données factices (CHANTIER.md, SPEC.md, STATE.md), l’onglet devient Chantier et suit le fichier choisi', () => {
    vi.spyOn(companionModule, 'compileCompanionDocuments').mockReturnValue(FAKE_LARGE_DOCS);

    const largeConfig: GeneratorConfig = { ...DEFAULT_CONFIG, projectScale: 'large' };

    for (const [docId, expectedFile, expectedPath, expectedSnippet, expectedLines] of [
      ['chantier', 'CHANTIER.md', 'docs/CHANTIER.md', 'Cadence gros chantier', '64 lignes'],
      ['spec', 'SPEC.md', 'docs/SPEC.md', 'Cadrage validé', '95 lignes'],
      ['state', 'STATE.md', 'docs/STATE.md', 'Suivi dans la durée', '51 lignes'],
    ] as const) {
      const { $, html } = renderTab(largeConfig, {
        initialOutputTab: 'handoff',
        initialChantierDocId: docId,
      });

      const tab4 = $('[role="tab"]').eq(3);
      expect(tab4.text()).toContain('Chantier');
      expect(tab4.text()).toContain('3');
      expect(tab4.attr('aria-selected')).toBe('true');

      const selectorGroup = $('[role="group"][aria-label="Fichiers du gros chantier"]');
      expect(selectorGroup.length).toBe(1);
      const selectorButtons = selectorGroup.find('button[type="button"]');
      expect(selectorButtons.length).toBe(3);
      expect(selectorButtons.map((_, el) => $(el).text().trim()).get()).toEqual([
        'CHANTIER.md',
        'SPEC.md',
        'STATE.md',
      ]);

      const activeBtn = selectorButtons.filter((_, el) => $(el).attr('aria-pressed') === 'true');
      expect(activeBtn.text().trim()).toBe(expectedFile);

      // Chemin de destination, aperçu, jauge et téléchargement suivent le fichier affiché
      expect(html).toContain(expectedPath);
      expect($('pre').text()).toContain(expectedSnippet);
      expect(html).toContain(expectedLines);
      expect($(`button[title="Télécharger ${expectedFile}"]`).length).toBe(1);
    }
  });

  it('ne casse pas si un id manque (sous-ensemble partiel, moteur réel ou liste vide)', () => {
    const largeConfig: GeneratorConfig = { ...DEFAULT_CONFIG, projectScale: 'large' };

    // Cas 1 : `spec` manque alors qu'il était sélectionné -> repli propre sur CHANTIER.md
    vi.spyOn(companionModule, 'compileCompanionDocuments').mockReturnValue(
      FAKE_LARGE_DOCS.filter((d) => d.id !== 'spec'),
    );
    const partial = renderTab(largeConfig, {
      initialOutputTab: 'handoff',
      initialChantierDocId: 'spec',
    });
    const partialBtns = partial.$('[aria-label="Fichiers du gros chantier"] button');
    expect(partialBtns.length).toBe(2);
    expect(partial.$('pre').text()).toContain('Cadence gros chantier');

    // Cas 2 : moteur réel -> les trois documents, CHANTIER.md affiché par défaut
    vi.restoreAllMocks();
    const real = renderTab(largeConfig, { initialOutputTab: 'handoff' });
    expect(real.$('[aria-label="Fichiers du gros chantier"] button').length).toBe(3);
    expect(real.$('pre').text()).toContain('Un seul Lead global');
    expect(real.$('pre').text()).not.toContain('HANDOFF');

    // Cas 3 : aucun document compagnon renvoyé -> état vide sans erreur
    vi.spyOn(companionModule, 'compileCompanionDocuments').mockReturnValue([]);
    const empty = renderTab(largeConfig, { initialOutputTab: 'handoff' });
    expect(empty.html).toContain('Ce document compagnon n’est pas disponible');
  });

  it('garde l’onglet ouvert valide quand on repasse de large à simple', () => {
    const compiled = compileGuide(DEFAULT_CONFIG);
    const simpleDocs = companionModule.compileCompanionDocuments(
      DEFAULT_CONFIG,
      compiled,
      companionModule.DEFAULT_PROJECT_CONTEXT,
    );

    const largeSplit = resolveCompanionStudioDocs(FAKE_LARGE_DOCS, 'state');
    const largeDoc = resolveActiveStudioDoc('handoff', 'large', DEFAULT_CONFIG, compiled, largeSplit);
    expect(largeDoc?.fileName).toBe('STATE.md');

    // Retour en simple tout en restant sur l'onglet 4 ('handoff')
    const simpleSplit = resolveCompanionStudioDocs(simpleDocs, 'state');
    const simpleDoc = resolveActiveStudioDoc(
      'handoff',
      'simple',
      DEFAULT_CONFIG,
      compiled,
      simpleSplit,
    );
    expect(simpleDoc?.fileName).toBe('HANDOFF.md');

    const { $ } = renderTab(
      { ...DEFAULT_CONFIG, projectScale: 'simple' },
      { initialOutputTab: 'handoff', initialChantierDocId: 'state' },
    );
    expect($('[role="tab"]').eq(3).attr('aria-selected')).toBe('true');
    expect($('[role="tab"]').eq(3).text().trim()).toBe('HANDOFF.md');
    expect($('pre').text()).toContain('HANDOFF');
  });
});

// ---------------------------------------------------------------------------
// Partie B — Alertes regroupées par gravité & ouverture automatique
// ---------------------------------------------------------------------------

describe('Partie B — Regroupement des alertes et ouverture automatique', () => {
  const sampleAlerts: BlindSpotAlert[] = [
    {
      id: 'c1',
      severity: 'critical',
      code: 'LEAD_DISABLED',
      title: 'Lead désactivé',
      detail: 'Détail critique',
      remediation: 'Activer le Lead',
    },
    {
      id: 'w1',
      severity: 'warning',
      code: 'CTX_WARNING',
      title: 'Attention contexte',
      detail: 'Détail vigilance',
      remediation: 'Vérifier la fenêtre',
    },
    {
      id: 'i1',
      severity: 'info',
      code: 'INFO_NOTE',
      title: 'Information utile',
      detail: 'Détail info',
      remediation: 'À noter',
    },
  ];

  it('regroupe en 3 niveaux dans l’ordre (À corriger, Points de vigilance, Pour information) et omet les groupes vides', () => {
    const groups = groupAlertsBySeverity(sampleAlerts);
    expect(groups.map((g) => ({ label: g.label, count: g.alerts.length, alwaysOpen: g.alwaysOpen }))).toEqual([
      { label: 'À corriger', count: 1, alwaysOpen: true },
      { label: 'Points de vigilance', count: 1, alwaysOpen: false },
      { label: 'Pour information', count: 1, alwaysOpen: false },
    ]);

    const onlyInfo = groupAlertsBySeverity([sampleAlerts[2]!]);
    expect(onlyInfo.map((g) => g.label)).toEqual(['Pour information']);
  });

  it('garde critique toujours ouvert, replie vigilance/info par défaut, et ouvre automatiquement un groupe contenant une correction de Lead', () => {
    const groups = groupAlertsBySeverity(sampleAlerts);
    expect(isAlertGroupExpanded(groups[0]!, {})).toBe(true);
    expect(isAlertGroupExpanded(groups[1]!, {})).toBe(false);
    expect(isAlertGroupExpanded(groups[2]!, {})).toBe(false);

    // Alerte de correction de Lead dans le groupe warning -> s'ouvre automatiquement
    const withLeadFixWarning: BlindSpotAlert[] = [
      {
        id: 'w-lead',
        severity: 'warning',
        code: 'LEAD_INCOMPATIBLE',
        title: 'Harnais déconseillé en Lead',
        detail: 'Détail',
        remediation: 'Changer de Lead',
      },
      sampleAlerts[2]!,
    ];
    const autoGroups = groupAlertsBySeverity(withLeadFixWarning);
    expect(autoGroups[0]!.severity).toBe('warning');
    expect(autoGroups[0]!.hasLeadFix).toBe(true);
    expect(isAlertGroupExpanded(autoGroups[0]!, {})).toBe(true);
    expect(isAlertGroupExpanded(autoGroups[1]!, {})).toBe(false);

    // Un clic manuel peut replier le groupe tant que la signature de correction ne change pas
    const manualClosed = {
      warning: { open: false, leadFixSignature: autoGroups[0]!.leadFixSignature },
    };
    expect(isAlertGroupExpanded(autoGroups[0]!, manualClosed)).toBe(false);

    // Si une autre alerte Lead-fix apparaît, la signature change et le groupe se rouvre
    const newLeadFix = groupAlertsBySeverity([
      ...withLeadFixWarning,
      {
        id: 'w-lead-2',
        severity: 'warning',
        code: 'HARNESS_UNSUPPORTED',
        title: 'Autre correction Lead',
        detail: 'Détail',
        remediation: 'Corriger',
      },
    ]);
    expect(isAlertGroupExpanded(newLeadFix[0]!, manualClosed)).toBe(true);
  });

  it('sans alerte critique, replie le premier groupe présent et résume les nombres dans l’en-tête avec vrais boutons ARIA', () => {
    const compiled = compileGuide(DEFAULT_CONFIG);
    const critCount = compiled.alerts.filter((a) => a.severity === 'critical').length;
    const warnCount = compiled.alerts.filter((a) => a.severity === 'warning').length;
    const infoCount = compiled.alerts.filter((a) => a.severity === 'info').length;
    expect(critCount).toBe(0);
    expect(warnCount + infoCount).toBeGreaterThan(0);

    const { $, html } = renderTab(DEFAULT_CONFIG);

    // Groupe critique vide omis
    expect(html).not.toContain('À corriger');

    if (warnCount > 0) {
      expect(html).toContain(`${warnCount} vigilance`);
      const warnBtn = $('button[type="button"][aria-expanded]').filter((_, el) =>
        $(el).text().includes('Points de vigilance'),
      );
      expect(warnBtn.length).toBe(1);
      expect(warnBtn.attr('aria-expanded')).toBe('false');
      const panelId = warnBtn.attr('aria-controls');
      expect(panelId).toBeTruthy();
      expect($(`#${panelId}`).length).toBe(1);
      expect($(`#${panelId}`).attr('hidden')).toBeDefined();
    }

    if (infoCount > 0) {
      expect(html).toContain(`${infoCount} info`);
      const infoBtn = $('button[type="button"][aria-expanded]').filter((_, el) =>
        $(el).text().includes('Pour information'),
      );
      expect(infoBtn.length).toBe(1);
      expect(infoBtn.attr('aria-expanded')).toBe('false');
      const panelId = infoBtn.attr('aria-controls');
      expect(panelId).toBeTruthy();
      expect($(`#${panelId}`).length).toBe(1);
      expect($(`#${panelId}`).attr('hidden')).toBeDefined();
    }
  });

  it('garde « À corriger » toujours déplié avec bouton de correction de Lead quand une alerte critique est active', () => {
    const brokenLeadConfig: GeneratorConfig = {
      ...DEFAULT_CONFIG,
      // Retire le Lead actuel des modèles actifs -> alerte critique LEAD_DISABLED
      enabledModelIds: DEFAULT_CONFIG.enabledModelIds.filter(
        (id) => id !== DEFAULT_CONFIG.leadModelId,
      ),
    };
    const compiled = compileGuide(brokenLeadConfig);
    const criticalAlert = compiled.alerts.find((a) => a.severity === 'critical');
    expect(criticalAlert?.code).toBe('LEAD_DISABLED');

    const { $, html } = renderTab(brokenLeadConfig);
    expect(html).toContain('À corriger');
    expect(html).toContain(criticalAlert!.title);
    expect(html).toContain('Sélectionner le meilleur Lead actif');

    // Les groupes warning/info sans correction de Lead restent repliés
    const warnBtn = $('button[type="button"][aria-expanded]').filter((_, el) =>
      $(el).text().includes('Points de vigilance'),
    );
    if (warnBtn.length > 0) {
      expect(warnBtn.attr('aria-expanded')).toBe('false');
    }
  });

  it('ouvre automatiquement le groupe « Points de vigilance » quand il contient une alerte avec correction de Lead', () => {
    // Cherche un orchestrateur qui déconseille (warn) un harnais en Lead
    const warnOrch = ORCHESTRATORS.find((o) =>
      o.forbiddenLeadHarnesses.some((f) => f.severity === 'warning'),
    );
    expect(warnOrch).toBeDefined();
    const discouragedHarness = warnOrch!.forbiddenLeadHarnesses.find(
      (f) => f.severity === 'warning',
    )!.harness;
    const discouragedLeadModel = MODELS.find((m) => m.harness === discouragedHarness);
    expect(discouragedLeadModel).toBeDefined();

    const base = CONFIG_PRESETS[0]!.config;
    const warnLeadConfig: GeneratorConfig = {
      ...base,
      orchestratorId: warnOrch!.id,
      enabledHarnesses: Array.from(new Set([...base.enabledHarnesses, discouragedHarness])),
      enabledModelIds: Array.from(new Set([...base.enabledModelIds, discouragedLeadModel!.id])),
      leadModelId: discouragedLeadModel!.id,
      leadEffort: discouragedLeadModel!.defaultEffort,
    };

    const compiled = compileGuide(warnLeadConfig);
    const leadWarn = compiled.alerts.find(
      (a) => a.code === 'LEAD_INCOMPATIBLE' && a.severity === 'warning',
    );
    expect(leadWarn).toBeDefined();

    const { $, html } = renderTab(warnLeadConfig);
    const warnBtn = $('button[type="button"][aria-expanded]').filter((_, el) =>
      $(el).text().includes('Points de vigilance'),
    );
    expect(warnBtn.length).toBe(1);
    expect(warnBtn.attr('aria-expanded')).toBe('true');
    const panelId = warnBtn.attr('aria-controls');
    expect($(`#${panelId}`).attr('hidden')).toBeUndefined();
    expect(html).toContain(leadWarn!.title);
    expect(html).toContain('Sélectionner le meilleur Lead actif');
  });
});

describe('Outils sans orchestrateur', () => {
  const codex = getTargetById('codex')!;
  const codexConfig: GeneratorConfig = { ...DEFAULT_CONFIG, orchestratorId: 'codex' };
  const render = (config: GeneratorConfig) =>
    renderToStaticMarkup(
      <ConfiguratorTab
        config={config}
        onChange={noop}
        projectContext={companionModule.DEFAULT_PROJECT_CONTEXT}
        onProjectContextChange={noop}
        activePresetId={null}
        onApplyPreset={noop}
        onUndoPreset={null}
        onImportConfig={() => false}
      />,
    );

  it('propose les 3 outils sous « Sans orchestrateur »', () => {
    const html = render(DEFAULT_CONFIG);
    const section = cheerio.load(html.slice(html.indexOf('Sans orchestrateur'), html.indexOf('02 ·')));
    const names = section('button[aria-pressed]').map((_, el) => section(el).children().first().text()).get();
    expect(names).toEqual(STANDALONE_TARGETS.map((t) => t.shortName));
    expect(html).toContain('Orchestrateur cible');
    expect(html).not.toContain('Inutilisable dans');
  });

  it('signale les modèles inutilisables et propose un Lead de l’outil', () => {
    const html = render(codexConfig);
    expect(html).toContain('Outil cible');
    expect(html).toContain('Inutilisable dans Codex');
    expect(html).toContain('[hors Codex]');
    expect(html).toContain('ne tourne pas dans Codex.');
    expect(html).toMatch(/Prendre gpt-[\w.-]+ comme Lead/);
    expect(html).toContain('chantiers menés l’un après l’autre');
    expect(html).not.toContain('leads de chantier');
  });

  it('corrige le Lead sans rien retirer des réglages', () => {
    const fix = proposeToolFix(codexConfig, codex)!;
    expect(fix.leadChanged).toBe(true);
    expect(fix.lead.harness).toBe('codex');
    expect(fix.patch.enabledModelIds).toEqual(expect.arrayContaining(codexConfig.enabledModelIds));
    expect(fix.patch.enabledHarnesses).toEqual(expect.arrayContaining(codexConfig.enabledHarnesses));
    expect(proposeToolFix({ ...codexConfig, ...fix.patch }, codex)).toBeNull();
  });

  it('coche les modèles de l’outil quand aucun ne l’est', () => {
    const claudeOnly: GeneratorConfig = {
      ...codexConfig,
      enabledHarnesses: ['claude'],
      enabledModelIds: ['claude-opus-5-6'],
    };
    const fix = proposeToolFix(claudeOnly, codex)!;
    expect(fix.addedModelIds.length).toBeGreaterThan(0);
    expect(fix.patch.enabledHarnesses).toContain('codex');
    expect(compileGuide({ ...claudeOnly, ...fix.patch }).routableModels.length).toBeGreaterThan(0);
  });

  it('ne propose rien quand le Lead tourne dans l’outil, ni pour un orchestrateur', () => {
    expect(proposeToolFix(DEFAULT_CONFIG, getTargetById('claude-code')!)).toBeNull();
    expect(proposeToolFix(DEFAULT_CONFIG, getTargetById('traycer')!)).toBeNull();
  });

  it('résume une relecture par session neuve, pas une revue croisée', () => {
    const compiled = compileGuide(codexConfig);
    const html = renderToStaticMarkup(
      <RoutingSummary compiled={compiled} leadEffort={codexConfig.leadEffort} includeCrossReview />,
    );
    expect(html).toContain('Session neuve, sur votre accord');
    expect(html).toContain('ne tourne pas dans Codex');
    expect(html).not.toContain('Code écrit par');
  });
});

