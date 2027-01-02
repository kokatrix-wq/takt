/**
 * Génère et met à jour `src/data/changelog.json` (et son résumé `src/data/changelog-latest.json`)
 * en comparant les fiches de `data/models/` et les modèles sans fiche de `data/backlog/` entre une référence Git et le dossier de travail,
 * ou commit par commit avec `--depuis <réf-git>`.
 *
 * Aucun accès à `research/delta.json`. Relancé sans nouveau changement, n'ajoute rien.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync, renameSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ChangelogDataSchema, ChangelogLatestSchema } from '../src/types/changelog.schema.ts';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const CHANGELOG_PATH = 'src/data/changelog.json';
const LATEST_PATH = 'src/data/changelog-latest.json';
const MODEL_DIRS = ['data/models', 'data/backlog'];
/** Statut d'un modèle sans fiche (`data/backlog/`) : seul son ajout entre au journal. */
const BACKLOG = 'backlog';

export const SCALE_CHANGE_THRESHOLD = 20;

export const ROLE_ORDER = ['lead', 'builders', 'ui_systems', 'surgeons', 'data_scouts', 'joker', 'auditor'];
export const ROLE_LABELS = {
  lead: 'Lead',
  builders: 'Bâtisseurs',
  ui_systems: 'UI & Systèmes',
  surgeons: 'Chirurgiens',
  data_scouts: 'Data & Éclaireurs',
  joker: 'Joker',
  auditor: 'Auditeurs',
};

export const STATUS_LABELS = {
  active: 'actif',
  watch_j7: 'suivi de lancement',
  legacy: 'ancienne génération',
};

const TYPE_ORDER = { scale: 0, new_model: 1, status: 2, bug_fixed: 3, score: 4 };

const stringify = (value) => `${JSON.stringify(value, null, 2)}\n`;
const formatScore = (value) => (value === 'n.m.' ? 'n.m.' : `${value}/5`);
const bugRef = (bug) => `${bug.repo.split('/')[1]}#${bug.issueNumber}`;

/** Normalise un modèle sans fiche : ses notes provisoires ne sont pas suivies. */
export function normalizeBacklog(raw) {
  return { id: raw.id, name: raw.name ?? raw.id, status: BACKLOG, scores: {}, bugs: null };
}

/** Normalise une fiche V2 (`data/models/`) ou une entrée V1 (`src/data/models.json`). */
export function normalizeCard(raw) {
  if (!raw || typeof raw !== 'object' || typeof raw.id !== 'string') return null;
  if ('roleScores' in raw) {
    const scores = raw.roleScores
      ? Object.fromEntries(
          ROLE_ORDER.filter((r) => raw.roleScores[r] !== undefined).map((r) => [
            r,
            raw.roleScores[r].unmeasured ? 'n.m.' : String(raw.roleScores[r].score),
          ]),
        )
      : null;
    const bugs = new Map(
      (raw.harnessBugs ?? []).map((b) => [b.id, { id: b.id, ref: bugRef(b), status: b.status }]),
    );
    return {
      id: raw.id,
      name: raw.name ?? raw.id,
      status: raw.status ?? null,
      observation: Boolean(raw.observation),
      scores,
      bugs,
    };
  }
  if (raw.scores && typeof raw.scores === 'object') {
    const scores = Object.fromEntries(
      ROLE_ORDER.filter((r) => raw.scores[r] !== undefined).map((r) => [
        r,
        raw.scoreFlags?.[r]?.unmeasured ? 'n.m.' : String(raw.scores[r]),
      ]),
    );
    return {
      id: raw.id,
      name: raw.id,
      status: raw.cardStatus ?? null,
      scores,
      bugs: null,
    };
  }
  return null;
}

export function buildSummary(entry, modelName, { observation = false } = {}) {
  switch (entry.type) {
    case 'new_model':
      if (entry.after === BACKLOG) return `${modelName} ajouté au catalogue, pas encore documenté.`;
      if (observation) return `${modelName} ajouté au catalogue (en observation).`;
      return entry.after === 'watch_j7'
        ? `${modelName} ajouté au catalogue (suivi de lancement).`
        : `${modelName} ajouté au catalogue.`;
    case 'score': {
      const afterText = formatScore(entry.after);
      return `${modelName} — ${ROLE_LABELS[entry.role]} : ${formatScore(entry.before)} → ${afterText}${afterText.endsWith('.') ? '' : '.'}`;
    }
    case 'status':
      return `${modelName} — statut : ${STATUS_LABELS[entry.before] ?? entry.before} → ${STATUS_LABELS[entry.after] ?? entry.after}.`;
    default:
      return entry.summary;
  }
}

/**
 * Compare deux instantanés normalisés (`Map<id, card>`) et produit les entrées datées de `date`.
 * Une fiche sans `roleScores` (squelette incomplet) est ignorée tant qu'elle n'est pas notée ;
 * une migration depuis l'ancien format (`models.json`) ne crée pas de faux nouveaux modèles.
 */
