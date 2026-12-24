// Ce que le réceptionniste doit savoir en prenant son service
import { useState, useEffect } from "react";
import { Link } from "react-router-dom";

const API = import.meta.env.VITE_API_URL || "http://localhost:5000";
const paye = (r) => r.suiviPaiements ? r.paiements.reduce((s, p) => s + p.montant, 0) : r.montantTotal;
const aujourdhui = () => {
  const d = new Date();
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
};

function Bloc({ titre, couleur, vide, lignes, lien }) {
  return (
    <Link to={lien} className={`block rounded-2xl border p-4 ${lignes.length ? couleur : "border-gray-100 bg-white"}`}>
      <h3 className="font-semibold text-sm text-gray-800 mb-2">{titre} ({lignes.length})</h3>
      {lignes.length === 0 ? <p className="text-sm text-gray-400">{vide}</p> : (
        <ul className="text-sm text-gray-700 space-y-1">{lignes.map(([cle, texte]) => <li key={cle}>{texte}</li>)}</ul>
      )}
    </Link>
  );
}

export default function SituationChambres() {
  const [donnees, setDonnees] = useState(null);

  useEffect(() => {
    const headers = { Authorization: `Bearer ${localStorage.getItem("token")}` };
    const charger = () =>
      Promise.all(["chambres", "recettes"].map(u => fetch(`${API}/api/${u}`, { headers }).then(r => r.json())))
        .then(([chambres, resas]) => { if (Array.isArray(chambres) && Array.isArray(resas)) setDonnees({ chambres, resas }); })
        .catch(console.error);
    charger();
    const minuteur = setInterval(charger, 30000);
    return () => clearInterval(minuteur);
  }, []);

  if (!donnees) return null;
  const jour = aujourdhui();
  const actives = donnees.resas.filter(r => !r.annulationTardive && !r.departLe);
  const chambre = (c) => [c._id, `Chambre ${c.numero}`];
  const reste = (r) => {
    const s = r.montantTotal - paye(r);
    return s > 0 ? ` — reste ${s.toLocaleString("fr-FR")} F` : s < 0 ? ` — à rendre ${(-s).toLocaleString("fr-FR")} F` : "";
  };
  const client = (r) => [r._id, `Ch. ${r.numChambre} — ${r.nom}${reste(r)}`];

  return (
    <div>
      <h2 className="text-xs font-semibold text-gray-400 uppercase tracking-wider mb-3">Les chambres</h2>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <Bloc titre="🟡 À nettoyer" couleur="border-yellow-300 bg-yellow-50" lien="/etat-chambres" vide="Aucune"
          lignes={donnees.chambres.filter(c => c.etat === "a_nettoyer").map(chambre)} />
        <Bloc titre="🔴 En panne" couleur="border-red-300 bg-red-50" lien="/etat-chambres" vide="Aucune"
          lignes={donnees.chambres.filter(c => c.etat === "panne").map(c => [c._id, `Chambre ${c.numero} : ${c.note}`])} />
        <Bloc titre="Arrivées attendues" couleur="border-green-200 bg-green-50" lien="/recettes" vide="Aucune"
          lignes={actives.filter(r => !r.arriveeLe && r.dateDebut.slice(0, 10) === jour).map(client)} />
        <Bloc titre="Départs prévus" couleur="border-blue-200 bg-blue-50" lien="/recettes" vide="Aucun"
          lignes={actives.filter(r => r.arriveeLe && r.dateDepart.slice(0, 10) <= jour).map(client)} />
      </div>
    </div>
  );
}
