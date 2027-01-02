import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import {
  cleanGoogleDocsHtml,
  computeMarkdownStats,
  createTurndown,
  ensureDir,
  extractHtmlTitle,
  isSafeSourceId,
  isValidIsoDate,
  postProcessMarkdown,
  replaceDestinationsAtomically,
  stripTitleMarkup,
  validateAndReadZipSource,
} from './ingest-gdocs-zip.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DEFAULT_ROOT_DIR = path.resolve(__dirname, '..');

const USAGE =
  'Usage : npm run ingest:model -- <model-id> [<chemin-du-zip>] --date=YYYY-MM-DD [--root=<dir>]';

function getLocalTodayIso() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function listJsonFiles(dir) {
  if (!fs.existsSync(dir) || !fs.statSync(dir).isDirectory()) {
    return [];
  }
  return fs
    .readdirSync(dir, { recursive: true })
    .map(String)
    .filter((entry) => entry.endsWith('.json'))
    .map((entry) => path.join(dir, entry))
    .sort();
}

/** Charge les modèles du catalogue (data/models/** et data/backlog/**). */
function loadCatalogModels(rootDir) {
  const models = new Map();
  const dirs = [
    path.join(rootDir, 'data', 'models'),
    path.join(rootDir, 'data', 'backlog'),
  ];

  for (const dir of dirs) {
    for (const filePath of listJsonFiles(dir)) {
      let parsed;
      try {
        parsed = JSON.parse(fs.readFileSync(filePath, 'utf8'));
      } catch (err) {
        throw new Error(
          `Fiche catalogue illisible (${path.relative(rootDir, filePath)}) : ${
            err instanceof Error ? err.message : String(err)
          }`,
          { cause: err },
        );
      }
      if (!parsed || typeof parsed !== 'object' || typeof parsed.id !== 'string' || !parsed.id.trim()) {
        continue;
      }
      const id = parsed.id.trim();
      const name = typeof parsed.name === 'string' && parsed.name.trim() ? parsed.name.trim() : id;
      const releaseDate =
        typeof parsed.releaseDate === 'string' && parsed.releaseDate.trim()
          ? parsed.releaseDate.trim()
          : null;
      models.set(id, { id, name, releaseDate });
    }
  }

  return models;
}

function parseCliArgs(argv, cwd = process.cwd()) {
  let date = null;
  let root = DEFAULT_ROOT_DIR;
  const positional = [];

  for (const arg of argv) {
    if (arg === '--') {
      continue;
    }
    if (arg.startsWith('--date=')) {
      const value = arg.slice('--date='.length);
      if (!isValidIsoDate(value)) {
        throw new Error(`Valeur --date invalide "${value}". Format attendu : YYYY-MM-DD (date réelle).`);
      }
      date = value;
    } else if (arg.startsWith('--root=')) {
      const rawRoot = arg.slice('--root='.length);
      if (!rawRoot) {
        throw new Error('Valeur --root invalide : chemin vide.');
      }
      root = path.resolve(cwd, rawRoot);
    } else if (arg.startsWith('--')) {
      throw new Error(`Option inconnue "${arg}". ${USAGE}`);
    } else {
      positional.push(arg);
    }
  }

  if (positional.length === 0) {
    throw new Error(`Identifiant de modèle manquant. ${USAGE}`);
  }
  if (positional.length > 2) {
    throw new Error(`Trop d'arguments (${positional.length}). ${USAGE}`);
  }

  if (!fs.existsSync(root) || !fs.statSync(root).isDirectory()) {
    throw new Error(`Répertoire racine introuvable : ${root}`);
  }

  const modelId = positional[0];
  const zipArg = positional[1] ?? null;

  return { modelId, zipArg, date, root };
}

function loadExistingManifest(manifestPath) {
  if (!fs.existsSync(manifestPath)) {
    return { generatedAt: null, dossiers: [] };
  }
  let parsed;
  try {
    parsed = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  } catch (err) {
    throw new Error(
      `Manifeste ${manifestPath} invalide (${err instanceof Error ? err.message : String(err)}).`,
      { cause: err },
    );
  }
  if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.dossiers)) {
    throw new Error(`Manifeste ${manifestPath} invalide : champ "dossiers" manquant ou non tableau.`);
  }
  return parsed;
}

function validateResearchDate(date, todayIso) {
  if (!isValidIsoDate(date)) {
    throw new Error(`Date de recherche invalide "${date}". Format attendu : YYYY-MM-DD (date réelle).`);
  }
  if (date > todayIso) {
    throw new Error(
      `Date de recherche dans le futur refusée : "${date}" (aujourd'hui : ${todayIso}).`,
    );
  }
  return date;
}