export function diffSnapshots(beforeMap, afterMap, date, { scaleThreshold = SCALE_CHANGE_THRESHOLD } = {}) {
  const events = [];
  const scoreEvents = [];
  const ids = [...afterMap.keys()].sort();

  for (const id of ids) {
    const after = afterMap.get(id);
    if (!after || after.scores === null) continue;
    const before = beforeMap.get(id);

    if (before && after.status === BACKLOG) continue;
    // Un modèle sans fiche qui reçoit la sienne rejoint la liste principale : c'est un ajout.
    if (!before || before.scores === null || before.status === BACKLOG) {
      const entry = { date, type: 'new_model', model: id, role: null, before: null, after: after.status, summary: '' };
      entry.summary = buildSummary(entry, after.name, after);
      events.push(entry);
      continue;
    }

    if (before.status !== null && after.status !== null && before.status !== after.status) {
      const entry = { date, type: 'status', model: id, role: null, before: before.status, after: after.status, summary: '' };
      entry.summary = buildSummary(entry, after.name);
      events.push(entry);
    }

    if (before.bugs !== null && after.bugs !== null) {
      const fixed = [...after.bugs.values()]
        .filter((bug) => {
          const prev = before.bugs.get(bug.id);
          return prev && prev.status !== 'fixed' && bug.status === 'fixed';
        })
        .sort((a, b) => a.ref.localeCompare(b.ref));
      for (const bug of fixed) {
        const prev = before.bugs.get(bug.id);
        events.push({
          date,
          type: 'bug_fixed',
          model: id,
          role: null,
          before: prev.status,
          after: 'fixed',
          summary: `${after.name} — bug corrigé : ${bug.ref}.`,
        });
      }
    }

    for (const role of ROLE_ORDER) {
      const prevScore = before.scores[role];
      const nextScore = after.scores[role];
      if (prevScore !== undefined && nextScore !== undefined && prevScore !== nextScore) {
        const entry = { date, type: 'score', model: id, role, before: prevScore, after: nextScore, summary: '' };
        entry.summary = buildSummary(entry, after.name);
        scoreEvents.push(entry);
      }
    }
  }

  if (scoreEvents.length >= scaleThreshold) {
    const modelsCount = new Set(scoreEvents.map((e) => e.model)).size;
    events.push({
      date,
      type: 'scale',
      model: null,
      role: null,
      before: null,
      after: null,
      summary: `Nouvelle échelle de notation : ${scoreEvents.length} notes mises à jour sur ${modelsCount} modèles.`,
    });
  } else {
    events.push(...scoreEvents);
  }

  return events;
}

function entryKey(entry) {
  if (entry.type === 'score') return `${entry.date}|score|${entry.model}|${entry.role}`;
  if (entry.type === 'status') return `${entry.date}|status|${entry.model}`;
  if (entry.type === 'new_model') return `${entry.date}|new_model|${entry.model}`;
  return `${entry.date}|${entry.type}|${entry.model ?? ''}|${entry.summary}`;
}

export function sortEntries(entries) {
  return [...entries].sort(
    (a, b) =>
      b.date.localeCompare(a.date) ||
      TYPE_ORDER[a.type] - TYPE_ORDER[b.type] ||
      Number(a.after === BACKLOG) - Number(b.after === BACKLOG) ||
      (a.model ?? '').localeCompare(b.model ?? '') ||
      ROLE_ORDER.indexOf(a.role ?? '') - ROLE_ORDER.indexOf(b.role ?? '') ||
      a.summary.localeCompare(b.summary),
  );
}

/**
 * Ignore en mode dossier de travail un mouvement déjà connu à une autre date :
 * note ou statut déjà arrivé à cette valeur, bug déjà inscrit, modèle déjà ajouté, échelle identique.
 */
