// pages/Reserver.jsx — page publique de réservation
import { useState } from "react";

const API = import.meta.env.VITE_API_URL || "http://localhost:5000";
const champ = "w-full border border-gray-200 rounded-lg px-4 py-3 text-sm bg-white focus:outline-none focus:border-primary";
const jour = (decalage) => {
  const d = new Date(Date.now() + decalage * 86400000);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

export default function Reserver() {
  const [dates, setDates] = useState({ dateDebut: jour(1), dateDepart: jour(2) });
  const [resultat, setResultat] = useState(null);
  const [type, setType] = useState("");
  const [client, setClient] = useState({ nom: "", telephone: "", site: "" });
  const [erreur, setErreur] = useState("");
  const [succes, setSucces] = useState("");
  const [loading, setLoading] = useState(false);

  const appeler = async (url, options) => {
    setErreur(""); setLoading(true);
    try {
      const res = await fetch(`${API}/api/public${url}`, options);
      const data = await res.json();
      if (!res.ok) throw new Error(data.message);
      return data;
    } catch (err) {
      setErreur(err.message);
    } finally {
      setLoading(false);
    }
  };

  const changerDate = (e) => {
    setDates({ ...dates, [e.target.name]: e.target.value });
    setResultat(null); setType("");
  };

  const chercher = async (e) => {
    e.preventDefault();
    const data = await appeler(`/disponibilites?${new URLSearchParams(dates)}`);
    if (data) { setResultat(data); setType(""); }
  };

  const envoyer = async (e) => {
    e.preventDefault();
    const data = await appeler("/demandes", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...dates, ...client, type }),
    });
    if (data) setSucces(data.message);
  };

  return (
    <div className="min-h-screen bg-[#f8f5f0] px-4 py-8">
      <div className="max-w-md mx-auto space-y-5">
        <div className="text-center">
          <img src="/Logo.png" alt="Hôtel Appolon" className="h-24 object-contain mx-auto mb-2" />
          <h1 className="font-display text-2xl text-primary font-bold">Réserver une chambre</h1>
        </div>

        {succes ? (
          <div className="bg-white rounded-2xl p-6 shadow-sm text-center text-green-700 font-medium">{succes}</div>
        ) : (
          <>
            <form onSubmit={chercher} className="bg-white rounded-2xl p-5 shadow-sm space-y-3">
              <label className="block text-sm text-gray-600">Arrivée
                <input type="date" name="dateDebut" required min={jour(0)} value={dates.dateDebut} onChange={changerDate} className={champ} />
              </label>
              <label className="block text-sm text-gray-600">Départ
                <input type="date" name="dateDepart" required min={dates.dateDebut} value={dates.dateDepart} onChange={changerDate} className={champ} />
              </label>
              <button disabled={loading} className="w-full bg-secondary text-white py-3 rounded-lg font-semibold text-sm disabled:opacity-60">
                {loading ? "Un instant..." : "Voir les chambres libres"}
              </button>
            </form>

            {resultat && (
              <div className="space-y-2">
                {resultat.types.length === 0 && <p className="text-sm text-gray-500 text-center">Aucune chambre libre à ces dates.</p>}
                {resultat.types.map(t => (
                  <button key={t.type} type="button" onClick={() => setType(t.type)}
                    className={`w-full text-left bg-white rounded-2xl p-4 border-2 ${type === t.type ? "border-primary" : "border-transparent"}`}>
                    <p className="font-semibold text-gray-800 text-sm">{t.type}</p>
                    <p className="text-xs text-gray-500">{t.prix.toLocaleString("fr-FR")} FCFA / nuit — total {t.total.toLocaleString("fr-FR")} FCFA ({resultat.nuits} nuit{resultat.nuits > 1 ? "s" : ""})</p>
                  </button>
                ))}
              </div>
            )}

            {type && (
              <form onSubmit={envoyer} className="bg-white rounded-2xl p-5 shadow-sm space-y-3">
                <input required placeholder="Votre nom complet" value={client.nom} onChange={e => setClient({ ...client, nom: e.target.value })} className={champ} />
                <input required type="tel" placeholder="WhatsApp avec indicatif (+225...)" value={client.telephone} onChange={e => setClient({ ...client, telephone: e.target.value })} className={champ} />
                <input tabIndex={-1} autoComplete="off" value={client.site} onChange={e => setClient({ ...client, site: e.target.value })} className="hidden" />
                <button disabled={loading} className="w-full bg-primary text-white py-3 rounded-lg font-semibold text-sm disabled:opacity-60">Envoyer ma demande</button>
                <p className="text-xs text-gray-400 text-center">Aucun paiement en ligne. La réception confirme votre réservation.</p>
              </form>
            )}

            {erreur && <p className="text-sm text-red-600 text-center">{erreur}</p>}
          </>
        )}
      </div>
    </div>
  );
}
