/**
 * Radar déterministe de Takt :
 *   - lit les issues `harnessBugs[]` dans `data/models/**\/*.json` via `gh api`
 *   - lit les dernières releases des dépôts de `research/registry.json` via `gh api`
 *   - lit le catalogue public OpenRouter (sans clé ni en-tête identifiant)
 *   - détecte les fiches Top 20 obsolètes (> STALE_AFTER_DAYS jours ou jamais vérifiées)
 *   - produit `research/delta.json` et met à jour `research/registry.json` (hors `--dry-run`)
 *
 * Options :
 *   --dry-run            aucune écriture sur disque, affiche le résumé
 *   --offline            aucun appel réseau (obsolescence des fiches uniquement)
 *   --update-issues      met à jour `lastCheckedAt` (et `open` -> `fixed` si `completed`) dans les fiches
 *   --summary <fichier>  écrit le résumé Markdown du delta dans <fichier> (hors `--dry-run`)
 */
import { execFile } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { DeltaSchema, RegistrySchema, STALE_AFTER_DAYS } from '../research/registry.schema.ts';
import { HttpsUrlSchema, ModelCardSchema } from '../src/types/model-card.schema.ts';

const execFileAsync = promisify(execFile);

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const OPENROUTER_URL = 'https://openrouter.ai/api/v1/models';
const OPENROUTER_TIMEOUT_MS = 20_000;
const GH_TIMEOUT_MS = 20_000;
const MAX_GH_CONCURRENCY = 6;
const DAY_MS = 86_400_000;

const posix = (p) => p.replace(/\\/g, '/');
const stringify = (value) => `${JSON.stringify(value, null, 2)}\n`;

function listJson(dir) {
  if (!existsSync(dir)) return [];
  return readdirSync(dir, { recursive: true })
    .map(String)
    .filter((f) => f.endsWith('.json'))
    .map((f) => join(dir, f))
    .sort();
}

function writeAtomic(target, content) {
  const dir = dirname(target);
  if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
  const tmp = `${target}.tmp`;
  writeFileSync(tmp, content, 'utf8');
  renameSync(tmp, target);
}

function writeAtomicIfChanged(target, content) {
  const current = existsSync(target) ? readFileSync(target, 'utf8').replace(/\r\n/g, '\n') : null;
  if (current === content) return false;
  writeAtomic(target, content);
  return true;
}

function toIsoDateTimeOrNull(value) {
  if (typeof value !== 'string' || value.trim() === '') return null;
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed.toISOString();
}

function parseUtcDayMs(isoDate) {
  const [year, month, day] = isoDate.split('-').map(Number);
  return Date.UTC(year, month - 1, day);
}

function toUsdPerM(raw) {
  if (raw === null || raw === undefined || raw === '') return null;
  const num = typeof raw === 'number' ? raw : Number(raw);
  if (!Number.isFinite(num) || num < 0) return null;
  const rounded = Number((num * 1e6).toFixed(6));
  return Object.is(rounded, -0) ? 0 : rounded;
}

function providerPrefix(openrouterId) {
  if (typeof openrouterId !== 'string') return null;
  const slash = openrouterId.indexOf('/');
  if (slash <= 0) return null;
  return openrouterId.slice(0, slash);
}