export function filterKnownMovements(existing, incoming) {
  const ordered = sortEntries(existing);
  const latestScaleDate = ordered.find((e) => e.type === 'scale')?.date ?? null;
  const latestScoreAfter = new Map();
  const latestStatusAfter = new Map();
  const knownNewModels = new Map();
  const knownBugs = new Set();
  const knownScales = new Set();

  for (const entry of ordered) {
    if (entry.type === 'score') {
      if (latestScaleDate !== null && entry.date < latestScaleDate) continue;
      const k = `${entry.model}|${entry.role}`;
      if (!latestScoreAfter.has(k)) latestScoreAfter.set(k, { date: entry.date, after: entry.after });
    } else if (entry.type === 'status') {
      if (!latestStatusAfter.has(entry.model)) latestStatusAfter.set(entry.model, { date: entry.date, after: entry.after });
    } else if (entry.type === 'new_model') {
      if (!knownNewModels.has(entry.model)) knownNewModels.set(entry.model, entry);
    } else if (entry.type === 'bug_fixed') {
      knownBugs.add(`${entry.model}|${entry.summary}`);
    } else if (entry.type === 'scale') {
      knownScales.add(entry.summary);
    }
  }

  return incoming.filter((next) => {
    if (next.type === 'score') {
      const known = latestScoreAfter.get(`${next.model}|${next.role}`);
      return !(known && known.date !== next.date && known.after === next.after);
    }
    if (next.type === 'status') {
      const known = latestStatusAfter.get(next.model);
      return !(known && known.date !== next.date && known.after === next.after);
    }
    if (next.type === 'new_model') {
      const known = knownNewModels.get(next.model);
      return !known || known.date === next.date || (known.after === BACKLOG && next.after !== BACKLOG);
    }
    if (next.type === 'bug_fixed') return !knownBugs.has(`${next.model}|${next.summary}`);
    if (next.type === 'scale') return !knownScales.has(next.summary);
    return true;
  });
}

/**
 * Fusionne `incoming` dans `existing` de façon idempotente.
 * - Allers-retours le même jour sur une note/un statut : réduits de la première valeur à la dernière (ou supprimés).
 * - Un changement d'échelle absorbe les notes modifiées plus tôt le même jour.
 * - Les notes retouchées le jour même de l'ajout d'un modèle font partie de cet ajout.
 */
export function mergeEntries(existing, incoming, namesById = new Map(), { deduplicateAcrossDates = false } = {}) {
  const byKey = new Map();
  for (const entry of existing) byKey.set(entryKey(entry), entry);

  const candidates = deduplicateAcrossDates ? filterKnownMovements(existing, incoming) : incoming;
  const incomingNewModels = new Set(
    candidates.filter((e) => e.type === 'new_model').map((e) => `${e.date}|${e.model}`),
  );

  for (const next of candidates) {
    const key = entryKey(next);
    const prev = byKey.get(key);

    if (next.type === 'scale') {
      if (!prev) {
        for (const [k, existingEntry] of byKey) {
          if (existingEntry.type === 'score' && existingEntry.date === next.date) byKey.delete(k);
        }
        byKey.set(key, next);
      }
      continue;
    }

    if (next.type === 'new_model') {
      if (!prev) {
        for (const [k, existingEntry] of byKey) {
          if (existingEntry.type === 'score' && existingEntry.date === next.date && existingEntry.model === next.model) {
            byKey.delete(k);
          }
        }
      }
      byKey.set(key, next);
      continue;
    }

    if (
      next.type === 'score' &&
      (byKey.has(`${next.date}|new_model|${next.model}`) || incomingNewModels.has(`${next.date}|${next.model}`))
    ) {
      continue;
    }

    if (!prev) {
      byKey.set(key, next);
      continue;
    }
    if (next.type !== 'score' && next.type !== 'status') continue;
    if (prev.before === next.before && prev.after === next.after) continue;
    if (prev.before === next.after) {
      byKey.delete(key);
      continue;
    }
    const merged = { ...next, before: prev.before };
    const name = namesById.get(next.model) ?? next.summary.split(' — ')[0];
    merged.summary = buildSummary(merged, name);
    byKey.set(key, merged);
  }

  return sortEntries([...byKey.values()]);
}

const normalizeFile = (path, raw) => (path.startsWith('data/backlog/') ? normalizeBacklog(raw) : normalizeCard(raw));

function git(args, { cwd = ROOT, input } = {}) {
  return execFileSync('git', args, { cwd, input, maxBuffer: 64 * 1024 * 1024 });
}

function readGitBlobs(ref, paths, cwd = ROOT) {
  if (paths.length === 0) return [];
  const input = `${paths.map((p) => `${ref}:${p}`).join('\n')}\n`;
  const buf = git(['cat-file', '--batch'], { cwd, input });
  const results = [];
  let offset = 0;
  for (let i = 0; i < paths.length && offset < buf.length; i += 1) {
    const nl = buf.indexOf(0x0a, offset);
    const header = buf.subarray(offset, nl).toString('utf8');
    offset = nl + 1;
    if (header.endsWith(' missing')) continue;
    const size = Number(header.split(' ')[2]);
    results.push({ path: paths[i], content: buf.subarray(offset, offset + size).toString('utf8') });
    offset += size + 1;
  }
  return results;
}

