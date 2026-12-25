/**
 * Radar déterministe de Takt :
 *   - lit les issues `harnessBugs[]` dans `data/models/**\/*.json` via `gh api`
 *   - lit les issues GitHub citées par `src/data/governance.json` (`issueUrls` / `pitfallsRegistry`) et `src/data/orchestrators.json` (`issueRef`)
 *   - lit les dernières releases des dépôts de `research/registry.json` via `gh api`
 *   - lit le catalogue public OpenRouter (sans clé ni en-tête identifiant)
 *   - détecte les fiches Top 20 obsolètes (> STALE_AFTER_DAYS jours ou jamais vérifiées)
 *   - détecte les revues J+7 dues (`watch_j7` dont `releaseDate` + 7 jours <= date du passage UTC, ou sans `releaseDate`)
 *   - détecte les revues programmées du backlog (`reviewAt` du registre)
 *   - détecte l'obsolescence de `src/data/governance.json` et `src/data/orchestrators.json` (> STALE_AFTER_DAYS jours)
 *   - produit `research/delta.json` et met à jour `research/registry.json` (hors `--dry-run`)
 *
 * Options :
 *   --dry-run                aucune écriture sur disque, affiche le résumé
 *   --offline                aucun appel réseau (obsolescence fiches/règles et revues J+7 uniquement)
 *   --update-issues          met à jour `lastCheckedAt` (et `open` -> `fixed` si `completed`) dans les fiches
 *   --summary <fichier>      écrit le résumé Markdown du delta dans <fichier> (hors `--dry-run`)
 *   --alert <fichier>        écrit un commentaire court d'alerte dans <fichier> seulement s'il y a matière à traiter
 *   --alert-owner <login>    login GitHub à mentionner dans `--alert` (sinon `RADAR_ALERT_OWNER`)
 */
import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { DeltaSchema, RegistrySchema, STALE_AFTER_DAYS, WATCH_J7_DAYS } from '../research/registry.schema.ts';
import { HttpsUrlSchema, IsoDateSchema, ModelCardSchema } from '../src/types/model-card.schema.ts';

const execFileAsync = promisify(execFile);

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const OPENROUTER_URL = 'https://openrouter.ai/api/v1/models';
const OPENROUTER_TIMEOUT_MS = 20_000;
const GH_TIMEOUT_MS = 20_000;
const MAX_GH_CONCURRENCY = 6;
const DAY_MS = 86_400_000;

const TRACKED_RULE_FILES = ['src/data/governance.json', 'src/data/orchestrators.json'];
const GITHUB_ISSUE_URL_RE = /^https:\/\/github\.com\/([\w.-]+\/[\w.-]+)\/issues\/(\d+)$/;
const GITHUB_ISSUE_KEY_RE = /^([\w.-]+\/[\w.-]+)#(\d+)$/;
const GITHUB_LOGIN_RE = /^[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,37}[a-zA-Z0-9])?$/;
const ALERT_FINGERPRINT_RE = /<!--\s*takt-radar-fingerprint:([a-f0-9]{16})\s*-->/;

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

