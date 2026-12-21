import { governanceData } from '../data/ssot';
import type { GeneratorConfig, HarnessId } from '../types/schema';
import { computeDocumentMetrics, type DocumentMetrics } from './analyzer';
import type { CompiledGuideResult } from './compiler';

export type SopTargetFile = 'AGENTS.md' | 'CLAUDE.md';

export interface ProjectContextInput {
  projectName: string;
  stackSummary: string;
  keyPaths: string;
  nonGoals: string;
  sopTarget: SopTargetFile;
}

export const DEFAULT_PROJECT_CONTEXT: ProjectContextInput = {
  projectName: 'Mon Projet',
  stackSummary: 'TypeScript strict, Vite / React, Tailwind CSS, Vitest',
  keyPaths: 'src/ (code applicatif), tests/ (tests unitaires), scripts/ (outillage)',
  nonGoals: 'Ne pas modifier les tests existants pour verdir CI ; ne jamais éditer .env ou secrets.',
  sopTarget: 'AGENTS.md',
};

export interface CompanionDocumentResult {
  fileName: string;
  pathHint: string;
  markdown: string;
  metrics: DocumentMetrics;
}

export interface HarnessSnippet {
  id: string;
  title: string;
  fileName: string;
  pathHint: string;
  language: 'json' | 'toml' | 'markdown' | 'bash' | 'text';
  harness: HarnessId | 'orchestrator';
  badge: string;
  reason: string;
  issueRefs: string[];
  content: string;
}

/**
 * Generates the companion Worker SOP file (`AGENTS.md` or `CLAUDE.md`),
 * strictly separated from Lead routing per Report 04 (target <= 60 lines).
 */
export function compileProjectSop(
  config: GeneratorConfig,
  compiled: CompiledGuideResult,
  project: ProjectContextInput,
): CompanionDocumentResult {
  const name = project.projectName.trim() || DEFAULT_PROJECT_CONTEXT.projectName;
  const stack = project.stackSummary.trim() || DEFAULT_PROJECT_CONTEXT.stackSummary;
  const paths = project.keyPaths.trim() || DEFAULT_PROJECT_CONTEXT.keyPaths;
  const nonGoals = project.nonGoals.trim() || DEFAULT_PROJECT_CONTEXT.nonGoals;
  const doneCmd =
    config.customDoneChecksCmd.trim() ||
    'npm run lint && npm run typecheck && npm run test && npm run build';

  const isClaudeMd = project.sopTarget === 'CLAUDE.md';
  const fileName = project.sopTarget;
  const pathHint = isClaudeMd ? '<repo>/CLAUDE.md' : '<repo>/AGENTS.md';

  const lines: string[] = [
    `# ${name} — SOP Projet (${fileName})`,
    `> **Portée :** Workers & agents de code. Ne pas dupliquer ici la matrice de sélection du Lead (\`${compiled.fileName}\`).`,
    '',
    '## 1. Stack & Cartographie',
    `- **Stack :** ${stack}`,
    `- **Répertoires clés :** ${paths}`,
    `- **Orchestrateur :** ${compiled.orchestrator.name} (\`${compiled.orchestrator.worktreeSupport.pathPattern}\`)`,
    '',
    '## 2. Commandes & Preuves obligatoires (Done Checks)',
    '```bash',
    doneCmd,
    '```',
    '- Exécuter la commande ci-dessus avant de rendre la main et joindre la sortie brute (`exit 0`) + SHA `HEAD`.',
    '- Zéro auto-certification verbale : en cas d’échec outil, retourner `[TOOL_FAILED: <cmd> | exit=<code>]` et stopper.',
    '',
    '## 3. Invariants & Non-Goals',
    `- **Interdits stricts :** ${nonGoals}`,
    '- Limiter les éditions aux fichiers explicitement nommés dans le brief (zéro refactoring opportuniste hors périmètre).',
  ];

  if (config.includeWorktreeIsolation) {
    lines.push(
      `- **Isolation :** 1 worker = 1 worktree dédié (${compiled.orchestrator.worktreeSupport.worktreeInclude === 'native' ? '`.worktreeinclude` natif' : 'script d’initialisation requis'}). Ne jamais écrire sur la branche principale.`,
    );
  }

  if (isClaudeMd) {
    lines.push(
      '- **Note Claude Code (`#59309`) :** les sous-agents n’héritent pas toujours de `CLAUDE.md` après `/compact` ; placer les interdits de sécurité dans `.claude/settings.json` (`permissions.deny` + hooks `PreToolUse`).',
    );
  } else if (config.enabledHarnesses.includes('codex')) {
    lines.push(
      '- **Budget Codex CLI :** maintenir ce fichier sous 60 lignes et bien en dessous du plafond dur de 32 KiB (`AGENTS.md`).',
    );
  }

  lines.push(
    '',
    '## 4. Escalade & Blocage',
    '- Signaler immédiatement tout prérequis manquant, ambiguïté de spec ou échec bloquant au lieu de contourner un test.',
    '- Au bout de 2 échecs sur la même erreur ou si le contexte approche la zone critique, figer l’état dans `HANDOFF.md` et rendre la main.',
  );

  const markdown = `${lines.join('\n')}\n`;
  const metrics = computeDocumentMetrics(markdown, 'token-golf', compiled.orchestrator);

  return {
    fileName,
    pathHint,
    markdown,
    metrics,
  };
}

