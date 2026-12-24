// État des chambres : propre, à nettoyer ou en panne
import { useState, useEffect } from "react";
import { erreur as signaler, informer, demander } from "../dialogue.jsx";

const API = import.meta.env.VITE_API_URL || "http://localhost:5000";
const ETATS = {
  propre:     { label: "Propre",     carte: "border-green-200 bg-green-50",   texte: "text-green-700",  bouton: "bg-green-600" },
  a_nettoyer: { label: "À nettoyer", carte: "border-yellow-300 bg-yellow-50", texte: "text-yellow-700", bouton: "bg-yellow-500" },
  panne:      { label: "En panne",   carte: "border-red-300 bg-red-50",       texte: "text-red-700",    bouton: "bg-red-600" },
};

export default function EtatChambres() {
  const [chambres, setChambres] = useState([]);
  const [occupants, setOccupants] = useState({});
  const [erreur, setErreur] = useState("");
  const headers = { Authorization: `Bearer ${localStorage.getItem("token")}` };

  const charger = async () => {
    try {
      const [c, r] = await Promise.all(["chambres", "recettes"].map(u => fetch(`${API}/api/${u}`, { headers }).then(x => x.json())));
      if (!Array.isArray(c) || !Array.isArray(r)) throw new Error("Impossible de charger les chambres.");
      const jour = new Date().toISOString().slice(0, 10);
      setChambres(c);
      setOccupants(Object.fromEntries(r
        .filter(x => !x.annulationTardive && !x.departLe && x.dateDebut.slice(0, 10) <= jour && (x.arriveeLe || x.dateDepart.slice(0, 10) > jour))
        .map(x => [x.numChambre, x.nom])));
      setErreur("");
    } catch (err) { setErreur(err.message); }
  };

  useEffect(() => {
    charger();
    const minuteur = setInterval(charger, 30000);
    return () => clearInterval(minuteur);
  }, []);

  const changer = async (c, etat) => {
    let note = "";
    if (etat === "panne") {
      note = await demander("Quelle est la panne ?", { titre: `Chambre ${c.numero} en panne`, saisie: "Ex. : la climatisation ne marche plus" });
      if (!note) return;
    }
    const res = await fetch(`${API}/api/chambres/${c._id}/etat`, {
      method: "PATCH", headers: { ...headers, "Content-Type": "application/json" }, body: JSON.stringify({ etat, note }),
    });
    const data = await res.json();
    if (!res.ok) signaler(data.message);
    else if (data.avertissement) informer(data.avertissement, "Attention");
    charger();
  };

  const compte = (etat) => chambres.filter(c => (c.etat || "propre") === etat).length;

  return (
    <div className="p-4 md:p-6 space-y-5">
      <div>
        <h1 className="font-display text-2xl text-gray-800 font-bold">État des chambres</h1>
        <p className="text-gray-400 text-sm mt-1">
          {compte("propre")} propre(s) — {compte("a_nettoyer")} à nettoyer — {compte("panne")} en panne
        </p>
      </div>
      {erreur && <p className="text-red-600 text-sm">{erreur}</p>}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
        {chambres.map(c => {
          const etat = c.etat || "propre";
          return (
            <div key={c._id} className={`rounded-2xl border-2 p-4 space-y-3 ${ETATS[etat].carte}`}>
              <div className="flex justify-between gap-3">
                <p className="font-bold text-primary text-lg">#{c.numero}</p>
                <p className={`font-bold text-sm ${ETATS[etat].texte}`}>{ETATS[etat].label}</p>
              </div>
              <p className="text-xs text-gray-500">{c.type}</p>
              <p className="text-sm text-gray-700">{occupants[c.numero] ? `Occupée par ${occupants[c.numero]}` : "Libre"}</p>
              {etat === "panne" && c.note && <p className="text-sm text-red-700">Panne : {c.note}</p>}
              <div className="flex gap-2 flex-wrap">
                {Object.entries(ETATS).filter(([k]) => k !== etat).map(([k, e]) => (
                  <button key={k} onClick={() => changer(c, k)} className={`${e.bouton} text-white text-sm font-semibold px-3 py-2 rounded-lg`}>
                    {e.label}
                  </button>
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
