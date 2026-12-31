import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const EFFORTS = { none: 0, minimal: 0.5, low: 1, medium: 2, high: 3, xhigh: 4, max: 5 };
const MOYENNES = {
  lead: ['ii', 'steer'],
  data_scouts: ['atlas', 'prix'],
  auditor: ['kodus', 'macro', 'ironbee'],
};
const GRILLES = {
  builders: { principale: 'cai', secondaire: 'outcome', seuils: [38, 46, 52], confirmation: 13, marge: 1.5 },
  ui_systems: { principale: 'elo', secondaire: 'vibe', seuils: [1650, 1720, 1800], confirmation: 80, marge: 18 },
  surgeons: { principale: 'fc', secondaire: 'cwe', seuils: [25, 35, 44], confirmation: 70, marge: 2 },
  joker: { principale: 'tbs', secondaire: 'hle', seuils: [30, 50, 65], confirmation: 60, marge: 4 },
};
const ROLES = ['lead', 'builders', 'ui_systems', 'surgeons', 'data_scouts', 'joker', 'auditor'];

// Valeurs donnant les niveaux 1,5 et 3,5 sur la droite retenue dans l'étude.
// Ces repères servent aussi à lire une mesure secondaire seule et à comparer les preuves.
const REPERES = {
  ii: [29, 53], steer: [-0.5, 12], cai: [31, 52], outcome: [-3, 13],
  elo: [1610, 1760], vibe: [66, 78], fc: [21, 40], cwe: [38, 70],
  tbs: [19, 60], hle: [28, 60], atlas: [35, 55],
  kodus: [5, 44], macro: [57, 73], ironbee: [44, 68],
};
const PRIX_ENTREE = [[0.3, 4.5], [1.5, 3.5], [4, 2.5], [8, 1.5]];
const MARGES_DE_MESURE = {
  ii: 1, steer: 1.5, cai: 1.5, outcome: 3, elo: 18, vibe: 2, fc: 2, cwe: 5,
  atlas: 3, tbs: 4, hle: 2, kodus: 6, macro: 3, ironbee: 6, mm: 4,
};
const SEUIL_VIBE_BAS = 70;
const SEUIL_CAPTURE_HAUT = 65;
const SEUIL_CAPTURE_BAS = 45;
const MARGE_MOYENNE_POUR_5 = 0.25;
const ECART_DE_PREUVES = 1.5;
const SEUIL_PRECISION = 40;
const SOURCES_DE_PRECISION = ['coderabbit', 'qodex'];

const SEUILS_ARRONDI = [1.5, 2.5, 3.5];
const borner = (valeur, min, max) => Math.max(min, Math.min(max, valeur));

function lireMesure(modele, test, role) {
  const valeurs = modele.valeurs[test];
  if (!valeurs) return null;
  const effort = modele.effortsConseilles[role];
  if (valeurs.nc != null) return { test, valeur: valeurs.nc, lecture: 'effort non précisé ou unique' };
  if (valeurs[effort] != null) return { test, valeur: valeurs[effort], lecture: 'exact', effort };

  // Entre deux mesures, interpoler. En dehors de la plage, lire la borne disponible.
  const disponibles = Object.keys(valeurs).filter((cle) => valeurs[cle] != null && cle in EFFORTS);
  const cible = EFFORTS[effort];
  const bas = disponibles.filter((cle) => EFFORTS[cle] < cible).sort((a, b) => EFFORTS[b] - EFFORTS[a])[0];
  const haut = disponibles.filter((cle) => EFFORTS[cle] > cible).sort((a, b) => EFFORTS[a] - EFFORTS[b])[0];
  if (bas && haut) {
    const valeur = valeurs[bas] + (valeurs[haut] - valeurs[bas]) * (cible - EFFORTS[bas]) / (EFFORTS[haut] - EFFORTS[bas]);
    return {
      test, valeur, lecture: 'interpolé', effort: `${bas}–${haut}`,
      bornes: { bas: { effort: bas, valeur: valeurs[bas] }, haut: { effort: haut, valeur: valeurs[haut] } },
    };
  }
  if (bas) return { test, valeur: valeurs[bas], lecture: 'plus bas', effort: bas };
  if (haut) return { test, valeur: valeurs[haut], lecture: 'plus haut', effort: haut };
  return null;
}

