/**
 * Transforme le delta du radar en plan de travail pour les agents :
 *   research/delta.json + research/registry.json + fiches documentées
 *   -> research/runs/<date>/plan.md, un brief worker par modèle, un brief auditeur par lot (si --auditor)
 *
 * Aucun réseau, aucun agent lancé : le Lead copie les briefs lui-même.
 * Usage : npm run factory:plan -- [--worker gemini] [--auditor claude] [--date YYYY-MM-DD] [--dry-run] [--force]
 */
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { DeltaSchema, RegistrySchema, STALE_AFTER_DAYS } from '../research/registry.schema.ts';
import { IsoDateSchema, ModelCardSchema } from '../src/types/model-card.schema.ts';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
export const FAMILIES = ['claude', 'gemini', 'codex'];
const LOT_SIZE = 4;
/** Dépôts de harnais suivis par le radar -> identifiant de harnais des fiches. */
const REPO_HARNESS = {
  'anthropics/claude-code': 'claude',
  'openai/codex': 'codex',
  'google-antigravity/antigravity-cli': 'antigravity',
  'moonshotai/kimi-cli': 'kimi',
  'anomalyco/opencode': 'opencode',
  'mistralai/mistral-vibe': 'mistral-vibe',
};
const FIELD_LABELS = { contextLength: 'contexte (tokens)', inputPerM: 'prix d’entrée (USD/M)', outputPerM: 'prix de sortie (USD/M)' };
/** Seuls ces fichiers sont remplacés par `--force` : le reste du dossier n'est pas touché. */
const GENERATED_FILE = /^(plan\.md|worker-.+\.md|auditor-lot-\d+\.md)$/;

class PlanError extends Error {}

/** Les valeurs du delta viennent de l'extérieur : une seule ligne dans les briefs. */
const oneLine = (value) => String(value).replace(/\s+/g, ' ').trim();
const bullets = (items) => items.map((item) => `- ${item}`).join('\n');

function readText(root, file, hint = '') {
  try {
    return readFileSync(join(root, file), 'utf8').replace(/\r\n/g, '\n');
  } catch (error) {
    if (error.code === 'ENOENT') throw new PlanError(`${file} introuvable.${hint}`);
    throw new PlanError(`${file} illisible (${error.message})`);
  }
}

function readJson(root, file, schema, hint) {
  let raw;
  try {
    raw = JSON.parse(readText(root, file, hint));
  } catch (error) {
    if (error instanceof PlanError) throw error;
    throw new PlanError(`${file} : JSON illisible (${error.message})`);
  }
  const result = schema.safeParse(raw);
  if (!result.success) {
    const details = result.error.issues.map((i) => `  ✗ ${i.path.join('.') || '(racine)'} — ${i.message}`);
    throw new PlanError(`${file} invalide :\n${details.join('\n')}`);
  }
  return result.data;
}

/** Substitue les emplacements `{{NOM}}` en une passe ; tout emplacement sans valeur est une erreur. */
export function render(template, values, where) {
  return template.replace(/\{\{([^{}]*)\}\}/g, (match, name) => {
    if (!Object.hasOwn(values, name)) throw new PlanError(`${where} : emplacement non substitué ${match}`);
    return values[name];
  });
}

