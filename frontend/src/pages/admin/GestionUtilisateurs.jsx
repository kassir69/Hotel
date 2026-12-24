// pages/admin/GestionUtilisateurs.jsx
import { useState, useEffect } from "react";
import { Trash2, Shield, UserPlus } from "lucide-react";
import { confirmer, informer, erreur as signaler } from "../../dialogue.jsx";

const API = import.meta.env.VITE_API_URL || "http://localhost:5000";

const VIDE = { name: "", email: "", password: "", role: "receptionniste" };

export default function GestionUtilisateurs() {
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const token = localStorage.getItem("token");
  const currentUser = JSON.parse(localStorage.getItem("user") || "{}");

  const [form, setForm] = useState(VIDE);
  const setMessage = (m) => { if (m) (m.ok ? informer : signaler)(m.texte); };
  const [envoi, setEnvoi] = useState(false);

  const handleChange = (e) => setForm({ ...form, [e.target.name]: e.target.value });

  const ajouter = async (e) => {
    e.preventDefault();
    setMessage(null); setEnvoi(true);
    try {
      const res = await fetch(`${API}/api/auth/register`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify(form),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message);
      setMessage({ ok: true, texte: data.message });
      setForm(VIDE);
      fetchUsers();
    } catch (err) {
      setMessage({ ok: false, texte: err.message });
    } finally {
      setEnvoi(false);
    }
  };

  const champ = "w-full border border-gray-200 rounded-lg px-4 py-2.5 text-sm focus:outline-none focus:border-primary";

  const fetchUsers = () => {
    fetch(`${API}/api/admin/users`, { headers: { Authorization: `Bearer ${token}` } })
      .then(r => r.json())
      .then(data => setUsers(Array.isArray(data) ? data : []))
      .catch(console.error)
      .finally(() => setLoading(false));
  };

  useEffect(() => { fetchUsers(); }, []);

  const changerRole = async (id, role) => {
    await fetch(`${API}/api/admin/users/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({ role }),
    });
    fetchUsers();
  };

  const supprimer = async (id) => {
    if (!(await confirmer("Supprimer cet utilisateur ?", { titre: "Suppression", ok: "Supprimer", danger: true }))) return;
    await fetch(`${API}/api/admin/users/${id}`, { method: "DELETE", headers: { Authorization: `Bearer ${token}` } });
    fetchUsers();
  };

  return (
    <div className="p-6 space-y-6">
      <div>
        <h1 className="font-display text-2xl text-gray-800 font-bold">Gestion des utilisateurs</h1>
        <p className="text-gray-400 text-sm mt-1">Gérez les comptes et rôles des réceptionnistes</p>
      </div>

      <form onSubmit={ajouter} className="bg-white border border-gray-100 rounded-2xl p-5 shadow-sm space-y-4">
        <h2 className="font-semibold text-gray-800 text-sm flex items-center gap-2"><UserPlus size={16} /> Ajouter un utilisateur</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <input name="name" placeholder="Nom complet" value={form.name} onChange={handleChange} required className={champ} />
          <input type="email" name="email" placeholder="Email" value={form.email} onChange={handleChange} required autoComplete="off" className={champ} />
          <input type="password" name="password" placeholder="Mot de passe (6 caractères min.)" value={form.password} onChange={handleChange} required minLength={6} autoComplete="new-password" className={champ} />
          <select name="role" value={form.role} onChange={handleChange} className={champ}>
            <option value="receptionniste">Réceptionniste</option>
            <option value="admin">Admin</option>
          </select>
        </div>
        <button type="submit" disabled={envoi} className="bg-primary text-white px-5 py-2.5 rounded-lg text-sm font-semibold hover:bg-red-900 disabled:opacity-60">
          {envoi ? "Création..." : "Créer le compte"}
        </button>
      </form>

      {loading ? (
        <p className="text-gray-400 text-sm">Chargement...</p>
      ) : (
        <div className="grid grid-cols-1 gap-3">
          {users.map((u) => (
            <div key={u._id} className="bg-white border border-gray-100 rounded-2xl p-5 shadow-sm flex items-center justify-between">
              <div className="flex items-center gap-4">
                <div className={`w-10 h-10 rounded-full flex items-center justify-center text-white text-sm font-bold ${u.role === "admin" ? "bg-primary" : "bg-secondary"}`}>
                  {u.name.charAt(0).toUpperCase()}
                </div>
                <div>
                  <p className="font-semibold text-gray-800 text-sm">{u.name}
                    {u._id === currentUser.id && <span className="ml-2 text-xs text-gray-400">(vous)</span>}
                  </p>
                  <p className="text-gray-400 text-xs">{u.email}</p>
                </div>
              </div>
              <div className="flex items-center gap-3">
                <span className={`text-xs font-semibold px-3 py-1 rounded-full ${u.role === "admin" ? "bg-red-100 text-primary" : "bg-yellow-100 text-secondary"}`}>
                  {u.role === "admin" ? "Admin" : "Réceptionniste"}
                </span>
                {u._id !== currentUser.id && (
                  <>
                    <button
                      onClick={() => changerRole(u._id, u.role === "admin" ? "receptionniste" : "admin")}
                      title={u.role === "admin" ? "Rétrograder" : "Promouvoir admin"}
                      className="text-secondary hover:text-yellow-800 transition p-1.5 rounded-lg hover:bg-yellow-50">
                      <Shield size={16} />
                    </button>
                    <button onClick={() => supprimer(u._id)}
                      className="text-red-400 hover:text-red-600 transition p-1.5 rounded-lg hover:bg-red-50">
                      <Trash2 size={16} />
                    </button>
                  </>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