function niveauPrix(valeur) {
  const log = Math.log(valeur);
  const [prixBas, niveauHaut] = PRIX_ENTREE[0];
  if (valeur <= prixBas) return niveauHaut + (Math.log(prixBas) - log) * 0.3;
  for (let i = 1; i < PRIX_ENTREE.length; i++) {
    const [prix, niveau] = PRIX_ENTREE[i];
    if (valeur > prix) continue;
    const [prixPrecedent, niveauPrecedent] = PRIX_ENTREE[i - 1];
    return niveauPrecedent + (niveau - niveauPrecedent) * (log - Math.log(prixPrecedent)) /
      (Math.log(prix) - Math.log(prixPrecedent));
  }
  return PRIX_ENTREE.at(-1)[1];
}

function niveau({ test, valeur }) {
  if (test === 'prix') return borner(niveauPrix(valeur), 0.5, 5.5);
  const [seuil2, seuil4] = REPERES[test];
  const pente = 2 / (seuil4 - seuil2);
  return borner(1.5 - pente * seuil2 + pente * valeur, 0.5, 5.5);
}

function preparerRole(modele, role) {
  const grille = GRILLES[role];
  if (!grille) {
    const mesures = MOYENNES[role].map((test) => lireMesure(modele, test, role)).filter(Boolean);
    const moyenne = mesures.length ? mesures.reduce((total, mesure) => total + niveau(mesure), 0) / mesures.length : null;
    const comparable = mesures.length >= 2 ? moyenne : null;
    return { mesures, moyenne, comparable };
  }
  const principale = lireMesure(modele, grille.principale, role);
  const secondaire = lireMesure(modele, grille.secondaire, role);
  const capture = role === 'surgeons' && principale ? lireMesure(modele, 'mm', role) : null;
  const mesures = [principale, secondaire, capture].filter(Boolean);
  const comparable = principale && secondaire ? principale.valeur : null;
  return { mesures, principale, secondaire, capture, comparable };
}

function detailMesure(mesure, avecNiveau = false) {
  const out = {
    test: mesure.test, valeur: mesure.valeur, lecture: mesure.lecture,
    ...(mesure.effort ? { effort: mesure.effort } : {}),
    ...(mesure.bornes ? { bornes: mesure.bornes } : {}),
    marge: MARGES_DE_MESURE[mesure.test] ?? null,
  };
  if (avecNiveau) {
    out.niveau = niveau(mesure);
    if (mesure.test === 'prix') out.paliersPrix = PRIX_ENTREE;
    else if (mesure.test in REPERES) out.seuilsNiveau = [REPERES[mesure.test][0], (REPERES[mesure.test][0] + REPERES[mesure.test][1]) / 2, REPERES[mesure.test][1]];
  }
  return out;
}