function sanitizeMessage(message) {
  const singleLine = String(message ?? '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!singleLine) return 'Erreur inconnue';
  return singleLine.length > 300 ? `${singleLine.slice(0, 297)}...` : singleLine;
}

function errorText(error) {
  if (!error || typeof error !== 'object') return String(error);
  return [error.stderr, error.message, error.stdout]
    .filter((v) => typeof v === 'string' && v.trim().length > 0)
    .join(' — ');
}

function isEnoent(error) {
  return Boolean(error && typeof error === 'object' && error.code === 'ENOENT');
}

function isRateLimitError(error) {
  const text = errorText(error);
  return /rate limit|secondary rate limit|too many requests|\bHTTP 429\b|"status"\s*:\s*"?429"?/i.test(text);
}

function isNotFoundError(error) {
  if (error && typeof error === 'object' && (error.status === 404 || error.statusCode === 404)) return true;
  const text = errorText(error);
  return /\bHTTP 404\b|\bNot Found\b|"status"\s*:\s*"?404"?/i.test(text);
}

function isGoneError(error) {
  if (error && typeof error === 'object' && (error.status === 410 || error.statusCode === 410)) return true;
  const text = errorText(error);
  return /\bHTTP 410\b|\bGone\b|"status"\s*:\s*"?410"?/i.test(text);
}

async function defaultExecGh(args) {
  return execFileAsync('gh', args, {
    timeout: GH_TIMEOUT_MS,
    maxBuffer: 10 * 1024 * 1024,
    windowsHide: true,
  });
}

async function runPool(items, concurrency, shouldStop, worker) {
  const results = new Array(items.length);
  let nextIndex = 0;

  async function runWorker() {
    while (true) {
      if (shouldStop()) return;
      const index = nextIndex;
      if (index >= items.length) return;
      nextIndex += 1;
      results[index] = await worker(items[index], index);
    }
  }

  const count = Math.min(concurrency, items.length);
  await Promise.all(Array.from({ length: count }, () => runWorker()));
  return results;
}

/** Parse une liste de modèles OpenRouter en snapshot filtré et trié. */
export function buildOpenRouterSnapshot(payload, allowedPrefixes) {
  if (!payload || typeof payload !== 'object' || !Array.isArray(payload.data)) {
    throw new Error('Réponse OpenRouter invalide : champ data[] manquant.');
  }
  const byId = new Map();
  for (const item of payload.data) {
    if (!item || typeof item !== 'object' || typeof item.id !== 'string') continue;
    const id = item.id.trim();
    if (!id || id.startsWith('~') || id.includes(':')) continue;
    const prefix = providerPrefix(id);
    if (!prefix || !allowedPrefixes.has(prefix)) continue;

    const rawCtx = item.context_length;
    const contextLength = typeof rawCtx === 'number' && Number.isInteger(rawCtx) && rawCtx > 0 ? rawCtx : null;
    const pricing = item.pricing && typeof item.pricing === 'object' ? item.pricing : {};
    const inputPerM = toUsdPerM(pricing.prompt);
    const outputPerM = toUsdPerM(pricing.completion);

    byId.set(id, { id, contextLength, inputPerM, outputPerM });
  }
  return [...byId.values()].sort((a, b) => a.id.localeCompare(b.id));
}

async function fetchOpenRouter(fetchFn, allowedPrefixes, timeoutMs) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(new Error(`Timeout OpenRouter (${timeoutMs} ms)`)), timeoutMs);
  try {
    const response = await fetchFn(OPENROUTER_URL, {
      method: 'GET',
      signal: controller.signal,
    });
    if (!response || !response.ok) {
      const status = response?.status ?? 'inconnu';
      const statusText = response?.statusText ?? '';
      throw new Error(`HTTP ${status}${statusText ? ` ${statusText}` : ''}`);
    }
    const payload = await response.json();
    return buildOpenRouterSnapshot(payload, allowedPrefixes);
  } finally {
    clearTimeout(timer);
  }
}

function escapeMdCell(value) {
  return String(value ?? '—')
    .replace(/\|/g, '\\|')
    .replace(/\r?\n/g, ' ')
    .trim();
}

function formatPrice(value) {
  return value === null || value === undefined ? '—' : `$${value}`;
}

/** Rend le résumé Markdown destiné à l'issue hebdomadaire GitHub (`--summary`). */
export function renderMarkdownSummary(delta, registry) {
  const lines = [];
  lines.push('# Takt Radar — Delta hebdomadaire');
  lines.push('');
  lines.push(
    `> Référence : \`research/registry.json\` committé dans le dépôt (ce workflow ne modifie ni ne committe le registre).`,
  );
  lines.push('');
  lines.push(`- **Généré le** : \`${delta.generatedAt}\``);
  lines.push(`- **Mode** : ${delta.offline ? 'hors-ligne (`--offline`)' : 'complet'}`);
  if (registry?.lastRadarAt) {
    lines.push(`- **Dernier passage en ligne** : \`${registry.lastRadarAt}\``);
  }
  lines.push('');

  const deltaTotal =
    delta.closed_issues.length +
    delta.harness_releases.length +
    delta.new_models.length +
    delta.model_changes.length +
    delta.stale_cards.length;

  if (delta.errors.length > 0) {
    lines.push(
      `> **Attention** : ${delta.errors.length} erreur(s) lors des vérifications — delta potentiellement incomplet.`,
    );
    lines.push('');
  } else if (deltaTotal === 0) {
    lines.push('Aucun élément à signaler pour cette passe.');
    lines.push('');
  }

  lines.push('| Catégorie | Nombre |');
  lines.push('| --- | ---: |');
  lines.push(`| Issues fermées (encore \`open\` dans les fiches) | ${delta.closed_issues.length} |`);
  lines.push(`| Nouvelles releases harnais / orchestrateurs | ${delta.harness_releases.length} |`);
  lines.push(`| Nouveaux modèles OpenRouter | ${delta.new_models.length} |`);
  lines.push(`| Changements OpenRouter (modèles suivis) | ${delta.model_changes.length} |`);
  lines.push(`| Fiches Top 20 obsolètes (> ${STALE_AFTER_DAYS} j ou jamais vérifiées) | ${delta.stale_cards.length} |`);
  lines.push(`| Erreurs de vérification | ${delta.errors.length} |`);
  lines.push('');

  if (delta.errors.length > 0) {
    lines.push('## Erreurs');
    lines.push('');
    lines.push('| Cible | Détail |');
    lines.push('| --- | --- |');
    for (const err of delta.errors) {
      lines.push(`| \`${escapeMdCell(err.target)}\` | ${escapeMdCell(err.message)} |`);
    }
    lines.push('');
  }

  if (delta.closed_issues.length > 0) {
    lines.push('## Issues fermées');
    lines.push('');
    lines.push('| Issue | Motif | Fermée le | Fiches concernées |');
    lines.push('| --- | --- | --- | --- |');
    for (const issue of delta.closed_issues) {
      lines.push(
        `| [${escapeMdCell(issue.key)}](${issue.url}) | ${escapeMdCell(issue.stateReason ?? '—')} | ${escapeMdCell(issue.closedAt ?? '—')} | ${escapeMdCell(issue.modelIds.join(', '))} |`,
      );
    }
    lines.push('');
  }

  if (delta.harness_releases.length > 0) {
    lines.push('## Nouvelles releases');
    lines.push('');
    lines.push('| Dépôt | Précédent | Nouveau | Publiée le |');
    lines.push('| --- | --- | --- | --- |');
    for (const rel of delta.harness_releases) {
      lines.push(
        `| \`${escapeMdCell(rel.repo)}\` | \`${escapeMdCell(rel.previousTag ?? '—')}\` | [${escapeMdCell(rel.tag)}](${rel.url}) | ${escapeMdCell(rel.publishedAt)} |`,
      );
    }
    lines.push('');
  }

  if (delta.new_models.length > 0) {
    lines.push('## Nouveaux modèles OpenRouter');
    lines.push('');
    lines.push('| Identifiant | Contexte | Entrée / 1M | Sortie / 1M |');
    lines.push('| --- | ---: | ---: | ---: |');
    for (const model of delta.new_models) {
      lines.push(
        `| \`${escapeMdCell(model.id)}\` | ${model.contextLength ?? '—'} | ${formatPrice(model.inputPerM)} | ${formatPrice(model.outputPerM)} |`,
      );
    }
    lines.push('');
  }

  if (delta.model_changes.length > 0) {
    lines.push('## Changements OpenRouter');
    lines.push('');
    lines.push('| Modèle | OpenRouter ID | Champ | Avant | Après |');
    lines.push('| --- | --- | --- | ---: | ---: |');
    for (const change of delta.model_changes) {
      lines.push(
        `| \`${escapeMdCell(change.modelId)}\` | \`${escapeMdCell(change.openrouterId)}\` | \`${change.field}\` | ${change.before ?? '—'} | ${change.after ?? '—'} |`,
      );
    }
    lines.push('');
  }

  if (delta.stale_cards.length > 0) {
    lines.push('## Fiches Top 20 obsolètes');
    lines.push('');
    lines.push('| Fiche | Raison | Dernière vérification | Âge (jours) |');
    lines.push('| --- | --- | --- | ---: |');
    for (const card of delta.stale_cards) {
      const reason = card.reason === 'never_verified' ? 'Jamais vérifiée' : `> ${STALE_AFTER_DAYS} jours`;
      lines.push(
        `| \`${escapeMdCell(card.modelId)}\` | ${reason} | ${escapeMdCell(card.lastVerifiedAt ?? '—')} | ${card.ageDays ?? '—'} |`,
      );
    }
    lines.push('');
  }

  return `${lines.join('\n').trimEnd()}\n`;
}

