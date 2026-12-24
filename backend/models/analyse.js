// Analyse automatique d'un mois : de simples comparaisons, sans service payant
const F = (n) => `${Math.round(n).toLocaleString("fr-FR")} F`;
const MOIS = ["janvier","février","mars","avril","mai","juin","juillet","août","septembre","octobre","novembre","décembre"];
const somme = (l, champ) => l.reduce((s, x) => s + (x[champ] || 0), 0);
const paye = (r) => r.suiviPaiements ? somme(r.paiements, "montant") : r.montantTotal;
const variation = (maintenant, avant) => Math.round((100 * (maintenant - avant)) / avant);
const parCle = (lignes, cle, valeur) => lignes.reduce((t, x) => {
  t[cle(x)] = (t[cle(x)] || 0) + valeur(x);
  return t;
}, {});

// Le mois choisi et le précédent. Un mois en cours est comparé aux mêmes jours du mois d'avant.
export function periodes(annee, mois, aujourdhui = new Date()) {
  const debut = new Date(Date.UTC(annee, mois - 1, 1));
  const finMois = new Date(Date.UTC(annee, mois, 1));
  const demain = new Date(Date.UTC(aujourdhui.getUTCFullYear(), aujourdhui.getUTCMonth(), aujourdhui.getUTCDate() + 1));
  const enCours = demain > debut && demain < finMois;
  const fin = enCours ? demain : finMois;
  const jours = Math.max(0, Math.round((fin - debut) / 86400000));
  const debutAvant = new Date(Date.UTC(annee, mois - 2, 1));
  const finAvant = enCours ? new Date(Math.min(Date.UTC(annee, mois - 2, 1 + jours), debut.getTime())) : debut;
  return { debut, fin, debutAvant, finAvant, jours, enCours, futur: debut >= demain };
}

export function analyser({ p, mois, resas, resasAvant, depenses, depensesAvant, annulations, comptages, chambres, impayees }) {
  const points = [];
  const ajouter = (niveau, titre, texte, conseil) => points.push({ niveau, titre, texte, conseil });
  const avant = MOIS[(mois + 10) % 12] + (p.enCours ? " (mêmes jours)" : "");
  const recettes = somme(resas, "montantTotal"), recettesAvant = somme(resasAvant, "montantTotal");
  const sorties = somme(depenses, "montant"), sortiesAvant = somme(depensesAvant, "montant");

  if (!recettesAvant)
    ajouter("info", "Recettes", `${F(recettes)} pour ${resas.length} réservation(s). Rien à comparer en ${avant}.`);
  else {
    const v = variation(recettes, recettesAvant);
    ajouter(v <= -10 ? "attention" : v >= 0 ? "bon" : "info", `Recettes ${v >= 0 ? "en hausse" : "en baisse"} de ${Math.abs(v)} %`,
      `${F(recettes)} contre ${F(recettesAvant)} en ${avant} (${resas.length} réservations contre ${resasAvant.length}).`,
      v <= -10 ? "Relancez les anciens clients et partagez le lien de réservation en ligne." : undefined);
  }

  if (sorties || sortiesAvant) {
    const v = sortiesAvant ? variation(sorties, sortiesAvant) : null;
    const grosses = Object.entries(parCle(depenses, d => d.libelle, d => d.montant)).sort((a, b) => b[1] - a[1]).slice(0, 3);
    ajouter(v !== null && v >= 10 ? "attention" : "info",
      v === null ? "Dépenses" : `Dépenses ${v >= 0 ? "en hausse" : "en baisse"} de ${Math.abs(v)} %`,
      `${F(sorties)}${v === null ? "" : ` contre ${F(sortiesAvant)}`}.${grosses.length ? ` Les plus grosses : ${grosses.map(([l, m]) => `${l} (${F(m)})`).join(", ")}.` : ""}`,
      v !== null && v >= 10 ? "Vérifiez les justificatifs de ces dépenses." : undefined);
  }

  const net = recettes - sorties;
  if (recettes || sorties)
    ajouter(net >= 0 ? "bon" : "attention", net >= 0 ? "Résultat positif" : "Résultat négatif", `Recettes moins dépenses : ${F(net)}.`);

  if (chambres.length && p.jours) {
    const nuits = resas.reduce((s, r) => s + Math.max(0, Math.round((Math.min(new Date(r.dateDepart), p.fin) - new Date(r.dateDebut)) / 86400000)), 0);
    const taux = Math.min(100, Math.round((100 * nuits) / (chambres.length * p.jours)));
    ajouter(taux < 40 ? "attention" : "info", `Occupation : ${taux} %`, `${nuits} nuit(s) vendue(s) sur ${chambres.length * p.jours} possibles.`,
      taux < 40 ? "Proposez un tarif spécial pour les longs séjours ou en semaine." : undefined);

    const types = Object.entries(parCle(resas, r => r.chambreType, r => r.montantTotal)).sort((a, b) => b[1] - a[1]);
    if (types.length) ajouter("info", "Ce qui rapporte le plus", `${types[0][0]} : ${F(types[0][1])}.`);
    const prises = new Set(resas.map(r => r.numChambre));
    const jamais = chambres.filter(c => !prises.has(c.numero)).map(c => c.numero);
    if (resas.length && jamais.length)
      ajouter("attention", "Chambres sans réservation", `Chambre(s) ${jamais.join(", ")}.`, "Vérifiez leur état et leur prix.");
  }

  const manques = comptages.filter(c => c.ecart < 0);
  if (manques.length) {
    const qui = Object.entries(parCle(manques, c => c.par?.name || "Inconnu", c => -c.ecart));
    ajouter("attention", `Argent manquant à la caisse : ${F(-somme(manques, "ecart"))}`,
      `${manques.length} comptage(s) avec un manque. ${qui.map(([n, m]) => `${n} : ${F(m)}`).join(", ")}.`,
      "Voyez la page Caisse et demandez une explication.");
  } else if (comptages.length) ajouter("bon", "Caisse", `${comptages.length} comptage(s), aucun manque.`);
  else if (!p.futur) ajouter("info", "Caisse", "Aucun comptage ce mois-ci.", "Demandez un comptage à chaque fin de service.");

  if (annulations.length)
    ajouter("info", "Annulations", `${annulations.length} réservation(s) annulée(s) sur ce mois.`);

  const dues = impayees.filter(r => r.montantTotal > paye(r));
  if (dues.length)
    ajouter("attention", `Reste à encaisser : ${F(dues.reduce((s, r) => s + r.montantTotal - paye(r), 0))}`,
      `${dues.length} réservation(s) non soldée(s), tous mois confondus.`, "Encaissez avant le départ du client.");

  const rang = { attention: 0, bon: 1, info: 2 };
  return points.sort((a, b) => rang[a.niveau] - rang[b.niveau]);
}
