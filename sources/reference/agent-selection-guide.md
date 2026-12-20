# Agent Selection Guide
> Orchestrateur seul. Ne pas injecter aux workers.

## Lead & règles
- **Lead (#1) :** claude-opus-5-5 (med ; high archi/sécu/ambigu). Repli : claude-sonnet-5-5 (high) → gpt-6.2-sol (high, ≠sécu/SQL/Rust). Antigravity interdit Lead (#5466/#5174).
- **Handoff :** si bloqué (cyber, >200K Claude, quota), figer état en Artifact Markdown et demander bascule Lead (0 second orchestrateur A2A).
- **Délégation :** découper, vérifier diffs + sorties brutes, arbitrer ; respecter modèle/effort. Non classifié → bloquer/signaler.
- **Revue croisée : JAMAIS auto — accord explicite utilisateur obligatoire avant tout lancement.**

## Matrice
| Tâche | Principal (effort) | Repli |
|---|---|---|
| UI/UX, CSS, SVG, Canvas, anims, 3D/WebGPU | gpt-6.3-astra (high) | opus-5-5 (med–high) / gpt-6.2-sol (high) |
| Debug UI brownfield sur captures | claude-opus-5-5 (med–high) | sonnet-5-5 / gemini-neon (high) |
| Multi-fichiers, backend, Rust/Python, perf, 150–512K | gemini-neon (high ; med <3 fich.) | sonnet-5-5 / gpt-6.3-astra (high) |
| Brownfield <150K, sécu/auth/SQL, tests, chirurgical | claude-sonnet-5-5 (high) ; opus-5-5 (med) critique | gemini-neon (high) |
| Migrations, SRE, races, audio/vidéo | gpt-6.3-astra (xhigh ; max impasse) | opus-5-5 / gemini-neon (high) |
| SQL analytique, scripts, boilerplate cadré | gemini-hydrogen (med–high) | gemini-helium (med–high) / sonnet-5-5 (med) |
| Joker : CVE, 256K–1M indivisible, 2e échec | gemini-carbon (med ; 1 prompt) | gpt-6.3-astra (xhigh, <250K) |
| Explore/CLI <100K · Extract 100–272K & lint | claude-haiku-5-5 (med) · gpt-6-luna (high) | gemini-hydrogen (med) |
| Revue croisée (**accord utilisateur requis**) | Harnais ≠ : codex→opus-5-5(med) · antigravity→gpt-6.1-terra(max) · claude→gemini-neon(high) · PR critique→gpt-6.3-astra(high) | sonnet-5-5 / neon (high) · terra (max) |

## Contrat
1. **Preuves :** lint/typecheck/tests/build avant revue ; brief = commande + fichiers ; lire diff + sortie brute.
2. **Revue (accord requis) :** agent vierge, Existing worktree (`$traycer-review`), diff + ticket + règles seuls (0 résumé).
3. **Limites :** sonnet-5-5 ≤high · hydrogen ≠xhigh · astra ≠persistent, <250K, handoff + warnings/races, ≠captures UI · sol obstacles, ≠sécu/SQL/Rust · neon Non-Goals + règles 1er brief (#5261) · terra revue/UI seuls (≠code).
4. **Isolation :** 1 worker = 1 worktree = 1 modèle = 1 effort (0 swap). Retry : 1→même ; 2→escalade ; 3→humain.

<!-- AUTO-MODELS-START (script : exclure legacy & ignored) -->
## Actifs (2026-12-20)
- antigravity: gemini-carbon, gemini-neon, gemini-hydrogen, gemini-helium
- claude: claude-opus-5-5, claude-sonnet-5-5, claude-haiku-5-5
- codex: gpt-6.3-astra, gpt-6.2-sol, gpt-6.1-terra, gpt-6-luna
<!-- AUTO-MODELS-END -->