// pages/Dashboard.jsx
import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { informer, erreur as signaler } from "../dialogue.jsx";

const API = import.meta.env.VITE_API_URL || "http://localhost:5000";
const MOIS = ["janvier","février","mars","avril","mai","juin","juillet","août","septembre","octobre","novembre","décembre"];
const F = (n) => `${Math.round(n || 0).toLocaleString("fr-FR")} F`;
const paye = (r) => r.suiviPaiements ? r.paiements.reduce((s, p) => s + p.montant, 0) : r.montantTotal;
const aujourdhui = () => new Date().toLocaleDateString("en-CA");
const CARTE = "bg-white rounded-2xl p-4 shadow-sm min-w-0";

function Courbe({ valeurs, couleur }) {
  const max = Math.max(...valeurs, 1);
  const pts = valeurs.map((v, i) => `${(i * 240) / (valeurs.length - 1)},${34 - (v / max) * 30}`).join(" ");
  return (
    <svg width="100%" height="36" viewBox="0 0 240 36" preserveAspectRatio="none" className="mt-2">
      <polygon points={`0,36 ${pts} 240,36`} fill={couleur} opacity=".12" />
      <polyline points={pts} fill="none" stroke={couleur} strokeWidth="2.5" />
    </svg>
  );
}

function Carte({ titre, valeur, note, teinte = "text-gray-400", children }) {
  return (
    <div className={CARTE}>
      <p className="text-xs text-gray-400">{titre}</p>
      <p className="text-xl sm:text-2xl font-bold text-gray-800 mt-1">{valeur}</p>
      <p className={`text-xs mt-1 ${teinte}`}>{note}</p>
      {children}
    </div>
  );
}

// « ▲ 12 % par rapport à novembre », vert quand c'est une bonne nouvelle
function evolution(serie, hausseBonne) {
  const avant = serie.at(-2), maintenant = serie.at(-1);
  if (!avant.total) return { note: `Rien en ${MOIS[avant.mois - 1]}`, teinte: "text-gray-400" };
  const p = Math.round((100 * (maintenant.total - avant.total)) / avant.total);
  return {
    note: `${p >= 0 ? "▲" : "▼"} ${Math.abs(p)} % par rapport à ${MOIS[avant.mois - 1]}`,
    teinte: (p >= 0) === hausseBonne ? "text-green-700" : "text-red-700",
  };
}

function Liste({ titre, vide, lignes }) {
  return (
    <div className={CARTE}>
      <h2 className="font-semibold text-sm text-gray-800 mb-1">{titre} ({lignes.length})</h2>
      {lignes.length === 0 && <p className="text-sm text-gray-400 py-2">{vide}</p>}
      {lignes.map(({ r, etiquette, teinte }) => (
        <Link key={r._id} to="/recettes" className="flex items-center justify-between gap-2 py-2 border-b border-gray-100 last:border-0 text-sm text-gray-700">
          <span className="truncate">Ch. {r.numChambre} · {r.nom}</span>
          <span className={`shrink-0 text-xs px-2 py-1 rounded-lg ${teinte}`}>{etiquette}</span>
        </Link>
      ))}
    </div>
  );
}

