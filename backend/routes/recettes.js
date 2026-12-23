// routes/recettes.js
import express from "express";
import Recette from "../models/Recette.js";
import Chambre, { initialiserChambres } from "../models/Chambre.js";
import { demandeSur } from "../models/Demande.js";
import { verifyToken } from "../middlewares/auth.js";

const router = express.Router();

// POST /api/recettes
router.post("/", verifyToken, async (req, res) => {
  try {
    const { numChambre, nom, telephone, dateDebut, dateDepart, modePaiement } = req.body;
    if (!numChambre || !nom || !telephone || !dateDebut || !dateDepart)
      return res.status(400).json({ message: "Tous les champs sont requis." });

    await initialiserChambres();
    const chambre = await Chambre.findOne({ numero: Number(numChambre), active: true });
    if (!chambre) return res.status(400).json({ message: "Chambre introuvable." });

    const debut   = new Date(dateDebut);
    const depart  = new Date(dateDepart);
    const nuits   = Math.max(1, Math.round((depart - debut) / (1000 * 60 * 60 * 24)));
    const montantTotal = chambre.prix * nuits;

    // Vérifier que la chambre n'est pas déjà occupée sur cette période
    const conflit = await Recette.findOne({
      numChambre: Number(numChambre),
      dateDebut:  { $lt: depart },
      dateDepart: { $gt: debut },
    });
    if (conflit) return res.status(409).json({ message: `Chambre ${numChambre} déjà occupée sur cette période.` });

    if (await demandeSur(Number(numChambre), debut, depart))
      return res.status(409).json({ message: `Chambre ${numChambre} : une demande en ligne est en attente (voir Demandes).` });

    const recette = await Recette.create({
      numChambre: Number(numChambre),
      chambreType: chambre.type,
      prixParNuit: chambre.prix,
      nom, telephone, dateDebut: debut, dateDepart: depart,
      nuits, montantTotal,
      modePaiement: modePaiement || "Comptant",
      createdBy: req.user.id,
    });

    res.status(201).json(recette);
  } catch (err) {
    console.error("Erreur recette:", err);
    res.status(500).json({ message: "Erreur serveur." });
  }
});

// GET /api/recettes
router.get("/", verifyToken, async (req, res) => {
  try {
    const recettes = await Recette.find().sort({ date: -1 });
    res.json(recettes);
  } catch (err) {
    res.status(500).json({ message: "Erreur serveur." });
  }
});

// PATCH /api/recettes/:id/annuler — la réservation est conservée, jamais supprimée
router.patch("/:id/annuler", verifyToken, async (req, res) => {
  try {
    const motif = typeof req.body.motif === "string" ? req.body.motif.trim() : "";
    if (motif.length < 3)
      return res.status(400).json({ message: "Le motif d'annulation est obligatoire." });

    const recette = await Recette.findByIdAndUpdate(
      req.params.id,
      { annulee: true, motifAnnulation: motif, annuleePar: req.user.id, annuleeLe: new Date() },
      { new: true }
    );
    if (!recette) return res.status(404).json({ message: "Réservation introuvable ou déjà annulée." });
    res.json({ message: "Réservation annulée." });
  } catch (err) {
    console.error("Erreur annulation:", err);
    res.status(500).json({ message: "Erreur serveur." });
  }
});

// PATCH /api/recettes/:id/sejour — prolonger ou raccourcir, avec historique
router.patch("/:id/sejour", verifyToken, async (req, res) => {
  try {
    const motif = typeof req.body.motif === "string" ? req.body.motif.trim() : "";
    if (motif.length < 3)
      return res.status(400).json({ message: "Le motif est obligatoire." });

    const recette = await Recette.findById(req.params.id);
    if (!recette) return res.status(404).json({ message: "Réservation introuvable ou annulée." });

    const depart = new Date(req.body.dateDepart);
    const nuits  = Math.round((depart - recette.dateDebut) / (1000 * 60 * 60 * 24));
    if (!(nuits >= 1))
      return res.status(400).json({ message: "La date de départ doit être après la date d'arrivée." });
    if (depart.getTime() === recette.dateDepart.getTime())
      return res.status(400).json({ message: "La date de départ n'a pas changé." });

    const conflit = await Recette.findOne({
      _id:        { $ne: recette._id },
      numChambre: recette.numChambre,
      dateDebut:  { $lt: depart },
      dateDepart: { $gt: recette.dateDebut },
    });
    if (conflit) return res.status(409).json({ message: `Chambre ${recette.numChambre} déjà réservée sur cette période.` });

    if (await demandeSur(recette.numChambre, recette.dateDebut, depart))
      return res.status(409).json({ message: "Une demande en ligne est en attente sur ces dates (voir Demandes)." });

    const montantTotal = recette.prixParNuit * nuits;
    recette.modifications.push({
      ancienDepart: recette.dateDepart, nouveauDepart: depart,
      ancienMontant: recette.montantTotal, nouveauMontant: montantTotal,
      motif, par: req.user.id,
    });
    recette.dateDepart = depart;
    recette.nuits = nuits;
    recette.montantTotal = montantTotal;
    await recette.save();

    res.json({ message: "Séjour modifié." });
  } catch (err) {
    console.error("Erreur modification séjour:", err);
    res.status(500).json({ message: "Erreur serveur." });
  }
});

export default router;