function collectTriggers(delta) {
  const triggers = new Map();
  const add = (modelId, reason) => {
    if (!triggers.has(modelId)) triggers.set(modelId, new Set());
    triggers.get(modelId).add(oneLine(reason));
  };
  for (const review of delta.reviews_due) {
    if (review.reason === 'scheduled') continue; // backlog : décision humaine, pas de fiche à relancer
    add(
      review.modelId,
      review.reason === 'missing_release_date'
        ? 'Revue J+7 (`watch_j7`) : `releaseDate` manquante. Vérifier la date de sortie et la fiche, puis proposer dans ta réponse un statut (`active`, prolonger `watch_j7`, ou corriger) — la décision reste humaine, ne change pas `status`.'
        : `Revue J+7 due (\`watch_j7\`, sortie le ${review.releaseDate}, échéance ${review.dueAt}) : revérifier la fiche et proposer dans ta réponse le statut (\`active\`, prolonger \`watch_j7\`, ou corriger) — la décision reste humaine, ne change pas \`status\`.`,
    );
  }
  for (const card of delta.stale_cards) {
    add(
      card.modelId,
      card.reason === 'never_verified'
        ? 'Fiche jamais vérifiée.'
        : `Fiche vérifiée le ${card.lastVerifiedAt ?? '(date inconnue)'}, il y a ${card.ageDays ?? '?'} jours (seuil : ${STALE_AFTER_DAYS}).`,
    );
  }
  for (const change of delta.model_changes) {
    add(
      change.modelId,
      `OpenRouter (${change.openrouterId}) : ${FIELD_LABELS[change.field]} passe de ${change.before ?? 'inconnu'} à ` +
        `${change.after ?? 'inconnu'}. Signal à vérifier à la source officielle, pas une preuve.`,
    );
  }
  for (const issue of delta.closed_issues) {
    for (const modelId of issue.modelIds) {
      add(
        modelId,
        `Issue fermée : ${issue.key} (${issue.stateReason ?? 'raison inconnue'}, ${issue.closedAt ?? 'date inconnue'}) ` +
          `${issue.url} — relire avec gh api et mettre à jour harnessBugs.`,
      );
    }
  }
  return triggers;
}

function releaseLine(release, registry, cards) {
  const head = `${oneLine(release.repo)} ${oneLine(release.previousTag ?? '?')} → ${oneLine(release.tag)} (${release.publishedAt}) ${release.url}`;
  if (registry.repos.find((r) => r.repo === release.repo)?.kind === 'orchestrator') {
    return `${head}\n  - Orchestrateur : aucune fiche modèle liée.`;
  }
  const harness = REPO_HARNESS[release.repo.toLowerCase()];
  if (!harness) return `${head}\n  - Harnais inconnu du script : vérifier à la main les modèles concernés.`;
  const users = cards.filter((c) => c.card.harnesses.includes(harness)).map((c) => `\`${c.card.id}\``);
  return `${head}\n  - Harnais \`${harness}\` : ${users.join(', ') || 'aucun modèle documenté'}.`;
}

