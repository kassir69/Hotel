// Analyse automatique du mois choisi dans les rapports
import { useState, useEffect } from "react";

const API = import.meta.env.VITE_API_URL || "http://localhost:5000";
const STYLES = {
  attention: ["⚠️", "bg-red-50 border-red-200"],
  bon:       ["✅", "bg-green-50 border-green-200"],
  info:      ["ℹ️", "bg-blue-50 border-blue-200"],
};

export default function Analyse({ month, year }) {
  const [data, setData] = useState(null);
  const [erreur, setErreur] = useState("");

  useEffect(() => {
    let actuel = true; // ignore la réponse d'un mois qu'on a déjà quitté
    setData(null); setErreur("");
    fetch(`${API}/api/analyse?month=${month}&year=${year}`, { headers: { Authorization: `Bearer ${localStorage.getItem("token")}` } })
      .then(async r => {
        const d = await r.json();
        if (!r.ok) throw new Error(d.message);
        if (actuel) setData(d);
      })
      .catch(() => { if (actuel) setErreur("Analyse indisponible pour le moment."); });
    return () => { actuel = false; };
  }, [month, year]);

  return (
    <div className="bg-white border border-gray-100 rounded-2xl p-5 shadow-sm space-y-3">
      <h2 className="font-semibold text-gray-800">Analyse du mois</h2>
      {data?.enCours && <p className="text-xs text-gray-400">Mois en cours : comparé aux mêmes jours du mois précédent.</p>}
      {erreur && <p className="text-sm text-red-600">{erreur}</p>}
      {!data && !erreur && <p className="text-sm text-gray-400">Analyse en cours...</p>}
      {data && data.points.length === 0 && <p className="text-sm text-gray-400">Rien à analyser pour ce mois.</p>}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {data?.points.map(p => (
          <div key={p.titre} className={`border rounded-xl p-3 ${STYLES[p.niveau][1]}`}>
            <p className="font-semibold text-sm text-gray-800">{STYLES[p.niveau][0]} {p.titre}</p>
            <p className="text-sm text-gray-700 mt-1">{p.texte}</p>
            {p.conseil && <p className="text-sm text-gray-500 mt-1">👉 {p.conseil}</p>}
          </div>
        ))}
      </div>
    </div>
  );
}
