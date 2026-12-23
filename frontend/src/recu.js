// Reçu PDF d'une réservation
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";

const COULEUR = [112, 32, 14];
// jsPDF n'affiche pas les espaces insécables du format français
const F = (n) => `${(n || 0).toLocaleString("fr-FR").replace(/\s/g, " ")} FCFA`;
const jour = (d) => new Date(d).toLocaleDateString("fr-FR", { timeZone: "UTC" });

const logo = () => new Promise((resolve) => {
  const img = new Image();
  img.onload = () => resolve(img);
  img.onerror = () => resolve(null);
  img.src = "/Logo.png";
});

export async function telechargerRecu(r) {
  const doc = new jsPDF({ format: "a5" });
  const numero = r._id.slice(-6).toUpperCase();
  const image = await logo();
  if (image) doc.addImage(image, "PNG", 10, 8, 44, (44 * image.height) / image.width);
  else doc.setFontSize(16).text("Hôtel Appolon", 10, 18);

  doc.setFont("helvetica", "bold").setFontSize(18).setTextColor(...COULEUR).text("REÇU", 138, 16, { align: "right" });
  doc.setFont("helvetica", "normal").setFontSize(9).setTextColor(90)
    .text(`N° ${numero}`, 138, 22, { align: "right" })
    .text(`Édité le ${new Date().toLocaleDateString("fr-FR")}`, 138, 27, { align: "right" });

  const nuits = `${r.nuits} nuit${r.nuits > 1 ? "s" : ""}`;
  const base = { theme: "grid", margin: { left: 10, right: 10 }, styles: { fontSize: 9 }, headStyles: { fillColor: COULEUR } };

  autoTable(doc, {
    ...base, startY: 42,
    body: [
      ["Client", r.nom],
      ["Téléphone", r.telephone],
      ["Chambre", `#${r.numChambre} — ${r.chambreType}`],
      ["Séjour", r.annulationTardive ? `Annulé (prévu à partir du ${jour(r.dateDebut)})` : `Du ${jour(r.dateDebut)} au ${jour(r.dateDepart)} (${nuits})`],
      ["Prix par nuit", F(r.prixParNuit)],
    ],
    columnStyles: { 0: { fontStyle: "bold", cellWidth: 34 } },
  });

  // Les anciennes réservations sont considérées payées en entier
  const paiements = r.suiviPaiements ? r.paiements : [{ montant: r.montantTotal, mode: r.modePaiement, le: r.date }];
  if (paiements.length) autoTable(doc, {
    ...base, startY: doc.lastAutoTable.finalY + 5,
    head: [["Date", "Opération", "Mode", "Montant"]],
    body: paiements.map(p => [
      new Date(p.le).toLocaleDateString("fr-FR"),
      p.montant < 0 ? "Remboursement" : "Paiement",
      p.mode || "—",
      F(Math.abs(p.montant)),
    ]),
    columnStyles: { 3: { halign: "right" } },
  });

  const paye = paiements.reduce((s, p) => s + p.montant, 0);
  const reste = r.montantTotal - paye;
  autoTable(doc, {
    ...base, startY: doc.lastAutoTable.finalY + 5,
    body: [
      ["Total", F(r.montantTotal)],
      ["Payé", F(paye)],
      [reste < 0 ? "À rembourser" : "Reste à payer", F(Math.abs(reste))],
    ],
    styles: { fontSize: 11, fontStyle: "bold" },
    columnStyles: { 1: { halign: "right" } },
  });

  doc.setFontSize(9).setTextColor(90)
    .text("Merci de votre visite !", 74, doc.lastAutoTable.finalY + 12, { align: "center" });
  doc.save(`Recu-${numero}.pdf`);
}
