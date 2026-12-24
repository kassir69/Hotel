// Caisse : comptage de fin de service et petite caisse
import { useState, useEffect } from "react";
import { informer, erreur as signaler, confirmer } from "../dialogue.jsx";

const API = import.meta.env.VITE_API_URL || "http://localhost:5000";
const F = (n) => `${(n || 0).toLocaleString("fr-FR")} F`;
const champ = "w-full border border-gray-200 rounded-lg px-4 py-3 text-sm focus:outline-none focus:border-primary";
const bouton = "bg-primary text-white px-5 py-2.5 rounded-lg text-sm font-semibold disabled:opacity-50";
const bloc = "bg-white border border-gray-100 rounded-2xl p-5 shadow-sm space-y-3";

export default function Caisse() {
  const admin = JSON.parse(localStorage.getItem("user") || "{}").role === "admin";
  const [data, setData] = useState(null);
  const [compte, setCompte] = useState("");
  const [note, setNote] = useState("");
  const [ajout, setAjout] = useState("");
  const [reglages, setReglages] = useState({ fond: "", plafond: "", whatsapp: "" });
  const [envoi, setEnvoi] = useState(false);
  const headers = { Authorization: `Bearer ${localStorage.getItem("token")}`, "Content-Type": "application/json" };

  const charger = async () => {
    try {
      const res = await fetch(`${API}/api/caisse`, { headers });
      const d = await res.json();
      if (!res.ok) throw new Error(d.message);
      setData(d);
      return d;
    } catch (err) { signaler(err.message); }
  };

  useEffect(() => { charger().then(d => d && setReglages({ fond: d.fond, plafond: d.plafond, whatsapp: d.whatsapp || "" })); }, []);

  const envoyer = async (url, method, body, titre) => {
    setEnvoi(true);
    let ok = false;
    try {
      const res = await fetch(`${API}/api/caisse${url}`, { method, headers, body: JSON.stringify(body) });
      const d = await res.json();
      if (!res.ok) throw new Error(d.message);
      ok = true;
      informer(d.message, titre);
    } catch (err) { signaler(err.message); }
    await charger();
    window.dispatchEvent(new Event("caisse-changee"));
    setEnvoi(false);
    return ok;
  };

  const compter = async (e) => {
    e.preventDefault();
    if (!(await confirmer(`Vous avez compté ${F(Number(compte))} ? Ce comptage ne pourra pas être modifié.`, { titre: "Comptage" }))) return;
    if (await envoyer("/comptages", "POST", { compte, note }, "Résultat du comptage")) { setCompte(""); setNote(""); }
  };

  const decider = async (d, decision) => {
    const verbe = decision === "validee" ? "Accepter" : "Refuser";
    if (await confirmer(`${verbe} « ${d.libelle} » de ${F(d.montant)} ?`, { ok: verbe, danger: decision === "refusee" }))
      envoyer(`/depenses/${d._id}`, "PATCH", { decision });
  };

  // Ouvre WhatsApp avec un message tout prêt pour l'admin
  const lien = (texte) => `https://wa.me/${data?.whatsapp?.slice(1)}?text=${encodeURIComponent(`Hôtel Appolon : ${texte}`)}`;
  const vert = "inline-block bg-green-600 text-white px-4 py-2 rounded-lg text-sm font-semibold";

  if (!data) return <div className="p-8 text-gray-400">Chargement...</div>;

  return (
    <div className="p-4 md:p-6 space-y-5 max-w-3xl">
      <h1 className="font-display text-2xl text-gray-800 font-bold">Caisse</h1>

      <div className={bloc}>
        <h2 className="font-semibold text-gray-700">Petite caisse (dépenses imprévues)</h2>
        <p className="font-display text-3xl font-bold text-primary">{F(data.solde)}</p>
        <p className="text-sm text-gray-500">Fonds prévu : {F(data.fond)} — accord de l'admin au-dessus de {F(data.plafond)}</p>
        {admin && (
          <>
            <form onSubmit={async e => { e.preventDefault(); if (await envoyer("/appros", "POST", { montant: ajout })) setAjout(""); }} className="flex gap-3">
              <input type="number" required min="1" value={ajout} onChange={e => setAjout(e.target.value)}
                placeholder={data.solde < data.fond ? `Il manque ${F(data.fond - data.solde)}` : "Montant à ajouter"} className={champ} />
              <button disabled={envoi} className={bouton}>Ajouter</button>
            </form>
            <form onSubmit={e => { e.preventDefault(); envoyer("/reglages", "PATCH", reglages); }} className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end border-t border-gray-100 pt-3">
              <label className="text-sm text-gray-600">Fonds
                <input type="number" required min="1" value={reglages.fond} onChange={e => setReglages({ ...reglages, fond: e.target.value })} className={champ} />
              </label>
              <label className="text-sm text-gray-600">Plafond
                <input type="number" required min="1" value={reglages.plafond} onChange={e => setReglages({ ...reglages, plafond: e.target.value })} className={champ} />
              </label>
              <label className="text-sm text-gray-600 sm:col-span-3">Votre numéro WhatsApp (avec l'indicatif)
                <input type="tel" value={reglages.whatsapp} onChange={e => setReglages({ ...reglages, whatsapp: e.target.value })} placeholder="+1 514 123 4567" className={champ} />
              </label>
              <button disabled={envoi} className={bouton}>Enregistrer</button>
            </form>
          </>
        )}
        {!admin && data.whatsapp && (
          <a href={lien(`il reste ${F(data.solde)} dans la petite caisse, merci de la recharger.`)} target="_blank" rel="noreferrer" className={vert}>
            Demander de l'argent sur WhatsApp
          </a>
        )}
        {!admin && !data.whatsapp && <p className="text-sm text-gray-400">L'admin n'a pas encore enregistré son numéro WhatsApp.</p>}
      </div>

      {data.attente.length > 0 && (
        <div className={bloc}>
          <h2 className="font-semibold text-yellow-700">Dépenses en attente d'accord ({data.attente.length})</h2>
          {data.attente.map(d => (
            <div key={d._id} className="flex items-center justify-between flex-wrap gap-2 text-sm border-t border-gray-100 pt-3">
              <span>{d.libelle} — <b>{F(d.montant)}</b> — {d.createdBy?.name || "—"}</span>
              {!admin && data.whatsapp && (
                <a href={lien(`j'ai besoin de votre accord pour ${d.libelle} (${F(d.montant)}). Voir la page Caisse de l'application.`)} target="_blank" rel="noreferrer" className={vert}>
                  Prévenir l'admin
                </a>
              )}
              {admin && (
                <span className="flex gap-3">
                  <button onClick={() => decider(d, "validee")} className={bouton}>Accepter</button>
                  <button onClick={() => decider(d, "refusee")} className="text-red-500 font-semibold">Refuser</button>
                </span>
              )}
            </div>
          ))}
        </div>
      )}

      {!admin && (
        <form onSubmit={compter} className={bloc}>
          <h2 className="font-semibold text-gray-700">Fin de service : comptez les espèces des clients</h2>
          <p className="text-sm text-gray-500">Sans la petite caisse.</p>
          <input type="number" required min="0" value={compte} onChange={e => setCompte(e.target.value)} placeholder="Montant compté (F)" className={champ} />
          <input value={note} onChange={e => setNote(e.target.value)} maxLength={200} placeholder="Remarque (facultatif)" className={champ} />
          <button disabled={envoi} className={bouton}>Valider mon comptage</button>
        </form>
      )}

      <div className={bloc}>
        <h2 className="font-semibold text-gray-700">{admin ? "Comptages des réceptionnistes" : "Mes comptages"}</h2>
        {data.comptages.length === 0 && <p className="text-sm text-gray-400">Aucun comptage.</p>}
        {data.comptages.map(c => (
          <div key={c._id} className="text-sm border-t border-gray-100 pt-3">
            <p className="font-semibold">{new Date(c.le).toLocaleString("fr-FR")}{admin && ` — ${c.par?.name || "—"}`}</p>
            <p>Attendu {F(c.attendu)} — compté {F(c.compte)} —{" "}
              <b className={c.ecart === 0 ? "text-green-700" : "text-red-600"}>
                {c.ecart === 0 ? "juste" : c.ecart < 0 ? `manque ${F(-c.ecart)}` : `${F(c.ecart)} en trop`}
              </b>
            </p>
            {c.note && <p className="text-gray-500">{c.note}</p>}
          </div>
        ))}
      </div>
    </div>
  );
}
