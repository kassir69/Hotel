// routes/depenses.js
import express from "express";
import Depense from "../models/Depense.js";
import { reglages, soldePetiteCaisse } from "../models/Caisse.js";
import { verifyToken, requireRole } from "../middlewares/auth.js";

const router = express.Router();

// POST /api/depenses/bulk
router.post("/bulk", verifyToken, async (req, res) => {
  try {
    const { depenses } = req.body;
    if (!Array.isArray(depenses) || depenses.length === 0)
      return res.status(400).json({ message: "Aucune dépense reçue." });

    // On ne reprend que les champs autorisés ; la réception paie avec la petite caisse
    const admin = req.user.role === "admin";
    const { plafond, whatsapp } = await reglages();
    const depensesAEnregistrer = depenses
      .filter(d => Number(d.montant) > 0)
      .map(d => ({
        libelle: d.libelle, montant: Number(d.montant), type: d.type, createdBy: req.user.id,
        payeePar: admin ? "admin" : "petite_caisse",
        statut: !admin && Number(d.montant) > plafond ? "en_attente" : "validee",
      }));

    if (depensesAEnregistrer.length === 0)
      return res.status(400).json({ message: "Aucune dépense avec un montant > 0." });
    if (!admin && depensesAEnregistrer.some(d => d.type === "fixe"))
      return res.status(403).json({ message: "Les charges fixes sont payées par l'admin." });

    if (!admin) {
      const aPayer = depensesAEnregistrer.filter(d => d.statut === "validee").reduce((s, d) => s + d.montant, 0);
      const solde = await soldePetiteCaisse();
      if (aPayer > solde)
        return res.status(409).json({ message: `Petite caisse insuffisante : il reste ${solde.toLocaleString("fr-FR")} F.` });
    }

    const created = await Depense.insertMany(depensesAEnregistrer);
    const enAttente = created.filter(d => d.statut === "en_attente");
    const attente = enAttente.length;
    // Message tout prêt pour prévenir l'admin
    const texte = "Hôtel Appolon : j'ai besoin de votre accord pour " +
      enAttente.map(d => `${d.libelle} (${d.montant.toLocaleString("fr-FR")} F)`).join(", ") +
      ". Voir la page Caisse de l'application.";
    res.status(201).json({
      lienWhatsapp: attente && whatsapp ? `https://wa.me/${whatsapp.slice(1)}?text=${encodeURIComponent(texte)}` : null,
      message: `${created.length - attente} dépense(s) enregistrée(s).` +
        (attente ? ` ${attente} en attente de l'accord de l'admin (au-dessus de ${plafond.toLocaleString("fr-FR")} F).` : ""),
    });
  } catch (err) {
    console.error("Erreur bulk depenses:", err);
    res.status(500).json({ message: "Erreur serveur." });
  }
});

// GET /api/depenses
router.get("/", verifyToken, async (req, res) => {
  try {
    const { month, year } = req.query;
    let filter = {};
    if (month && year) {
      const debut = new Date(year, month - 1, 1);
      const fin   = new Date(year, month, 1);
      filter.date = { $gte: debut, $lt: fin };
    }
    // Réceptionniste voit seulement ses dépenses, admin voit tout
    if (req.user.role !== "admin") filter.createdBy = req.user.id;

    const depenses = await Depense.find(filter)
      .populate("createdBy", "name")
      .sort({ date: -1 });
    res.json(depenses);
  } catch (err) {
    res.status(500).json({ message: "Erreur serveur." });
  }
});

// PATCH /api/depenses/:id — modifier (admin seulement)
router.patch("/:id", verifyToken, requireRole("admin"), async (req, res) => {
  try {
    const { libelle, montant, type } = req.body;
    const updates = {};
    if (libelle) updates.libelle = libelle;
    if (montant !== undefined) updates.montant = montant;
    if (type) updates.type = type;

    const depense = await Depense.findByIdAndUpdate(req.params.id, updates, { new: true });
    if (!depense) return res.status(404).json({ message: "Dépense introuvable." });
    res.json({ message: "Dépense mise à jour.", depense });
  } catch (err) {
    res.status(500).json({ message: "Erreur serveur." });
  }
});

// DELETE /api/depenses/:id — supprimer (admin seulement)
router.delete("/:id", verifyToken, requireRole("admin"), async (req, res) => {
  try {
    await Depense.findByIdAndDelete(req.params.id);
    res.json({ message: "Dépense supprimée." });
  } catch (err) {
    res.status(500).json({ message: "Erreur serveur." });
  }
});

export default router;
