// Règles d'argent : acomptes, remboursements et préavis de 48 h
export const PREAVIS_JOURS = 2;

export const aujourdhui = () => new Date(new Date().toISOString().slice(0, 10));
export const jours = (a, b) => Math.round((b - a) / 86400000);

// Les anciennes réservations (avant le suivi des paiements) sont considérées payées en entier
export function suivre(r) {
  if (r.suiviPaiements) return;
  r.paiements = [{ montant: r.montantTotal, mode: r.modePaiement, par: r.createdBy, le: r.date }];
  r.suiviPaiements = true;
}

export const paye = (r) =>
  r.suiviPaiements ? r.paiements.reduce((s, p) => s + p.montant, 0) : r.montantTotal;

export function nouveauMontant(r, depart, erreurSaisie = false) {
  const nuits = jours(r.dateDebut, depart);
  const plein = r.prixParNuit * nuits + (r.ajustement || 0);
  if (erreurSaisie) return plein;
  // Prolongation
  if (depart > r.dateDepart) return Math.max(r.montantTotal, plein);
  // Départ avancé : remboursé seulement si prévenu 48 h avant
  if (jours(aujourdhui(), depart) < PREAVIS_JOURS) return r.montantTotal;
  return r.montantTotal - (jours(r.dateDebut, r.dateDepart) - nuits) * r.prixParNuit;
}