export default function Dashboard() {
  const [stats, setStats] = useState({ recettes: 0, depenses: 0, recettesMois: 0, depensesMois: 0 });
  const [loading, setLoading] = useState(true);
  const setMessage = (m) => { if (m) (m.startsWith("❌") ? signaler : informer)(m.replace(/^\S+\s/, "")); };
  const user = JSON.parse(localStorage.getItem("user") || "{}");
  const [hotel, setHotel] = useState({ chambres: [], resas: [] });

  // La chambre vient d'être nettoyée
  const marquerPropre = async (c) => {
    try {
      const res = await fetch(`${API}/api/chambres/${c._id}/etat`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${localStorage.getItem("token")}` },
        body: JSON.stringify({ etat: "propre" }),
      });
      if (!res.ok) return signaler((await res.json()).message);
      setHotel(h => ({ ...h, chambres: h.chambres.map(x => x._id === c._id ? { ...x, etat: "propre" } : x) }));
    } catch { signaler("Erreur réseau."); }
  };

  // Chambres et réservations, rafraîchies toutes les 30 secondes
  useEffect(() => {
    const headers = { Authorization: `Bearer ${localStorage.getItem("token")}` };
    const charger = () =>
      Promise.all(["chambres", "recettes"].map(u => fetch(`${API}/api/${u}`, { headers }).then(r => r.json())))
        .then(([chambres, resas]) => { if (Array.isArray(chambres) && Array.isArray(resas)) setHotel({ chambres, resas }); })
        .catch(console.error);
    charger();
    const minuteur = setInterval(charger, 30000);
    return () => clearInterval(minuteur);
  }, []);

  useEffect(() => {
    const fetchStats = async () => {
      try {
        const res = await fetch(`${API}/api/dashboard`, {
          headers: { Authorization: `Bearer ${localStorage.getItem("token")}` },
        });
        const data = await res.json();
        setStats(data);
      } catch (err) {
        console.error("Erreur dashboard", err);
      } finally {
        setLoading(false);
      }
    };
    fetchStats();
  }, []);

  const envoyerRapport = async () => {
    try {
      const res = await fetch(`${API}/api/rapports`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${localStorage.getItem("token")}`,
        },
        body: JSON.stringify({
          recettes: stats.recettes,
          depenses: stats.depenses,
          resultatNet: stats.recettes - stats.depenses,
        }),
      });
      const data = await res.json();
      setMessage(res.ok ? "✅ Rapport du jour envoyé à l'administrateur." : `❌ ${data.message}`);
      setTimeout(() => setMessage(""), 4000);
    } catch {
      setMessage("❌ Erreur réseau.");
    }
  };

  if (loading) return <div className="p-8 text-gray-400">Chargement...</div>;

  const admin = user.role === "admin" && Array.isArray(stats.revenus);
  const jour = aujourdhui();
  const debut = (r) => r.dateDebut.slice(0, 10), fin = (r) => r.dateDepart.slice(0, 10);
  const valables = hotel.resas.filter(r => !r.annulationTardive);
  const presents = valables.filter(r => r.arriveeLe && !r.departLe);
  const chambres = hotel.chambres.filter(c => c.active !== false).sort((a, b) => a.numero - b.numero);

  const situation = (c) => {
    const occupee = presents.some(r => r.numChambre === c.numero);
    if (c.etat === "panne") return ["En panne", "bg-gray-700 text-white", occupee];
    if (occupee) return ["Occupée", "bg-primary text-white", true];
    if (c.etat === "a_nettoyer") return ["À nettoyer", "bg-amber-200 text-amber-900"];
    if (valables.some(r => r.numChambre === c.numero && !r.departLe && debut(r) <= jour && fin(r) > jour))
      return ["Attendue", "bg-white text-primary ring-2 ring-primary"];
    return ["Libre", "bg-[#F3F1E6] text-gray-600"];
  };
  const occupees = chambres.filter(c => situation(c)[2]).length;
  const impayes = valables.filter(r => r.montantTotal > paye(r));
  const reste = impayes.reduce((s, r) => s + r.montantTotal - paye(r), 0);

  const argent = (r) => {
    const du = r.montantTotal - paye(r);
    if (du <= 0) return du < 0 ? [`À rendre ${F(-du)}`, "bg-amber-100 text-amber-900"] : ["Payé", "bg-green-100 text-green-800"];
    return [`Reste ${F(du)}`, "bg-red-100 text-red-800"];
  };
  const ligne = (r) => { const [etiquette, teinte] = argent(r); return { r, etiquette, teinte }; };
  const arrivees = valables.filter(r => !r.arriveeLe && !r.departLe && debut(r) === jour).map(ligne);
  const departs = presents.filter(r => fin(r) <= jour).map(ligne);

  const pannes = chambres.filter(c => c.etat === "panne");

  const aNettoyer = chambres.filter(c => c.etat === "a_nettoyer");

  const occupation = (
    <Carte titre="Taux d'occupation" valeur={`${chambres.length ? Math.round((100 * occupees) / chambres.length) : 0} %`}
      note={`${occupees} chambre(s) sur ${chambres.length}`}>
      <div className="h-2 rounded bg-[#EEE9D3] mt-3">
        <div className="h-2 rounded bg-secondary" style={{ width: `${chambres.length ? (100 * occupees) / chambres.length : 0}%` }} />
      </div>
    </Carte>
  );
  const encaisser = (
    <Carte titre="Reste à encaisser" valeur={F(reste)} note={`${impayes.length} réservation(s) non soldée(s)`}
      teinte={reste ? "text-amber-700" : "text-gray-400"} />
  );
  const max = admin ? Math.max(...stats.revenus.map(x => x.total), 1) : 1;

  return (
    <div className="p-4 md:p-6 space-y-4">
      <div className="bg-primary text-white rounded-2xl border-b-4 border-secondary p-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold">Tableau de bord</h1>
          <p className="text-sm text-white/80 mt-1">
            {new Date().toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" })} · {arrivees.length} arrivée(s), {departs.length} départ(s) à faire
          </p>
          {admin && <p className="text-xs text-white/70 mt-1">Aujourd'hui : {F(stats.recettes)} de réservations, {F(stats.depenses)} de dépenses</p>}
        </div>
        <Link to="/recettes" className="bg-secondary px-4 py-2.5 rounded-xl text-sm font-bold">+ Nouvelle réservation</Link>
      </div>

      <div className="grid grid-cols-2 xl:grid-cols-4 gap-3">
        {admin ? (
          <>
            <Carte titre="Revenu du mois" valeur={F(stats.revenus.at(-1).total)} {...evolution(stats.revenus, true)}>
              <Courbe valeurs={stats.revenus.slice(-8).map(x => x.total)} couleur="#82731B" />
            </Carte>
            <Carte titre="Dépenses du mois" valeur={F(stats.sorties.at(-1).total)} {...evolution(stats.sorties, false)}>
              <Courbe valeurs={stats.sorties.slice(-8).map(x => x.total)} couleur="#70210D" />
            </Carte>
          </>
        ) : (
          <>
            <Carte titre="Recettes du jour" valeur={F(stats.recettes)} note="Réservations saisies aujourd'hui" />
            <Carte titre="Dépenses du jour" valeur={F(stats.depenses)} note={`Résultat : ${F(stats.recettes - stats.depenses)}`} />
          </>
        )}
        {occupation}
        {encaisser}
      </div>

      {aNettoyer.length > 0 && (
        <div className="bg-amber-50 border border-amber-300 rounded-2xl p-4">
          <h2 className="font-semibold text-sm text-amber-900 mb-1">🧹 À nettoyer ({aNettoyer.length})</h2>
          {aNettoyer.map(c => (
            <div key={c._id} className="flex items-center justify-between gap-3 py-1.5 text-sm text-gray-800">
              <b>Chambre {c.numero}</b>
              <button onClick={() => marquerPropre(c)} className="bg-green-600 text-white text-xs font-semibold px-3 py-1.5 rounded-lg">C'est propre ✓</button>
            </div>
          ))}
        </div>
      )}

      {pannes.length > 0 && (
        <Link to="/etat-chambres" className="block bg-red-50 border border-red-300 rounded-2xl p-4">
          <h2 className="font-semibold text-sm text-red-800 mb-1">⚠️ Pannes et dégâts ({pannes.length})</h2>
          {pannes.map(c => (
            <p key={c._id} className="text-sm text-gray-800 py-1">
              <b>Chambre {c.numero}</b> : {c.note}
              {presents.some(r => r.numChambre === c.numero) && <span className="text-red-700"> (un client est dedans)</span>}
            </p>
          ))}
        </Link>
      )}

      <div className={`grid grid-cols-1 gap-3 ${admin ? "lg:grid-cols-5" : ""}`}>
        {admin && (
          <div className={`${CARTE} lg:col-span-3`}>
            <h2 className="font-semibold text-sm text-gray-800 mb-3">Revenus des 12 derniers mois</h2>
            <div className="flex items-end justify-between gap-1 h-44">
              {stats.revenus.map((x, i) => (
                <div key={i} className="flex-1 flex flex-col items-center justify-end h-full" title={`${MOIS[x.mois - 1]} : ${F(x.total)}`}>
                  <div className={`w-full max-w-[34px] rounded-t-md ${i === 11 ? "bg-primary" : "bg-[#E4DDB8]"}`} style={{ height: `${(88 * x.total) / max}%`, minHeight: 2 }} />
                  <span className="text-[10px] text-gray-400 mt-1 uppercase">{MOIS[x.mois - 1][0]}</span>
                </div>
              ))}
            </div>
          </div>
        )}
        <div className={`${CARTE} ${admin ? "lg:col-span-2" : ""}`}>
          <h2 className="font-semibold text-sm text-gray-800 mb-3">Les chambres en ce moment</h2>
          <div className="grid grid-cols-7 gap-1.5">
            {chambres.map(c => {
              const [nom, teinte] = situation(c);
              return (
                <Link key={c._id} to="/etat-chambres" title={c.note && nom === "En panne" ? `${nom} : ${c.note}` : nom}
                  className={`rounded-lg py-3 text-center text-sm font-bold ${teinte}`}>{c.numero}</Link>
              );
            })}
          </div>
          <div className="flex flex-wrap gap-3 mt-3 text-xs text-gray-500">
            {[["Occupée", "bg-primary"], ["Attendue", "ring-2 ring-primary"], ["Libre", "bg-[#E5E1CC]"], ["À nettoyer", "bg-amber-200"], ["En panne", "bg-gray-700"]].map(([n, t]) => (
              <span key={n} className="flex items-center gap-1.5"><i className={`w-2.5 h-2.5 rounded-sm ${t}`} />{n}</span>
            ))}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <Liste titre="Arrivées du jour" vide="Aucune arrivée attendue" lignes={arrivees} />
        <Liste titre="Départs à faire" vide="Aucun départ" lignes={departs} />
      </div>

      {/* Bouton rapport — employé seulement */}
      {user.role === "receptionniste" && (
        <div className="bg-white border border-gray-100 rounded-2xl p-6 shadow-sm">
          <h3 className="font-semibold text-gray-700 mb-1">Envoyer le rapport du jour</h3>
          <p className="text-gray-400 text-sm mb-4">
            Cliquez pour transmettre le résumé financier d'aujourd'hui à l'administrateur.
          </p>
          <button onClick={envoyerRapport}
            className="bg-secondary text-white px-6 py-2.5 rounded-lg font-medium hover:bg-yellow-800 transition text-sm">
            Envoyer le rapport
          </button>
        </div>
      )}
    </div>
  );
}
