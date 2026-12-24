// pages/Demandes.jsx — demandes reçues en ligne
import { useState, useEffect } from "react";
import { confirmer, erreur as signaler } from "../dialogue.jsx";

const API = import.meta.env.VITE_API_URL || "http://localhost:5000";
const MODES = ["Comptant", "Wave", "Orange Money", "Carte de débit", "Carte de crédit"];
const date = (d) => new Date(d).toLocaleDateString("fr-FR", { timeZone: "UTC" });

export default function Demandes() {
  const [demandes, setDemandes] = useState([]);
  const [modes, setModes] = useState({});
  const [recus, setRecus] = useState({});
  const [traitees, setTraitees] = useState([]); // pour prévenir le client après coup
  const setMessage = (m) => { if (m) signaler(m); };
  const headers = { Authorization: `Bearer ${localStorage.getItem("token")}` };
  const lien = `${window.location.origin}/reserver`;

  const charger = () =>
    fetch(`${API}/api/demandes`, { headers })
      .then(r => r.json())
      .then(d => setDemandes(Array.isArray(d) ? d : []))
      .catch(console.error);

  useEffect(() => {
    charger();
    const minuteur = setInterval(charger, 60000);
    return () => clearInterval(minuteur);
  }, []);

  const traiter = async (d, action) => {
    if (action === "refuser" && !(await confirmer(`Refuser la demande de ${d.nom} ?`, { titre: "Refuser la demande", ok: "Refuser", danger: true }))) return;
    setMessage("");
    const res = await fetch(`${API}/api/demandes/${d._id}/${action}`, {
      method: "PATCH",
      headers: { ...headers, "Content-Type": "application/json" },
      body: JSON.stringify({ modePaiement: modes[d._id], montantRecu: recus[d._id] || 0 }),
    });
    const data = await res.json();
    if (res.ok) setTraitees(t => [{ ...d, action }, ...t]);
    else setMessage(data.message);
    charger();
    window.dispatchEvent(new Event("demandes-changees"));
  };

  const whatsapp = (d) => {
    const texte = d.action === "confirmer"
      ? `Bonjour ${d.nom}, votre réservation à l'Hôtel Appolon du ${date(d.dateDebut)} au ${date(d.dateDepart)} est confirmée. Total : ${d.montantTotal} FCFA.`
      : `Bonjour ${d.nom}, nous ne pouvons pas confirmer votre demande du ${date(d.dateDebut)} au ${date(d.dateDepart)}. Hôtel Appolon.`;
    return `https://wa.me/${d.telephone.replace("+", "")}?text=${encodeURIComponent(texte)}`;
  };

  return (
    <div className="p-6 space-y-5">
      <div>
        <h1 className="font-display text-2xl text-gray-800 font-bold">Demandes en ligne</h1>
        <p className="text-gray-500 text-sm mt-1">Lien à partager aux clients : <a href={lien} target="_blank" rel="noreferrer" className="text-secondary underline break-all">{lien}</a></p>
      </div>


      {traitees.map(d => (
        <div key={d._id} className="bg-green-50 border border-green-100 rounded-2xl p-4 text-sm flex items-center justify-between flex-wrap gap-2">
          <span>{d.nom} : demande {d.action === "confirmer" ? "confirmée" : "refusée"}</span>
          <a href={whatsapp(d)} target="_blank" rel="noreferrer" className="bg-green-600 text-white px-4 py-2 rounded-lg font-semibold text-xs">Prévenir sur WhatsApp</a>
        </div>
      ))}

      {demandes.length === 0 && <p className="text-gray-400 text-sm">Aucune demande en attente.</p>}

      {demandes.map(d => (
        <div key={d._id} className="bg-white border border-gray-100 rounded-2xl p-5 shadow-sm flex items-center justify-between flex-wrap gap-3">
          <div className="text-sm text-gray-700">
            <p className="font-bold text-primary">{d.nom} — {d.telephone}</p>
            <p>Chambre #{d.numChambre} {d.chambreType} : du {date(d.dateDebut)} au {date(d.dateDepart)}</p>
            <p>{d.montantTotal.toLocaleString("fr-FR")} FCFA — expire le {new Date(d.expireLe).toLocaleString("fr-FR")}</p>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <input type="number" min="0" max={d.montantTotal} value={recus[d._id] ?? ""} placeholder="Reçu (F)" aria-label="Montant reçu"
              onChange={e => setRecus({ ...recus, [d._id]: e.target.value })}
              className="w-28 border border-gray-200 rounded-lg px-3 py-2 text-xs" />
            <select value={modes[d._id] || "Comptant"} onChange={e => setModes({ ...modes, [d._id]: e.target.value })}
              className="border border-gray-200 rounded-lg px-3 py-2 text-xs bg-white">
              {MODES.map(m => <option key={m}>{m}</option>)}
            </select>
            <button onClick={() => traiter(d, "confirmer")} className="bg-primary text-white px-4 py-2 rounded-lg text-xs font-semibold">Confirmer</button>
            <button onClick={() => traiter(d, "refuser")} className="text-red-500 text-xs font-semibold px-2">Refuser</button>
          </div>
        </div>
      ))}
    </div>
  );
}