/** Résumé concis pour la sortie CLI. */
export function formatCliSummary(delta, options = {}) {
  const modeTags = [];
  if (options.dryRun) modeTags.push('dry-run');
  if (options.offline) modeTags.push('offline');
  if (options.updateIssues) modeTags.push('update-issues');
  const tagStr = modeTags.length > 0 ? ` [${modeTags.join(', ')}]` : '';

  const lines = [
    `Takt Radar${tagStr} (${delta.generatedAt})`,
    `  closed_issues: ${delta.closed_issues.length}`,
    `  harness_releases: ${delta.harness_releases.length}`,
    `  new_models: ${delta.new_models.length}`,
    `  model_changes: ${delta.model_changes.length}`,
    `  stale_cards: ${delta.stale_cards.length}`,
    `  errors: ${delta.errors.length}`,
  ];
  if (delta.errors.length > 0) {
    lines.push('  ATTENTION : des vérifications ont échoué (ne pas assimiler à « rien à signaler ») :');
    for (const err of delta.errors) lines.push(`    - ${err.target} : ${err.message}`);
  } else if (
    delta.closed_issues.length === 0 &&
    delta.harness_releases.length === 0 &&
    delta.new_models.length === 0 &&
    delta.model_changes.length === 0 &&
    delta.stale_cards.length === 0
  ) {
    lines.push('  Aucun delta à traiter.');
  }
  return lines.join('\n');
}

function loadRegistry(root) {
  const file = join(root, 'research/registry.json');
  if (!existsSync(file)) {
    return { registry: null, errors: ['research/registry.json : fichier introuvable'] };
  }
  let raw;
  try {
    raw = JSON.parse(readFileSync(file, 'utf8'));
  } catch (error) {
    return { registry: null, errors: [`research/registry.json : JSON illisible (${error.message})`] };
  }
  const parsed = RegistrySchema.safeParse(raw);
  if (!parsed.success) {
    return {
      registry: null,
      errors: parsed.error.issues.map(
        (issue) => `research/registry.json : ${issue.path.join('.') || '(racine)'} — ${issue.message}`,
      ),
    };
  }
  return { registry: parsed.data, errors: [] };
}