function extractModelDossierTitle(markdown, htmlTitle, modelName) {
  const h1Match = markdown.match(/^#\s+(.+)$/m);
  if (h1Match && h1Match[1]) {
    const cleaned = stripTitleMarkup(h1Match[1]);
    if (cleaned) return cleaned;
  }
  if (htmlTitle) {
    const cleaned = stripTitleMarkup(htmlTitle);
    if (cleaned) return cleaned;
  }
  return modelName;
}

/**
 * Corrections manuelles d'un dossier (`sources/raw/modeles/<id>.corrections.json`), relues à chaque
 * import. `inlineImages` : clé = SHA-256 de l'image, un nouvel export qui renumérote les images reste
 * corrigé. `textCorrections` : erreurs du dossier, chacune avec la source qui la corrige.
 */
function loadCorrections(filePath) {
  if (!fs.existsSync(filePath)) return { inlineImages: new Map(), textCorrections: [] };
  let parsed;
  try {
    parsed = JSON.parse(fs.readFileSync(filePath, 'utf8'));
  } catch (err) {
    throw new Error(
      `Corrections illisibles (${filePath}) : ${err instanceof Error ? err.message : String(err)}`,
      { cause: err },
    );
  }
  const entries = Object.entries(parsed?.inlineImages ?? {});
  for (const [hash, text] of entries) {
    if (!/^[0-9a-f]{64}$/.test(hash) || typeof text !== 'string' || !text.trim()) {
      throw new Error(`Correction invalide dans ${filePath} : "${hash}".`);
    }
  }
  const textCorrections = parsed?.textCorrections ?? [];
  const isText = (value) => typeof value === 'string' && value.trim() !== '';
  if (
    !Array.isArray(textCorrections) ||
    !textCorrections.every((c) => isText(c?.avant) && typeof c.apres === 'string' && isText(c.source))
  ) {
    throw new Error(`textCorrections invalide dans ${filePath} : avant, apres et source sont requis.`);
  }
  return { inlineImages: new Map(entries), textCorrections };
}

/** Un passage absent ou ambigu arrête l'import : une correction ne doit jamais se perdre en silence. */
function applyTextCorrections(markdown, textCorrections) {
  return textCorrections.reduce((text, { avant, apres }) => {
    const count = text.split(avant).length - 1;
    if (count !== 1) {
      throw new Error(`Correction de texte trouvée ${count} fois au lieu d'une : "${avant}".`);
    }
    return text.replace(avant, () => apres);
  }, markdown);
}

/** Remplace les symboles inline transcrits par leur texte, collé à la suite de la phrase. */
function applyInlineImageTexts(markdown, textByFileName) {
  return markdown.replace(
    /([ \t\u00a0]*)!\[symbole-inline-([^\]]+)\]\([^)]*\)(?:[ \t\u00a0]+(\*{1,2})(?=[^\s*])|[ \t\u00a0]*)/g,
    (match, before, fileName, emphasis = '', offset) => {
      const text = textByFileName.get(fileName);
      if (text === undefined) return match;
      const glued = !before || /[(~]/.test(markdown[offset - 1] ?? '(');
      return `${glued ? '' : ' '}${emphasis}${text}`;
    },
  );
}

/**
 * Ingère un export Google Docs ZIP pour un modèle du catalogue.
 * Rien n'est écrit sur disque si une étape de validation ou de conversion échoue.
 */
