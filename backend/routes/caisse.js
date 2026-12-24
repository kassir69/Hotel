// routes/caisse.js
import express from "express";
import mongoose from "mongoose";
import Recette from "../models/Recette.js";
import Depense from "../models/Depense.js";
import { Appro, Comptage, reglages, soldePetiteCaisse } from "../models/Caisse.js";
import { verifyToken, requireRole } from "../middlewares/auth.js";

const router = express.Router();
const admin = requireRole("admin");
const entier = (v) => (v !== "" && v !== null && Number.isInteger(Number(v)) && Number(v) >= 0 ? Number(v) : null);
const echec = (res, err) => { console.error("Erreur caisse:", err); res.status(500).json({ message: "Erreur serveur." }); };

// Le montant attendu n'est jamais envoyé avant le comptage (comptage « à l'aveugle »)
router.get("/", verifyToken, async (req, res) => {
  try {
    const moi = req.user.role === "admin" ? {} : { createdBy: req.user.id };
    const [{ fond, plafond, whatsapp }, solde, attente, comptages] = await Promise.all([
      reglages(),
      soldePetiteCaisse(),
      Depense.find({ ...moi, statut: "en_attente" }).setOptions({ toutes: true }).populate("createdBy", "name").sort({ date: -1 }),
      Comptage.find(req.user.role === "admin" ? {} : { par: req.user.id }).populate("par", "name").sort({ le: -1 }).limit(30),
    ]);
    res.json({ fond, plafond, whatsapp, solde, attente, comptages });
  } catch (err) { echec(res, err); }
});

router.patch("/reglages", verifyToken, admin, async (req, res) => {
  try {
    const fond = entier(req.body.fond), plafond = entier(req.body.plafond);
    if (!fond || !plafond) return res.status(400).json({ message: "Indiquez le fonds et le plafond." });
    if (plafond >= fond) return res.status(400).json({ message: "Le plafond doit être plus petit que le fonds." });
    const whatsapp = String(req.body.whatsapp || "").replace(/[\s().-]/g, "");
    if (whatsapp && !/^\+\d{8,15}$/.test(whatsapp))
      return res.status(400).json({ message: "Numéro WhatsApp avec l'indicatif, ex. +1 514 123 4567." });
    const r = await reglages();
    r.fond = fond; r.plafond = plafond; r.whatsapp = whatsapp;
    await r.save();
    res.json({ message: "Réglages enregistrés." });
  } catch (err) { echec(res, err); }
});

// L'admin remet de l'argent dans la petite caisse
router.post("/appros", verifyToken, admin, async (req, res) => {
  try {
    const montant = entier(req.body.montant);
    if (!montant) return res.status(400).json({ message: "Montant invalide." });
    await Appro.create({ montant, par: req.user.id });
    res.json({ message: `${montant.toLocaleString("fr-FR")} F ajoutés à la petite caisse.` });
  } catch (err) { echec(res, err); }
});

// Accord ou refus d'une dépense au-dessus du plafond
router.patch("/depenses/:id", verifyToken, admin, async (req, res) => {
  try {
    const { decision } = req.body;
    if (!["validee", "refusee"].includes(decision)) return res.status(400).json({ message: "Décision inconnue." });
    const depense = await Depense.findOne({ _id: req.params.id, statut: "en_attente" }).setOptions({ toutes: true });
    if (!depense) return res.status(404).json({ message: "Dépense déjà traitée." });
    if (decision === "validee" && depense.montant > await soldePetiteCaisse())
      return res.status(409).json({ message: "Pas assez d'argent dans la petite caisse : ajoutez-en d'abord." });
    depense.statut = decision;
    depense.decidePar = req.user.id;
    if (decision === "validee") depense.date = new Date();
    await depense.save();
    res.json({ message: decision === "validee" ? "Dépense acceptée." : "Dépense refusée." });
  } catch (err) { echec(res, err); }
});

// Le réceptionniste compte les espèces : on compare avec les paiements « Comptant » qu'il a saisis
router.post("/comptages", verifyToken, async (req, res) => {
  try {
    const compte = entier(req.body.compte);
    if (compte === null) return res.status(400).json({ message: "Indiquez le montant compté." });
    const dernier = await Comptage.findOne({ par: req.user.id }).sort({ le: -1 });
    const depuis = dernier?.le || new Date(Date.now() - 86400000);
    const le = new Date();
    const lignes = await Recette.aggregate([
      { $unwind: "$paiements" },
      { $match: {
        "paiements.par": new mongoose.Types.ObjectId(req.user.id),
        "paiements.mode": "Comptant",
        "paiements.le": { $gt: depuis, $lte: le },
      } },
      { $group: { _id: null, total: { $sum: "$paiements.montant" } } },
    ]).option({ avecAnnulees: true });
    const attendu = lignes[0]?.total || 0;
    const note = typeof req.body.note === "string" ? req.body.note.trim().slice(0, 200) : "";
    const ecart = compte - attendu;
    await Comptage.create({ par: req.user.id, depuis, le, attendu, compte, ecart, note });
    const f = (n) => `${n.toLocaleString("fr-FR")} F`;
    res.json({
      ecart,
      message: `Attendu : ${f(attendu)}. Compté : ${f(compte)}. ${ecart === 0 ? "La caisse est juste." : ecart < 0 ? `Il manque ${f(-ecart)}.` : `Il y a ${f(ecart)} en trop.`}`,
    });
  } catch (err) { echec(res, err); }
});

export default router;
