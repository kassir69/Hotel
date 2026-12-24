// PDF « Rapport du jour »
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";

// jsPDF n'affiche pas les espaces insécables du format français
const F = (n) => `${String(Math.abs(Math.round(n))).replace(/\B(?=(\d{3})+(?!\d))/g, " ")} F`;
const S = (n) => (n < 0 ? "-" : "") + F(n);
const heure = (d) => new Date(d).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });
const jour = (d) => new Date(d).toLocaleDateString("fr-FR", { timeZone: "UTC", day: "2-digit", month: "2-digit" });
const somme = (l) => l.reduce((s, x) => s + x.montant, 0);
const STATUT = { validee: "Payée", en_attente: "En attente d'accord", refusee: "Refusée" };

export function rapportDuJour(j, date) {
  const doc = new jsPDF({ format: "a4" });
  const titreDate = new Date(`${date}T12:00`).toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
  doc.setFillColor(112, 33, 13);
  doc.rect(0, 0, 210, 24, "F");
  doc.setTextColor(255); doc.setFontSize(14); doc.setFont("helvetica", "bold");
  doc.text("Hôtel Appolon — Rapport du jour", 105, 10, { align: "center" });
  doc.setFontSize(10); doc.setFont("helvetica", "normal");
  doc.text(titreDate, 105, 18, { align: "center" });

  let y = 32;
  const section = (titre, colonnes, lignes) => {
    if (y > 260) { doc.addPage(); y = 16; }
    doc.setTextColor(112, 33, 13); doc.setFontSize(11); doc.setFont("helvetica", "bold");
    doc.text(titre, 14, y);
    if (!lignes.length) {
      doc.setTextColor(130); doc.setFontSize(9); doc.setFont("helvetica", "normal");
      doc.text("Rien à signaler.", 14, y + 6);
      y += 15;
      return;
    }
    autoTable(doc, {
      startY: y + 3, margin: { left: 14, right: 14 },
      head: [colonnes], body: lignes, theme: "striped",
      headStyles: { fillColor: [130, 115, 27] }, styles: { fontSize: 9, cellPadding: 2 },
    });
    y = doc.lastAutoTable.finalY + 10;
  };

  // Résumé : argent réellement reçu, par mode et par personne
  const encaisse = somme(j.paiements);
  const payees = somme(j.depenses.filter(d => d.statut === "validee"));
  const grouper = (cle) => Object.entries(j.paiements.reduce((t, p) => {
    const k = p[cle] || "Inconnu";
    t[k] = (t[k] || 0) + p.montant;
    return t;
  }, {}));
  section("Résumé", ["", "Montant / nombre"], [
    ["Argent encaissé (remboursements déduits)", S(encaisse)],
    ...grouper("mode").map(([k, v]) => [`     en ${k}`, S(v)]),
    ...grouper("par").map(([k, v]) => [`     par ${k}`, S(v)]),
    ["Dépenses payées", F(payees)],
    ["Arrivées / départs", `${j.arrivees.length} / ${j.departs.length}`],
    ["Nouvelles réservations", String(j.reservations.length)],
    ["Annulations", String(j.annulations.length)],
  ]);

  const personne = ["Heure", "Ch.", "Client", "Par"];
  const ligne = (x) => [heure(x.le), x.chambre, x.nom, x.par || "-"];
  section("Arrivées", personne, j.arrivees.map(ligne));
  section("Départs", personne, j.departs.map(ligne));
  section("Nouvelles réservations", [...personne, "Total"], j.reservations.map(x => [...ligne(x), F(x.montant)]));
  section("Argent encaissé ou remboursé", [...personne, "Mode", "Montant"],
    j.paiements.map(x => [...ligne(x), x.mode || "-", S(x.montant)]));
  section("Annulations", [...personne, "Motif"],
    j.annulations.map(x => [...ligne(x), `${x.motif || "-"}${x.tardive ? ` (tardive, ${F(x.montant)} gardés)` : ""}`]));
  section("Changements de chambre et de séjour", [...personne, "Changement", "Motif"], j.changements.map(x => [...ligne(x),
    [
      x.nouvelleChambre ? `chambre ${x.ancienneChambre} vers ${x.nouvelleChambre}`
        : x.nouveauDepart ? `départ ${jour(x.ancienDepart)} vers ${jour(x.nouveauDepart)}` : "",
      x.ancienMontant !== x.nouveauMontant && x.nouveauMontant != null ? `total ${F(x.ancienMontant)} vers ${F(x.nouveauMontant)}` : "",
    ].filter(Boolean).join(", "),
    x.motif || "-"]));
  section("Dépenses", ["Heure", "Libellé", "Par", "Payée par", "Statut", "Montant"], j.depenses.map(d =>
    [heure(d.le), d.libelle, d.par || "-", d.payeePar === "petite_caisse" ? "Petite caisse" : "Admin", STATUT[d.statut] || "Payée", F(d.montant)]));
  section("Argent ajouté à la petite caisse", ["Heure", "Par", "Montant"], j.appros.map(x => [heure(x.le), x.par || "-", F(x.montant)]));
  section("Comptages de la caisse", ["Heure", "Par", "Attendu", "Compté", "Écart", "Note"], j.comptages.map(c =>
    [heure(c.le), c.par || "-", S(c.attendu), F(c.compte), c.ecart === 0 ? "Juste" : c.ecart < 0 ? `Manque ${F(c.ecart)}` : `${F(c.ecart)} en trop`, c.note || ""]));
  section("Chambres en panne (au moment de l'impression)", ["Chambre", "Panne"], j.pannes.map(p => [p.numero, p.note || "-"]));

  doc.save(`rapport_jour_${date}.pdf`);
}