/** Charge l'instantané des modèles à une référence Git (`data/models/` et `data/backlog/`, ou `src/data/models.json` en ancien format). */
function loadGitSnapshot(ref, cwd = ROOT) {
  const files = git(['ls-tree', '-r', '--name-only', ref, '--', ...MODEL_DIRS], { cwd })
    .toString('utf8')
    .trim()
    .split('\n')
    .filter((f) => f.endsWith('.json'));
  const map = new Map();
  if (files.length > 0) {
    for (const { path, content } of readGitBlobs(ref, files, cwd)) {
      const card = normalizeFile(path, JSON.parse(content));
      if (card) map.set(card.id, card);
    }
    return map;
  }
  const legacy = readGitBlobs(ref, ['src/data/models.json'], cwd);
  if (legacy.length > 0) {
    const data = JSON.parse(legacy[0].content);
    for (const raw of data.models ?? []) {
      const card = normalizeCard(raw);
      if (card) map.set(card.id, card);
    }
  }
  return map;
}

function loadWorkingSnapshot(root = ROOT) {
  const map = new Map();
  for (const modelDir of MODEL_DIRS) {
    const dir = join(root, modelDir);
    if (!existsSync(dir)) continue;
    const files = readdirSync(dir, { recursive: true })
      .map(String)
      .filter((f) => f.endsWith('.json'))
      .sort();
    for (const rel of files) {
      const card = normalizeFile(`${modelDir}/`, JSON.parse(readFileSync(join(dir, rel), 'utf8')));
      if (card) map.set(card.id, card);
    }
  }
  return map;
}

function localToday() {
  const d = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function parseArgs(argv) {
  let ref = null;
  let since = false;
  let date = null;
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--depuis') {
      since = true;
      ref = argv[++i] ?? null;
    } else if (arg === '--date') {
      date = argv[++i] ?? null;
    } else if (arg.startsWith('--date=')) {
      date = arg.slice('--date='.length);
    } else if (!arg.startsWith('-')) {
      ref = arg;
    } else {
      throw new Error(`Option inconnue : ${arg}`);
    }
  }
  if (!ref) throw new Error('Usage : node scripts/changelog.mjs <réf-git> [--date AAAA-MM-JJ] | --depuis <réf-git>');
  return { ref, since, date: date ?? localToday() };
}

function writeIfChanged(filePath, content) {
  const current = existsSync(filePath) ? readFileSync(filePath, 'utf8').replace(/\r\n/g, '\n') : null;
  if (current === content) return false;
  writeFileSync(`${filePath}.tmp`, content);
  renameSync(`${filePath}.tmp`, filePath);
  return true;
}

function main() {
  const { ref, since, date } = parseArgs(process.argv.slice(2));
  // Valide que la référence Git existe.
  git(['rev-parse', '--verify', '--quiet', `${ref}^{commit}`]);

  const changelogFile = join(ROOT, CHANGELOG_PATH);
  const existing = existsSync(changelogFile)
    ? ChangelogDataSchema.parse(JSON.parse(readFileSync(changelogFile, 'utf8'))).entries
    : [];

  let merged = existing;
  const namesById = new Map();
  const working = loadWorkingSnapshot(ROOT);
  for (const [id, card] of working) namesById.set(id, card.name);

  if (since) {
    const lines = git([
      'rev-list',
      '--first-parent',
      '--reverse',
      '--format=%H\t%ad',
      '--date=short',
      `${ref}..HEAD`,
      '--',
      ...MODEL_DIRS,
      'src/data/models.json',
    ])
      .toString('utf8')
      .trim()
      .split('\n')
      .filter((line) => line.includes('\t'));

    let prev = loadGitSnapshot(ref);
    let generated = [];
    for (const line of lines) {
      const [sha, commitDate] = line.split('\t');
      const next = loadGitSnapshot(sha);
      for (const [id, card] of next) if (!namesById.has(id)) namesById.set(id, card.name);
      const step = diffSnapshots(prev, next, commitDate);
      if (step.length > 0) generated = mergeEntries(generated, step, namesById);
      prev = next;
    }
    if (generated.length > 0) merged = mergeEntries(merged, generated, namesById);
  } else {
    const before = loadGitSnapshot(ref);
    const step = diffSnapshots(before, working, date);
    if (step.length > 0) merged = mergeEntries(merged, step, namesById, { deduplicateAcrossDates: true });
  }

  const updatedAt = merged[0]?.date ?? date;
  const payload = ChangelogDataSchema.parse({ updatedAt, entries: merged });
  const latestPayload = ChangelogLatestSchema.parse({
    updatedAt,
    totalCount: merged.length,
    latest: merged[0] ?? null,
  });

  const changedMain = writeIfChanged(changelogFile, stringify(payload));
  const changedLatest = writeIfChanged(join(ROOT, LATEST_PATH), stringify(latestPayload));
  const delta = merged.length - existing.length;

  if (!changedMain && !changedLatest) {
    console.log(`Aucun changement (${merged.length} entrées dans ${CHANGELOG_PATH}).`);
  } else {
    console.log(
      `Journal mis à jour : ${merged.length} entrées (${delta >= 0 ? `+${delta}` : delta}), dernière date ${updatedAt}.`,
    );
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
