/**
 * Compile les fiches atomiques en données de l'application :
 *   data/models/<fournisseur>/<id>.json  (modèles documentés, schéma V2)
 *   data/backlog/<fournisseur>/<id>.json (modèles V1 sans fiche)
 *   -> src/data/models.json, src/data/catalog-meta.json, et champs dérivés de research/registry.json
 *
 * Déterministe : aucune horloge, aucun réseau. `--check` échoue si une sortie n'est pas à jour.
 */
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { RegistrySchema } from '../research/registry.schema.ts';
import { CARD_TO_ENGINE_HARNESS, ModelCardSchema, PROVIDER_DIRS } from '../src/types/model-card.schema.ts';
import { ModelSchema, ModelsDataSchema } from '../src/types/schema.ts';
import { construireDetailsNotation } from './notation.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
/** Date des données V1 (Rapport 02), utilisée tant qu'aucune fiche n'est vérifiée. */
const V1_DATA_DATE = '2026-12-20';
const SOURCE_REPORT_ID = '02-modeles-capacites';

/** Dossiers de fond (recherche dédiée) : leur présence vaut « revue croisée ». */
const DOSSIERS_MANIFEST = 'src/data/model-reports/manifest.json';
const MESURES_FILE = 'research/notation/mesures.json';
const NOTATION_DETAILS_DIR = 'src/data/notation-details';

const posix = (p) => p.replace(/\\/g, '/');
const stringify = (value) => `${JSON.stringify(value, null, 2)}\n`;

/** Produit un fichier de détail de calcul par fiche couverte dans `mesures.json`. */
function compileScoreDetails(root, orderedCards) {
  const file = join(root, MESURES_FILE);
  if (!existsSync(file)) return {};
  const details = construireDetailsNotation(JSON.parse(readFileSync(file, 'utf8')));
  return Object.fromEntries(
    orderedCards.flatMap((c) => (details[c.id] ? [[`${NOTATION_DETAILS_DIR}/${c.id}.json`, stringify(details[c.id])]] : [])),
  );
}

/** Id de modèle -> date de sa recherche dédiée. Vide sans manifeste. */
function readReviewDates(root) {
  const file = join(root, DOSSIERS_MANIFEST);
  if (!existsSync(file)) return new Map();
  return new Map(JSON.parse(readFileSync(file, 'utf8')).dossiers.map((d) => [d.id, d.researchedAt]));
}

function listJson(dir) {
  if (!existsSync(dir)) return [];
  return readdirSync(dir, { recursive: true })
    .map(String)
    .filter((f) => f.endsWith('.json'))
    .map((f) => join(dir, f))
    .sort();
}

function parseFile(file, schema, root, errors) {
  const where = posix(relative(root, file));
  let raw;
  try {
    raw = JSON.parse(readFileSync(file, 'utf8'));
  } catch (error) {
    errors.push(`${where} : JSON illisible (${error.message})`);
    return null;
  }
  const result = schema.safeParse(raw);
  if (!result.success) {
    for (const issue of result.error.issues) errors.push(`${where} : ${issue.path.join('.') || '(racine)'} — ${issue.message}`);
    return null;
  }
  return { where, data: result.data };
}

/** Ce que les vues doivent signaler ; `undefined` quand aucune note de la fiche n'a rien à dire. */
function toScoreFlags(roleScores) {
  const entries = Object.entries(roleScores).flatMap(([role, { unmeasured, borderlineWith }]) =>
    unmeasured || borderlineWith ? [[role, { unmeasured, borderlineWith }]] : [],
  );
  return entries.length > 0 ? Object.fromEntries(entries) : undefined;
}

/** Fiche V2 -> entrée de l'Onglet 1 ; `null` pour un squelette sans données moteur. */
export function toModelSpec(card) {
  if (!card.engine) return null;
  const { engine } = card;
  const harnessBugs = card.harnessBugs.flatMap((bug) => {
    const harness = CARD_TO_ENGINE_HARNESS[bug.harness];
    if (!harness) return [];
    return [
      {
        id: bug.id,
        ref: `${bug.repo}#${bug.issueNumber}`,
        url: bug.url,
        harness,
        severity: bug.severity,
        status: bug.status,
        symptom: bug.symptom,
        workaround: bug.workaround,
        lastCheckedAt: bug.lastCheckedAt,
      },
    ];
  });
  return {
    id: card.id,
    shortId: engine.shortId,
    aliases: engine.aliases,
    provider: card.provider,
    harness: engine.harness,
    compatibleHarnesses: engine.compatibleHarnesses,
    supportedEfforts: card.effortsSupported,
    defaultEffort: engine.defaultEffort,
    recommendedEfforts: card.recommendedEffortByRole,
    avoidEfforts: engine.avoidEfforts,
    costlyEfforts: engine.costlyEfforts,
    announcedContextK: card.contextWindow.advertised.tokensK,
    announcedContextLabel: card.contextWindow.advertised.label,
    reliableContextK: card.contextWindow.reliableThreshold.tokensK,
    reliableContextLabel: card.contextWindow.reliableThreshold.label,
    pricingCliffK: engine.pricingCliffK,
    status: engine.status,
    inReferencePreset: engine.inReferencePreset,
    scores: Object.fromEntries(Object.entries(card.roleScores).map(([role, { score }]) => [role, score])),
    scoreFlags: toScoreFlags(card.roleScores),
    capabilities: engine.capabilities,
    rationale: engine.rationale,
    compactLimit: card.injectableRule,
    pitfalls: engine.pitfalls,
    uncertainFields: engine.uncertainFields,
    cardStatus: card.status,
    harnessBugs,
  };
}