function addUtcDays(isoDate, days) {
  return new Date(parseUtcDayMs(isoDate) + days * DAY_MS).toISOString().slice(0, 10);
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

/** Parse une URL d'issue GitHub stricte ; retourne `null` pour toute autre URL (NVD, advisory, discussion…). */
export function parseGithubIssueUrl(url) {
  if (typeof url !== 'string') return null;
  const trimmed = url.trim();
  const match = GITHUB_ISSUE_URL_RE.exec(trimmed);
  if (!match) return null;
  const repo = match[1];
  const issueNumber = Number(match[2]);
  if (!Number.isSafeInteger(issueNumber) || issueNumber <= 0) return null;
  return { repo, issueNumber, key: `${repo}#${issueNumber}`, url: trimmed };
}

function parseGithubIssueRef(refValue, issueUrlsLookup) {
  if (typeof refValue !== 'string' || refValue.trim() === '') return [];
  const trimmed = refValue.trim();
  const resolved = [];

  const directUrl = parseGithubIssueUrl(trimmed);
  if (directUrl) {
    resolved.push(directUrl);
    return resolved;
  }

  const directKey = GITHUB_ISSUE_KEY_RE.exec(trimmed);
  if (directKey) {
    const repo = directKey[1];
    const issueNumber = Number(directKey[2]);
    if (Number.isSafeInteger(issueNumber) && issueNumber > 0) {
      resolved.push({
        repo,
        issueNumber,
        key: `${repo}#${issueNumber}`,
        url: `https://github.com/${repo}/issues/${issueNumber}`,
      });
      return resolved;
    }
  }

  const entries = issueUrlsLookup.get(trimmed);
  if (entries) {
    for (const item of entries) resolved.push(item);
  }
  return resolved;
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

/** Retourne vrai si le delta contient au moins un signal à traiter ou une erreur. */
export function hasActionableDelta(delta) {
  return (
    delta.closed_issues.length > 0 ||
    delta.harness_releases.length > 0 ||
    delta.new_models.length > 0 ||
    delta.model_changes.length > 0 ||
    delta.stale_cards.length > 0 ||
    (delta.reviews_due?.length ?? 0) > 0 ||
    (delta.stale_rules?.length ?? 0) > 0 ||
    delta.errors.length > 0
  );
}

/** Clé de semaine ISO 8601 UTC (`YYYY-Www`). */
export function isoWeekKey(isoDateTime) {
  const date = new Date(isoDateTime);
  const utc = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  const dayNum = utc.getUTCDay() || 7;
  utc.setUTCDate(utc.getUTCDate() + 4 - dayNum);
  const yearStart = Date.UTC(utc.getUTCFullYear(), 0, 1);
  const weekNo = Math.ceil(((utc.getTime() - yearStart) / DAY_MS + 1) / 7);
  return `${utc.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;
}

/**
 * Empreinte stable (16 car. hex) du contenu à traiter :
 * - exclut `generatedAt`, `offline` et `ageDays` pour éviter les doublons d'une semaine sur l'autre ;
 * - inclut la semaine ISO UTC lorsque `reviews_due` est non vide afin d'autoriser un rappel hebdomadaire J+7.
 */
export function computeAlertFingerprint(delta) {
  const reviewsDue = delta.reviews_due ?? [];
  const staleRules = delta.stale_rules ?? [];
  const canonical = {
    closed_issues: [...delta.closed_issues]
      .map((i) => ({
        key: i.key,
        stateReason: i.stateReason,
        modelIds: [...i.modelIds].sort(),
        ruleRefs: [...(i.ruleRefs ?? [])].sort(),
      }))
      .sort((a, b) => a.key.localeCompare(b.key)),
    harness_releases: [...delta.harness_releases]
      .map((r) => ({ repo: r.repo, previousTag: r.previousTag, tag: r.tag }))
      .sort((a, b) => a.repo.localeCompare(b.repo)),
    new_models: [...delta.new_models].map((m) => m.id).sort(),
    model_changes: [...delta.model_changes]
      .map((c) => ({
        modelId: c.modelId,
        openrouterId: c.openrouterId,
        field: c.field,
        before: c.before,
        after: c.after,
      }))
      .sort((a, b) => `${a.modelId}:${a.field}`.localeCompare(`${b.modelId}:${b.field}`)),
    stale_cards: [...delta.stale_cards]
      .map((s) => ({ modelId: s.modelId, lastVerifiedAt: s.lastVerifiedAt, reason: s.reason }))
      .sort((a, b) => a.modelId.localeCompare(b.modelId)),
    reviews_due: [...reviewsDue]
      .map((r) => ({ modelId: r.modelId, releaseDate: r.releaseDate, dueAt: r.dueAt, reason: r.reason }))
      .sort((a, b) => a.modelId.localeCompare(b.modelId)),
    reviews_due_week: reviewsDue.length > 0 ? isoWeekKey(delta.generatedAt) : null,
    stale_rules: [...staleRules]
      .map((s) => ({ file: s.file, updatedAt: s.updatedAt }))
      .sort((a, b) => a.file.localeCompare(b.file)),
    errors: [...delta.errors]
      .map((e) => ({ target: e.target, message: e.message }))
      .sort((a, b) => `${a.target}:${a.message}`.localeCompare(`${b.target}:${b.message}`)),
  };
  return createHash('sha256').update(JSON.stringify(canonical)).digest('hex').slice(0, 16);
}

/** Extrait l'empreinte cachée d'un commentaire d'alerte, ou `null`. */
export function extractAlertFingerprint(commentBody) {
  if (typeof commentBody !== 'string') return null;
  const match = ALERT_FINGERPRINT_RE.exec(commentBody);
  return match ? match[1] : null;
}

/**
 * Détermine si un nouveau commentaire d'alerte doit être posté au vu des commentaires précédents du bot.
 * Ignore les commentaires qui ne portent pas d'empreinte radar.
 */
export function shouldPostAlertComment(alertBody, previousBotCommentBodies = []) {
  if (typeof alertBody !== 'string' || alertBody.trim() === '') return false;
  const nextFp = extractAlertFingerprint(alertBody);
  if (!nextFp) return true;
  for (let i = previousBotCommentBodies.length - 1; i >= 0; i -= 1) {
    const prevFp = extractAlertFingerprint(previousBotCommentBodies[i]);
    if (prevFp !== null) {
      return prevFp !== nextFp;
    }
  }
  return true;
}

/**
 * Construit un commentaire court de notification GitHub (`--alert`), ou `null` si rien n'est à traiter.
 * N'inclut jamais de titres, noms de modèles/dépôts, URL ou messages venus de l'extérieur.
 */
export function renderAlertComment(delta, { owner } = {}) {
  if (!hasActionableDelta(delta)) return null;
  if (typeof owner !== 'string' || !GITHUB_LOGIN_RE.test(owner.trim())) {
    throw new Error('Login GitHub invalide pour --alert-owner / RADAR_ALERT_OWNER.');
  }
  const cleanOwner = owner.trim();
  const reviewsDue = delta.reviews_due ?? [];
  const staleRules = delta.stale_rules ?? [];

  const counts = [
    ['Revues dues', reviewsDue.length],
    ['Issues fermées', delta.closed_issues.length],
    ['Nouvelles releases harnais / orchestrateurs', delta.harness_releases.length],
    ['Nouveaux modèles OpenRouter', delta.new_models.length],
    ['Changements OpenRouter', delta.model_changes.length],
    ['Fiches Top 20 obsolètes', delta.stale_cards.length],
    ['Règles et outils obsolètes', staleRules.length],
    ['Erreurs de vérification', delta.errors.length],
  ].filter(([, count]) => count > 0);

  const fingerprint = computeAlertFingerprint(delta);
  const lines = [
    `@${cleanOwner} — Takt Radar signale des éléments à traiter :`,
    '',
    ...counts.map(([label, count]) => `- ${label} : ${count}`),
    '',
    "Voir le détail dans la description de l'issue ci-dessus.",
    '',
    `<!-- takt-radar-fingerprint:${fingerprint} -->`,
  ];
  return `${lines.join('\n')}\n`;
}

/** Rend le résumé Markdown destiné à l'issue hebdomadaire GitHub (`--summary`). */
export function renderMarkdownSummary(delta, registry) {
  const reviewsDue = delta.reviews_due ?? [];
  const staleRules = delta.stale_rules ?? [];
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
    delta.stale_cards.length +
    reviewsDue.length +
    staleRules.length;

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
  lines.push(`| Revues dues (\`watch_j7\` à J+${WATCH_J7_DAYS} ou sans \`releaseDate\`, backlog à date programmée) | ${reviewsDue.length} |`);
  lines.push(`| Issues fermées (fiches \`open\` ou règles/outils suivis) | ${delta.closed_issues.length} |`);
  lines.push(`| Nouvelles releases harnais / orchestrateurs | ${delta.harness_releases.length} |`);
  lines.push(`| Nouveaux modèles OpenRouter | ${delta.new_models.length} |`);
  lines.push(`| Changements OpenRouter (modèles suivis) | ${delta.model_changes.length} |`);
  lines.push(`| Fiches Top 20 obsolètes (> ${STALE_AFTER_DAYS} j ou jamais vérifiées) | ${delta.stale_cards.length} |`);
  lines.push(`| Règles et outils obsolètes (> ${STALE_AFTER_DAYS} j) | ${staleRules.length} |`);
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

  if (reviewsDue.length > 0) {
    lines.push('## Revues dues');
    lines.push('');
    lines.push(
      '> Décision humaine attendue pour chaque fiche `watch_j7` : passer en `active`, prolonger `watch_j7`, ou corriger la fiche (compléter `releaseDate` si absente). Pour un modèle du backlog : l’intégrer, le garder ou le retirer, puis enlever ou repousser `reviewAt` dans le registre.',
    );
    lines.push('');
    lines.push('| Fiche | Date de sortie | Échéance | Motif |');
    lines.push('| --- | --- | --- | --- |');
    for (const review of reviewsDue) {
      const reasonLabel =
        review.reason === 'missing_release_date'
          ? '`releaseDate` manquante'
          : review.reason === 'scheduled'
            ? 'Revue programmée (backlog)'
            : 'Échéance atteinte';
      lines.push(
        `| \`${escapeMdCell(review.modelId)}\` | ${escapeMdCell(review.releaseDate ?? '—')} | ${escapeMdCell(review.dueAt ?? '—')} | ${reasonLabel} |`,
      );
    }
    lines.push('');
  }

  if (delta.closed_issues.length > 0) {
    lines.push('## Issues fermées');
    lines.push('');
    lines.push('| Issue | Motif | Fermée le | Fiches concernées | Règles / outils |');
    lines.push('| --- | --- | --- | --- | --- |');
    for (const issue of delta.closed_issues) {
      const modelsCol = issue.modelIds.length > 0 ? escapeMdCell(issue.modelIds.join(', ')) : '—';
      const ruleRefs = issue.ruleRefs ?? [];
      const rulesCol = ruleRefs.length > 0 ? escapeMdCell(ruleRefs.join(', ')) : '—';
      lines.push(
        `| [${escapeMdCell(issue.key)}](${issue.url}) | ${escapeMdCell(issue.stateReason ?? '—')} | ${escapeMdCell(issue.closedAt ?? '—')} | ${modelsCol} | ${rulesCol} |`,
      );
    }
    lines.push('');
  }

  if (staleRules.length > 0) {
    lines.push('## Règles et outils obsolètes');
    lines.push('');
    lines.push(
      `> Fichiers de gouvernance ou d'orchestrateurs non revus depuis plus de ${STALE_AFTER_DAYS} jours : décision humaine attendue (aucun brief de fiche modèle).`,
    );
    lines.push('');
    lines.push('| Fichier | Dernière mise à jour | Âge (jours) |');
    lines.push('| --- | --- | ---: |');
    for (const rule of staleRules) {
      lines.push(`| \`${escapeMdCell(rule.file)}\` | ${escapeMdCell(rule.updatedAt)} | ${rule.ageDays} |`);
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
  const reviewsDue = delta.reviews_due ?? [];
  const staleRules = delta.stale_rules ?? [];
  const modeTags = [];
  if (options.dryRun) modeTags.push('dry-run');
  if (options.offline) modeTags.push('offline');
  if (options.updateIssues) modeTags.push('update-issues');
  const tagStr = modeTags.length > 0 ? ` [${modeTags.join(', ')}]` : '';

  const lines = [
    `Takt Radar${tagStr} (${delta.generatedAt})`,
    `  reviews_due: ${reviewsDue.length}`,
    `  closed_issues: ${delta.closed_issues.length}`,
    `  harness_releases: ${delta.harness_releases.length}`,
    `  new_models: ${delta.new_models.length}`,
    `  model_changes: ${delta.model_changes.length}`,
    `  stale_cards: ${delta.stale_cards.length}`,
    `  stale_rules: ${staleRules.length}`,
    `  errors: ${delta.errors.length}`,
  ];
  if (delta.errors.length > 0) {
    lines.push('  ATTENTION : des vérifications ont échoué (ne pas assimiler à « rien à signaler ») :');
    for (const err of delta.errors) lines.push(`    - ${err.target} : ${err.message}`);
  } else if (!hasActionableDelta(delta)) {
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

/**
 * Charge `src/data/governance.json` et `src/data/orchestrators.json` s'ils existent.
 * Extrait leurs dates `updatedAt` ainsi que toutes les issues GitHub citées (en ignorant les URL hors périmètre).
 */
function loadTrackedRuleFiles(root, deltaErrors) {
  const ruleDates = [];
  const parsedFiles = new Map();

  for (const relPath of TRACKED_RULE_FILES) {
    const fullPath = join(root, relPath);
    if (!existsSync(fullPath)) continue;
    let raw;
    try {
      raw = JSON.parse(readFileSync(fullPath, 'utf8'));
    } catch (error) {
      deltaErrors.push({ target: relPath, message: sanitizeMessage(`JSON illisible : ${error.message}`) });
      continue;
    }
    parsedFiles.set(relPath, raw);
    const updatedAt = IsoDateSchema.safeParse(raw?.updatedAt);
    if (!updatedAt.success) {
      deltaErrors.push({
        target: relPath,
        message: 'Champ updatedAt manquant ou invalide (attendu YYYY-MM-DD).',
      });
    } else {
      ruleDates.push({ file: relPath, updatedAt: updatedAt.data });
    }
  }

  const governance = parsedFiles.get('src/data/governance.json') ?? null;
  const orchestratorsData = parsedFiles.get('src/data/orchestrators.json') ?? null;

  // Dictionnaire issueRef -> issues GitHub parsées (les URL non-issue GitHub sont ignorées sans erreur)
  const issueUrlsLookup = new Map();
  const allGovernanceUrlIssues = new Map(); // key -> parsed issue
  if (governance && governance.issueUrls && typeof governance.issueUrls === 'object') {
    for (const [refKey, entries] of Object.entries(governance.issueUrls)) {
      if (!Array.isArray(entries)) continue;
      const matched = [];
      for (const item of entries) {
        const parsed = parseGithubIssueUrl(item?.url);
        if (!parsed) continue;
        matched.push(parsed);
        if (!allGovernanceUrlIssues.has(parsed.key)) {
          allGovernanceUrlIssues.set(parsed.key, parsed);
        }
      }
      if (matched.length > 0) {
        issueUrlsLookup.set(refKey.trim(), matched);
      }
    }
  }

  /** @type {Map<string, { repo: string, issueNumber: number, key: string, url: string, ruleRefsSet: Set<string> }>} */
  const ruleIssues = new Map();
  const addRuleIssue = (parsed, ruleRef) => {
    let entry = ruleIssues.get(parsed.key);
    if (!entry) {
      entry = { ...parsed, ruleRefsSet: new Set() };
      ruleIssues.set(parsed.key, entry);
    }
    entry.ruleRefsSet.add(ruleRef);
  };

  if (governance && Array.isArray(governance.pitfallsRegistry)) {
    for (const pitfall of governance.pitfallsRegistry) {
      if (!pitfall || typeof pitfall.issueRef !== 'string') continue;
      const refId = typeof pitfall.id === 'string' && pitfall.id.trim() !== '' ? pitfall.id.trim() : 'pitfallsRegistry';
      for (const parsed of parseGithubIssueRef(pitfall.issueRef, issueUrlsLookup)) {
        addRuleIssue(parsed, `governance:${refId}`);
      }
    }
  }

  if (orchestratorsData && Array.isArray(orchestratorsData.orchestrators)) {
    for (const orch of orchestratorsData.orchestrators) {
      if (!orch || typeof orch !== 'object') continue;
      const orchId = typeof orch.id === 'string' && orch.id.trim() !== '' ? orch.id.trim() : 'orchestrators';
      const refLabel = `orchestrator:${orchId}`;
      if (Array.isArray(orch.forbiddenLeadHarnesses)) {
        for (const item of orch.forbiddenLeadHarnesses) {
          if (!item || typeof item.issueRef !== 'string') continue;
          for (const parsed of parseGithubIssueRef(item.issueRef, issueUrlsLookup)) {
            addRuleIssue(parsed, refLabel);
          }
        }
      }
      if (Array.isArray(orch.knownPitfalls)) {
        for (const pitfall of orch.knownPitfalls) {
          if (!pitfall || typeof pitfall.issueRef !== 'string') continue;
          for (const parsed of parseGithubIssueRef(pitfall.issueRef, issueUrlsLookup)) {
            addRuleIssue(parsed, refLabel);
          }
        }
      }
    }
  }

  // Issues GitHub présentes dans governance.issueUrls sans entrée spécifique dans pitfallsRegistry ou orchestrators
  for (const [key, parsed] of allGovernanceUrlIssues.entries()) {
    if (!ruleIssues.has(key)) {
      addRuleIssue(parsed, 'governance:issueUrls');
    }
  }

  return { ruleDates, ruleIssues };
}

/** Exécute une passe complète du radar (injectable pour les tests). */
export async function runRadar({
  root = ROOT,
  dryRun = false,
  offline = false,
  updateIssues = false,
  summaryPath = null,
  alertPath = null,
  alertOwner = null,
  now = () => new Date(),
  execGh = defaultExecGh,
  fetchFn = globalThis.fetch,
  openrouterTimeoutMs = OPENROUTER_TIMEOUT_MS,
} = {}) {
  const currentDate = typeof now === 'function' ? now() : now;
  const nowIso = currentDate.toISOString();
  const todayIso = nowIso.slice(0, 10);
  const todayUtcMs = parseUtcDayMs(todayIso);

  if (alertPath !== null && (typeof alertOwner !== 'string' || !GITHUB_LOGIN_RE.test(alertOwner.trim()))) {
    return {
      exitCode: 1,
      registry: null,
      delta: null,
      fatalErrors: ['Option --alert exige un login GitHub valide via --alert-owner ou RADAR_ALERT_OWNER.'],
      updatedCards: [],
      summaryMarkdown: null,
      alertMarkdown: null,
    };
  }
  if (alertOwner !== null && (typeof alertOwner !== 'string' || !GITHUB_LOGIN_RE.test(alertOwner.trim()))) {
    return {
      exitCode: 1,
      registry: null,
      delta: null,
      fatalErrors: ['Login GitHub invalide pour --alert-owner / RADAR_ALERT_OWNER.'],
      updatedCards: [],
      summaryMarkdown: null,
      alertMarkdown: null,
    };
  }

  const loadedRegistry = loadRegistry(root);
  if (!loadedRegistry.registry) {
    return {
      exitCode: 1,
      registry: null,
      delta: null,
      fatalErrors: loadedRegistry.errors,
      updatedCards: [],
      summaryMarkdown: null,
      alertMarkdown: null,
    };
  }

  const prevRegistry = loadedRegistry.registry;
  const deltaErrors = [];
  const cardEntries = loadCards(root, deltaErrors);
  const cardById = new Map(cardEntries.map((entry) => [entry.card.id, entry]));
  const modelOrder = new Map(prevRegistry.models.map((m, i) => [m.id, i]));
  const { ruleDates, ruleIssues } = loadTrackedRuleFiles(root, deltaErrors);

  // 1. Collecter et dédoublonner les issues des fiches data/models/**/*.json + règles/orchestrateurs
  const issueMap = new Map();
  const ensureIssue = ({ key, repo, issueNumber, url }) => {
    let entry = issueMap.get(key);
    if (!entry) {
      entry = {
        key,
        repo,
        issueNumber,
        url,
        modelRefsSet: new Set(),
        openInModelsSet: new Set(),
        ruleRefsSet: new Set(),
      };
      issueMap.set(key, entry);
    }
    return entry;
  };

  for (const { card } of cardEntries) {
    for (const bug of card.harnessBugs) {
      const key = `${bug.repo}#${bug.issueNumber}`;
      const entry = ensureIssue({ key, repo: bug.repo, issueNumber: bug.issueNumber, url: bug.url });
      entry.modelRefsSet.add(card.id);
      if (bug.status === 'open') entry.openInModelsSet.add(card.id);
    }
  }

  for (const ruleIssue of ruleIssues.values()) {
    const entry = ensureIssue(ruleIssue);
    for (const ref of ruleIssue.ruleRefsSet) {
      entry.ruleRefsSet.add(ref);
    }
  }

  const sortModelIds = (set) =>
    [...set].sort((a, b) => {
      const ia = modelOrder.get(a) ?? Number.MAX_SAFE_INTEGER;
      const ib = modelOrder.get(b) ?? Number.MAX_SAFE_INTEGER;
      return ia !== ib ? ia - ib : a.localeCompare(b);
    });

  const uniqueIssues = [...issueMap.values()]
    .map((entry) => {
      const modelRefs = sortModelIds(entry.modelRefsSet);
      const ruleRefs = [...entry.ruleRefsSet].sort((a, b) => a.localeCompare(b));
      return {
        key: entry.key,
        repo: entry.repo,
        issueNumber: entry.issueNumber,
        url: entry.url,
        referencedBy: [...modelRefs, ...ruleRefs],
        openInModels: sortModelIds(entry.openInModelsSet),
        ruleRefs,
      };
    })
    .sort((a, b) => a.key.localeCompare(b.key));

  const prevIssuesByKey = new Map(prevRegistry.issues.map((issue) => [issue.key, issue]));
  const prevAlertsByKey = new Map(prevRegistry.alerts.map((alert) => [`${alert.type}:${alert.target}`, alert]));
  const sinceFor = (type, target) => prevAlertsByKey.get(`${type}:${target}`)?.since ?? todayIso;

  // 2a. Obsolescence des fiches Top 20 et revues J+7 dues (en ligne ET hors-ligne)
  const staleCards = [];
  const reviewsDue = [];
  for (const model of prevRegistry.models) {
    if (model.tier !== 'top20') {
      if (model.reviewAt && parseUtcDayMs(model.reviewAt) <= todayUtcMs) {
        reviewsDue.push({ modelId: model.id, releaseDate: null, dueAt: model.reviewAt, reason: 'scheduled' });
      }
      continue;
    }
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

    const status = cardEntry ? cardEntry.card.status : model.status;
    if (status === 'watch_j7') {
      const releaseDate = cardEntry ? cardEntry.card.releaseDate : null;
      if (releaseDate === null) {
        reviewsDue.push({
          modelId: model.id,
          releaseDate: null,
          dueAt: null,
          reason: 'missing_release_date',
        });
      } else {
        const dueUtcMs = parseUtcDayMs(releaseDate) + WATCH_J7_DAYS * DAY_MS;
        if (dueUtcMs <= todayUtcMs) {
          reviewsDue.push({
            modelId: model.id,
            releaseDate,
            dueAt: addUtcDays(releaseDate, WATCH_J7_DAYS),
            reason: 'due',
          });
        }
      }
    }
  }

  // 2b. Obsolescence des fichiers de règles et orchestrateurs (en ligne ET hors-ligne)
  const staleRules = [];
  for (const { file, updatedAt } of ruleDates) {
    const ageDays = Math.floor((todayUtcMs - parseUtcDayMs(updatedAt)) / DAY_MS);
    if (ageDays > STALE_AFTER_DAYS) {
      staleRules.push({ file, updatedAt, ageDays });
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

    // closed_issues du delta : issue CLOSED encore `open` dans une fiche, ou issue de règle/orchestrateur nouvellement fermée
    const openModelsBeforeUpdate = new Map(uniqueIssues.map((i) => [i.key, i.openInModels]));
    const ruleRefsByKey = new Map(uniqueIssues.map((i) => [i.key, i.ruleRefs]));
    for (const issue of nextIssues) {
      if (issue.state !== 'CLOSED') continue;
      const openIds = openModelsBeforeUpdate.get(issue.key) ?? [];
      const ruleRefs = ruleRefsByKey.get(issue.key) ?? [];
      const prevState = prevIssuesByKey.get(issue.key)?.state ?? null;
      const ruleNewlyClosed = ruleRefs.length > 0 && prevState !== 'CLOSED';
      if (openIds.length === 0 && !ruleNewlyClosed) continue;
      closedIssues.push({
        key: issue.key,
        url: issue.url,
        stateReason: issue.stateReason,
        closedAt: issue.closedAt,
        modelIds: openIds,
        ruleRefs: ruleNewlyClosed ? ruleRefs : [],
      });
    }

    // --update-issues : mise à jour des fiches pour les issues réellement lues (jamais governance.json ni orchestrators.json)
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
    reviews_due: reviewsDue,
    stale_rules: staleRules,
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
      alertMarkdown: null,
    };
  }

  const summaryMarkdown = renderMarkdownSummary(validatedDelta.data, validatedRegistry.data);
  const alertMarkdown = alertOwner ? renderAlertComment(validatedDelta.data, { owner: alertOwner }) : null;

  if (!dryRun) {
    writeAtomicIfChanged(join(root, 'research/registry.json'), stringify(validatedRegistry.data));
    writeAtomic(join(root, 'research/delta.json'), stringify(validatedDelta.data));
    if (summaryPath) {
      writeAtomic(resolve(root, summaryPath), summaryMarkdown);
    }
    if (alertPath) {
      const resolvedAlert = resolve(root, alertPath);
      if (alertMarkdown !== null) {
        writeAtomic(resolvedAlert, alertMarkdown);
      } else if (existsSync(resolvedAlert)) {
        rmSync(resolvedAlert, { force: true });
      }
    }
  }

  return {
    exitCode,
    registry: validatedRegistry.data,
    delta: validatedDelta.data,
    fatalErrors: [],
    updatedCards,
    summaryMarkdown,
    alertMarkdown,
  };
}

function parseCliArgs(argv) {
  let dryRun = false;
  let offline = false;
  let updateIssues = false;
  let summaryPath = null;
  let alertPath = null;
  let alertOwner = null;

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
    } else if (arg === '--alert') {
      const next = argv[i + 1];
      if (!next || next.startsWith('--')) {
        throw new Error('Option --alert exige un chemin de fichier.');
      }
      alertPath = next;
      i += 1;
    } else if (arg.startsWith('--alert=')) {
      const value = arg.slice('--alert='.length);
      if (!value) throw new Error('Option --alert exige un chemin de fichier.');
      alertPath = value;
    } else if (arg === '--alert-owner') {
      const next = argv[i + 1];
      if (!next || next.startsWith('--')) {
        throw new Error('Option --alert-owner exige un login GitHub.');
      }
      alertOwner = next;
      i += 1;
    } else if (arg.startsWith('--alert-owner=')) {
      const value = arg.slice('--alert-owner='.length);
      if (!value) throw new Error('Option --alert-owner exige un login GitHub.');
      alertOwner = value;
    } else {
      throw new Error(`Option inconnue : ${arg}`);
    }
  }
  if (alertPath !== null && alertOwner === null && process.env.RADAR_ALERT_OWNER) {
    alertOwner = process.env.RADAR_ALERT_OWNER;
  }
  return { dryRun, offline, updateIssues, summaryPath, alertPath, alertOwner };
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
