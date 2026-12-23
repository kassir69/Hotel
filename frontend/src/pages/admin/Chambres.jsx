// pages/admin/Chambres.jsx
import { useState, useEffect } from "react";

const API = import.meta.env.VITE_API_URL || "http://localhost:5000";
const VIDE = { numero: "", type: "", prix: "" };
const champ = "border border-gray-200 rounded-lg px-4 py-2.5 text-sm focus:outline-none focus:border-primary";

export default function Chambres() {
  const [chambres, setChambres] = useState([]);
  const [form, setForm] = useState(VIDE);
  const [edition, setEdition] = useState(null); // chambre en cours de modification
  const [message, setMessage] = useState(null);
  const token = localStorage.getItem("token");

  const charger = () =>
    fetch(`${API}/api/chambres`, { headers: { Authorization: `Bearer ${token}` } })
      .then(r => r.json())
      .then(d => setChambres(Array.isArray(d) ? d : []))
      .catch(console.error);

  useEffect(() => { charger(); }, []);

  const envoyer = async (url, method, body) => {
    setMessage(null);
    try {
      const res = await fetch(`${API}/api/chambres${url}`, {
        method,
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: body && JSON.stringify(body),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message);
      setMessage({ ok: true, texte: data.message });
      charger();
      return true;
    } catch (err) {
      setMessage({ ok: false, texte: err.message });
      return false;
    }
  };

  const ajouter = async (e) => {
    e.preventDefault();
    if (await envoyer("", "POST", form)) setForm(VIDE);
  };

  const enregistrer = async (e) => {
    e.preventDefault();
    if (await envoyer(`/${edition._id}`, "PATCH", edition)) setEdition(null);
  };

  const retirer = (c) => {
    if (confirm(`Retirer la chambre ${c.numero} ?`)) envoyer(`/${c._id}/retirer`, "PATCH");
  };

  const types = [...new Set(chambres.map(c => c.type))];

  return (
    <div className="p-6 space-y-6">
      <div>
        <h1 className="font-display text-2xl text-gray-800 font-bold">Chambres et tarifs</h1>
        <p className="text-gray-400 text-sm mt-1">Le tarif s'applique à toutes les chambres du même type. Les anciennes réservations gardent leur prix.</p>
      </div>

      <form onSubmit={ajouter} className="bg-white border border-gray-100 rounded-2xl p-5 shadow-sm flex flex-wrap gap-3">
        <input type="number" min="1" required placeholder="Numéro" value={form.numero} onChange={e => setForm({ ...form, numero: e.target.value })} className={`${champ} w-28`} />
        <input list="types" required placeholder="Type (ex. Suite)" value={form.type} onChange={e => setForm({ ...form, type: e.target.value })} className={`${champ} flex-1 min-w-[200px]`} />
        <datalist id="types">{types.map(t => <option key={t} value={t} />)}</datalist>
        <input type="number" min="1" required placeholder="Tarif par nuit" value={form.prix} onChange={e => setForm({ ...form, prix: e.target.value })} className={`${champ} w-40`} />
        <button type="submit" className="bg-primary text-white px-5 py-2.5 rounded-lg text-sm font-semibold hover:bg-red-900">Ajouter</button>
      </form>

      {message && <p className={`text-sm ${message.ok ? "text-green-600" : "text-red-600"}`}>{message.texte}</p>}

      <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-x-auto">
        <table className="min-w-full text-sm">
          <thead className="bg-primary text-white text-xs uppercase">
            <tr>{["N°", "Type", "Tarif / nuit", "Action"].map(h => <th key={h} className="py-3 px-4 text-left">{h}</th>)}</tr>
          </thead>
          <tbody className="divide-y divide-gray-50">
            {chambres.map(c => (
              <tr key={c._id}>
                <td className="py-3 px-4 font-bold text-primary">#{c.numero}</td>
                <td className="py-3 px-4">{c.type}</td>
                <td className="py-3 px-4">{c.prix.toLocaleString("fr-FR")} F</td>
                <td className="py-3 px-4">
                  <button onClick={() => setEdition({ ...c })} className="text-secondary text-xs font-semibold mr-3 hover:underline">Modifier</button>
                  <button onClick={() => retirer(c)} className="text-red-500 text-xs font-semibold hover:underline">Retirer</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {edition && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 px-4">
          <form onSubmit={enregistrer} className="bg-white rounded-2xl p-6 w-full max-w-md space-y-4 shadow-2xl">
            <h3 className="font-display text-lg text-primary font-bold">Chambre #{edition.numero}</h3>
            <input list="types" required value={edition.type} onChange={e => setEdition({ ...edition, type: e.target.value })} className={`${champ} w-full`} />
            <input type="number" min="1" required value={edition.prix} onChange={e => setEdition({ ...edition, prix: e.target.value })} className={`${champ} w-full`} />
            {message && !message.ok && <p className="text-sm text-red-600">{message.texte}</p>}
            <div className="flex gap-3 justify-end">
              <button type="button" onClick={() => setEdition(null)} className="bg-gray-100 text-gray-600 px-5 py-2.5 rounded-lg text-sm font-medium">Retour</button>
              <button type="submit" className="bg-primary text-white px-5 py-2.5 rounded-lg text-sm font-semibold">Enregistrer</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
