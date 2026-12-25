/**
 * Variantes « Gros chantier » du guide du Lead. Les gabarits de `governance.json` parlent de Lead sans
 * aucun sous-orchestrateur et de passation par un fichier dédié : les deux sont faux dès qu'il existe des
 * leads de chantier et que `docs/STATE.md` porte l'état. Les gabarits `simple` restent dans `governance.json`.
 */
import type { Orchestrator } from '../types/schema';

export const CHANTIER_PATH = 'docs/CHANTIER.md';
export const SPEC_PATH = 'docs/SPEC.md';
export const STATE_PATH = 'docs/STATE.md';

/** Emplacement réel du guide de sélection : `home/…` est un rangement du pack, hors du dépôt. */
export function leadGuideLocation(orchestrator: Orchestrator): string {
  const { bundlePath } = orchestrator.targetFile;
  return bundlePath.startsWith('home/') ? `~/${bundlePath.slice('home/'.length)}` : bundlePath;
}

/** En-tête du guide : la notice de l'orchestrateur, élargie aux leads de chantier. */
export function largeLeadNotice(orchestrator: Orchestrator): string {
  const notice =
    orchestrator.id === 'conductor'
      ? `Guide d'orchestration Conductor (état durable dans ${STATE_PATH} ; notes éphémères dans <workspace>/.context/).`
      : orchestrator.injectionRules.leadOnlyNotice;
  return `${notice} Les leads de chantier le lisent aussi.`;
}

/**
 * Textes d'orchestrateur repris dans le guide : Conductor y décrit `.context/` comme le lieu des passations,
 * rôle tenu ici par STATE.md. Les noms de commandes natives (`gt handoff`, `/paseo-handoff`) restent tels quels.
 */
export function largeOrchestratorText(orchestrator: Orchestrator, text: string): string {
  if (orchestrator.id !== 'conductor') return text;
  return text.replace(/handoffs? non commités?/g, 'notes non commitées').replace(/pour handoffs/g, 'pour notes éphémères');
}

/** Les limites par modèle parlent de « handoff » : en Gros chantier, c'est une passation via STATE.md. */
export function largeModelLimit(limit: string): string {
  return limit.replace(/\bhandoff\b/gi, 'passation');
}

export const LARGE_GUIDE_TEMPLATES = {
  upstreamFlow: {
    compact: `Flux amont : cadrage/brainstorming parallèle en lecture seule -> \`${SPEC_PATH}\` + Non-Goals validés par l'utilisateur -> découper en lots ou chantiers vérifiables avant d'écrire du code.`,
    documented: [
      '1. **Brainstorming parallèle (lecture seule) :** explorer les options sans modifier le dépôt.',
      `2. **Spec figée :** \`${SPEC_PATH}\` (objectifs, Non-Goals, critères d'acceptation, références, découpage), validé par l'utilisateur avant délégation.`,
      `3. **Découpage :** lots indépendants et vérifiables (1 lot = 1 worker = 1 reçu CI) ; une partie trop grosse devient un chantier (\`${CHANTIER_PATH}\`).`,
    ].join('\n'),
  },
  handoff: {
    compactSingleLead: `Passation (Lead unique — jamais délégué) : si bloqué (>seuil contexte, quota 80 %, cyber), figer l'état dans \`${STATE_PATH}\` (objectif, Non-Goals, branche + SHA, pistes invalidées, tests exécutés/manquants, prochaine action) et demander une bascule humaine.`,
    compactFallbackAllowed: `Passation (repli autorisé : {fallbacks}) : avant seuil contexte ou 80 % quota, figer l'état dans \`${STATE_PATH}\` (objectif, Non-Goals, branche + SHA, pistes invalidées, tests, prochaine action) puis basculer en session neuve, sans /compact sur session corrompue.`,
    documentedSingleLead: `**Passation (Lead unique, rôle jamais délégué) :** en cas de blocage (seuil contexte atteint, quota à 80 %, périmètre cyber restreint ou erreur de sérialisation), figer l'état dans \`${STATE_PATH}\` (objectif, Non-Goals, branche + SHA HEAD, pistes invalidées, commandes exécutées et non exécutées, prochaine action) et demander une bascule humaine.`,
    documentedFallbackAllowed: `**Passation & repli Lead autorisé ({fallbacks}) :** avant d'atteindre le seuil de contexte fiable ou 80 % de la fenêtre de quota, figer l'état vérifiable dans \`${STATE_PATH}\` (objectif, Non-Goals, branche + SHA HEAD, pistes invalidées, tests exécutés/manquants, prochaine action) puis basculer sur le Lead de repli dans une session neuve (ne jamais \`/compact\` une session contaminée).`,
  },
  retryLadder: {
    compact: `1->même worker (sortie brute) · 2->escalade Joker · 3 (ou 3 refus / dérive Non-Goals)->STOP + état dans ${STATE_PATH} (tenu par le Lead) + humain. Compteur distinct des 3 tours de finition.`,
    documented: [
      '- **Échec 1 :** même worker avec la sortie d’erreur brute (zéro résumé narratif).',
      '- **Échec 2 :** escalade vers une session neuve sur le modèle **Joker**.',
      `- **Échec 3 (ou 3 refus de permission consécutifs / dérive Non-Goals) :** arrêt immédiat, état consigné par le Lead dans \`${STATE_PATH}\` et arbitrage humain.`,
      `- Ce compteur de retry est distinct des 3 tours de finition de \`${CHANTIER_PATH}\`.`,
    ].join('\n'),
  },
  delegation: {
    compact: `**Délégation :** découper en lots ou chantiers (\`${CHANTIER_PATH}\`), vérifier diffs + sorties brutes, arbitrer ; respecter modèle/effort. Non classifié -> bloquer/signaler.`,
    documented: `**Périmètre & Délégation :** découper en lots indépendants ou en chantiers selon \`${CHANTIER_PATH}\`, appliquer strictement les *Non-Goals*, vérifier les diffs et sorties brutes, bloquer/signaler toute tâche non classifiée ou action destructive.`,
  },
} as const;