function noteGrille(role, preuves, meilleur) {
  const { principale, secondaire, capture } = preuves;
  const { principale: testPrincipal, secondaire: testSecondaire, seuils, confirmation, marge } = GRILLES[role];
  const baseDetail = { testPrincipal, testSecondaire, seuils, seuilConfirmation: confirmation, capture: null, ajustements: [], ajustementTotal: 0 };
  if (!principale) {
    const base = secondaire ? borner(Math.round(niveau(secondaire)), 1, 4) : 3;
    return {
      note: base,
      detail: {
        ...baseDetail, principale: null, seuilsArrondi: SEUILS_ARRONDI, base, noteApresAjustement: base, regleDu5: null,
        secondaire: secondaire ? { ...detailMesure(secondaire, true), seuilConfirmation: confirmation, confirme: secondaire.valeur >= confirmation } : null,
      },
    };
  }

  const base = 1 + seuils.filter((seuil) => principale.valeur >= seuil).length;
  const confirme = secondaire != null && secondaire.valeur >= confirmation;
  const procheDuPremier = Number.isFinite(meilleur) && principale.valeur >= meilleur - marge;
  const estCinq = base === 4 && confirme && procheDuPremier;
  const regleDu5 = { meilleur: Number.isFinite(meilleur) ? meilleur : null, marge, baseSuffisante: base === 4, confirme, procheDuPremier, obtenu: estCinq };

  // Le bonus ou malus ajuste la grille dans [1, 4]. Le 5 suit sa propre règle.
  const ajustements = [];
  const reglesAjustement = role === 'ui_systems'
    ? [{ test: testSecondaire, delta: 1, operateur: '>=', seuil: confirmation }, { test: testSecondaire, delta: -1, operateur: '<', seuil: SEUIL_VIBE_BAS }]
    : role === 'surgeons'
      ? [{ test: testSecondaire, delta: 1, operateur: '>=', seuil: confirmation }, { test: 'mm', delta: 1, operateur: '>=', seuil: SEUIL_CAPTURE_HAUT }, { test: 'mm', delta: -1, operateur: '<', seuil: SEUIL_CAPTURE_BAS }]
      : [];
  let ajustement = 0;
  if (role === 'ui_systems' && secondaire) {
    if (confirme) ajustements.push({ test: testSecondaire, valeur: secondaire.valeur, delta: 1, operateur: '>=', seuil: confirmation });
    if (secondaire.valeur < SEUIL_VIBE_BAS) ajustements.push({ test: testSecondaire, valeur: secondaire.valeur, delta: -1, operateur: '<', seuil: SEUIL_VIBE_BAS });
    ajustement = Number(confirme) - Number(secondaire.valeur < SEUIL_VIBE_BAS);
  }
  if (role === 'surgeons') {
    const bonusCapture = capture != null && capture.valeur >= SEUIL_CAPTURE_HAUT;
    const malusCapture = capture != null && capture.valeur < SEUIL_CAPTURE_BAS;
    if (confirme) ajustements.push({ test: testSecondaire, valeur: secondaire.valeur, delta: 1, operateur: '>=', seuil: confirmation });
    if (bonusCapture) ajustements.push({ test: 'mm', valeur: capture.valeur, delta: 1, operateur: '>=', seuil: SEUIL_CAPTURE_HAUT, plafonneAvecBonus: confirme });
    if (malusCapture) ajustements.push({ test: 'mm', valeur: capture.valeur, delta: -1, operateur: '<', seuil: SEUIL_CAPTURE_BAS });
    ajustement = Number(confirme || bonusCapture) - Number(malusCapture);
  }
  const noteApresAjustement = borner(base + ajustement, 1, 4);
  return {
    note: estCinq ? 5 : noteApresAjustement,
    detail: {
      ...baseDetail, principale: detailMesure(principale), base, capture: capture ? detailMesure(capture) : null,
      secondaire: secondaire ? { ...detailMesure(secondaire), seuilConfirmation: confirmation, confirme } : null,
      ajustements, ajustementTotal: ajustement, ...(reglesAjustement.length ? { reglesAjustement } : {}), noteApresAjustement, regleDu5,
    },
  };
}

function noterRole(modele, role, preuves, meilleur) {
  const { mesures, moyenne } = preuves;
  const effortConseille = modele.effortsConseilles[role];
  const aMesure = (test) => mesures.some((mesure) => mesure.test === test);
  const grille = GRILLES[role];
  const mode = grille ? 'grille' : 'moyenne';
  // Le prix seul ne prouve pas la capacité Data. Un auditeur non mesuré vaut 2.
  if (!mesures.length || (role === 'data_scouts' && !aMesure('atlas'))) {
    const note = role === 'auditor' ? 2 : 3;
    const testsAttendus = grille ? [grille.principale, grille.secondaire, ...(role === 'surgeons' ? ['mm'] : [])] : MOYENNES[role];
    return {
      mesures, note, non_mesure: true,
      detail: {
        mode, effortConseille, nonMesure: true, note, testsAttendus,
        ...(role === 'data_scouts' && mesures.length ? { testRequisAbsent: 'atlas' } : {}),
        mesures: mesures.map((m) => detailMesure(m)),
      },
    };
  }

  let note, detail;
  if (grille) {
    const res = noteGrille(role, preuves, meilleur);
    note = res.note;
    detail = { mode, effortConseille, nonMesure: false, ...res.detail };
  } else {
    const brut = Math.floor(moyenne + 0.5 + 1e-9);
    const arrondi = borner(brut, 1, 4);
    const procheDuPremier = Number.isFinite(meilleur) && moyenne >= meilleur - MARGE_MOYENNE_POUR_5;
    const estCinq = arrondi === 4 && mesures.length >= 2 && procheDuPremier;
    note = estCinq ? 5 : arrondi;
    detail = {
      mode, effortConseille, nonMesure: false, mesures: mesures.map((m) => detailMesure(m, true)),
      moyenne, arrondi, arrondiBorne: brut !== arrondi, seuilsArrondi: SEUILS_ARRONDI,
      regleDu5: { meilleur: Number.isFinite(meilleur) ? meilleur : null, marge: MARGE_MOYENNE_POUR_5, mesuresMin: 2, nbMesures: mesures.length, baseSuffisante: arrondi === 4, procheDuPremier, obtenu: estCinq },
    };
  }

  const testManquant = role === 'ui_systems' && !aMesure('elo') ? 'elo' : role === 'builders' && !aMesure('cai') ? 'cai' : role === 'data_scouts' && !aMesure('prix') ? 'prix' : null;
  const plafond = testManquant != null && note > 3;
  const noteAvantPlafond = note;
  if (plafond) note = 3;

  // Deux organismes doivent constater une précision sous 40 % sur des PR réelles.
  const mesuresPrecision = role === 'auditor' ? SOURCES_DE_PRECISION.map((test) => lireMesure(modele, test, role)) : [];
  const bruit = role === 'auditor' && mesuresPrecision.every((mesure) => mesure != null && mesure.valeur < SEUIL_PRECISION);
  const noteAvantBruit = note;
  if (bruit) note = Math.max(1, note - 1);

  detail.plafond = testManquant ? { max: 3, applique: plafond, noteAvant: noteAvantPlafond, testManquant } : null;
  detail.bruit = bruit ? { applique: true, delta: -1, seuil: SEUIL_PRECISION, noteAvant: noteAvantBruit, mesures: mesuresPrecision.map((m) => detailMesure(m)) } : null;
  detail.note = note;
  return { mesures, note, non_mesure: false, plafond, bruit, detail };
}

