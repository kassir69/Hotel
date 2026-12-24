// routes/demandes.js — traitement des demandes par le personnel
import express from "express";
import Demande, { enAttente } from "../models/Demande.js";
import Recette from "../models/Recette.js";
import Chambre from "../models/Chambre.js";
import { verifyToken } from "../middlewares/auth.js";

const router = express.Router();

// GET /api/demandes — les demandes encore valables
router.get("/", verifyToken, async (req, res) => {
  try {
    res.json(await Demande.find(enAttente()).sort({ createdAt: 1 }));
  } catch (err) {
    res.status(500).json({ message: "Erreur serveur." });
  }
});

// Réserve la demande pour un seul traitement (évite la double confirmation)
const prendre = (req, statut) => Demande.findOneAndUpdate(
  { _id: req.params.id, ...enAttente() },
  { statut, traiteePar: req.user.id, traiteeLe: new Date() },
  { new: true }
);

router.patch("/:id/confirmer", verifyToken, async (req, res) => {
  try {
    const recu = Number(req.body.montantRecu || 0);
    if (!(Number.isInteger(recu) && recu >= 0))
      return res.status(400).json({ message: "Montant reçu invalide." });
    const d = await prendre(req, "confirmee");
    if (!d) return res.status(404).json({ message: "Demande expirée ou déjà traitée." });

    const conflit = await Recette.findOne({
      numChambre: d.numChambre, dateDebut: { $lt: d.dateDepart }, dateDepart: { $gt: d.dateDebut },
      annulationTardive: { $ne: true },
    });
    if (conflit) {
      await Demande.updateOne({ _id: d._id }, { statut: "en_attente" });
      return res.status(409).json({ message: `Chambre ${d.numChambre} déjà réservée à ces dates.` });
    }

    if (await Chambre.findOne({ numero: d.numChambre, etat: "panne" })) {
      await Demande.updateOne({ _id: d._id }, { statut: "en_attente" });
      return res.status(409).json({ message: `Chambre ${d.numChambre} en panne.` });
    }

    if (recu > d.montantTotal) {
      await Demande.updateOne({ _id: d._id }, { statut: "en_attente" });
      return res.status(400).json({ message: "Le montant reçu dépasse le total." });
    }

    const { numChambre, chambreType, prixParNuit, nom, telephone, dateDebut, dateDepart, nuits, montantTotal } = d;
    await Recette.create({
      numChambre, chambreType, prixParNuit, nom, telephone, dateDebut, dateDepart, nuits, montantTotal,
      modePaiement: req.body.modePaiement || "Comptant",
      createdBy: req.user.id,
      suiviPaiements: true,
      paiements: recu ? [{ montant: recu, mode: req.body.modePaiement || "Comptant", par: req.user.id }] : [],
    });
    res.json({ message: "Réservation confirmée." });
  } catch (err) {
    console.error("Erreur confirmation:", err);
    res.status(500).json({ message: "Erreur serveur." });
  }
});

router.patch("/:id/refuser", verifyToken, async (req, res) => {
  try {
    const d = await prendre(req, "refusee");
    if (!d) return res.status(404).json({ message: "Demande expirée ou déjà traitée." });
    res.json({ message: "Demande refusée." });
  } catch (err) {
    res.status(500).json({ message: "Erreur serveur." });
  }
});

export default router;
