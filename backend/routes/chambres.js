// routes/chambres.js
import express from "express";
import Chambre, { initialiserChambres } from "../models/Chambre.js";
import Recette from "../models/Recette.js";
import { demandeSur } from "../models/Demande.js";
import { verifyToken, requireRole } from "../middlewares/auth.js";

const router = express.Router();

const lire = (body) => ({
  type: typeof body.type === "string" ? body.type.trim() : "",
  prix: Number(body.prix),
});
const valide = ({ type, prix }) => type !== "" && Number.isFinite(prix) && prix > 0;

// GET /api/chambres
router.get("/", verifyToken, async (req, res) => {
  try {
    await initialiserChambres();
    res.json(await Chambre.find({ active: true }).sort({ numero: 1 }));
  } catch (err) {
    console.error("Erreur chambres:", err);
    res.status(500).json({ message: "Erreur serveur." });
  }
});

// POST /api/chambres — ajouter (ou remettre en service)
router.post("/", verifyToken, requireRole("admin"), async (req, res) => {
  try {
    await initialiserChambres();
    const numero = Number(req.body.numero);
    const data = lire(req.body);
    if (!Number.isInteger(numero) || numero < 1 || !valide(data))
      return res.status(400).json({ message: "Numéro, type et tarif sont obligatoires." });

    const existante = await Chambre.findOne({ numero });
    if (existante?.active)
      return res.status(409).json({ message: `La chambre ${numero} existe déjà.` });

    await Chambre.findOneAndUpdate({ numero }, { ...data, active: true }, { upsert: true });
    await Chambre.updateMany({ type: data.type }, { prix: data.prix }); // un tarif par type
    res.status(201).json({ message: `Chambre ${numero} ajoutée.` });
  } catch (err) {
    console.error("Erreur ajout chambre:", err);
    res.status(500).json({ message: "Erreur serveur." });
  }
});

// PATCH /api/chambres/:id/etat — propre, à nettoyer ou en panne (tout le personnel)
router.patch("/:id/etat", verifyToken, async (req, res) => {
  try {
    const { etat } = req.body;
    const note = typeof req.body.note === "string" ? req.body.note.trim().slice(0, 200) : "";
    if (!["propre", "a_nettoyer", "panne"].includes(etat))
      return res.status(400).json({ message: "État inconnu." });
    if (etat === "panne" && note.length < 3)
      return res.status(400).json({ message: "Décrivez la panne." });

    const chambre = await Chambre.findByIdAndUpdate(
      req.params.id,
      { etat, note: etat === "panne" ? note : "", etatPar: req.user.id, etatLe: new Date() },
      { new: true }
    );
    if (!chambre) return res.status(404).json({ message: "Chambre introuvable." });

    let avertissement;
    if (etat === "panne" && await Recette.findOne({
      numChambre: chambre.numero, dateDepart: { $gt: new Date() },
      departLe: null, annulationTardive: { $ne: true },
    }))
      avertissement = `Attention : la chambre ${chambre.numero} a une réservation en cours ou à venir. Prévenez le client.`;
    res.json({ message: "État mis à jour.", avertissement });
  } catch (err) {
    console.error("Erreur état chambre:", err);
    res.status(500).json({ message: "Erreur serveur." });
  }
});

// PATCH /api/chambres/:id — changer le type ou le tarif
router.patch("/:id", verifyToken, requireRole("admin"), async (req, res) => {
  try {
    const data = lire(req.body);
    if (!valide(data)) return res.status(400).json({ message: "Type et tarif sont obligatoires." });
    const chambre = await Chambre.findByIdAndUpdate(req.params.id, data, { new: true });
    if (!chambre) return res.status(404).json({ message: "Chambre introuvable." });
    await Chambre.updateMany({ type: data.type }, { prix: data.prix });
    res.json({ message: "Chambre mise à jour." });
  } catch (err) {
    console.error("Erreur modification chambre:", err);
    res.status(500).json({ message: "Erreur serveur." });
  }
});

// PATCH /api/chambres/:id/retirer — retirée du service, jamais effacée
router.patch("/:id/retirer", verifyToken, requireRole("admin"), async (req, res) => {
  try {
    const chambre = await Chambre.findById(req.params.id);
    if (!chambre) return res.status(404).json({ message: "Chambre introuvable." });
    const aVenir = await Recette.findOne({ numChambre: chambre.numero, dateDepart: { $gt: new Date() }, annulationTardive: { $ne: true } });
    if (aVenir || await demandeSur(chambre.numero, new Date(), new Date(8640000000000000)))
      return res.status(409).json({ message: `La chambre ${chambre.numero} a une réservation en cours ou à venir.` });
    chambre.active = false;
    await chambre.save();
    res.json({ message: `Chambre ${chambre.numero} retirée.` });
  } catch (err) {
    console.error("Erreur retrait chambre:", err);
    res.status(500).json({ message: "Erreur serveur." });
  }
});

export default router;