function notesBrutes(modeles) {
  const resultats = Object.fromEntries(Object.keys(modeles).map((id) => [id, {}]));
  for (const role of ROLES) {
    const cellules = Object.entries(modeles).map(([id, modele]) => [id, modele, preparerRole(modele, role)]);
    const meilleur = Math.max(...cellules.map(([, , preuves]) => preuves.comparable ?? -Infinity));
    for (const [id, modele, preuves] of cellules) {
      resultats[id][role] = noterRole(modele, role, preuves, meilleur);
    }
  }
  return resultats;
}

function confiance(cellule, limites) {
  if (cellule.non_mesure) return 'non mesuré';
  const effortsDecales = cellule.mesures.filter(({ lecture }) => lecture === 'plus haut' || lecture === 'plus bas').length;
  if (cellule.mesures.length < 2 || cellule.mesures.length === effortsDecales) return 'faible';
  const niveaux = cellule.mesures.filter(({ test }) => test === 'prix' || test in REPERES).map(niveau);
  const desaccord = niveaux.length >= 2 && Math.max(...niveaux) - Math.min(...niveaux) > ECART_DE_PREUVES;
  return effortsDecales || limites.length || desaccord || cellule.bruit || cellule.plafond ? 'moyenne' : 'forte';
}

/**
 * Calcule les notes par modèle et par rôle. Chaque modèle fournit ses valeurs
 * par effort (nc pour un effort unique ou inconnu) et ses efforts conseillés.
 */
export function calculerNotation({ modeles }) {
  const resultats = notesBrutes(modeles);
  for (const [id, modele] of Object.entries(modeles)) {
    const limites = Object.fromEntries(ROLES.map((role) => [role, new Set()]));
    const sensibilite = Object.fromEntries(ROLES.map((role) => [role, []]));
    // Faire varier un test à la fois, à tous ses efforts. Le meilleur est recalculé.
    for (const [test, marge] of Object.entries(MARGES_DE_MESURE)) {
      if (!modele.valeurs[test]) continue;
      for (const delta of [-marge, marge]) {
        const valeurs = Object.fromEntries(Object.entries(modele.valeurs[test]).map(([effort, valeur]) => [
          effort, valeur == null ? valeur : valeur + delta,
        ]));
        const variante = { ...modele, valeurs: { ...modele.valeurs, [test]: valeurs } };
        const notes = notesBrutes({ ...modeles, [id]: variante })[id];
        for (const role of ROLES) {
          if (notes[role].note !== resultats[id][role].note) {
            limites[role].add(notes[role].note);
            sensibilite[role].push({ test, marge, sens: delta < 0 ? 'bas' : 'haut', note: notes[role].note });
          }
        }
      }
    }
    for (const role of ROLES) {
      const cellule = resultats[id][role];
      const limite_avec = [...limites[role]].sort((a, b) => a - b);
      const conf = confiance(cellule, limite_avec);
      resultats[id][role] = {
        note: cellule.note,
        non_mesure: cellule.non_mesure,
        limite_avec,
        confiance: conf,
        mesures: cellule.mesures.map(({ test, valeur, lecture, effort }) =>
          effort ? { test, valeur, lecture, effort } : { test, valeur, lecture },
        ),
        detail: { ...cellule.detail, confiance: conf, sensibilite: sensibilite[role] },
      };
    }
  }
  return resultats;
}