function planMarkdown({ delta, date, worker, auditor, lots, registry, cards, ignored }) {
  const out = [
    `# Plan d’enrichissement du ${date}`,
    `Delta généré le ${delta.generatedAt}${delta.offline ? ' (**radar hors ligne**)' : ''}. ` +
      `Worker : **${worker}**. ${auditor ? `Audit : **${auditor}**.` : 'Audit : aucun (optionnel, avec `--auditor <famille>`).'}`,
  ];
  if (delta.errors.length > 0) {
    out.push(
      `## ⚠ Vérifications en échec (${delta.errors.length}) : delta incomplet`,
      bullets(delta.errors.map((e) => `\`${oneLine(e.target)}\` : ${oneLine(e.message)}`)),
    );
  }

  const count = lots.reduce((sum, lot) => sum + lot.length, 0);
  out.push(`## Modèles à relancer (${count})`);
  if (count === 0) out.push('Aucun.');
  else {
    const steps = [
      `Pour chaque brief du lot : créer un agent **${worker}** vierge dans son propre worktree git et coller tout le contenu du fichier en premier message (les workers d’un lot tournent en parallèle).`,
      'Récupérer chaque SHA, l’intégrer à la branche, puis `npm run build:catalog` et committer les fichiers générés.',
      ...(auditor
        ? [
            `Une fois le lot intégré : créer un agent **${auditor}** vierge, en lecture seule, et coller \`auditor-lot-<n>.md\`. Faire corriger les constats avant le lot suivant.`,
          ]
        : []),
    ];
    out.push('### Marche à suivre', steps.map((step, i) => `${i + 1}. ${step}`).join('\n'));
  }
  lots.forEach((lot, i) => {
    out.push(`### Lot ${i + 1}${auditor ? ` — audit : \`auditor-lot-${i + 1}.md\`` : ''}`);
    for (const model of lot) {
      out.push(`**\`${model.id}\`** — brief : \`worker-${model.id}.md\``, bullets([...model.reasons]));
    }
  });

  if (delta.new_models.length > 0) {
    out.push(
      '## Nouveaux modèles : décision humaine',
      'Aucun brief : un modèle entre dans la liste principale quand il a une fiche documentée. Décider s’il faut en étudier un.',
      bullets(
        delta.new_models.map(
          (m) =>
            `\`${oneLine(m.id)}\` — contexte ${m.contextLength ?? '?'} tokens, ${m.inputPerM ?? '?'} $ / ${m.outputPerM ?? '?'} $ par M`,
        ),
      ),
    );
  }
  const scheduled = delta.reviews_due.filter((review) => review.reason === 'scheduled');
  if (scheduled.length > 0) {
    out.push(
      '## Revues programmées du backlog : décision humaine',
      'Aucun brief : documenter le modèle (dossier de fond et fiche), le garder en attente ou le retirer, puis enlever ou repousser `reviewAt` dans `research/registry.json`.',
      bullets(scheduled.map((review) => `\`${oneLine(review.modelId)}\` : prévue le ${review.dueAt}.`)),
    );
  }
  const closedRuleIssues = delta.closed_issues.filter((issue) => issue.ruleRefs.length > 0);
  if (delta.stale_rules.length > 0 || closedRuleIssues.length > 0) {
    out.push(
      '## Règles et outils suivis : décision humaine',
      'Aucun brief de fiche modèle n’est généré : décider s’il faut mettre à jour `governance.json` ou `orchestrators.json`.',
      bullets([
        ...delta.stale_rules.map(
          (r) => `\`${oneLine(r.file)}\` : mis à jour le ${r.updatedAt} (${r.ageDays} jours, seuil : ${STALE_AFTER_DAYS}).`,
        ),
        ...closedRuleIssues.map(
          (i) =>
            `Issue fermée (${oneLine(i.stateReason ?? 'raison inconnue')}, ${i.closedAt ?? 'date inconnue'}) : ` +
            `${oneLine(i.key)} ${i.url} — citée par ${i.ruleRefs.map((ref) => `\`${oneLine(ref)}\``).join(', ')} ` +
            '(vérifier si la règle associée est devenue inutile).',
        ),
      ]),
    );
  }
  if (delta.harness_releases.length > 0) {
    out.push(
      '## Nouvelles versions de harnais : pas de relance automatique',
      bullets(delta.harness_releases.map((r) => releaseLine(r, registry, cards))),
    );
  }
  const orphans = delta.closed_issues.filter((issue) => issue.modelIds.length === 0 && issue.ruleRefs.length === 0);
  if (ignored.length > 0 || orphans.length > 0) {
    out.push(
      '## Signalé sans brief',
      bullets([
        ...ignored.map((id) => `\`${oneLine(id)}\` : cité par le delta, sans fiche documentée.`),
        ...orphans.map((i) => `Issue fermée sans fiche liée : ${oneLine(i.key)} ${i.url}`),
      ]),
    );
  }
  return `${out.join('\n\n')}\n`;
}

/**
 * Construit les fichiers du run sans rien écrire.
 * Renvoie `{ empty: true }` si le delta ne contient rien ; lève `PlanError` sur toute entrée invalide.
 */