function loadCards(root, deltaErrors) {
  const cardEntries = [];
  for (const file of listJson(join(root, 'data/models'))) {
    const where = posix(relative(root, file));
    let raw;
    try {
      raw = JSON.parse(readFileSync(file, 'utf8'));
    } catch (error) {
      deltaErrors.push({ target: where, message: sanitizeMessage(`JSON illisible : ${error.message}`) });
      continue;
    }
    const parsed = ModelCardSchema.safeParse(raw);
    if (!parsed.success) {
      const first = parsed.error.issues[0];
      deltaErrors.push({
        target: where,
        message: sanitizeMessage(
          `Fiche invalide (${first ? `${first.path.join('.') || '(racine)'} — ${first.message}` : 'schéma'})`,
        ),
      });
      continue;
    }
    cardEntries.push({ file, where, raw, card: parsed.data });
  }
  return cardEntries;
}

/** Exécute une passe complète du radar (injectable pour les tests). */
export async function runRadar({
  root = ROOT,
  dryRun = false,
  offline = false,
  updateIssues = false,
  summaryPath = null,
  now = () => new Date(),
  execGh = defaultExecGh,
  fetchFn = globalThis.fetch,
  openrouterTimeoutMs = OPENROUTER_TIMEOUT_MS,
} = {}) {
  const currentDate = typeof now === 'function' ? now() : now;
  const nowIso = currentDate.toISOString();
  const todayIso = nowIso.slice(0, 10);
  const todayUtcMs = parseUtcDayMs(todayIso);

  const loadedRegistry = loadRegistry(root);
  if (!loadedRegistry.registry) {
    return {
      exitCode: 1,
      registry: null,
      delta: null,
      fatalErrors: loadedRegistry.errors,
      updatedCards: [],
      summaryMarkdown: null,
    };
  }

  const prevRegistry = loadedRegistry.registry;
  const deltaErrors = [];
  const cardEntries = loadCards(root, deltaErrors);
  const cardById = new Map(cardEntries.map((entry) => [entry.card.id, entry]));
  const modelOrder = new Map(prevRegistry.models.map((m, i) => [m.id, i]));

  // 1. Collecter et dédoublonner les issues des fiches data/models/**/*.json
  const issueMap = new Map();
  for (const { card } of cardEntries) {
    for (const bug of card.harnessBugs) {
      const key = `${bug.repo}#${bug.issueNumber}`;
      let entry = issueMap.get(key);
      if (!entry) {
        entry = {
          key,
          repo: bug.repo,
          issueNumber: bug.issueNumber,
          url: bug.url,
          referencedBySet: new Set(),
          openInModelsSet: new Set(),
        };
        issueMap.set(key, entry);
      }
      entry.referencedBySet.add(card.id);
      if (bug.status === 'open') entry.openInModelsSet.add(card.id);
    }
  }

  const sortModelIds = (set) =>
    [...set].sort((a, b) => {
      const ia = modelOrder.get(a) ?? Number.MAX_SAFE_INTEGER;
      const ib = modelOrder.get(b) ?? Number.MAX_SAFE_INTEGER;
      return ia !== ib ? ia - ib : a.localeCompare(b);
    });

  const uniqueIssues = [...issueMap.values()]
    .map((entry) => ({
      key: entry.key,
      repo: entry.repo,
      issueNumber: entry.issueNumber,
      url: entry.url,
      referencedBy: sortModelIds(entry.referencedBySet),
      openInModels: sortModelIds(entry.openInModelsSet),
    }))
    .sort((a, b) => a.key.localeCompare(b.key));

  const prevIssuesByKey = new Map(prevRegistry.issues.map((issue) => [issue.key, issue]));
  const prevAlertsByKey = new Map(prevRegistry.alerts.map((alert) => [`${alert.type}:${alert.target}`, alert]));
  const sinceFor = (type, target) => prevAlertsByKey.get(`${type}:${target}`)?.since ?? todayIso;

  // 2. Obsolescence des fiches Top 20 (en ligne ET hors-ligne)
  const staleCards = [];
  for (const model of prevRegistry.models) {
    if (model.tier !== 'top20') continue;
    const cardEntry = cardById.get(model.id);
    const lastVerifiedAt = cardEntry ? cardEntry.card.lastVerifiedAt : model.lastVerifiedAt;
    if (lastVerifiedAt === null) {
      staleCards.push({
        modelId: model.id,
        lastVerifiedAt: null,
        ageDays: null,
        reason: 'never_verified',
      });
    } else {
      const ageDays = Math.floor((todayUtcMs - parseUtcDayMs(lastVerifiedAt)) / DAY_MS);
      if (ageDays > STALE_AFTER_DAYS) {
        staleCards.push({
          modelId: model.id,
          lastVerifiedAt,
          ageDays,
          reason: 'older_than_threshold',
        });
      }
    }
  }

  // États mis à jour selon le mode
  let nextIssues = prevRegistry.issues;
  let nextRepos = prevRegistry.repos;
  let nextOpenRouter = prevRegistry.openrouter;
  let nextModels = prevRegistry.models;
  let nextLastRadarAt = prevRegistry.lastRadarAt;

  const closedIssues = [];
  const harnessReleases = [];
  const newModels = [];
  const modelChanges = [];
  const updatedCards = [];
  let nextAlerts = [];

  let exitCode = 0;

  if (offline) {
    // Mode --offline : aucun réseau, aucun changement de lastRadarAt ni de lastCheckedAt.
    const referencedKeys = new Set(uniqueIssues.map((i) => i.key));
    const openByKey = new Map(uniqueIssues.map((i) => [i.key, i.openInModels]));
    for (const stale of staleCards) {
      nextAlerts.push({
        type: 'stale_card',
        target: stale.modelId,
        message:
          stale.reason === 'never_verified'
            ? `Fiche ${stale.modelId} jamais vérifiée.`
            : `Fiche ${stale.modelId} obsolète (${stale.ageDays} jours depuis ${stale.lastVerifiedAt}).`,
        since: sinceFor('stale_card', stale.modelId),
      });
    }
    for (const prevAlert of prevRegistry.alerts) {
      if (prevAlert.type === 'closed_issue') {
        const openIds = openByKey.get(prevAlert.target);
        if (openIds && openIds.length > 0) nextAlerts.push(prevAlert);
      } else if (prevAlert.type === 'missing_issue') {
        if (referencedKeys.has(prevAlert.target)) nextAlerts.push(prevAlert);
      }
    }
  } else {
    // 3. Vérifications en ligne : gh (issues + releases, <= 6 simultanés) et OpenRouter en parallèle
    const allowedPrefixes = new Set(
      prevRegistry.models.map((m) => providerPrefix(m.openrouterId)).filter(Boolean),
    );

    const ghTasks = [
      ...uniqueIssues.map((issue) => ({ kind: 'issue', issue })),
      ...prevRegistry.repos.map((repo) => ({ kind: 'repo', repo })),
    ];

    let ghStopReason = null; // 'enoent' | 'rate_limit' | null

    const ghPromise = runPool(
      ghTasks,
      MAX_GH_CONCURRENCY,
      () => ghStopReason !== null,
      async (task) => {
        if (task.kind === 'issue') {
          const { repo, issueNumber, key } = task.issue;
          try {
            const { stdout } = await execGh(['api', `repos/${repo}/issues/${issueNumber}`]);
            const data = JSON.parse(stdout);
            const rawState = typeof data?.state === 'string' ? data.state.toUpperCase() : null;
            if (rawState !== 'OPEN' && rawState !== 'CLOSED') {
              return { status: 'error', target: key, message: `État d'issue inattendu : ${String(data?.state)}` };
            }
            const rawReason =
              typeof data.state_reason === 'string' && data.state_reason.trim() !== ''
                ? data.state_reason.trim().toUpperCase()
                : null;
            const closedAt = rawState === 'CLOSED' ? toIsoDateTimeOrNull(data.closed_at) : null;
            const title = typeof data.title === 'string' ? data.title : null;
            return {
              status: 'ok',
              data: { state: rawState, stateReason: rawReason, closedAt, title },
            };
          } catch (error) {
            if (isEnoent(error)) {
              ghStopReason = 'enoent';
              return { status: 'enoent', target: key };
            }
            if (isRateLimitError(error)) {
              ghStopReason = 'rate_limit';
              return {
                status: 'rate_limit',
                target: key,
                message: `Limite de débit GitHub atteinte (${sanitizeMessage(errorText(error))})`,
              };
            }
            if (isNotFoundError(error) || isGoneError(error)) {
              return {
                status: 'missing',
                target: key,
                message: `Issue introuvable sur GitHub (${sanitizeMessage(errorText(error))})`,
              };
            }
            return { status: 'error', target: key, message: sanitizeMessage(errorText(error)) };
          }
        } else {
          const { repo } = task.repo;
          try {
            const { stdout } = await execGh(['api', `repos/${repo}/releases/latest`]);
            const data = JSON.parse(stdout);
            const tag = typeof data?.tag_name === 'string' ? data.tag_name.trim() : '';
            const publishedAt = toIsoDateTimeOrNull(data?.published_at ?? data?.created_at);
            const urlResult = HttpsUrlSchema.safeParse(data?.html_url);
            if (!tag || !publishedAt || !urlResult.success) {
              return {
                status: 'error',
                target: `repo:${repo}`,
                message: 'Réponse release GitHub incomplète (tag_name, published_at ou html_url invalide).',
              };
            }
            return {
              status: 'ok',
              release: { tag, publishedAt, url: urlResult.data },
            };
          } catch (error) {
            if (isEnoent(error)) {
              ghStopReason = 'enoent';
              return { status: 'enoent', target: `repo:${repo}` };
            }
            if (isRateLimitError(error)) {
              ghStopReason = 'rate_limit';
              return {
                status: 'rate_limit',
                target: `repo:${repo}`,
                message: `Limite de débit GitHub atteinte (${sanitizeMessage(errorText(error))})`,
              };
            }
            if (isNotFoundError(error)) {
              // 404 sur releases/latest = aucune release publiée, ce n'est pas une erreur.
              return { status: 'ok', release: null };
            }
            return { status: 'error', target: `repo:${repo}`, message: sanitizeMessage(errorText(error)) };
          }
        }
      },
    );

    const openrouterPromise = (async () => {
      try {
        const snapshot = await fetchOpenRouter(fetchFn, allowedPrefixes, openrouterTimeoutMs);
        return { ok: true, snapshot };
      } catch (error) {
        return { ok: false, message: sanitizeMessage(errorText(error)) };
      }
    })();

    const [ghResults, openrouterResult] = await Promise.all([ghPromise, openrouterPromise]);

    let ghSucceededCount = 0;
    let skippedGhCount = 0;
    let enoentCount = 0;
    let rateLimitReported = false;

    const issueCheckOutcome = new Map(); // key -> 'ok' | 'missing' | 'error'
    const readIssueDataByKey = new Map(); // key -> { state, stateReason, closedAt, title }

    // Traiter les résultats d'issues
    nextIssues = uniqueIssues.map((issue, idx) => {
      const prev = prevIssuesByKey.get(issue.key);
      const res = ghResults[idx];
      if (!res) {
        skippedGhCount += 1;
        issueCheckOutcome.set(issue.key, 'error');
        return {
          key: issue.key,
          url: issue.url,
          title: prev?.title ?? null,
          state: prev?.state ?? null,
          stateReason: prev?.stateReason ?? null,
          closedAt: prev?.closedAt ?? null,
          lastCheckedAt: prev?.lastCheckedAt ?? null,
          referencedBy: issue.referencedBy,
        };
      }
      if (res.status === 'ok') {
        ghSucceededCount += 1;
        issueCheckOutcome.set(issue.key, 'ok');
        readIssueDataByKey.set(issue.key, res.data);
        return {
          key: issue.key,
          url: issue.url,
          title: res.data.title,
          state: res.data.state,
          stateReason: res.data.stateReason,
          closedAt: res.data.closedAt,
          lastCheckedAt: nowIso,
          referencedBy: issue.referencedBy,
        };
      }
      if (res.status === 'enoent') {
        enoentCount += 1;
        issueCheckOutcome.set(issue.key, 'error');
      } else if (res.status === 'rate_limit') {
        if (!rateLimitReported) {
          deltaErrors.push({ target: res.target, message: res.message });
          rateLimitReported = true;
        }
        issueCheckOutcome.set(issue.key, 'error');
      } else if (res.status === 'missing') {
        deltaErrors.push({ target: res.target, message: res.message });
        issueCheckOutcome.set(issue.key, 'missing');
      } else {
        deltaErrors.push({ target: res.target, message: res.message });
        issueCheckOutcome.set(issue.key, 'error');
      }
      return {
        key: issue.key,
        url: issue.url,
        title: prev?.title ?? null,
        state: prev?.state ?? null,
        stateReason: prev?.stateReason ?? null,
        closedAt: prev?.closedAt ?? null,
        lastCheckedAt: prev?.lastCheckedAt ?? null,
        referencedBy: issue.referencedBy,
      };
    });

    // Traiter les résultats de releases
    const repoOffset = uniqueIssues.length;
    nextRepos = prevRegistry.repos.map((prevRepo, idx) => {
      const res = ghResults[repoOffset + idx];
      if (!res) {
        skippedGhCount += 1;
        return prevRepo;
      }
      if (res.status === 'ok') {
        ghSucceededCount += 1;
        if (prevRepo.latestRelease && res.release && prevRepo.latestRelease.tag !== res.release.tag) {
          harnessReleases.push({
            repo: prevRepo.repo,
            previousTag: prevRepo.latestRelease.tag,
            tag: res.release.tag,
            publishedAt: res.release.publishedAt,
            url: res.release.url,
          });
        }
        return {
          ...prevRepo,
          latestRelease: res.release,
          lastCheckedAt: nowIso,
        };
      }
      if (res.status === 'enoent') {
        enoentCount += 1;
      } else if (res.status === 'rate_limit') {
        if (!rateLimitReported) {
          deltaErrors.push({ target: res.target, message: res.message });
          rateLimitReported = true;
        }
      } else {
        deltaErrors.push({ target: res.target, message: res.message });
      }
      return prevRepo;
    });

    if (ghStopReason === 'enoent') {
      deltaErrors.push({
        target: 'gh',
        message: `CLI gh introuvable (ENOENT) : ${enoentCount + skippedGhCount} vérification(s) GitHub ignorée(s).`,
      });
    } else if (ghStopReason === 'rate_limit' && skippedGhCount > 0) {
      deltaErrors.push({
        target: 'gh',
        message: `Limite de débit GitHub atteinte : ${skippedGhCount} appel(s) gh restant(s) arrêté(s).`,
      });
    }

    // closed_issues du delta : issue CLOSED alors qu'au moins une fiche la déclare `open`
    const openModelsBeforeUpdate = new Map(uniqueIssues.map((i) => [i.key, i.openInModels]));
    for (const issue of nextIssues) {
      if (issue.state !== 'CLOSED') continue;
      const openIds = openModelsBeforeUpdate.get(issue.key) ?? [];
      if (openIds.length === 0) continue;
      closedIssues.push({
        key: issue.key,
        url: issue.url,
        stateReason: issue.stateReason,
        closedAt: issue.closedAt,
        modelIds: openIds,
      });
    }

    // --update-issues : mise à jour des fiches pour les issues réellement lues
    const postUpdateOpenByKey = new Map(
      uniqueIssues.map((i) => [i.key, new Set(i.openInModels)]),
    );
    if (updateIssues) {
      for (const entry of cardEntries) {
        if (entry.card.harnessBugs.length === 0) continue;
        let touched = false;
        const nextBugs = entry.raw.harnessBugs.map((bug) => {
          const key = `${bug.repo}#${bug.issueNumber}`;
          const read = readIssueDataByKey.get(key);
          if (!read) return bug;
          let nextStatus = bug.status;
          if (read.state === 'CLOSED' && bug.status === 'open' && read.stateReason === 'COMPLETED') {
            nextStatus = 'fixed';
          }
          if (bug.lastCheckedAt !== todayIso || nextStatus !== bug.status) {
            touched = true;
            return { ...bug, status: nextStatus, lastCheckedAt: todayIso };
          }
          return bug;
        });
        if (!touched) continue;

        const nextRaw = { ...entry.raw, harnessBugs: nextBugs };
        const validated = ModelCardSchema.safeParse(nextRaw);
        if (!validated.success) {
          deltaErrors.push({
            target: entry.where,
            message: sanitizeMessage(`Mise à jour refusée : fiche invalide (${validated.error.issues[0]?.message})`),
          });
          continue;
        }
        const serialized = stringify(nextRaw);
        if (!dryRun) {
          writeAtomicIfChanged(entry.file, serialized);
        }
        updatedCards.push({ file: entry.where, modelId: entry.card.id, content: serialized });

        // Mettre à jour l'état post-update des bugs encore ouverts pour les alertes
        for (const bug of nextBugs) {
          const key = `${bug.repo}#${bug.issueNumber}`;
          const openSet = postUpdateOpenByKey.get(key);
          if (!openSet) continue;
          const stillOpenInCard = nextBugs.some(
            (b) => `${b.repo}#${b.issueNumber}` === key && b.status === 'open',
          );
          if (!stillOpenInCard) openSet.delete(entry.card.id);
        }
      }
    }

    // Traiter OpenRouter
    const openrouterSucceeded = openrouterResult.ok;
    if (openrouterResult.ok) {
      const prevSnapshot = prevRegistry.openrouter.snapshot;
      const newSnapshot = openrouterResult.snapshot;
      if (prevSnapshot.length > 0) {
        const prevById = new Map(prevSnapshot.map((s) => [s.id, s]));
        const nextById = new Map(newSnapshot.map((s) => [s.id, s]));
        for (const item of newSnapshot) {
          if (!prevById.has(item.id)) newModels.push(item);
        }
        for (const model of prevRegistry.models) {
          if (!model.openrouterId) continue;
          const before = prevById.get(model.openrouterId);
          const after = nextById.get(model.openrouterId);
          if (!before || !after) continue;
          for (const field of ['contextLength', 'inputPerM', 'outputPerM']) {
            if (before[field] !== after[field]) {
              modelChanges.push({
                modelId: model.id,
                openrouterId: model.openrouterId,
                field,
                before: before[field],
                after: after[field],
              });
            }
          }
        }
      }
      nextOpenRouter = { lastCheckedAt: nowIso, snapshot: newSnapshot };
    } else {
      deltaErrors.push({ target: 'openrouter', message: openrouterResult.message });
      nextOpenRouter = prevRegistry.openrouter;
    }

    // Mettre à jour lastCheckedAt sur chaque modèle uniquement si toutes ses vérifications en ligne ont réussi
    nextModels = prevRegistry.models.map((model) => {
      const cardEntry = cardById.get(model.id);
      const bugKeys = cardEntry
        ? [...new Set(cardEntry.card.harnessBugs.map((b) => `${b.repo}#${b.issueNumber}`))]
        : [];
      const hasOpenRouterCheck = model.openrouterId !== null;
      const hasIssueChecks = bugKeys.length > 0;
      if (!hasOpenRouterCheck && !hasIssueChecks) return model;

      const openrouterOk = !hasOpenRouterCheck || openrouterSucceeded;
      const issuesOk = bugKeys.every((key) => issueCheckOutcome.get(key) === 'ok');
      if (openrouterOk && issuesOk) {
        return { ...model, lastCheckedAt: nowIso };
      }
      return model;
    });

    // lastRadarAt ne bouge que si au moins une vérification en ligne a réussi
    const anyOnlineSuccess = ghSucceededCount > 0 || openrouterSucceeded;
    if (anyOnlineSuccess) {
      nextLastRadarAt = nowIso;
    }

    // Code de sortie : 1 si gh ET OpenRouter ont tous deux entièrement échoué hors --offline
    const ghCompletelyFailed = ghTasks.length > 0 && ghSucceededCount === 0;
    if (ghCompletelyFailed && !openrouterSucceeded) {
      exitCode = 1;
    }

    // Recalculer alerts selon l'état courant en conservant `since` pour les alertes persistantes
    for (const stale of staleCards) {
      nextAlerts.push({
        type: 'stale_card',
        target: stale.modelId,
        message:
          stale.reason === 'never_verified'
            ? `Fiche ${stale.modelId} jamais vérifiée.`
            : `Fiche ${stale.modelId} obsolète (${stale.ageDays} jours depuis ${stale.lastVerifiedAt}).`,
        since: sinceFor('stale_card', stale.modelId),
      });
    }
    for (const issue of nextIssues) {
      const openIds = sortModelIds(postUpdateOpenByKey.get(issue.key) ?? new Set());
      if (issue.state === 'CLOSED' && openIds.length > 0) {
        nextAlerts.push({
          type: 'closed_issue',
          target: issue.key,
          message: `Issue ${issue.key} fermée (${issue.stateReason ?? 'CLOSED'}) mais encore ouverte dans : ${openIds.join(', ')}.`,
          since: sinceFor('closed_issue', issue.key),
        });
      }
    }
    for (const issue of nextIssues) {
      const outcome = issueCheckOutcome.get(issue.key);
      if (outcome === 'missing') {
        nextAlerts.push({
          type: 'missing_issue',
          target: issue.key,
          message: `Issue ${issue.key} introuvable sur GitHub.`,
          since: sinceFor('missing_issue', issue.key),
        });
      } else if (outcome === 'error') {
        const prevMissing = prevAlertsByKey.get(`missing_issue:${issue.key}`);
        if (prevMissing) nextAlerts.push(prevMissing);
      }
    }
  }

  const nextRegistryRaw = {
    version: 1,
    lastRadarAt: nextLastRadarAt,
    models: nextModels,
    issues: nextIssues,
    repos: nextRepos,
    openrouter: nextOpenRouter,
    alerts: nextAlerts,
  };

  const deltaRaw = {
    version: 1,
    generatedAt: nowIso,
    offline,
    new_models: newModels,
    model_changes: modelChanges,
    closed_issues: closedIssues,
    stale_cards: staleCards,
    harness_releases: harnessReleases,
    errors: deltaErrors,
  };

  // Valider registre et delta par Zod avant toute écriture
  const validatedRegistry = RegistrySchema.safeParse(nextRegistryRaw);
  const validatedDelta = DeltaSchema.safeParse(deltaRaw);
  if (!validatedRegistry.success || !validatedDelta.success) {
    const fatalErrors = [
      ...(validatedRegistry.success
        ? []
        : validatedRegistry.error.issues.map(
            (i) => `registry (sortie) : ${i.path.join('.') || '(racine)'} — ${i.message}`,
          )),
      ...(validatedDelta.success
        ? []
        : validatedDelta.error.issues.map(
            (i) => `delta (sortie) : ${i.path.join('.') || '(racine)'} — ${i.message}`,
          )),
    ];
    return {
      exitCode: 1,
      registry: null,
      delta: null,
      fatalErrors,
      updatedCards,
      summaryMarkdown: null,
    };
  }

  const summaryMarkdown = renderMarkdownSummary(validatedDelta.data, validatedRegistry.data);

  if (!dryRun) {
    writeAtomicIfChanged(join(root, 'research/registry.json'), stringify(validatedRegistry.data));
    writeAtomic(join(root, 'research/delta.json'), stringify(validatedDelta.data));
    if (summaryPath) {
      writeAtomic(resolve(root, summaryPath), summaryMarkdown);
    }
  }

  return {
    exitCode,
    registry: validatedRegistry.data,
    delta: validatedDelta.data,
    fatalErrors: [],
    updatedCards,
    summaryMarkdown,
  };
}

