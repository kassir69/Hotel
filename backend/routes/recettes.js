// routes/recettes.js
import express from "express";
import Recette from "../models/Recette.js";
import Chambre, { initialiserChambres } from "../models/Chambre.js";
import { demandeSur } from "../models/Demande.js";
import { verifyToken } from "../middlewares/auth.js";
import { PREAVIS_JOURS, aujourdhui, jours, suivre, paye, nouveauMontant } from "../models/regles.js";

const router = express.Router();

// POST /api/recettes
router.post("/", verifyToken, async (req, res) => {
  try {
    const { numChambre, nom, telephone, dateDebut, dateDepart, modePaiement, montantRecu } = req.body;
    if (!numChambre || !nom || !telephone || !dateDebut || !dateDepart)
      return res.status(400).json({ message: "Tous les champs sont requis." });

    await initialiserChambres();
    const chambre = await Chambre.findOne({ numero: Number(numChambre), active: true });
    if (!chambre) return res.status(400).json({ message: "Chambre introuvable." });
    if (chambre.etat === "panne")
      return res.status(409).json({ message: `Chambre ${numChambre} en panne.` });

    const debut   = new Date(dateDebut);
    const depart  = new Date(dateDepart);
    const nuits   = Math.max(1, Math.round((depart - debut) / (1000 * 60 * 60 * 24)));
    const montantTotal = chambre.prix * nuits;

    const recu = Number(montantRecu || 0);
    if (!(Number.isInteger(recu) && recu >= 0 && recu <= montantTotal))
      return res.status(400).json({ message: "Le montant reçu doit être entre 0 et le total." });

    // Vérifier que la chambre n'est pas déjà occupée sur cette période
    const conflit = await Recette.findOne({
      numChambre: Number(numChambre),
      dateDebut:  { $lt: depart },
      dateDepart: { $gt: debut },
      annulationTardive: { $ne: true },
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
      suiviPaiements: true,
      paiements: recu ? [{ montant: recu, mode: modePaiement || "Comptant", par: req.user.id }] : [],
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
    const recettes = await Recette.find().populate("paiements.par", "name").sort({ date: -1 });
    res.json(recettes);
  } catch (err) {
    res.status(500).json({ message: "Erreur serveur." });
  }
});

const enPanne = (numero) => Chambre.findOne({ numero, etat: "panne" });

// Retrouve une réservation encore active
async function lire(req, res) {
  const recette = await Recette.findById(req.params.id);
  if (recette && !recette.annulationTardive) return recette;
  res.status(404).json({ message: "Réservation introuvable ou annulée." });
  return null;
}

const echec = (res, err, contexte) => {
  if (err.name === "VersionError")
    return res.status(409).json({ message: "Cette réservation vient d'être modifiée. Actualisez la page." });
  console.error(contexte, err);
  res.status(500).json({ message: "Erreur serveur." });
};

// PATCH /api/recettes/:id/annuler — la réservation est conservée, jamais supprimée
router.patch("/:id/annuler", verifyToken, async (req, res) => {
  try {
    const motif = typeof req.body.motif === "string" ? req.body.motif.trim() : "";
    if (motif.length < 3)
      return res.status(400).json({ message: "Le motif d'annulation est obligatoire." });

    const recette = await lire(req, res);
    if (!recette) return;
    const erreur = req.body.erreurSaisie === true && req.user.role === "admin";
    if (recette.arriveeLe && !erreur)
      return res.status(400).json({ message: "Le client est arrivé : utilisez « Modifier » pour avancer son départ." });

    suivre(recette);
    const verse = paye(recette);
    const aTemps = erreur || jours(aujourdhui(), recette.dateDebut) >= PREAVIS_JOURS;
    recette.motifAnnulation = motif;
    recette.annuleePar = req.user.id;
    recette.annuleeLe = new Date();

    if (aTemps || verse <= 0) {
      recette.annulee = true;
      if (verse > 0)
        recette.paiements.push({ montant: -verse, mode: req.body.mode || recette.modePaiement, par: req.user.id });
    } else {
      // Prévenu trop tard : la somme versée reste dans les recettes
      recette.annulationTardive = true;
      recette.montantTotal = verse;
    }
    await recette.save();
    res.json({ message: "Réservation annulée." });
  } catch (err) { echec(res, err, "Erreur annulation:"); }
});

// POST /api/recettes/:id/paiements — encaisser ou rembourser
router.post("/:id/paiements", verifyToken, async (req, res) => {
  try {
    const recette = await lire(req, res);
    if (!recette) return;
    suivre(recette);
    const reste = recette.montantTotal - paye(recette);
    const montant = Number(req.body.montant);
    if (reste === 0) return res.status(400).json({ message: "Rien à encaisser ni à rembourser." });
    if (!(Number.isInteger(montant) && montant > 0 && montant <= Math.abs(reste)))
      return res.status(400).json({ message: `Montant entre 1 et ${Math.abs(reste)}.` });
    recette.paiements.push({
      montant: reste > 0 ? montant : -montant,
      mode: req.body.mode || "Comptant", par: req.user.id,
    });
    await recette.save();
    res.json({ message: "Enregistré." });
  } catch (err) { echec(res, err, "Erreur paiement:"); }
});

// PATCH /api/recettes/:id/chambre — déplacer le client à cause d'une panne
router.patch("/:id/chambre", verifyToken, async (req, res) => {
  try {
    const motif = typeof req.body.motif === "string" ? req.body.motif.trim().slice(0, 200) : "";
    if (motif.length < 3) return res.status(400).json({ message: "Indiquez la panne." });

    const recette = await lire(req, res);
    if (!recette) return;
    if (recette.departLe) return res.status(400).json({ message: "Le client est déjà parti." });

    const numero = Number(req.body.numChambre);
    const chambre = await Chambre.findOne({ numero, active: true });
    if (!chambre || numero === recette.numChambre)
      return res.status(400).json({ message: "Choisissez une autre chambre." });
    if (chambre.etat === "panne") return res.status(409).json({ message: `Chambre ${numero} en panne.` });

    // Seules les nuits restantes doivent être libres
    const debut = new Date(Math.max(aujourdhui(), recette.dateDebut));
    const conflit = await Recette.findOne({
      _id: { $ne: recette._id }, numChambre: numero,
      dateDebut: { $lt: recette.dateDepart }, dateDepart: { $gt: debut },
      annulationTardive: { $ne: true },
    });
    if (conflit) return res.status(409).json({ message: `Chambre ${numero} déjà réservée sur cette période.` });
    if (await demandeSur(numero, debut, recette.dateDepart))
      return res.status(409).json({ message: `Chambre ${numero} : une demande en ligne est en attente (voir Demandes).` });

    // Les nuits restantes passent au tarif de la nouvelle chambre
    const ancienne = recette.numChambre;
    const ancienMontant = recette.montantTotal;
    const restantes = Math.max(0, jours(debut, recette.dateDepart));
    const ecart = chambre.prix - recette.prixParNuit;
    const offert = ecart > 0 && req.body.offert === true;
    suivre(recette);
    if (!offert && ecart !== 0) {
      recette.montantTotal += ecart * restantes;
      recette.ajustement = (recette.ajustement || 0) - ecart * (recette.nuits - restantes);
      recette.prixParNuit = chambre.prix;
    }
    recette.modifications.push({
      ancienneChambre: ancienne, nouvelleChambre: numero, motif, par: req.user.id,
      ancienMontant, nouveauMontant: recette.montantTotal,
    });
    recette.numChambre = numero;
    recette.chambreType = chambre.type;
    await recette.save();

    // La chambre quittée est en panne
    await Chambre.updateOne(
      { numero: ancienne },
      { etat: "panne", note: motif, etatPar: req.user.id, etatLe: new Date() }
    );
    res.json({ message: `Client déplacé en chambre ${numero}.` });
  } catch (err) { echec(res, err, "Erreur changement de chambre:"); }
});

router.patch("/:id/arrivee", verifyToken, async (req, res) => {
  try {
    const recette = await lire(req, res);
    if (!recette) return;
    if (recette.arriveeLe) return res.status(400).json({ message: "Arrivée déjà enregistrée." });
    if (recette.dateDebut > aujourdhui())
      return res.status(400).json({ message: "La date d'arrivée n'est pas encore atteinte." });
    if (await enPanne(recette.numChambre))
      return res.status(409).json({ message: `Chambre ${recette.numChambre} en panne : réparez-la d'abord.` });
    recette.arriveeLe = new Date();
    recette.arriveePar = req.user.id;
    await recette.save();
    res.json({ message: "Arrivée enregistrée." });
  } catch (err) { echec(res, err, "Erreur arrivée:"); }
});

router.patch("/:id/depart", verifyToken, async (req, res) => {
  try {
    const recette = await lire(req, res);
    if (!recette) return;
    if (!recette.arriveeLe) return res.status(400).json({ message: "Enregistrez d'abord l'arrivée." });
    if (recette.departLe) return res.status(400).json({ message: "Départ déjà enregistré." });

    suivre(recette);
    const motif = typeof req.body.motif === "string" ? req.body.motif.trim() : "";
    if (recette.montantTotal !== paye(recette) && motif.length < 3)
      return res.status(400).json({ message: "Le compte n'est pas soldé : indiquez un motif." });

    // Départ anticipé sans prévenir : la chambre est libérée, le montant ne change pas
    const sortie = new Date(Math.max(aujourdhui(), recette.dateDebut.getTime() + 86400000));
    if (sortie < recette.dateDepart) {
      recette.modifications.push({
        ancienDepart: recette.dateDepart, nouveauDepart: sortie,
        ancienMontant: recette.montantTotal, nouveauMontant: recette.montantTotal,
        motif: "Départ anticipé sans préavis", par: req.user.id,
      });
      recette.dateDepart = sortie;
      recette.nuits = jours(recette.dateDebut, sortie);
    }
    recette.departLe = new Date();
    recette.departPar = req.user.id;
    recette.motifSolde = motif || undefined;
    await recette.save();
    await Chambre.updateOne(
      { numero: recette.numChambre, etat: { $ne: "panne" } },
      { etat: "a_nettoyer", etatPar: req.user.id, etatLe: new Date() }
    );
    res.json({ message: "Départ enregistré." });
  } catch (err) { echec(res, err, "Erreur départ:"); }
});

// PATCH /api/recettes/:id/sejour — prolonger ou raccourcir, avec historique
router.patch("/:id/sejour", verifyToken, async (req, res) => {
  try {
    const motif = typeof req.body.motif === "string" ? req.body.motif.trim() : "";
    if (motif.length < 3)
      return res.status(400).json({ message: "Le motif est obligatoire." });

    const recette = await lire(req, res);
    if (!recette) return;
    if (recette.departLe) return res.status(400).json({ message: "Le client est déjà parti." });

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
      annulationTardive: { $ne: true },
    });
    if (conflit) return res.status(409).json({ message: `Chambre ${recette.numChambre} déjà réservée sur cette période.` });

    if (await demandeSur(recette.numChambre, recette.dateDebut, depart))
      return res.status(409).json({ message: "Une demande en ligne est en attente sur ces dates (voir Demandes)." });

    if (depart > recette.dateDepart && await enPanne(recette.numChambre))
      return res.status(409).json({ message: `Chambre ${recette.numChambre} en panne : impossible de prolonger.` });

    suivre(recette);
    const erreur = req.body.erreurSaisie === true && req.user.role === "admin";
    const montantTotal = nouveauMontant(recette, depart, erreur);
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
    echec(res, err, "Erreur modification séjour:");
  }
});

export default router;