/** `claude-code#59309 / #24460` -> [`claude-code#59309`, `claude-code#24460`] (le dépôt est hérité). */
export function splitIssueRef(ref) {
  let repo = '';
  return ref.split(' / ').map((atom) => {
    const match = /^([\w.-]*)#(\d+)$/.exec(atom);
    if (!match) return atom;
    repo = match[1] || repo;
    return `${repo}#${match[2]}`;
  });
}

const EFFORT_WORD = /(≠|≤|\b(?:sans|jamais|pas|ou)\s+|viter\s+)?(?<![a-z])(minimal|medium|xhigh|high|none|low|max)(?![a-z])/g;

/** Règles de l'Onglet 1 que le schéma seul ne peut pas exprimer. */
function engineErrors({ where, data: card }, knownRefs) {
  if (!card.engine) return [];
  const errors = [];
  const avoided = new Set(card.engine.avoidEfforts.map((a) => a.effort));
  for (const [role, text] of Object.entries(card.recommendedEffortByRole)) {
    for (const [, prefix, effort] of text.toLowerCase().matchAll(EFFORT_WORD)) {
      if (prefix && prefix.trim() !== 'ou') continue;
      if (!card.effortsSupported.includes(effort) || avoided.has(effort)) {
        errors.push(`${where} : recommendedEffortByRole.${role} cite « ${effort} », non supporté ou présent dans engine.avoidEfforts`);
      }
    }
  }
  const refs = new Set([...knownRefs, ...card.harnessBugs.map((b) => `${b.repo.split('/')[1]}#${b.issueNumber}`)]);
  card.engine.pitfalls.forEach((pitfall, i) => {
    if (!pitfall.issueRef) return;
    for (const atom of splitIssueRef(pitfall.issueRef)) {
      if (!refs.has(atom)) {
        errors.push(`${where} : engine.pitfalls.${i}.issueRef « ${atom} » doit être une issue de harnessBugs (format depot#numéro)`);
      }
    }
  });
  return errors;
}

