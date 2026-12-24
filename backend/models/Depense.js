// models/Depense.js
import mongoose from "mongoose";

const depenseSchema = new mongoose.Schema({
  libelle: { type: String, required: true },
  montant: { type: Number, required: true, min: 0 },
  type: { type: String, enum: ["fixe", "autre", "personnalisee"], required: true },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
  date: { type: Date, default: Date.now },
  payeePar: { type: String, enum: ["petite_caisse", "admin"], default: "admin" },
  statut:   { type: String, enum: ["validee", "en_attente", "refusee"], default: "validee" },
  decidePar: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
}, { timestamps: true });

// Les dépenses en attente ou refusées ne comptent nulle part, sauf avec { toutes: true }
const horsComptes = { $nin: ["en_attente", "refusee"] };
depenseSchema.pre(/^find/, function () {
  if (!this.getOptions().toutes) this.where({ statut: horsComptes });
});
depenseSchema.pre("aggregate", function () {
  if (!this.options.toutes) this.pipeline().unshift({ $match: { statut: horsComptes } });
});

export default mongoose.model("Depense", depenseSchema);