/**
 * Generates a structured `HANDOFF.md` template tailored to the active Lead,
 * fallbacks, context limits, and orchestrator rules (Reports 03 & 04).
 */
export function compileHandoffTemplate(
  config: GeneratorConfig,
  compiled: CompiledGuideResult,
  project: ProjectContextInput,
): CompanionDocumentResult {
  const name = project.projectName.trim() || DEFAULT_PROJECT_CONTEXT.projectName;
  const doneCmd =
    config.customDoneChecksCmd.trim() ||
    'npm run lint && npm run typecheck && npm run test && npm run build';
  const leadId = compiled.leadModel?.id ?? config.leadModelId;
  const leadCtx = compiled.leadModel?.reliableContextK
    ? `${compiled.leadModel.reliableContextK}K`
    : '200K';
  const fallbackNames =
    compiled.leadFallbacks.length > 0
      ? compiled.leadFallbacks.map((m) => `\`${m.id}\``).join(' → ')
      : 'bascule humaine requise';

  const relayLine = config.singleLeadStrict
    ? `**Mode Lead unique strict :** aucun sous-orchestrateur A2A. Attendre validation humaine avant d’ouvrir une nouvelle session \`${leadId}\`.`
    : `**Repli Lead autorisé :** ouvrir une **session neuve** (ne jamais \`/compact\` une session contaminée) sur ${fallbackNames}.`;

  const lines: string[] = [
    `# HANDOFF — ${name}`,
    `> **Déclencheur :** seuil contexte fiable Lead (${leadCtx}), quota ≥ 80 %, 3e échec de retry, ou dérive *Non-Goals*.`,
    `> **Orchestrateur :** ${compiled.orchestrator.name} · **Lead sortant :** \`${leadId}\` (${config.leadEffort})`,
    `> ${relayLine}`,
    '',
    '## 1. Objectif immuable (ne pas reformuler)',
    '- [Décrire en 1–2 phrases le livrable final attendu]',
    '',
    '## 2. Non-Goals & Contraintes figées',
    `- ${project.nonGoals.trim() || DEFAULT_PROJECT_CONTEXT.nonGoals}`,
    '- [Ajouter toute règle métier ou périmètre interdit découvert en session]',
    '',
    '## 3. État Git vérifié (preuves brutes)',
    '- **Branche / Worktree :** `<branch-name>` (`<worktree-path>`)',
    '- **Dernier commit (`git rev-parse --short HEAD`) :** `<SHA>`',
    '- **Fichiers modifiés (liste exacte) :**',
    '  - `path/to/file.ts` — [rôle de la modification]',
    '',
    '## 4. Pistes déjà testées et invalidées (éviter les boucles)',
    '- ❌ [Approche écartée + raison factuelle / message d’erreur exact]',
    '',
    '## 5. Done Checks (exécutés vs manquants)',
    `- **Commande de référence :** \`${doneCmd}\``,
    '- [ ] Lint / Typecheck (`exit ?`)',
    '- [ ] Tests unitaires (`exit ?`)',
    '- [ ] Build production (`exit ?`)',
    '',
    '## 6. Prochaine tâche atomique (1 seul lot)',
    '- **Action exacte :** [1 tâche précise, fichiers ciblés, critère de sortie mesurable]',
    `- **Revue croisée prévue :** ${
      config.includeCrossReview
        ? `\`${compiled.orchestrator.nativeReview.command}\` sur harnais distinct${config.requireExplicitReviewApproval ? ' (**accord utilisateur requis**)' : ''}`
        : 'désactivée'
    }`,
  ];

  const markdown = `${lines.join('\n')}\n`;
  const metrics = computeDocumentMetrics(markdown, 'token-golf', compiled.orchestrator);

  return {
    fileName: 'HANDOFF.md',
    pathHint: '<repo>/HANDOFF.md (ou Artifact Markdown)',
    markdown,
    metrics,
  };
}

/**
 * Generates ready-to-paste native harness & orchestrator configuration snippets
 * strictly scoped to the user's active harnesses and target orchestrator.
 */
export function generateHarnessSnippets(
  config: GeneratorConfig,
  compiled: CompiledGuideResult,
): HarnessSnippet[] {
  const snippets: HarnessSnippet[] = [];
  const activeHarnesses = new Set<HarnessId>([
    ...config.enabledHarnesses,
    ...compiled.activeModels.map((m) => m.harness),
  ]);
  const orch = compiled.orchestrator;

  // 1. Claude Code (.claude/settings.json)
  if (activeHarnesses.has('claude')) {
    const hasFable = compiled.activeModels.some((m) => m.id === 'claude-fable-5-2');
    const claudeSettings = {
      permissions: {
        deny: [
          'Read(.env)',
          'Read(.env.*)',
          'Read(/proc/self/environ)',
          'Edit(.claude/settings.json)',
          'Bash(rm -rf *)',
          'Bash(git push --force*)',
        ],
      },
      hooks: {
        PreToolUse: [
          {
            matcher: 'Edit|Write',
            hooks: [
              {
                type: 'command',
                command:
                  'node -e "const p=process.env.CLAUDE_FILE_PATH||\'\'; if(/(\\.env|settings\\.json$)/.test(p)){console.error(\'Blocked sensitive path:\'+p); process.exit(2);}"',
              },
            ],
          },
        ],
      },
      ...(hasFable ? { maxSubagents: 3 } : {}),
    };

    snippets.push({
      id: 'claude-settings',
      title: 'Claude Code — Verrous permissions & hooks',
      fileName: 'settings.json',
      pathHint: '<repo>/.claude/settings.json',
      language: 'json',
      harness: 'claude',
      badge: 'Sécurité & Sous-agents',
      reason:
        'Les sous-agents Claude Code peuvent ignorer CLAUDE.md après /compact (#59309). Placer les interdits dans permissions.deny et un hook PreToolUse (exit 2) verrouille les fichiers sensibles hors-prompt (exiger Claude Code ≥ 2.1.179).',
      issueRefs: ['claude-code#59309', 'CVE-2026-45786', ...(hasFable ? ['claude-code#117597'] : [])],
      content: `${JSON.stringify(claudeSettings, null, 2)}\n`,
    });
  }

  // 2. Codex CLI (.codex/config.toml)
  if (activeHarnesses.has('codex')) {
    const codexLead =
      compiled.activeModels.find((m) => m.id === 'gpt-6.3-astra')?.id ??
      compiled.activeModels.find((m) => m.harness === 'codex')?.id ??
      'gpt-6.3-astra';

    const tomlLines = [
      '# Généré par Takt — Garde-fous Codex CLI (Rapport 03)',
      `model = "${codexLead}"`,
      'model_reasoning_effort = "high"',
      '',
      '# Évite la falaise tarifaire rétroactive ×2 entrée / ×1,5 sortie dès 272K tokens (codex#32486)',
      'model_auto_compact_token_limit = 270000',
      '',
      '# Empêche la récursion infinie de sous-agents et l’obésité des transcripts JSONL (codex#13491)',
      'fork_context = false',
      '',
      '# Maintenir AGENTS.md < 32 KiB (plafond dur Codex) et isoler les captures UI (max 5)',
      'approval_policy = "on-request"',
    ];

    snippets.push({
      id: 'codex-config',
      title: 'Codex CLI — Anti-falaise 272K & anti-récursion',
      fileName: 'config.toml',
      pathHint: '~/.codex/config.toml ou <repo>/.codex/config.toml',
      language: 'toml',
      harness: 'codex',
      badge: 'Quotas & Stabilité',
      reason:
        'La gamme GPT-6 double son coût rétroactivement au-delà de 272K tokens (#32486) et fork_context=true déclenche des boucles de sous-agents (#13491). Ce bloc plafonne la compaction à 270K et sécurise le mode par défaut.',
      issueRefs: ['codex#32486', 'codex#13491', 'codex#28316'],
      content: `${tomlLines.join('\n')}\n`,
    });
  }

  // 3. Antigravity (agy CLI rules)
  if (activeHarnesses.has('antigravity')) {
    const hasHydrogen = compiled.activeModels.some((m) => m.id === 'gemini-4-hydrogen');
    const hasHelium = compiled.activeModels.some((m) => m.id === 'gemini-helium');
    const hasCarbon = compiled.activeModels.some((m) => m.id === 'gemini-4-carbon');

    const agyLines = [
      '# Règles Antigravity (agy ≥ 1.5.31) — Garde-fous Cache & Disque',
      '> Maintenir ce fichier strictement < 12 Ko (plafond règle Antigravity ; 24 Ko cumulé).',
      '',
      '1. **Cache Neon/Carbon (#1665 / #2713) :** ne jamais lancer de commande bloquante > 25 s dans la boucle agent (serveurs dev, watchers, builds lents) et ne jamais modifier `thought_level` en cours de session.',
      '2. **Anti-saturation disque (#1641) :** exécuter Vite/Jest/tests avec `--quiet` ou hors agent sur `agy ≥ 1.5.31`.',
      '3. **Validation explicite ACP (#2709) :** attendre un marqueur d’approbation humain avant toute édition après un plan.',
      ...(hasCarbon
        ? ['4. **Gemini Carbon :** effort `medium` (ou `high` en impasse) uniquement — `xhigh`/`max` provoquent HTTP 400.']
        : []),
      ...(hasHydrogen
        ? ['5. **Gemini Hydrogen :** interdire `xhigh` (sur-consommation 3–5×), plafonner < 250K et couper au 1er jeton `\\x0c`.']
        : []),
      ...(hasHelium
        ? ['6. **Gemini Helium :** exiger `high`/`xhigh` en code (chute et hallucinations en `low`/`minimal`), lots courts < 5 min (#2712).']
        : []),
    ];

    snippets.push({
      id: 'antigravity-rules',
      title: 'Antigravity (agy) — Règles cache, disque & ACP',
      fileName: 'antigravity-rules.md',
      pathHint: '<repo>/.antigravity/rules.md (ou ~/.antigravity/)',
      language: 'markdown',
      harness: 'antigravity',
      badge: 'Cache & Quota',
      reason:
        'Protège contre l’éviction du prompt cache Neon dès 25–30 s (#1665), les logs quadratiques disque (#1641) et la traversée silencieuse de exit_plan_mode sur ACP (#2709).',
      issueRefs: ['antigravity-cli#1665', 'antigravity-cli#1641', 'antigravity-cli#2709'],
      content: `${agyLines.join('\n')}\n`,
    });
  }

  // 4. Orchestrator Worktree Setup Snippet (always tailored to target orchestrator!)
  if (config.includeWorktreeIsolation) {
    if (orch.worktreeSupport.worktreeInclude === 'native') {
      snippets.push({
        id: 'worktree-include-native',
        title: `${orch.shortName} — Fichier .worktreeinclude (globs natifs)`,
        fileName: '.worktreeinclude',
        pathHint: '<repo>/.worktreeinclude',
        language: 'text',
        harness: 'orchestrator',
        badge: 'Isolation Worktree',
        reason: `${orch.name} copie automatiquement les fichiers gitignorés listés dans .worktreeinclude lors de la création d’un worktree worker (globs supportés).`,
        issueRefs: [],
        content: [
          `# Fichiers gitignorés à copier dans chaque worktree ${orch.shortName}`,
          '.env.local',
          '.env.test',
          '.npmrc',
          'config/*.local.json',
          '',
        ].join('\n'),
      });
    } else if (orch.worktreeSupport.worktreeInclude === 'literal-only') {
      snippets.push({
        id: 'worktree-include-literal',
        title: `${orch.shortName} — .worktreeinclude (chemins littéraux uniquement)`,
        fileName: '.worktreeinclude',
        pathHint: '<repo>/.worktreeinclude',
        language: 'text',
        harness: 'orchestrator',
        badge: 'Isolation Worktree',
        reason: `${orch.name} supporte .worktreeinclude uniquement avec des chemins littéraux (pas de wildcards *). Déclarer chaque fichier explicitement.`,
        issueRefs: [],
        content: [
          `# Chemins LITTÉRAUX uniquement (zéro glob * sur ${orch.shortName})`,
          '.env.local',
          '.env.test',
          '.npmrc',
          '',
        ].join('\n'),
      });
    } else if (orch.id === 't3code') {
      const t3Json = {
        runOnWorktreeCreate:
          'node -e "const fs=require(\'fs\'); for(const f of [\'.env.local\',\'.env.test\']){if(fs.existsSync(\'../\'+f)) fs.copyFileSync(\'../\'+f, f);}"',
      };
      snippets.push({
        id: 't3code-worktree-json',
        title: 'T3 Code — Hook runOnWorktreeCreate (t3.json)',
        fileName: 't3.json',
        pathHint: '<repo>/t3.json',
        language: 'json',
        harness: 'orchestrator',
        badge: 'Contournement #6905',
        reason:
          'T3 Code ne supporte pas .worktreeinclude nativement (#6905). Ce hook copie vos fichiers locaux ignorés à la création de chaque worktree.',
        issueRefs: ['t3code#6905'],
        content: `${JSON.stringify(t3Json, null, 2)}\n`,
      });
    } else {
      snippets.push({
        id: 'worktree-setup-script',
        title: `${orch.shortName} — Script d’initialisation Worktree (isolation 3 couches)`,
        fileName: 'setup-worktree.sh',
        pathHint: '<repo>/scripts/setup-worktree.sh',
        language: 'bash',
        harness: 'orchestrator',
        badge: 'Isolation Worktree',
        reason: `${orch.name} nécessite un script dédié pour copier les fichiers locaux et attribuer un port/DB isolé à chaque worker parallèle.`,
        issueRefs: [],
        content: [
          '#!/usr/bin/env bash',
          'set -euo pipefail',
          `# Isolation 3 couches pour ${orch.name} (${orch.worktreeSupport.pathPattern})`,
          'ROOT_REPO="${1:-..}"',
          'WORKER_SLOT="${2:-1}"',
          'export APP_PORT=$((4100 + WORKER_SLOT))',
          'export TEST_DB_NAME="app_worker_${WORKER_SLOT}"',
          '',
          'for f in .env.local .env.test; do',
          '  [ -f "$ROOT_REPO/$f" ] && cp "$ROOT_REPO/$f" "./$f"',
          'done',
          'echo "Worktree prêt sur port $APP_PORT (DB=$TEST_DB_NAME)"',
          '',
        ].join('\n'),
      });
    }
  }

  // 5. Paseo-specific safety snippet when Paseo + Codex
  if (orch.id === 'paseo' && activeHarnesses.has('codex')) {
    const paseoProfile = {
      daemon: {
        appendSystemPrompt: '',
        agentProfiles: [
          {
            id: 'lead-planner',
            harness: compiled.leadModel?.harness === 'codex' ? 'claude' : (compiled.leadModel?.harness ?? 'claude'),
            role: 'planner',
            notes: 'Coller ici le contenu de paseo-orchestration-guide.md (ne jamais mettre en global).',
          },
        ],
      },
    };
    snippets.push({
      id: 'paseo-profiles-guard',
      title: 'Paseo — Profil isolé anti-édition en Plan mode',
      fileName: 'paseo-profiles.json',
      pathHint: 'Paseo Settings → daemon.agentProfiles',
      language: 'json',
      harness: 'orchestrator',
      badge: 'Contournement #2231',
      reason:
        'Un appendSystemPrompt global sur Paseo fait perdre son confinement lecture seule à Codex Plan mode (#2231 / #9604). Laisser global vide et porter le guide dans agentProfiles.',
      issueRefs: ['paseo#2231', 'paseo#9604'],
      content: `${JSON.stringify(paseoProfile, null, 2)}\n`,
    });
  }

  // 6. OpenCode snippet if OpenCode is active
  if (activeHarnesses.has('opencode')) {
    const opencodeMeta = governanceData.harnesses.find((h) => h.id === 'opencode');
    const openCodeJson = {
      $schema: 'https://opencode.ai/config.json',
      instructions: ['AGENTS.md'],
      compaction: {
        auto: true,
        prune: true,
      },
      _taktNote:
        opencodeMeta?.notes ??
        'Exiger OpenCode ≥ v2.3.2 pour le cache GPT-6.2 et compacter manuellement à 30–40 % sur Gemini.',
    };
    snippets.push({
      id: 'opencode-config',
      title: 'OpenCode — Configuration minimale & compaction',
      fileName: 'opencode.json',
      pathHint: '<repo>/opencode.json',
      language: 'json',
      harness: 'opencode',
      badge: 'Cache & Compaction',
      reason:
        'Rappelle le prérequis OpenCode ≥ v2.3.2 (cache GPT-6.2) et active la compaction propre sur sessions longues.',
      issueRefs: [],
      content: `${JSON.stringify(openCodeJson, null, 2)}\n`,
    });
  }

  return snippets;
}