function collecterTestsDetail(detail, ids) {
  for (const cle of ['testPrincipal', 'testSecondaire', 'testRequisAbsent']) {
    if (detail[cle]) ids.add(detail[cle]);
  }
  for (const id of detail.testsAttendus ?? []) ids.add(id);
  for (const item of [detail.principale, detail.secondaire, detail.capture, ...(detail.mesures ?? []), ...(detail.ajustements ?? []), ...(detail.reglesAjustement ?? []), ...(detail.sensibilite ?? []), ...(detail.bruit?.mesures ?? [])]) {
    if (item?.test) ids.add(item.test);
  }
  if (detail.plafond?.testManquant) ids.add(detail.plafond.testManquant);
}

/** Assemble, par modèle, le détail de chaque note et les métadonnées des tests cités. */
export function construireDetailsNotation(donnees) {
  const resultats = calculerNotation(donnees);
  const catalogueTests = donnees.tests ?? {};
  return Object.fromEntries(
    Object.entries(resultats).map(([id, roles]) => {
      const idsTests = new Set();
      const detailsRoles = Object.fromEntries(
        ROLES.map((role) => {
          collecterTestsDetail(roles[role].detail, idsTests);
          return [role, roles[role].detail];
        }),
      );
      const tests = Object.fromEntries(
        [...idsTests].sort().flatMap((testId) => {
          const meta = catalogueTests[testId];
          return meta ? [[testId, { nom: meta.nom, unite: meta.unite, source: meta.source }]] : [];
        }),
      );
      return [id, { dateReleve: donnees.dateReleve, tests, roles: detailsRoles }];
    }),
  );
}

const CONFIANCES = { forte: 'high', moyenne: 'medium', faible: 'low' };

// Une valeur absente vaut `undefined` des deux côtés.
function champsAttendus({ note, non_mesure, limite_avec, confiance: niveauConfiance }) {
  return {
    score: note,
    confidence: CONFIANCES[niveauConfiance],
    borderlineWith: !non_mesure && limite_avec.length ? limite_avec : undefined,
    unmeasured: non_mesure || undefined,
  };
}

function verifierFiches(resultats) {
  const dossier = fileURLToPath(new URL('../data/models/', import.meta.url));
  const fichiers = readdirSync(dossier, { recursive: true }).filter((fichier) => fichier.endsWith('.json')).sort();
  const idsLus = new Set();
  const ecarts = [];
  for (const fichier of fichiers) {
    const fiche = JSON.parse(readFileSync(join(dossier, fichier), 'utf8'));
    if (idsLus.has(fiche.id)) ecarts.push(`${fiche.id} : fiche en double (${fichier})`);
    idsLus.add(fiche.id);
    const roles = resultats[fiche.id];
    if (!roles) {
      ecarts.push(`${fiche.id} : modèle absent des mesures`);
      continue;
    }
    for (const [role, cellule] of Object.entries(roles)) {
      for (const [champ, attendu] of Object.entries(champsAttendus(cellule))) {
        const lu = JSON.stringify(fiche.roleScores?.[role]?.[champ]) ?? 'absent';
        const calcule = JSON.stringify(attendu) ?? 'absent';
        if (lu !== calcule) ecarts.push(`${fiche.id} / ${role} / ${champ} : fiche ${lu}, calcul ${calcule}`);
      }
    }
  }
  for (const id of Object.keys(resultats)) {
    if (!idsLus.has(id)) ecarts.push(`${id} : fiche absente`);
  }
  if (ecarts.length) {
    console.error(`${ecarts.length} écart(s) avec les fiches :\n${ecarts.join('\n')}`);
    process.exitCode = 1;
  } else {
    console.log(`Notes conformes pour ${idsLus.size} fiches.`);
  }
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const donnees = JSON.parse(readFileSync(new URL('../research/notation/mesures.json', import.meta.url), 'utf8'));
  const resultats = calculerNotation(donnees);
  if (process.argv.includes('--check')) verifierFiches(resultats);
  else console.log(JSON.stringify(resultats, null, 2));
}
