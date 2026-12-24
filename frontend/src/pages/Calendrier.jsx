// pages/Calendrier.jsx
import { useState, useEffect } from "react";
import { useNavigate, Link } from "react-router-dom";
import { ChevronLeft, ChevronRight } from "lucide-react";

const API = import.meta.env.VITE_API_URL || "http://localhost:5000";
const jourPlus = (d, n) => new Date(Date.parse(`${d}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10);
const ecart = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 86400000);
const format = (d, options) => new Date(`${d.slice(0, 10)}T00:00:00Z`).toLocaleDateString("fr-FR", { timeZone: "UTC", ...options });

const STATUTS = {
  cours:   { nom: "En cours",   teinte: "bg-primary text-white" },
  confirme:{ nom: "Réservée",   teinte: "bg-secondary text-white" },
  attente: { nom: "En attente", teinte: "bg-blue-500 text-white" },
  parti:   { nom: "Parti",      teinte: "bg-gray-300 text-gray-700" },
};
const statutDe = (r) => r.enAttente ? "attente" : r.departLe ? "parti" : r.arriveeLe ? "cours" : "confirme";

export default function Calendrier() {
  const aller = useNavigate();
  const aujourdhui = new Date().toLocaleDateString("en-CA");
  const [nbJours, setNbJours] = useState(14);
  const [debut, setDebut] = useState(() => jourPlus(aujourdhui, -2));
  const [type, setType] = useState("");
  const [statut, setStatut] = useState("");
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

  const jours = Array.from({ length: nbJours }, (_, i) => jourPlus(debut, i));
  const fin = jourPlus(debut, nbJours);
  const d1 = (r) => r.dateDebut.slice(0, 10), d2 = (r) => r.dateDepart.slice(0, 10);
  // Une nuit est prise si arrivée <= jour < départ
  const couvre = (r, jour) => d1(r) <= jour && jour < d2(r);
  const visibles = reservations.filter(r => d1(r) < fin && d2(r) > debut);

  // Chambres en service + chambres retirées qui ont une réservation sur la période
  const connues = new Set(chambres.map(c => c.numero));
  const retirees = [...new Map(visibles.filter(r => !connues.has(r.numChambre))
    .map(r => [r.numChambre, { numero: r.numChambre, type: r.chambreType, retiree: true }])).values()];
  const lignes = [...chambres, ...retirees].sort((a, b) => a.numero - b.numero);
  const types = [...new Set(lignes.map(c => c.type))];
  const groupes = types.filter(t => !type || t === type).map(t => [t, lignes.filter(c => c.type === t)]);

  // Les chiffres du jour
  const enService = chambres.filter(c => c.active !== false);
  const duJour = reservations.filter(r => !r.enAttente && !r.departLe);
  const occupees = enService.filter(c => duJour.some(r => r.arriveeLe && r.numChambre === c.numero)).length;
  const chiffres = [
    ["Occupation", `${enService.length ? Math.round((100 * occupees) / enService.length) : 0} %`],
    ["Chambres libres", enService.filter(c => c.etat !== "panne" && !duJour.some(r => r.numChambre === c.numero && (r.arriveeLe || couvre(r, aujourdhui)))).length],
    ["Arrivées", duJour.filter(r => !r.arriveeLe && d1(r) === aujourdhui).length],
    ["Départs", duJour.filter(r => r.arriveeLe && d2(r) <= aujourdhui).length],
  ];

  const colonnes = { gridTemplateColumns: `74px repeat(${nbJours}, minmax(0, 1fr))` };
  const largeur = 74 + nbJours * (nbJours === 7 ? 38 : nbJours === 14 ? 34 : 28);
  const champ = "border border-gray-200 rounded-lg px-3 py-2 text-sm bg-white min-w-0";
  const rond = "p-2 rounded-full bg-white shadow-sm text-gray-500 hover:text-primary";
  const reserver = (c, jour) => aller("/recettes", { state: { numChambre: c.numero, dateDebut: jour } });

  return (
    <div className="p-4 md:p-6 space-y-4">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h1 className="font-display text-2xl text-gray-800 font-bold">Calendrier</h1>
          <p className="text-gray-400 text-sm mt-1">Du {format(debut, { day: "numeric", month: "long" })} au {format(jours.at(-1), { day: "numeric", month: "long", year: "numeric" })}</p>
        </div>
        <div className="flex items-center gap-2">
          <button onClick={() => setDebut(jourPlus(debut, -7))} className={rond} aria-label="Semaine précédente"><ChevronLeft size={18} /></button>
          <button onClick={() => setDebut(jourPlus(aujourdhui, -2))} className="bg-primary text-white text-sm font-semibold px-4 py-2 rounded-full">Aujourd'hui</button>
          <button onClick={() => setDebut(jourPlus(debut, 7))} className={rond} aria-label="Semaine suivante"><ChevronRight size={18} /></button>
        </div>
      </div>

      <div className="grid grid-cols-4 gap-2">
        {chiffres.map(([nom, valeur]) => (
          <div key={nom} className="bg-white rounded-2xl shadow-sm p-3">
            <p className="text-[11px] text-gray-400 leading-tight">{nom}</p>
            <p className="text-xl font-bold text-gray-800 mt-1">{valeur}</p>
          </div>
        ))}
      </div>

      <div className="bg-white rounded-2xl shadow-sm p-3 flex flex-wrap items-center gap-3">
        <div className="flex bg-[#F3F1E6] rounded-xl p-1">
          {[7, 14, 30].map(n => (
            <button key={n} onClick={() => setNbJours(n)} className={`px-3 py-1.5 rounded-lg text-sm ${nbJours === n ? "bg-primary text-white font-semibold" : "text-gray-600"}`}>{n} jours</button>
          ))}
        </div>
        <select value={type} onChange={e => setType(e.target.value)} className={champ}>
          <option value="">Tous les types</option>
          {types.map(t => <option key={t}>{t}</option>)}
        </select>
        <select value={statut} onChange={e => setStatut(e.target.value)} className={champ}>
          <option value="">Tous les statuts</option>
          {Object.entries(STATUTS).map(([cle, s]) => <option key={cle} value={cle}>{s.nom}</option>)}
        </select>
        <div className="flex flex-wrap gap-2 text-xs">
          {Object.values(STATUTS).map(s => <span key={s.nom} className={`px-2 py-1 rounded-full ${s.teinte}`}>{s.nom}</span>)}
        </div>
        <p className="text-xs text-gray-400 w-full">Touchez une case libre pour réserver, ou une barre pour voir le séjour.</p>
      </div>

      {erreur && <p className="text-red-600 text-sm">{erreur}</p>}

      {loading ? <p className="text-gray-400 text-sm">Chargement...</p> : (
        <div className="bg-white rounded-2xl shadow-sm overflow-x-auto text-xs">
          <div style={{ minWidth: largeur }}>
            <div className="grid border-b border-gray-100" style={colonnes}>
              <div className="sticky left-0 z-20 bg-white px-2 py-2 font-semibold text-gray-400">Chambre</div>
              {jours.map(j => (
                <div key={j} className="text-center py-1.5 text-gray-500">
                  <div className="text-[10px] uppercase">{format(j, { weekday: "narrow" })}</div>
                  <span className={`inline-flex w-6 h-6 items-center justify-center rounded-full font-bold ${j === aujourdhui ? "bg-primary text-white" : ""}`}>{Number(j.slice(8))}</span>
                </div>
              ))}
            </div>

            {groupes.map(([nomType, liste]) => (
              <div key={nomType}>
                <div className="bg-[#F7F5EF] border-b border-gray-100">
                  <p className="sticky left-0 inline-block px-2 py-1.5 font-bold text-secondary">{nomType} · {liste.length}</p>
                </div>
                {liste.map(c => (
                  <div key={c.numero} className="grid border-b border-gray-100" style={colonnes}>
                    <div className="sticky left-0 z-20 bg-white px-2 py-1.5" style={{ gridColumn: 1, gridRow: 1 }}>
                      <span className="font-bold text-primary text-sm">#{c.numero}</span>
                      {c.etat === "panne" && <span className="block text-[10px] font-bold text-red-600">En panne</span>}
                      {c.etat === "a_nettoyer" && <span className="block text-[10px] font-bold text-amber-600">À nettoyer</span>}
                    </div>
                    {jours.map((j, i) => {
                      const libre = !c.retiree && c.active !== false && c.etat !== "panne" && j >= aujourdhui && !reservations.some(r => r.numChambre === c.numero && couvre(r, j));
                      return (
                        <button key={j} disabled={!libre} onClick={() => reserver(c, j)} style={{ gridColumn: i + 2, gridRow: 1 }}
                          aria-label={libre ? `Réserver la chambre ${c.numero} le ${format(j)}` : undefined}
                          className={`h-11 border-l border-gray-50 text-transparent ${j === aujourdhui ? "bg-amber-50" : ""} ${libre ? "hover:bg-[#F3F1E6] hover:text-primary" : ""}`}>+</button>
                      );
                    })}
                    {visibles.filter(r => r.numChambre === c.numero && (!statut || statutDe(r) === statut)).map(r => {
                      const gauche = Math.max(0, ecart(debut, d1(r))), droite = Math.min(nbJours, ecart(debut, d2(r)));
                      return (
                        <button key={r._id} onClick={() => setChoisie(r)} title={r.nom} style={{ gridColumn: `${gauche + 2} / ${droite + 2}`, gridRow: 1 }}
                          className={`z-10 self-center mx-0.5 h-7 rounded-lg px-1.5 text-left truncate font-semibold min-w-0 ${STATUTS[statutDe(r)].teinte}`}>{r.nom}</button>
                      );
                    })}
                  </div>
                ))}
              </div>
            ))}
          </div>
        </div>
      )}

      {choisie && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4" onClick={() => setChoisie(null)}>
          <div className="bg-white rounded-2xl p-5 w-full max-w-sm shadow-xl text-sm text-gray-700 space-y-1" onClick={e => e.stopPropagation()}>
            <span className={`inline-block text-xs px-2 py-1 rounded-full ${STATUTS[statutDe(choisie)].teinte}`}>{STATUTS[statutDe(choisie)].nom}</span>
            <p className="font-bold text-primary text-base pt-1">{choisie.nom} — chambre #{choisie.numChambre}</p>
            <p>Du {format(choisie.dateDebut)} au {format(choisie.dateDepart)} ({choisie.nuits} nuit{choisie.nuits > 1 ? "s" : ""})</p>
            <p>{choisie.montantTotal?.toLocaleString("fr-FR")} F{choisie.modePaiement && !choisie.enAttente ? ` · ${choisie.modePaiement}` : ""}</p>
            <p>{choisie.telephone}</p>
            <div className="flex justify-end gap-2 pt-3">
              <button onClick={() => setChoisie(null)} className="px-4 py-2 rounded-lg border border-gray-200">Fermer</button>
              <Link to={choisie.enAttente ? "/demandes" : "/recettes"} className="px-4 py-2 rounded-lg bg-primary text-white font-semibold">{choisie.enAttente ? "Voir la demande" : "Gérer"}</Link>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
