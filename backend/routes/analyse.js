// routes/analyse.js — analyse automatique du mois (admin)
import express from "express";
import Recette from "../models/Recette.js";
import Depense from "../models/Depense.js";
import Chambre from "../models/Chambre.js";
import { Comptage } from "../models/Caisse.js";
import { periodes, analyser } from "../models/analyse.js";
import { verifyToken, requireRole } from "../middlewares/auth.js";

const router = express.Router();

router.get("/", verifyToken, requireRole("admin"), async (req, res) => {
  try {
    const mois = Number(req.query.month), annee = Number(req.query.year);
    if (!(mois >= 1 && mois <= 12 && annee >= 2020 && annee <= 2100))
      return res.status(400).json({ message: "Mois invalide." });
    const p = periodes(annee, mois);
    if (p.futur) return res.json({ points: [], enCours: false });
    const ici = { $gte: p.debut, $lt: p.fin }, avant = { $gte: p.debutAvant, $lt: p.finAvant };

    const [resas, resasAvant, depenses, depensesAvant, toutes, comptages, chambres, impayees] = await Promise.all([
      Recette.find({ dateDebut: ici }),
      Recette.find({ dateDebut: avant }),
      Depense.find({ date: ici }),
      Depense.find({ date: avant }),
      Recette.find({ dateDebut: ici }).setOptions({ avecAnnulees: true }),
      Comptage.find({ le: ici }).populate("par", "name"),
      Chambre.find({ active: true }).sort({ numero: 1 }),
      Recette.find({ suiviPaiements: true, annulationTardive: { $ne: true } }),
    ]);
    const annulations = toutes.filter(r => r.annulee || r.annulationTardive);
    res.json({
      enCours: p.enCours,
      points: analyser({ p, mois, resas, resasAvant, depenses, depensesAvant, annulations, comptages, chambres, impayees }),
    });
  } catch (err) {
    console.error("Erreur analyse:", err);
    res.status(500).json({ message: "Erreur serveur." });
  }
});

export default router;