function parseCliArgs(argv) {
  let dryRun = false;
  let offline = false;
  let updateIssues = false;
  let summaryPath = null;

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--dry-run') {
      dryRun = true;
    } else if (arg === '--offline') {
      offline = true;
    } else if (arg === '--update-issues') {
      updateIssues = true;
    } else if (arg === '--summary') {
      const next = argv[i + 1];
      if (!next || next.startsWith('--')) {
        throw new Error('Option --summary exige un chemin de fichier.');
      }
      summaryPath = next;
      i += 1;
    } else if (arg.startsWith('--summary=')) {
      const value = arg.slice('--summary='.length);
      if (!value) throw new Error('Option --summary exige un chemin de fichier.');
      summaryPath = value;
    } else {
      throw new Error(`Option inconnue : ${arg}`);
    }
  }
  return { dryRun, offline, updateIssues, summaryPath };
}

async function main() {
  let options;
  try {
    options = parseCliArgs(process.argv.slice(2));
  } catch (error) {
    console.error(`Erreur d'arguments : ${error.message}`);
    process.exit(1);
  }

  const result = await runRadar({ root: ROOT, ...options });
  if (result.fatalErrors.length > 0) {
    console.error(`Radar interrompu — ${result.fatalErrors.length} erreur(s) :`);
    for (const err of result.fatalErrors) console.error(`  ✗ ${err}`);
    process.exit(1);
  }

  console.log(formatCliSummary(result.delta, options));
  if (result.updatedCards.length > 0) {
    console.log(
      options.dryRun
        ? `Fiches qui seraient mises à jour (--update-issues) : ${result.updatedCards.map((c) => c.file).join(', ')}`
        : `Fiches mises à jour (--update-issues) : ${result.updatedCards.map((c) => c.file).join(', ')}`,
    );
  }
  process.exit(result.exitCode);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main();
}
