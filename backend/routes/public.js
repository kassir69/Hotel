// routes/public.js — accessible SANS connexion : ne jamais renvoyer de données clients
import express from "express";
import Chambre, { initialiserChambres } from "../models/Chambre.js";
import Demande, { chambreLibre, enAttente, DELAI_HEURES } from "../models/Demande.js";

const router = express.Router();
const JOUR = 86400000;

// Limite simple contre les abus : 5 demandes par heure et par adresse IP
const essais = new Map();
const tropDeDemandes = (ip) => {
  const maintenant = Date.now();
  const recents = (essais.get(ip) || []).filter(t => maintenant - t < 3600000);
  if (recents.length >= 5) return true;
  essais.set(ip, [...recents, maintenant]);
  return false;
};

const lireDates = (dateDebut, dateDepart) => {
  const format = /^\d{4}-\d{2}-\d{2}$/;
  if (!format.test(dateDebut) || !format.test(dateDepart)) return null;
  const debut = new Date(dateDebut), depart = new Date(dateDepart);
  const nuits = Math.round((depart - debut) / JOUR);
  const hier = Date.now() - 2 * JOUR; // marge pour les fuseaux horaires
  if (!(nuits >= 1 && nuits <= 30) || debut.getTime() < hier || debut.getTime() > Date.now() + 365 * JOUR) return null;
  return { debut, depart, nuits };
};

const chambresLibres = async (debut, depart, filtre = {}) => {
  await initialiserChambres();
  const chambres = await Chambre.find({ active: true, ...filtre }).sort({ numero: 1 });
  const libres = await Promise.all(chambres.map(c => chambreLibre(c.numero, debut, depart)));
  return chambres.filter((_, i) => libres[i]);
};

// GET /api/public/disponibilites?dateDebut=2027-01-05&dateDepart=2027-01-08
router.get("/disponibilites", async (req, res) => {
  try {
    const dates = lireDates(req.query.dateDebut, req.query.dateDepart);
    if (!dates) return res.status(400).json({ message: "Dates invalides (30 nuits maximum)." });
    const types = {};
    for (const c of await chambresLibres(dates.debut, dates.depart)) {
      types[c.type] ||= { type: c.type, prix: c.prix, total: c.prix * dates.nuits };
    }
    res.json({ nuits: dates.nuits, types: Object.values(types) });
  } catch (err) {
    console.error("Erreur disponibilités:", err);
    res.status(500).json({ message: "Erreur serveur." });
  }
});

// POST /api/public/demandes
router.post("/demandes", async (req, res) => {
  try {
    const { type, nom, telephone, dateDebut, dateDepart, site } = req.body;
    if (site) return res.status(400).json({ message: "Demande refusée." }); // champ piège pour les robots
    const dates = lireDates(dateDebut, dateDepart);
    const nomPropre = typeof nom === "string" ? nom.trim() : "";
    const tel = typeof telephone === "string" ? telephone.replace(/[\s().-]/g, "") : "";
    if (!dates || typeof type !== "string" || nomPropre.length < 2 || nomPropre.length > 80)
      return res.status(400).json({ message: "Vérifiez votre nom et vos dates." });
    if (!/^\+\d{8,15}$/.test(tel))
      return res.status(400).json({ message: "Numéro WhatsApp avec l'indicatif, ex. +1 514 123 4567." });
    if (tropDeDemandes(req.ip))
      return res.status(429).json({ message: "Trop de demandes. Réessayez plus tard." });
    if (await Demande.findOne({ ...enAttente(), telephone: tel }))
      return res.status(409).json({ message: "Vous avez déjà une demande en attente." });

    const [chambre] = await chambresLibres(dates.debut, dates.depart, { type });
    if (!chambre) return res.status(409).json({ message: "Plus de chambre de ce type à ces dates." });

    await Demande.create({
      numChambre: chambre.numero, chambreType: chambre.type, prixParNuit: chambre.prix,
      nom: nomPropre, telephone: tel, dateDebut: dates.debut, dateDepart: dates.depart,
      nuits: dates.nuits, montantTotal: chambre.prix * dates.nuits,
      expireLe: new Date(Date.now() + DELAI_HEURES * 3600000),
    });
    res.status(201).json({ message: `Demande envoyée. La réception vous répondra sur WhatsApp sous ${DELAI_HEURES} h.` });
  } catch (err) {
    console.error("Erreur demande en ligne:", err);
    res.status(500).json({ message: "Erreur serveur." });
  }
});

export default router;