/** Lit et valide tout le catalogue. Ne lève pas : toutes les erreurs sont renvoyées d'un coup. */
export function compileCatalog(root = ROOT) {
  const errors = [];
  const cards = listJson(join(root, 'data/models')).map((f) => parseFile(f, ModelCardSchema, root, errors)).filter(Boolean);
  const backlog = listJson(join(root, 'data/backlog')).map((f) => parseFile(f, ModelSchema, root, errors)).filter(Boolean);
  const registryFile = parseFile(join(root, 'research/registry.json'), RegistrySchema, root, errors);

  const governancePath = join(root, 'src/data/governance.json');
  const knownRefs = existsSync(governancePath) ? Object.keys(JSON.parse(readFileSync(governancePath, 'utf8')).issueUrls) : [];
  for (const card of cards) errors.push(...engineErrors(card, knownRefs));

  const byId = new Map();
  for (const entry of [...cards, ...backlog]) {
    const { id, provider } = entry.data;
    if (byId.has(id)) errors.push(`${entry.where} : id « ${id} » déjà défini par ${byId.get(id).where}`);
    else byId.set(id, entry);
    if (basename(entry.where, '.json') !== id) errors.push(`${entry.where} : le nom du fichier doit être ${id}.json`);
    const dir = basename(dirname(entry.where));
    if (PROVIDER_DIRS[provider] !== dir) errors.push(`${entry.where} : dossier « ${dir} » incohérent avec le fournisseur « ${provider} »`);
  }
  if (registryFile) {
    const registered = new Map(registryFile.data.models.map((m) => [m.id, m]));
    for (const [id, entry] of byId) {
      if (!registered.has(id)) errors.push(`${entry.where} : absent de research/registry.json`);
      else if (registered.get(id).path !== entry.where) errors.push(`research/registry.json : chemin erroné pour ${id}`);
    }
    for (const id of registered.keys()) if (!byId.has(id)) errors.push(`research/registry.json : fiche introuvable ou invalide pour ${id}`);
  }
  if (errors.length > 0) return { errors, outputs: null };

  const cardById = new Map(cards.map((c) => [c.data.id, c.data]));
  const registry = {
    ...registryFile.data,
    models: registryFile.data.models.map((m) => {
      const card = cardById.get(m.id);
      return card
        ? { ...m, provider: card.provider, status: card.status, enrichment: card.enrichment, lastVerifiedAt: card.lastVerifiedAt }
        : m;
    }),
  };
  const ordered = registry.models.map((m) => byId.get(m.id).data);
  const orderedCards = registry.models.filter((m) => cardById.has(m.id)).map((m) => cardById.get(m.id));
  const updatedAt = orderedCards.reduce((max, c) => (c.lastVerifiedAt && c.lastVerifiedAt > max ? c.lastVerifiedAt : max), V1_DATA_DATE);

  const modelsResult = ModelsDataSchema.safeParse({
    updatedAt,
    sourceReportId: SOURCE_REPORT_ID,
    models: ordered.map((entry) => (cardById.has(entry.id) ? toModelSpec(entry) : entry)).filter(Boolean),
  });
  if (!modelsResult.success) {
    return { errors: modelsResult.error.issues.map((i) => `src/data/models.json : ${i.path.join('.')} — ${i.message}`), outputs: null };
  }

  const reviewDates = readReviewDates(root);
  const reviewedAt = (card) => (card.observation ? null : (reviewDates.get(card.id) ?? null));
  const issues = new Map();
  for (const card of orderedCards) for (const bug of card.harnessBugs) issues.set(bug.url, bug.status);
  const count = (predicate) => orderedCards.filter(predicate).length;
  const meta = {
    updatedAt,
    lastRadarAt: registry.lastRadarAt,
    counts: {
      cards: orderedCards.length,
      verified: count((c) => c.enrichment !== 'skeleton'),
      audited: count((c) => c.enrichment === 'audited'),
      reviewed: count((c) => reviewedAt(c) !== null),
      watch: count((c) => c.status === 'watch_j7'),
      backlog: backlog.length,
      issuesTracked: issues.size,
      issuesOpen: [...issues.values()].filter((s) => s === 'open').length,
    },
    cards: orderedCards.map((c) => ({
      id: c.id,
      name: c.name,
      status: c.status,
      enrichment: c.enrichment,
      lastVerifiedAt: c.lastVerifiedAt,
      reviewedAt: reviewedAt(c),
      ...(c.observation ? { observation: c.observation } : {}),
      openBugs: c.harnessBugs.filter((b) => b.status === 'open').length,
      apiInputPerM: c.economics.apiInputPerM,
      apiOutputPerM: c.economics.apiOutputPerM,
      speedTokPerSec: c.economics.speedTokPerSec?.value ?? null,
    })),
  };

  const scoreDetails = compileScoreDetails(root, orderedCards);

  return {
    errors,
    outputs: {
      'src/data/models.json': stringify(modelsResult.data),
      'src/data/catalog-meta.json': stringify(meta),
      'research/registry.json': stringify(registry),
      ...scoreDetails,
    },
  };
}

function main() {
  const check = process.argv.includes('--check');
  const { errors, outputs } = compileCatalog(ROOT);
  if (!outputs) {
    console.error(`Catalogue invalide — ${errors.length} erreur(s) :`);
    for (const error of errors) console.error(`  ✗ ${error}`);
    process.exit(1);
  }
  const stale = [];
  for (const [file, content] of Object.entries(outputs)) {
    const target = join(ROOT, file);
    // Fins de ligne normalisées : un checkout Windows en CRLF n'est pas une différence de contenu.
    const current = existsSync(target) ? readFileSync(target, 'utf8').replace(/\r\n/g, '\n') : null;
    if (current === content) continue;
    stale.push(file);
    if (!check) {
      mkdirSync(dirname(target), { recursive: true });
      writeFileSync(`${target}.tmp`, content);
      renameSync(`${target}.tmp`, target);
    }
  }
  if (check && stale.length > 0) {
    console.error(`Sorties périmées (lancer npm run build:catalog) : ${stale.join(', ')}`);
    process.exit(1);
  }
  const { counts } = JSON.parse(outputs['src/data/catalog-meta.json']);
  console.log(
    `Catalogue valide : ${counts.cards} fiches (${counts.verified} vérifiées, ${counts.audited} auditées), ` +
      `${counts.backlog} en backlog, ${counts.issuesTracked} issues suivies dont ${counts.issuesOpen} ouvertes.`,
  );
  console.log(stale.length > 0 ? `Mis à jour : ${stale.join(', ')}` : 'Aucun changement.');
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
