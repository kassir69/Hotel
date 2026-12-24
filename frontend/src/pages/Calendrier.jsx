// pages/Calendrier.jsx
import { useState, useEffect } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";

const API = import.meta.env.VITE_API_URL || "http://localhost:5000";
const MOIS = ["Janvier","Février","Mars","Avril","Mai","Juin","Juillet","Août","Septembre","Octobre","Novembre","Décembre"];
const JOURS = ["D","L","M","M","J","V","S"];

const iso = (a, m, j) => `${a}-${String(m).padStart(2, "0")}-${String(j).padStart(2, "0")}`;
const date = (d) => new Date(d).toLocaleDateString("fr-FR", { timeZone: "UTC" });

export default function Calendrier() {
  const now = new Date();
  const aujourdhui = iso(now.getFullYear(), now.getMonth() + 1, now.getDate());
  const [month, setMonth] = useState(now.getMonth() + 1);
  const [year, setYear] = useState(now.getFullYear());
  const [chambres, setChambres] = useState([]);
  const [reservations, setReservations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [erreur, setErreur] = useState("");
  const [choisie, setChoisie] = useState(null);

  useEffect(() => {
    const headers = { Authorization: `Bearer ${localStorage.getItem("token")}` };
    const lire = async (url) => {
      const res = await fetch(`${API}${url}`, { headers });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message);
      return data;
    };
    Promise.all([lire("/api/chambres"), lire("/api/recettes"), lire("/api/demandes")])
      .then(([c, r, d]) => { setChambres(c); setReservations([...r.filter(x => !x.annulationTardive), ...d.map(x => ({ ...x, enAttente: true }))]); })
      .catch(err => setErreur(err.message))
      .finally(() => setLoading(false));
  }, []);

  const changerMois = (pas) => {
    const d = new Date(year, month - 1 + pas, 1);
    setMonth(d.getMonth() + 1); setYear(d.getFullYear()); setChoisie(null);
  };

  const jours = Array.from({ length: new Date(year, month, 0).getDate() }, (_, i) => i + 1);

  // Une nuit est prise si arrivée <= jour < départ
  const resaDe = (numero, jour) => {
    const d = iso(year, month, jour);
    return reservations.find(r => r.numChambre === numero && r.dateDebut.slice(0, 10) <= d && d < r.dateDepart.slice(0, 10));
  };

  // Chambres en service + chambres retirées qui ont une réservation ce mois-ci
  const connues = new Set(chambres.map(c => c.numero));
  const retirees = [...new Map(reservations
    .filter(r => !connues.has(r.numChambre) && jours.some(j => resaDe(r.numChambre, j)))
    .map(r => [r.numChambre, { numero: r.numChambre, type: r.chambreType }])).values()];
  const lignes = [...chambres, ...retirees].sort((a, b) => a.numero - b.numero);

  return (
    <div className="p-6 space-y-5">
      <div>
        <h1 className="font-display text-2xl text-gray-800 font-bold">Calendrier des chambres</h1>
        <p className="text-gray-400 text-sm mt-1">Cliquez sur une case colorée pour voir la réservation</p>
      </div>

      <div className="flex items-center justify-between flex-wrap gap-3">
        <div className="flex items-center gap-3 bg-white border border-gray-100 rounded-2xl px-4 py-3 shadow-sm">
          <button onClick={() => changerMois(-1)} className="text-gray-400 hover:text-primary"><ChevronLeft size={18} /></button>
          <span className="font-semibold text-gray-800 text-sm min-w-[130px] text-center">{MOIS[month - 1]} {year}</span>
          <button onClick={() => changerMois(1)} className="text-gray-400 hover:text-primary"><ChevronRight size={18} /></button>
        </div>
        <div className="flex gap-4 text-xs text-gray-600">
          <span className="flex items-center gap-1.5"><i className="w-3 h-3 rounded bg-white border border-gray-300" /> Libre</span>
          <span className="flex items-center gap-1.5"><i className="w-3 h-3 rounded bg-primary" /> Occupée</span>
          <span className="flex items-center gap-1.5"><i className="w-3 h-3 rounded bg-yellow-400" /> Réservée</span>
          <span className="flex items-center gap-1.5"><i className="w-3 h-3 rounded bg-blue-400" /> En attente</span>
        </div>
      </div>

      {erreur && <p className="text-red-600 text-sm">{erreur}</p>}

      {choisie && (
        <div className="bg-white border border-secondary/30 rounded-2xl p-4 shadow-sm flex items-start justify-between gap-4">
          <div className="text-sm text-gray-700">
            <p className="font-bold text-primary">{choisie.nom} — chambre #{choisie.numChambre}</p>
            <p>Du {date(choisie.dateDebut)} au {date(choisie.dateDepart)} ({choisie.nuits} nuit{choisie.nuits > 1 ? "s" : ""})</p>
            <p>{choisie.montantTotal?.toLocaleString("fr-FR")} FCFA — {choisie.enAttente ? "Demande en ligne en attente" : choisie.modePaiement} — {choisie.telephone}</p>
          </div>
          <button onClick={() => setChoisie(null)} className="text-gray-400 text-sm">Fermer</button>
        </div>
      )}

      {loading ? <p className="text-gray-400 text-sm">Chargement...</p> : (
        <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-x-auto">
          <table className="border-separate border-spacing-0 text-xs">
            <thead>
              <tr>
                <th className="sticky left-0 z-10 bg-white px-3 py-2 text-left min-w-[120px] border-b border-gray-100">Chambre</th>
                {jours.map(j => (
                  <th key={j} className={`min-w-[28px] py-2 text-center border-b border-gray-100 ${iso(year, month, j) === aujourdhui ? "bg-yellow-50 text-primary" : "text-gray-500"}`}>
                    <div className="font-normal text-[10px]">{JOURS[new Date(year, month - 1, j).getDay()]}</div>{j}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {lignes.map(c => (
                <tr key={c.numero}>
                  <td className="sticky left-0 z-10 bg-white px-3 py-1.5 border-b border-gray-50 whitespace-nowrap">
                    <span className="font-bold text-primary">#{c.numero}</span>
                    <span className="block text-[10px] text-gray-400">{c.type}</span>
                    {c.etat === "panne" && <span className="block text-[10px] font-bold text-red-600">En panne</span>}
                  </td>
                  {jours.map(j => {
                    const r = resaDe(c.numero, j);
                    const future = r && r.dateDebut.slice(0, 10) > aujourdhui;
                    return (
                      <td key={j} className={`p-0.5 border-b border-gray-50 ${iso(year, month, j) === aujourdhui ? "bg-yellow-50" : ""}`}>
                        {r && (
                          <button onClick={() => setChoisie(r)} title={r.nom} aria-label={`${r.nom}, chambre ${c.numero}, jour ${j}`}
                            className={`block w-full h-7 rounded ${r.enAttente ? "bg-blue-400 hover:bg-blue-500" : future ? "bg-yellow-400 hover:bg-yellow-500" : "bg-primary hover:bg-red-900"}`} />
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
