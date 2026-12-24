// models/Chambre.js
import mongoose from "mongoose";
import { CHAMBRES } from "./Recette.js";

const chambreSchema = new mongoose.Schema({
  numero: { type: Number, required: true, unique: true, min: 1 },
  type:   { type: String, required: true, trim: true },
  prix:   { type: Number, required: true, min: 0 },
  active: { type: Boolean, default: true },
  etat:    { type: String, enum: ["propre", "a_nettoyer", "panne"], default: "propre" },
  note:    { type: String, trim: true }, // description de la panne
  etatPar: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
  etatLe:  { type: Date },
}, { timestamps: true });

const Chambre = mongoose.model("Chambre", chambreSchema);

// Au premier démarrage, on reprend les chambres qui étaient écrites dans le code
export async function initialiserChambres() {
  if (await Chambre.countDocuments()) return;
  try {
    await Chambre.insertMany(CHAMBRES.map(c => ({ numero: c.num, type: c.type, prix: c.prix })));
  } catch (err) {
    if (err.code !== 11000) throw err; // déjà créées par une autre requête
  }
}

// Colonnes du rapport : types actifs + types présents dans les réservations du mois
export async function typesDeChambres(recettes = []) {
  await initialiserChambres();
  const actives = await Chambre.find({ active: true }).sort({ createdAt: 1, _id: 1 });
  return [...new Set([...actives.map(c => c.type), ...recettes.map(r => r.chambreType)])];
}

export default Chambre;
