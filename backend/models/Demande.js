// models/Demande.js — demande de réservation faite en ligne.
// Séparée des réservations : elle ne compte dans les recettes qu'après confirmation.
import mongoose from "mongoose";
import Recette from "./Recette.js";
import Chambre from "./Chambre.js";

export const DELAI_HEURES = 24;

const demandeSchema = new mongoose.Schema({
  numChambre:   { type: Number, required: true },
  chambreType:  { type: String, required: true },
  prixParNuit:  { type: Number, required: true },
  nom:          { type: String, required: true },
  telephone:    { type: String, required: true },
  dateDebut:    { type: Date, required: true },
  dateDepart:   { type: Date, required: true },
  nuits:        { type: Number, required: true },
  montantTotal: { type: Number, required: true },
  statut:       { type: String, enum: ["en_attente", "confirmee", "refusee"], default: "en_attente" },
  expireLe:     { type: Date, required: true },
  traiteePar:   { type: mongoose.Schema.Types.ObjectId, ref: "User" },
  traiteeLe:    { type: Date },
}, { timestamps: true });

const Demande = mongoose.model("Demande", demandeSchema);

// Demandes qui bloquent encore une chambre
export const enAttente = () => ({ statut: "en_attente", expireLe: { $gt: new Date() } });

const chevauche = (numChambre, debut, depart) =>
  ({ numChambre, dateDebut: { $lt: depart }, dateDepart: { $gt: debut } });

export const demandeSur = (numChambre, debut, depart) =>
  Demande.findOne({ ...enAttente(), ...chevauche(numChambre, debut, depart) });

export async function chambreLibre(numChambre, debut, depart) {
  if (await Chambre.findOne({ numero: numChambre, etat: "panne" })) return false;
  if (await Recette.findOne({ ...chevauche(numChambre, debut, depart), annulationTardive: { $ne: true } })) return false;
  return !(await demandeSur(numChambre, debut, depart));
}

export default Demande;