function ingestModelZip(argv = process.argv.slice(2), options = {}) {
  const cwd = options.cwd ?? process.cwd();
  const todayIso = options.today ?? getLocalTodayIso();
  const { modelId, zipArg, date: cliDate, root: rootDir } = parseCliArgs(argv, cwd);

  const catalog = loadCatalogModels(rootDir);
  const validIds = [...catalog.keys()].sort((a, b) => a.localeCompare(b));
  if (validIds.length === 0) {
    throw new Error(`Aucun modèle trouvé dans data/models ou data/backlog sous ${rootDir}.`);
  }

  const catalogModel = catalog.get(modelId);
  if (!catalogModel) {
    throw new Error(
      `Modèle inconnu "${modelId}". Identifiants valides du catalogue : ${validIds.join(', ')}`,
    );
  }
  if (!isSafeSourceId(modelId)) {
    throw new Error(`Identifiant de modèle non sûr : "${modelId}".`);
  }

  const rawModelesDir = path.join(rootDir, 'sources', 'raw', 'modeles');
  const cleanModelesDir = path.join(rootDir, 'sources', 'clean', 'modeles');
  const dataModelReportsDir = path.join(rootDir, 'src', 'data', 'model-reports');
  const publicModelesDir = path.join(rootDir, 'public', 'reports', 'modeles');
  const manifestPath = path.join(dataModelReportsDir, 'manifest.json');
  const archivedZipPath = path.join(rawModelesDir, `${modelId}.zip`);

  const existingManifest = loadExistingManifest(manifestPath);
  const existingEntry = existingManifest.dossiers.find((d) => d && d.id === modelId);

  let researchedAt;
  if (cliDate) {
    researchedAt = validateResearchDate(cliDate, todayIso);
  } else if (existingEntry && typeof existingEntry.researchedAt === 'string') {
    researchedAt = validateResearchDate(existingEntry.researchedAt, todayIso);
  } else {
    throw new Error(
      `--date=YYYY-MM-DD est obligatoire pour un nouveau dossier ("${modelId}"). ${USAGE}`,
    );
  }

  let inputZipPath;
  let shouldArchiveZip = false;
  if (zipArg !== null) {
    inputZipPath = path.resolve(cwd, zipArg);
    if (!fs.existsSync(inputZipPath) || !fs.statSync(inputZipPath).isFile()) {
      throw new Error(`Fichier ZIP introuvable : ${inputZipPath}`);
    }
    shouldArchiveZip = path.resolve(inputZipPath) !== path.resolve(archivedZipPath);
  } else {
    inputZipPath = archivedZipPath;
    if (!fs.existsSync(archivedZipPath) || !fs.statSync(archivedZipPath).isFile()) {
      throw new Error(
        `Archive introuvable : ${archivedZipPath}. Passez le chemin du ZIP ou placez-le à cet emplacement.`,
      );
    }
  }

  // Validation complète de l'archive et conversion en mémoire AVANT toute écriture sur disque.
  const { htmlContent, imagePayloads } = validateAndReadZipSource({
    filePath: inputZipPath,
    fileName: path.basename(inputZipPath),
  });

  const allPayloads = [...imagePayloads].sort((a, b) => a.baseName.localeCompare(b.baseName));
  const { inlineImages: inlineTexts, textCorrections } = loadCorrections(
    path.join(rawModelesDir, `${modelId}.corrections.json`),
  );
  const textByFileName = new Map();
  for (const { baseName, buf } of allPayloads) {
    const text = inlineTexts.get(crypto.createHash('sha256').update(buf).digest('hex'));
    if (text !== undefined) textByFileName.set(baseName, text);
  }
  const htmlTitle = extractHtmlTitle(htmlContent);
  const extractedImages = [];
  const extractedImageMeta = new Map();
  for (const { baseName, buf } of allPayloads) {
    const meta = {
      fileName: baseName,
      publicPath: `/reports/modeles/${modelId}/${baseName}`,
      bytes: buf.length,
    };
    if (!textByFileName.has(baseName)) extractedImages.push(meta);
    extractedImageMeta.set(baseName, meta);
  }

  const { html: cleanedHtml, noteCalls } = cleanGoogleDocsHtml(
    htmlContent,
    modelId,
    extractedImageMeta,
    { imageUrlPrefix: '/reports/modeles' },
  );
  const turndown = createTurndown();
  const rawMarkdown = turndown.turndown(cleanedHtml);
  const markdown = applyTextCorrections(
    applyInlineImageTexts(postProcessMarkdown(rawMarkdown), textByFileName),
    textCorrections,
  );
  // Une image transcrite n'est plus citée : elle n'est pas publiée.
  const sortedPayloads = allPayloads.filter(({ baseName }) => !textByFileName.has(baseName));
  const remainingGlyphs = (markdown.match(/!\[symbole-inline-/g) ?? []).length;
  const title = extractModelDossierTitle(markdown, htmlTitle, catalogModel.name);
  const { lineCount, wordCount, tableCount } = computeMarkdownStats(markdown);

  const entry = {
    id: modelId,
    title,
    sourceFile: `${modelId}.zip`,
    researchedAt,
    releaseDate: catalogModel.releaseDate,
    lineCount,
    wordCount,
    tableCount,
    imageCount: extractedImages.length,
    images: extractedImages,
  };

  const nextDossiers = [
    ...existingManifest.dossiers.filter((d) => d && d.id !== modelId),
    entry,
  ].sort((a, b) => a.id.localeCompare(b.id));

  const generatedAt = nextDossiers.reduce(
    (max, item) => (item.researchedAt && (!max || item.researchedAt > max) ? item.researchedAt : max),
    null,
  );
  const nextManifest = {
    generatedAt,
    dossiers: nextDossiers,
  };

  // Staging atomique puis bascule tout-ou-rien.
  const runId = `${process.pid}-${Date.now()}-${crypto.randomBytes(4).toString('hex')}`;
  const stageDir = path.join(rootDir, `.ingest-tmp-${runId}`);
  const backupDir = path.join(rootDir, `.ingest-bak-${runId}`);
  let canDeleteBackup = true;

  try {
    ensureDir(stageDir);

    const replacements = [];

    if (shouldArchiveZip) {
      const stagedZipPath = path.join(stageDir, 'raw.zip');
      fs.copyFileSync(inputZipPath, stagedZipPath);
      replacements.push({
        staged: stagedZipPath,
        dest: archivedZipPath,
        backup: path.join(backupDir, 'raw.zip'),
      });
    }

    const stagedCleanMd = path.join(stageDir, 'clean.md');
    const stagedDataMd = path.join(stageDir, 'data.md');
    const stagedManifest = path.join(stageDir, 'manifest.json');
    fs.writeFileSync(stagedCleanMd, markdown, 'utf8');
    fs.writeFileSync(stagedDataMd, markdown, 'utf8');
    fs.writeFileSync(stagedManifest, `${JSON.stringify(nextManifest, null, 2)}\n`, 'utf8');

    replacements.push(
      {
        staged: stagedCleanMd,
        dest: path.join(cleanModelesDir, `${modelId}.md`),
        backup: path.join(backupDir, 'clean.md'),
      },
      {
        staged: stagedDataMd,
        dest: path.join(dataModelReportsDir, `${modelId}.md`),
        backup: path.join(backupDir, 'data.md'),
      },
      {
        staged: stagedManifest,
        dest: manifestPath,
        backup: path.join(backupDir, 'manifest.json'),
      },
    );

    const publicModelDir = path.join(publicModelesDir, modelId);
    if (sortedPayloads.length > 0) {
      const stagedImagesDir = path.join(stageDir, 'public-images');
      ensureDir(stagedImagesDir);
      for (const { baseName, buf } of sortedPayloads) {
        fs.writeFileSync(path.join(stagedImagesDir, baseName), buf);
      }
      replacements.push({
        staged: stagedImagesDir,
        dest: publicModelDir,
        backup: path.join(backupDir, 'public-images'),
      });
    } else if (fs.existsSync(publicModelDir)) {
      replacements.push({
        staged: null,
        dest: publicModelDir,
        backup: path.join(backupDir, 'public-images'),
      });
    }

    canDeleteBackup = false;
    try {
      replaceDestinationsAtomically(replacements, backupDir);
      canDeleteBackup = true;
    } catch (err) {
      canDeleteBackup = !(err && typeof err === 'object' && 'backupPreserved' in err && err.backupPreserved);
      throw err;
    }

    console.log(`  [notes] ${modelId}: ${noteCalls} note call(s) converted to #source-N links`);
    console.log(
      `  [OK] ${modelId} (${researchedAt}) -> ${lineCount} lines, ${wordCount} words, ${tableCount} GFM tables, ${extractedImages.length} images`,
    );
    if (textByFileName.size > 0) {
      console.log(`  [corrections] ${modelId}: ${textByFileName.size} image(s) remplacée(s) par leur texte`);
    }
    if (textCorrections.length > 0) {
      console.log(`  [corrections] ${modelId}: ${textCorrections.length} passage(s) corrigé(s)`);
    }
    if (remainingGlyphs > 0) {
      console.warn(
        `  [ATTENTION] ${modelId}: ${remainingGlyphs} petite(s) image(s) dans le texte (souvent un prix en $). Voir « Corriger » dans le README.`,
      );
    }
    console.log(`Manifest written to ${path.relative(rootDir, manifestPath)}`);

    return { entry, manifest: nextManifest, noteCalls };
  } finally {
    fs.rmSync(stageDir, { recursive: true, force: true });
    if (canDeleteBackup) {
      fs.rmSync(backupDir, { recursive: true, force: true });
    }
  }
}

export { applyInlineImageTexts, applyTextCorrections, extractModelDossierTitle, ingestModelZip, loadCatalogModels };

if (process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url) {
  try {
    ingestModelZip();
  } catch (err) {
    console.error(`[ERROR] ${err instanceof Error ? err.message : String(err)}`);
    process.exitCode = 1;
  }
}
