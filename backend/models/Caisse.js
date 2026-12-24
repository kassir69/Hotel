// Petite caisse (fonds de secours) et comptage de la caisse des clients
import mongoose from "mongoose";
import Depense from "./Depense.js";

const { ObjectId } = mongoose.Schema.Types;

export const Reglage = mongoose.model("Reglage", new mongoose.Schema({
  cle:     { type: String, unique: true, default: "caisse" },
  fond:    { type: Number, default: 100000 },
  plafond: { type: Number, default: 25000 }, // au-delà : accord de l'admin
  whatsapp: { type: String, default: "" },   // numéro de l'admin, avec l'indicatif
}));

export const Appro = mongoose.model("Appro", new mongoose.Schema({
  montant: { type: Number, required: true, min: 1 },
  par:     { type: ObjectId, ref: "User" },
  le:      { type: Date, default: Date.now },
}));

export const Comptage = mongoose.model("Comptage", new mongoose.Schema({
  par:    { type: ObjectId, ref: "User", required: true },
  depuis: Date,
  le:     { type: Date, default: Date.now },
  attendu: Number,
  compte:  Number,
  ecart:   Number, // négatif = il manque de l'argent
  note:    String,
}));

export const reglages = () =>
  Reglage.findOneAndUpdate({ cle: "caisse" }, {}, { upsert: true, new: true, setDefaultsOnInsert: true });

const total = (lignes) => lignes[0]?.total || 0;

export async function soldePetiteCaisse() {
  const [recu, depense] = await Promise.all([
    Appro.aggregate([{ $group: { _id: null, total: { $sum: "$montant" } } }]),
    Depense.aggregate([
      { $match: { payeePar: "petite_caisse" } },
      { $group: { _id: null, total: { $sum: "$montant" } } },
    ]),
  ]);
  return total(recu) - total(depense);
}
