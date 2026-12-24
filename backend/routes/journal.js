// routes/journal.js — tout ce qui s'est passé dans l'hôtel entre deux moments (admin)
import express from "express";
import Recette from "../models/Recette.js";
import Depense from "../models/Depense.js";
import Chambre from "../models/Chambre.js";
import { Appro, Comptage } from "../models/Caisse.js";
import { verifyToken, requireRole } from "../middlewares/auth.js";

const router = express.Router();

// GET /api/journal?de=…&a=… — le navigateur envoie le début et la fin de SA journée
router.get("/", verifyToken, requireRole("admin"), async (req, res) => {
  try {
    const de = new Date(req.query.de), a = new Date(req.query.a);
    if (isNaN(de) || isNaN(a) || a <= de || a - de > 2 * 86400000)
      return res.status(400).json({ message: "Date invalide." });
    const periode = { $gte: de, $lt: a };
    const dedans = (d) => d && d >= de && d < a;

    const [recettes, depenses, appros, comptages, pannes] = await Promise.all([
      Recette.find({ $or: [
        { createdAt: periode }, { arriveeLe: periode }, { departLe: periode }, { annuleeLe: periode },
        { "paiements.le": periode }, { "modifications.le": periode },
      ] })
        .setOptions({ avecAnnulees: true })
        .populate("createdBy arriveePar departPar annuleePar paiements.par modifications.par", "name"),
      Depense.find({ date: periode }).setOptions({ toutes: true }).populate("createdBy", "name").sort({ date: 1 }),
      Appro.find({ le: periode }).populate("par", "name").sort({ le: 1 }),
      Comptage.find({ le: periode }).populate("par", "name").sort({ le: 1 }),
      Chambre.find({ etat: "panne", active: true }).sort({ numero: 1 }),
    ]);

    const client = (r) => ({ nom: r.nom, chambre: r.numChambre });
    const liste = (champ, par) => recettes.filter(r => dedans(r[champ]))
      .sort((x, y) => x[champ] - y[champ])
      .map(r => ({ ...client(r), le: r[champ], par: r[par]?.name, montant: r.montantTotal, motif: r.motifAnnulation, tardive: r.annulationTardive }));
    const sousListe = (champ) => recettes
      .flatMap(r => (r[champ] || []).filter(x => dedans(x.le)).map(x => ({ r, x })))
      .sort((u, v) => u.x.le - v.x.le);

    res.json({
      reservations: liste("createdAt", "createdBy"),
      arrivees:     liste("arriveeLe", "arriveePar"),
      departs:      liste("departLe", "departPar"),
      annulations:  liste("annuleeLe", "annuleePar"),
      paiements: sousListe("paiements").map(({ r, x }) => ({ ...client(r), le: x.le, par: x.par?.name, mode: x.mode, montant: x.montant })),
      changements: sousListe("modifications").map(({ r, x }) => ({
        ...client(r), le: x.le, par: x.par?.name, motif: x.motif,
        ancienneChambre: x.ancienneChambre, nouvelleChambre: x.nouvelleChambre,
        ancienDepart: x.ancienDepart, nouveauDepart: x.nouveauDepart,
        ancienMontant: x.ancienMontant, nouveauMontant: x.nouveauMontant,
      })),
      depenses: depenses.map(d => ({ libelle: d.libelle, montant: d.montant, le: d.date, par: d.createdBy?.name, statut: d.statut, payeePar: d.payeePar })),
      appros: appros.map(x => ({ montant: x.montant, le: x.le, par: x.par?.name })),
      comptages: comptages.map(c => ({ le: c.le, par: c.par?.name, attendu: c.attendu, compte: c.compte, ecart: c.ecart, note: c.note })),
      pannes: pannes.map(c => ({ numero: c.numero, note: c.note })),
    });
  } catch (err) {
    console.error("Erreur journal:", err);
    res.status(500).json({ message: "Erreur serveur." });
  }
});

export default router;
