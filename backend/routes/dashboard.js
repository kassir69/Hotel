// routes/dashboard.js
import express from "express";
import Recette from "../models/Recette.js";
import Depense from "../models/Depense.js";
import { verifyToken } from "../middlewares/auth.js";

const router = express.Router();

// GET /api/dashboard
router.get("/", verifyToken, async (req, res) => {
  try {
    const now = new Date();
    const startOfDay = new Date(now); startOfDay.setHours(0, 0, 0, 0);
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
    const admin = req.user.role === "admin";

    // Les 12 derniers mois, pour la direction seulement
    const debut = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 11, 1));
    const parMois = (Modele, champ, montant) => Modele.aggregate([
      { $match: { [champ]: { $gte: debut } } },
      { $group: { _id: { a: { $year: `$${champ}` }, m: { $month: `$${champ}` } }, total: { $sum: `$${montant}` } } },
    ]);
    const serie = (lignes) => Array.from({ length: 12 }, (_, i) => {
      const d = new Date(Date.UTC(debut.getUTCFullYear(), debut.getUTCMonth() + i, 1));
      const l = lignes.find(x => x._id.a === d.getUTCFullYear() && x._id.m === d.getUTCMonth() + 1);
      return { mois: d.getUTCMonth() + 1, total: l?.total || 0 };
    });
    const annee = admin
      ? await Promise.all([parMois(Recette, "dateDebut", "montantTotal"), parMois(Depense, "date", "montant")])
      : null;

    const [recettesJour, recettesMois, depensesJour, depensesMois] = await Promise.all([
      Recette.aggregate([
        { $match: { date: { $gte: startOfDay } } },
        { $group: { _id: null, total: { $sum: "$montantTotal" } } },
      ]),
      Recette.aggregate([
        { $match: { date: { $gte: startOfMonth } } },
        { $group: { _id: null, total: { $sum: "$montantTotal" } } },
      ]),
      Depense.aggregate([
        { $match: { date: { $gte: startOfDay } } },
        { $group: { _id: null, total: { $sum: "$montant" } } },
      ]),
      Depense.aggregate([
        { $match: { date: { $gte: startOfMonth } } },
        { $group: { _id: null, total: { $sum: "$montant" } } },
      ]),
    ]);

    res.json({
      recettes: recettesJour[0]?.total || 0,
      depenses: depensesJour[0]?.total || 0,
      // le réceptionniste ne reçoit pas les totaux du mois
      ...(admin && {
        recettesMois: recettesMois[0]?.total || 0,
        depensesMois: depensesMois[0]?.total || 0,
        revenus: serie(annee[0]),
        sorties: serie(annee[1]),
      }),
    });
  } catch (err) {
    console.error("Erreur dashboard:", err);
    res.status(500).json({ message: "Erreur serveur." });
  }
});

export default router;
