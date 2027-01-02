import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import AdmZip from 'adm-zip';
import { afterEach, describe, expect, it } from 'vitest';
// @ts-expect-error -- plain ESM script, no type declarations
import * as ingestReportsModule from '../../scripts/ingest-gdocs-zip.mjs';
// @ts-expect-error -- plain ESM script, no type declarations
import * as ingestModelModule from '../../scripts/ingest-model-zip.mjs';

interface IngestModelResult {
  entry: {
    id: string;
    title: string;
    sourceFile: string;
    researchedAt: string;
    releaseDate: string | null;
    lineCount: number;
    wordCount: number;
    tableCount: number;
    imageCount: number;
    images: { fileName: string; publicPath: string; bytes: number }[];
  };
  manifest: {
    generatedAt: string | null;
    dossiers: IngestModelResult['entry'][];
  };
  noteCalls: number;
}

const ingestModelZip = (
  ingestModelModule as unknown as {
    ingestModelZip: (argv: string[], options?: { cwd?: string; today?: string }) => IngestModelResult;
  }
).ingestModelZip;

const runIngestReports = (
  ingestReportsModule as unknown as {
    runIngestReports: (argv: string[]) => void;
  }
).runIngestReports;

const tempDirs: string[] = [];

function makeTempDir(prefix = 'takt-model-ingest-'): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}

function writeJson(filePath: string, data: unknown) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, `${JSON.stringify(data, null, 2)}\n`, 'utf8');
}

function setupCatalogRoot(): string {
  const root = makeTempDir();
  writeJson(path.join(root, 'data', 'models', 'openai', 'gpt-6.2-sol.json'), {
    id: 'gpt-6.2-sol',
    name: 'GPT-6.2 Sol',
    provider: 'OpenAI',
    releaseDate: '2026-11-17',
  });
  writeJson(path.join(root, 'data', 'models', 'deepseek', 'deepseek-v4.1-flash-1214.json'), {
    id: 'deepseek-v4.1-flash-1214',
    name: 'DeepSeek V4.1 Flash 1214',
    provider: 'DeepSeek',
    releaseDate: '2026-12-14',
  });
  writeJson(path.join(root, 'data', 'backlog', 'microsoft', 'mai-code-2.1.json'), {
    id: 'mai-code-2.1',
    provider: 'Microsoft',
  });
  return root;
}

function createGdocsZip(
  zipPath: string,
  {
    htmlName = 'document.html',
    html,
    images = {},
    extraEntries = {},
    rawEntryRenames = {},
  }: {
    htmlName?: string;
    html?: string;
    images?: Record<string, Buffer>;
    extraEntries?: Record<string, Buffer | string>;
    rawEntryRenames?: Record<string, string>;
  },
) {
  fs.mkdirSync(path.dirname(zipPath), { recursive: true });
  const zip = new AdmZip();
  if (html !== undefined) {
    zip.addFile(htmlName, Buffer.from(html, 'utf8'));
  }
  for (const [name, buf] of Object.entries(images)) {
    zip.addFile(`images/${name}`, buf);
  }
  for (const [entryName, content] of Object.entries(extraEntries)) {
    zip.addFile(entryName, typeof content === 'string' ? Buffer.from(content, 'utf8') : content);
  }
  for (const [fromName, toRawName] of Object.entries(rawEntryRenames)) {
    const entry = zip.getEntry(fromName);
    if (entry) {
      entry.entryName = toRawName;
    }
  }
  zip.writeZip(zipPath);
  return zipPath;
}

// 6 Ko -> traité comme graphique bloc (pas glyphe inline < 5000 octets)
const FAKE_CHART_PNG = Buffer.concat([
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  Buffer.alloc(6000, 0x42),
]);
const FAKE_GLYPH_PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x01]);

const SAMPLE_HTML = `<!doctype html>
<html>
<head>
  <title>Titre HTML secours</title>
  <style>.sup1{vertical-align:super;font-size:9pt}.b1{font-weight:700}</style>
</head>
<body>
  <p class="title"><span>Audit terrain GPT-6.2 Sol</span></p>
  <h2>1. Comportement observé</h2>
  <p><span>Mesure vérifiée sur https://example.com/bench</span><span class="sup1">1</span><span> avec résultat stable.</span></p>
  <p><img src="images/chart1.png" alt="Courbe de latence" /></p>
  <p>Icône <img src="images/badge.png" /> en ligne.</p>
  <table>
    <tr><td><p>Métrique</p></td><td><p>Score</p></td></tr>
    <tr><td><p>Terminal-Bench</p></td><td><p>61,5 %</p></td></tr>
  </table>
  <h4>Sources des citations</h4>
  <ol>
    <li>Benchmark officiel, <a href="https://www.google.com/url?q=https://example.com/bench">https://example.com/bench</a></li>
  </ol>
</body>
</html>`;

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop()!;
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

