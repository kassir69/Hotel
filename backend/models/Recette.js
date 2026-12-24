// models/Recette.js
import mongoose from "mongoose";

export const CHAMBRES = [
  { num: 3,  type: "Studio Climatisé",          prix: 12000 },
  { num: 4,  type: "Studio Climatisé",          prix: 12000 },
  { num: 5,  type: "Studio Climatisé",          prix: 12000 },
  { num: 1,  type: "Studio Ventilé",            prix: 7000  },
  { num: 2,  type: "Studio Ventilé",            prix: 7000  },
  { num: 6,  type: "Studio Ventilé",            prix: 7000  },
  { num: 7,  type: "Grande Chambre Climatisée", prix: 10000 },
  { num: 10, type: "Grande Chambre Climatisée", prix: 10000 },
  { num: 11, type: "Grande Chambre Ventilée",   prix: 7000  },
  { num: 14, type: "Grande Chambre Ventilée",   prix: 7000  },
  { num: 8,  type: "Petite Chambre Climatisée", prix: 8000  },
  { num: 9,  type: "Petite Chambre Climatisée", prix: 8000  },
  { num: 12, type: "Petite Chambre Ventilée",   prix: 5000  },
  { num: 13, type: "Petite Chambre Ventilée",   prix: 5000  },
];

const recetteSchema = new mongoose.Schema({
  numChambre:   { type: Number, required: true },
  chambreType:  { type: String, required: true },
  prixParNuit:  { type: Number, required: true },
  nom:          { type: String, required: true },
  telephone:    { type: String, required: true },
  dateDebut:    { type: Date,   required: true },
  dateDepart:   { type: Date,   required: true },
  nuits:        { type: Number, required: true },
  montantTotal: { type: Number, required: true },
  modePaiement: { type: String, default: "Comptant" },
  createdBy:    { type: mongoose.Schema.Types.ObjectId, ref: "User" },
  date:         { type: Date, default: Date.now },
  annulee:          { type: Boolean, default: false },
  motifAnnulation:  { type: String },
  annuleePar:       { type: mongoose.Schema.Types.ObjectId, ref: "User" },
  annuleeLe:        { type: Date },
  suiviPaiements:    { type: Boolean, default: false },
  paiements: [{
    montant: { type: Number, required: true }, // négatif = remboursement
    mode:    String,
    par:     { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    le:      { type: Date, default: Date.now },
  }],
  arriveeLe:         { type: Date },
  arriveePar:        { type: mongoose.Schema.Types.ObjectId, ref: "User" },
  departLe:          { type: Date },
  departPar:         { type: mongoose.Schema.Types.ObjectId, ref: "User" },
  motifSolde:        { type: String },
  // écart de prix des nuits passées dans une autre chambre
  ajustement:        { type: Number, default: 0 },
  annulationTardive: { type: Boolean, default: false }, // somme gardée, chambre libérée
  modifications: [{
    ancienneChambre: Number,
    nouvelleChambre: Number,
    ancienDepart:  Date,
    nouveauDepart: Date,
    ancienMontant: Number,
    nouveauMontant: Number,
    motif: String,
    par:   { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    le:    { type: Date, default: Date.now },
  }],
}, { timestamps: true, optimisticConcurrency: true });

// Les réservations annulées sont ignorées partout (recettes, rapports, disponibilités),
// sauf si on demande explicitement { avecAnnulees: true }.
recetteSchema.pre(/^find/, function () {
  if (!this.getOptions().avecAnnulees) this.where({ annulee: { $ne: true } });
});
recetteSchema.pre("aggregate", function () {
  if (!this.options.avecAnnulees) this.pipeline().unshift({ $match: { annulee: { $ne: true } } });
});

export default mongoose.model("Recette", recetteSchema);
