/**
 * Textes servis au LLM d'un utilisateur (`/agent.md`, `/llms.txt`). Fonctions pures, sans E/S : le bouton
 * du site et le générateur du build doivent produire le même texte.
 *
 * Ébauche : seules les signatures sont figées, le contenu reste à écrire. `origin` est l'origine du site,
 * sans « / » final (ex. `https://exemple.test`).
 */

export function renderAgentMd(origin: string): string {
  return `# Takt\n\nMéthode en cours de rédaction. Packs : ${origin}/packs/<cible>/<abonnements>/<taille>.md\n`;
}

export function renderLlmsTxt(origin: string): string {
  return `# Takt\n\n- [Méthode](${origin}/agent.md)\n`;
}