describe('ingestion de dossiers modèles (scripts/ingest-model-zip.mjs)', () => {
  it('ingère un zip (nom avec espaces et accents) avec notes, tableau, images et id à points', () => {
    const root = setupCatalogRoot();
    const externalDir = makeTempDir('takt-ext-zip-');
    const sourceZip = createGdocsZip(path.join(externalDir, 'Recherche approfondie — été 2026.zip'), {
      html: SAMPLE_HTML,
      images: { 'chart1.png': FAKE_CHART_PNG, 'badge.png': FAKE_GLYPH_PNG },
    });

    const result = ingestModelZip(
      ['gpt-6.2-sol', sourceZip, '--date=2026-12-20', `--root=${root}`],
      { today: '2026-12-25' },
    );

    expect(result.noteCalls).toBe(1);
    expect(result.entry.id).toBe('gpt-6.2-sol');
    expect(result.entry.title).toBe('Audit terrain GPT-6.2 Sol');
    expect(result.entry.sourceFile).toBe('gpt-6.2-sol.zip');
    expect(result.entry.researchedAt).toBe('2026-12-20');
    expect(result.entry.releaseDate).toBe('2026-11-17');
    expect(result.entry.tableCount).toBe(1);
    expect(result.entry.imageCount).toBe(2);

    // Archive copiée en sources/raw/modeles/<id>.zip
    const archivedZip = path.join(root, 'sources', 'raw', 'modeles', 'gpt-6.2-sol.zip');
    expect(fs.existsSync(archivedZip)).toBe(true);
    expect(fs.readFileSync(archivedZip).equals(fs.readFileSync(sourceZip))).toBe(true);

    // Markdown identique dans sources/clean/modeles/ et src/data/model-reports/
    const cleanMd = fs.readFileSync(path.join(root, 'sources', 'clean', 'modeles', 'gpt-6.2-sol.md'), 'utf8');
    const dataMd = fs.readFileSync(path.join(root, 'src', 'data', 'model-reports', 'gpt-6.2-sol.md'), 'utf8');
    expect(dataMd).toBe(cleanMd);
    expect(dataMd).toContain('# Audit terrain GPT-6.2 Sol');
    expect(dataMd).toContain('[https://example.com/bench](https://example.com/bench)[1](#source-1)');
    expect(dataMd).toContain('| Métrique | Score |');
    expect(dataMd).toContain('![Courbe de latence](/reports/modeles/gpt-6.2-sol/chart1.png)');
    expect(dataMd).toContain('![symbole-inline-badge.png](/reports/modeles/gpt-6.2-sol/badge.png)');
    // Redirection Google nettoyée
    expect(dataMd).not.toContain('google.com/url');

    // Images extraites sous public/reports/modeles/<id>/
    expect(fs.existsSync(path.join(root, 'public', 'reports', 'modeles', 'gpt-6.2-sol', 'chart1.png'))).toBe(true);
    expect(fs.existsSync(path.join(root, 'public', 'reports', 'modeles', 'gpt-6.2-sol', 'badge.png'))).toBe(true);

    // Manifeste écrit et valide (images triées de manière déterministe)
    const manifest = JSON.parse(
      fs.readFileSync(path.join(root, 'src', 'data', 'model-reports', 'manifest.json'), 'utf8'),
    );
    expect(manifest.generatedAt).toBe('2026-12-20');
    expect(manifest.dossiers).toHaveLength(1);
    expect(manifest.dossiers[0].images.map((i: { publicPath: string }) => i.publicPath)).toEqual([
      '/reports/modeles/gpt-6.2-sol/badge.png',
      '/reports/modeles/gpt-6.2-sol/chart1.png',
    ]);
  });

  it('applique la priorité de titre : H1, sinon <title>, sinon nom du modèle (et accepte le backlog)', () => {
    const root = setupCatalogRoot();
    const ext = makeTempDir('takt-title-');

    const zipHtmlTitle = createGdocsZip(path.join(ext, 'no-h1.zip'), {
      html: '<html><head><title>Rapport DeepSeek V4.1</title></head><body><h2>Section</h2><p>Texte.</p></body></html>',
    });
    const res1 = ingestModelZip(
      ['deepseek-v4.1-flash-1214', zipHtmlTitle, '--date=2026-12-22', `--root=${root}`],
      { today: '2026-12-25' },
    );
    expect(res1.entry.title).toBe('Rapport DeepSeek V4.1');

    const zipNoTitle = createGdocsZip(path.join(ext, 'no-title.zip'), {
      html: '<html><head></head><body><h2>Section</h2><p>Texte sans titre.</p></body></html>',
    });
    const res2 = ingestModelZip(
      ['gpt-6.2-sol', zipNoTitle, '--date=2026-12-23', `--root=${root}`],
      { today: '2026-12-25' },
    );
    expect(res2.entry.title).toBe('GPT-6.2 Sol');

    const zipBacklog = createGdocsZip(path.join(ext, 'backlog.zip'), {
      html: '<html><head></head><body><p>Notes backlog.</p></body></html>',
    });
    const res3 = ingestModelZip(
      ['mai-code-2.1', zipBacklog, '--date=2026-12-24', `--root=${root}`],
      { today: '2026-12-25' },
    );
    expect(res3.entry.title).toBe('mai-code-2.1');
    expect(res3.entry.releaseDate).toBeNull();
  });

  it('rejette un id inconnu en listant les ids valides sans rien écrire', () => {
    const root = setupCatalogRoot();
    const ext = makeTempDir('takt-unknown-');
    const sourceZip = createGdocsZip(path.join(ext, 'doc.zip'), { html: SAMPLE_HTML });

    expect(() =>
      ingestModelZip(['modele-invente', sourceZip, '--date=2026-12-20', `--root=${root}`], {
        today: '2026-12-25',
      }),
    ).toThrow(/Modèle inconnu "modele-invente"[\s\S]*deepseek-v4\.1-flash-1214[\s\S]*gpt-6\.2-sol[\s\S]*mai-code-2\.1/);

    expect(fs.existsSync(path.join(root, 'sources'))).toBe(false);
    expect(fs.existsSync(path.join(root, 'src'))).toBe(false);
    expect(fs.existsSync(path.join(root, 'public'))).toBe(false);
  });

  it('rejette une date absente (nouveau dossier), impossible ou dans le futur sans rien écrire', () => {
    const root = setupCatalogRoot();
    const ext = makeTempDir('takt-dates-');
    const sourceZip = createGdocsZip(path.join(ext, 'doc.zip'), { html: SAMPLE_HTML });

    // Date absente pour un nouveau dossier
    expect(() =>
      ingestModelZip(['gpt-6.2-sol', sourceZip, `--root=${root}`], { today: '2026-12-25' }),
    ).toThrow(/--date=YYYY-MM-DD est obligatoire/);

    // Date impossible (30 février)
    expect(() =>
      ingestModelZip(['gpt-6.2-sol', sourceZip, '--date=2026-02-30', `--root=${root}`], {
        today: '2026-12-25',
      }),
    ).toThrow(/invalide/i);

    // Date dans le futur
    expect(() =>
      ingestModelZip(['gpt-6.2-sol', sourceZip, '--date=2026-12-26', `--root=${root}`], {
        today: '2026-12-25',
      }),
    ).toThrow(/futur/i);

    expect(fs.existsSync(path.join(root, 'sources'))).toBe(false);
    expect(fs.existsSync(path.join(root, 'src'))).toBe(false);
    expect(fs.existsSync(path.join(root, 'public'))).toBe(false);
  });

  it('un zip invalide (sans html, traversée, entrée inattendue, corrompu) échoue sans rien écrire ni casser un dossier existant', () => {
    const root = setupCatalogRoot();
    const ext = makeTempDir('takt-badzip-');

    const noHtmlZip = createGdocsZip(path.join(ext, 'no-html.zip'), {
      images: { 'chart1.png': FAKE_CHART_PNG },
    });
    expect(() =>
      ingestModelZip(['gpt-6.2-sol', noHtmlZip, '--date=2026-12-20', `--root=${root}`], {
        today: '2026-12-25',
      }),
    ).toThrow(/No \.html file found/);

    const traversalZip = createGdocsZip(path.join(ext, 'traversal.zip'), {
      html: SAMPLE_HTML,
      extraEntries: { 'evil.txt': 'nope' },
      rawEntryRenames: { 'evil.txt': '../evil.txt' },
    });
    expect(() =>
      ingestModelZip(['gpt-6.2-sol', traversalZip, '--date=2026-12-20', `--root=${root}`], {
        today: '2026-12-25',
      }),
    ).toThrow(/Unsafe path segment/);

    const unexpectedZip = createGdocsZip(path.join(ext, 'unexpected.zip'), {
      html: SAMPLE_HTML,
      extraEntries: { 'extra.txt': 'nope' },
    });
    expect(() =>
      ingestModelZip(['gpt-6.2-sol', unexpectedZip, '--date=2026-12-20', `--root=${root}`], {
        today: '2026-12-25',
      }),
    ).toThrow(/Unexpected ZIP entry/);

    const corruptZip = path.join(ext, 'corrupt.zip');
    fs.writeFileSync(corruptZip, 'not a zip file', 'utf8');
    expect(() =>
      ingestModelZip(['gpt-6.2-sol', corruptZip, '--date=2026-12-20', `--root=${root}`], {
        today: '2026-12-25',
      }),
    ).toThrow();

    // Aucune sortie créée après ces échecs
    expect(fs.existsSync(path.join(root, 'sources'))).toBe(false);
    expect(fs.existsSync(path.join(root, 'src'))).toBe(false);
    expect(fs.existsSync(path.join(root, 'public'))).toBe(false);

    // Maintenant on ingère un dossier valide, puis on tente une réingestion avec un zip invalide
    const validZip = createGdocsZip(path.join(ext, 'valid.zip'), {
      html: SAMPLE_HTML,
      images: { 'chart1.png': FAKE_CHART_PNG },
    });
    ingestModelZip(['gpt-6.2-sol', validZip, '--date=2026-12-20', `--root=${root}`], {
      today: '2026-12-25',
    });

    const beforeRaw = fs.readFileSync(path.join(root, 'sources', 'raw', 'modeles', 'gpt-6.2-sol.zip'));
    const beforeMd = fs.readFileSync(path.join(root, 'src', 'data', 'model-reports', 'gpt-6.2-sol.md'), 'utf8');
    const beforeManifest = fs.readFileSync(
      path.join(root, 'src', 'data', 'model-reports', 'manifest.json'),
      'utf8',
    );

    expect(() =>
      ingestModelZip(['gpt-6.2-sol', noHtmlZip, '--date=2026-12-24', `--root=${root}`], {
        today: '2026-12-25',
      }),
    ).toThrow();

    expect(fs.readFileSync(path.join(root, 'sources', 'raw', 'modeles', 'gpt-6.2-sol.zip')).equals(beforeRaw)).toBe(true);
    expect(fs.readFileSync(path.join(root, 'src', 'data', 'model-reports', 'gpt-6.2-sol.md'), 'utf8')).toBe(beforeMd);
    expect(fs.readFileSync(path.join(root, 'src', 'data', 'model-reports', 'manifest.json'), 'utf8')).toBe(beforeManifest);
  });

  it('réingère un même modèle (sans chemin zip ni --date, puis avec nouveau zip et images remplacées)', () => {
    const root = setupCatalogRoot();
    const ext = makeTempDir('takt-reingest-');

    const v1Zip = createGdocsZip(path.join(ext, 'v1.zip'), {
      html: SAMPLE_HTML,
      images: { 'chart1.png': FAKE_CHART_PNG, 'old-extra.png': FAKE_GLYPH_PNG },
    });
    ingestModelZip(['gpt-6.2-sol', v1Zip, '--date=2026-12-20', `--root=${root}`], {
      today: '2026-12-25',
    });
    expect(
      fs.existsSync(path.join(root, 'public', 'reports', 'modeles', 'gpt-6.2-sol', 'old-extra.png')),
    ).toBe(true);

    // Réingestion depuis sources/raw/modeles/gpt-6.2-sol.zip sans passer de zip ni --date
    const rerun = ingestModelZip(['gpt-6.2-sol', `--root=${root}`], { today: '2026-12-25' });
    expect(rerun.entry.researchedAt).toBe('2026-12-20');
    expect(rerun.manifest.dossiers).toHaveLength(1);

    // Nouvelle version avec une seule nouvelle image : l'ancienne image disparaît
    const v2Zip = createGdocsZip(path.join(ext, 'v2.zip'), {
      html: '<html><body><h1>GPT-6.2 Sol v2</h1><p><img src="images/new-chart.png" alt="Nouveau" /></p></body></html>',
      images: { 'new-chart.png': FAKE_CHART_PNG },
    });
    const updated = ingestModelZip(
      ['gpt-6.2-sol', v2Zip, '--date=2026-12-24', `--root=${root}`],
      { today: '2026-12-25' },
    );
    expect(updated.entry.title).toBe('GPT-6.2 Sol v2');
    expect(updated.entry.researchedAt).toBe('2026-12-24');
    expect(updated.manifest.dossiers).toHaveLength(1);
    expect(
      fs.existsSync(path.join(root, 'public', 'reports', 'modeles', 'gpt-6.2-sol', 'new-chart.png')),
    ).toBe(true);
    expect(
      fs.existsSync(path.join(root, 'public', 'reports', 'modeles', 'gpt-6.2-sol', 'old-extra.png')),
    ).toBe(false);
  });

  it('non-interférence dans les deux sens avec npm run ingest (scripts/ingest-gdocs-zip.mjs)', () => {
    const root = setupCatalogRoot();
    const ext = makeTempDir('takt-noninterf-');

    // 1. Créer un rapport source dans sources/raw/01-rapport.zip et l'ingérer
    createGdocsZip(path.join(root, 'sources', 'raw', '01-rapport.zip'), {
      html: '<html><body><h1>Rapport 01</h1><p><img src="images/r1.png" alt="R1" /></p></body></html>',
      images: { 'r1.png': FAKE_CHART_PNG },
    });
    runIngestReports([`--root=${root}`, '--date=2026-12-20']);

    const reportCleanBefore = fs.readFileSync(path.join(root, 'sources', 'clean', '01-rapport.md'), 'utf8');
    const reportDataBefore = fs.readFileSync(path.join(root, 'src', 'data', 'reports', '01-rapport.md'), 'utf8');
    const reportManifestBefore = fs.readFileSync(
      path.join(root, 'src', 'data', 'reports', 'manifest.json'),
      'utf8',
    );
    const reportImgBefore = fs.readFileSync(path.join(root, 'public', 'reports', '01-rapport', 'r1.png'));

    // 2. Ingérer un dossier modèle -> ne doit toucher aucun fichier des rapports
    const modelZip = createGdocsZip(path.join(ext, 'sol.zip'), {
      html: SAMPLE_HTML,
      images: { 'chart1.png': FAKE_CHART_PNG },
    });
    ingestModelZip(['gpt-6.2-sol', modelZip, '--date=2026-12-23', `--root=${root}`], {
      today: '2026-12-25',
    });

    expect(fs.readFileSync(path.join(root, 'sources', 'clean', '01-rapport.md'), 'utf8')).toBe(reportCleanBefore);
    expect(fs.readFileSync(path.join(root, 'src', 'data', 'reports', '01-rapport.md'), 'utf8')).toBe(reportDataBefore);
    expect(fs.readFileSync(path.join(root, 'src', 'data', 'reports', 'manifest.json'), 'utf8')).toBe(
      reportManifestBefore,
    );
    expect(fs.readFileSync(path.join(root, 'public', 'reports', '01-rapport', 'r1.png')).equals(reportImgBefore)).toBe(
      true,
    );

    const modelCleanBefore = fs.readFileSync(
      path.join(root, 'sources', 'clean', 'modeles', 'gpt-6.2-sol.md'),
      'utf8',
    );
    const modelDataBefore = fs.readFileSync(
      path.join(root, 'src', 'data', 'model-reports', 'gpt-6.2-sol.md'),
      'utf8',
    );
    const modelManifestBefore = fs.readFileSync(
      path.join(root, 'src', 'data', 'model-reports', 'manifest.json'),
      'utf8',
    );
    const modelImgBefore = fs.readFileSync(
      path.join(root, 'public', 'reports', 'modeles', 'gpt-6.2-sol', 'chart1.png'),
    );

    // 3. Relancer npm run ingest -> ne doit ni lire sources/raw/modeles, ni écraser/supprimer les dossiers modèles
    runIngestReports([`--root=${root}`, '--date=2026-12-20']);

    const reportsManifestAfter = JSON.parse(
      fs.readFileSync(path.join(root, 'src', 'data', 'reports', 'manifest.json'), 'utf8'),
    );
    expect(reportsManifestAfter.reports.map((r: { id: string }) => r.id)).toEqual(['01-rapport']);
    expect(fs.readFileSync(path.join(root, 'sources', 'clean', 'modeles', 'gpt-6.2-sol.md'), 'utf8')).toBe(
      modelCleanBefore,
    );
    expect(fs.readFileSync(path.join(root, 'src', 'data', 'model-reports', 'gpt-6.2-sol.md'), 'utf8')).toBe(
      modelDataBefore,
    );
    expect(fs.readFileSync(path.join(root, 'src', 'data', 'model-reports', 'manifest.json'), 'utf8')).toBe(
      modelManifestBefore,
    );
    expect(
      fs
        .readFileSync(path.join(root, 'public', 'reports', 'modeles', 'gpt-6.2-sol', 'chart1.png'))
        .equals(modelImgBefore),
    ).toBe(true);
  });

  it('remplace les symboles transcrits par leur texte, sans toucher aux autres images', () => {
    const img = (n: string) => `![symbole-inline-${n}.png](/reports/modeles/x/${n}.png)`;
    const texts = new Map([['a.png', '$8/$'], ['b.png', '$12 contre ~$']]);
    const apply = (md: string) => ingestModelModule.applyInlineImageTexts(md, texts);
    expect(apply(`tarif ( ${img('a')} 40)`)).toBe('tarif ($8/$40)');
    expect(apply(`coûte  ${img('a')} 40 et (~ ${img('b')} 27)`)).toBe('coûte $8/$40 et (~$12 contre ~$27)');
    expect(apply(`soit ${img('a')} **40** ici`)).toBe('soit **$8/$40** ici');
    expect(apply(`reste ${img('c')} 5`)).toBe(`reste ${img('c')} 5`);
  });

  it('corrige les erreurs du dossier à chaque import, et refuse une correction introuvable', () => {
    const root = setupCatalogRoot();
    const sourceZip = createGdocsZip(path.join(makeTempDir('takt-ext-zip-'), 'dossier.zip'), {
      html: SAMPLE_HTML,
      images: { 'chart1.png': FAKE_CHART_PNG, 'badge.png': FAKE_GLYPH_PNG },
    });
    const correctionsPath = path.join(root, 'sources', 'raw', 'modeles', 'gpt-6.2-sol.corrections.json');
    const cleanPath = path.join(root, 'sources', 'clean', 'modeles', 'gpt-6.2-sol.md');
    const run = () =>
      ingestModelZip(['gpt-6.2-sol', sourceZip, '--date=2026-12-20', `--root=${root}`], {
        today: '2026-12-25',
      });
    const correction = { avant: '61,5 %', apres: '58,0 % ($1)', source: 'https://example.com/bench' };

    writeJson(correctionsPath, { textCorrections: [correction] });
    run();
    run();
    const corrected = fs.readFileSync(cleanPath, 'utf8');
    expect(corrected).toContain('58,0 % ($1)');
    expect(corrected).not.toContain('61,5 %');

    writeJson(correctionsPath, { textCorrections: [{ ...correction, avant: 'passage absent' }] });
    expect(run).toThrow(/trouvée 0 fois/);
    writeJson(correctionsPath, { textCorrections: [{ ...correction, avant: 'e' }] });
    expect(run).toThrow(/trouvée \d+ fois/);
    writeJson(correctionsPath, { textCorrections: [{ avant: '61,5 %', apres: '58,0 %' }] });
    expect(run).toThrow(/source sont requis/);
    expect(fs.readFileSync(cleanPath, 'utf8')).toBe(corrected);
  });

  it('le manifeste commité correspond aux fichiers publiés, et n’est pas exclu par .gitignore', () => {
    const manifestPath = path.resolve(process.cwd(), 'src', 'data', 'model-reports', 'manifest.json');
    const parsed = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
    const ids = parsed.dossiers.map((d: { id: string }) => d.id);
    const catalog = ingestModelModule.loadCatalogModels(process.cwd());
    expect(ids.filter((id: string) => !catalog.has(id))).toEqual([]);
    const published = fs
      .readdirSync(path.dirname(manifestPath))
      .filter((f) => f.endsWith('.md'))
      .map((f) => f.slice(0, -'.md'.length));
    expect([...ids].sort()).toEqual(published.sort());
    for (const dossier of parsed.dossiers) {
      expect(fs.existsSync(path.resolve('sources', 'raw', 'modeles', dossier.sourceFile))).toBe(true);
      for (const image of dossier.images) {
        expect(fs.existsSync(path.join('public', image.publicPath))).toBe(true);
      }
    }

    const gitignore = fs.readFileSync(path.resolve(process.cwd(), '.gitignore'), 'utf8');
    for (const forbidden of ['sources/raw/modeles', 'sources/clean/modeles', 'model-reports', 'public/reports/modeles']) {
      expect(gitignore).not.toContain(forbidden);
    }
  });
});