export function buildPlan({ root = ROOT, worker = 'gemini', auditor = null, date } = {}) {
  for (const [option, family] of [['--worker', worker], ['--auditor', auditor]]) {
    if (family !== null && !FAMILIES.includes(family)) {
      throw new PlanError(`${option} : famille inconnue « ${family} » (${FAMILIES.join(', ')}).`);
    }
  }
  if (auditor === worker) {
    throw new PlanError(`L’auditeur doit être d’une autre famille que le worker (« ${worker} » deux fois).`);
  }
  if (date !== undefined && !IsoDateSchema.safeParse(date).success) {
    throw new PlanError(`--date : attendu YYYY-MM-DD, reçu « ${date} ».`);
  }

  const delta = readJson(root, 'research/delta.json', DeltaSchema, ' Lancer d’abord le radar (npm run radar).');
  const registry = readJson(root, 'research/registry.json', RegistrySchema);
  const day = date ?? delta.generatedAt.slice(0, 10);
  const sections = [
    'new_models',
    'model_changes',
    'closed_issues',
    'stale_cards',
    'reviews_due',
    'stale_rules',
    'harness_releases',
    'errors',
  ];
  if (sections.every((key) => delta[key].length === 0)) return { empty: true, date: day, delta };

  const cards = registry.models
    .filter((m) => m.tier === 'documented')
    .map((entry) => ({ entry, card: readJson(root, entry.path, ModelCardSchema) }));
  const triggers = collectTriggers(delta);
  const documented = new Set(cards.map((c) => c.entry.id));
  const ignored = [...triggers.keys()].filter((id) => !documented.has(id));
  const models = cards
    .filter((c) => triggers.has(c.entry.id))
    // Tri stable : vague, puis ordre du registre.
    .sort((a, b) => (a.entry.wave ?? Infinity) - (b.entry.wave ?? Infinity))
    .map(({ entry, card }) => ({ id: entry.id, path: entry.path, card, reasons: triggers.get(entry.id) }));
  const lots = [];
  for (let i = 0; i < models.length; i += LOT_SIZE) lots.push(models.slice(i, i + LOT_SIZE));

  const files = { 'plan.md': planMarkdown({ delta, date: day, worker, auditor, lots, registry, cards, ignored }) };
  if (models.length > 0) {
    const workerFile = 'research/prompts/worker-model-card.md';
    const workerTemplate = readText(root, workerFile);
    for (const { id, path, card, reasons } of models) {
      files[`worker-${id}.md`] = render(
        workerTemplate,
        {
          MODEL_ID: id,
          MODEL_NAME: card.name,
          CARD_PATH: path,
          HARNESSES: card.harnesses.join(', '),
          STATUS: card.status,
          DATE: day,
          TRIGGERS: bullets([...reasons]),
        },
        workerFile,
      );
    }
    if (auditor) {
      const auditorFile = 'research/prompts/auditor-fact-check.md';
      const auditorTemplate = readText(root, auditorFile);
      lots.forEach((lot, i) => {
        files[`auditor-lot-${i + 1}.md`] = render(
          auditorTemplate,
          { CARD_PATHS: bullets(lot.map((m) => `\`${m.path}\``)), WORKER_FAMILY: worker, DATE: day },
          auditorFile,
        );
      });
    }
  }
  return { empty: false, date: day, delta, files, modelCount: models.length, lotCount: lots.length };
}

/** Point d'entrée testable : renvoie le code de sortie. */
export function runFactoryPlan(argv, { root = ROOT, log = console.log, error = console.error } = {}) {
  try {
    const { values } = parseArgs({
      args: argv,
      options: {
        worker: { type: 'string' },
        auditor: { type: 'string' },
        date: { type: 'string' },
        'dry-run': { type: 'boolean', default: false },
        force: { type: 'boolean', default: false },
      },
    });
    const plan = buildPlan({ root, worker: values.worker, auditor: values.auditor ?? null, date: values.date });
    if (plan.empty) {
      log(`Delta vide : rien à relancer, aucun fichier écrit.${plan.delta.offline ? ' (radar hors ligne)' : ''}`);
      return 0;
    }

    const runDir = `research/runs/${plan.date}`;
    const target = join(root, runDir);
    const exists = existsSync(target);
    if (plan.delta.errors.length > 0) {
      error(`Attention : ${plan.delta.errors.length} vérification(s) du radar en échec, voir l’en-tête de plan.md.`);
    }
    if (values['dry-run']) {
      log(plan.files['plan.md']);
      log(`Simulation, rien n’est écrit. Fichiers prévus dans ${runDir}/ : ${Object.keys(plan.files).join(', ')}`);
      if (exists) log(`${runDir}/ existe déjà : --force sera nécessaire.`);
      return 0;
    }
    if (exists && !values.force) {
      throw new PlanError(`${runDir}/ existe déjà. Relancer avec --force pour remplacer le plan et les briefs.`);
    }
    if (exists) {
      for (const file of readdirSync(target)) if (GENERATED_FILE.test(file)) rmSync(join(target, file));
    }
    mkdirSync(target, { recursive: true });
    for (const [file, content] of Object.entries(plan.files)) writeFileSync(join(target, file), content);
    log(
      `${runDir}/plan.md écrit : ${plan.modelCount} modèle(s) à relancer en ${plan.lotCount} lot(s), ` +
        `${Object.keys(plan.files).length - 1} brief(s).`,
    );
    return 0;
  } catch (failure) {
    if (!(failure instanceof PlanError) && !failure.code?.startsWith('ERR_PARSE_ARGS')) throw failure;
    error(`✗ ${failure.message}`);
    return 1;
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = runFactoryPlan(process.argv.slice(2));
}
