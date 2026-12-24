// pages/Recettes.jsx
import { useState, useEffect } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { ChevronRight, ChevronLeft } from "lucide-react";
import { telechargerRecu } from "../recu.js";
import { confirmer, erreur as signaler } from "../dialogue.jsx";

const MOIS = ["Janvier","Février","Mars","Avril","Mai","Juin","Juillet","Août","Septembre","Octobre","Novembre","Décembre"];

const API = import.meta.env.VITE_API_URL || "http://localhost:5000";

const MODES_PAIEMENT = ["Comptant", "Wave", "Orange Money", "Carte de débit", "Carte de crédit"];

const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`;
};

const diffNuits = (debut, depart) => {
  if (!debut || !depart) return 0;
  return Math.max(0, Math.round((new Date(depart) - new Date(debut)) / 86400000));
};

const F = (n) => `${(n || 0).toLocaleString("fr-FR")} F`;
const jourUTC = (decalage = 0) => new Date(Date.now() + decalage * 86400000).toISOString().slice(0, 10);
const paye = (r) => r.suiviPaiements ? r.paiements.reduce((s, p) => s + p.montant, 0) : r.montantTotal;

// Même règle que le serveur : remboursement seulement si prévenu 48 h avant
const nouveauMontant = (r, depart, erreurSaisie) => {
  const nuits = diffNuits(r.dateDebut.slice(0, 10), depart);
  const plein = nuits * r.prixParNuit + (r.ajustement || 0);
  if (erreurSaisie) return plein;
  if (depart > r.dateDepart.slice(0, 10)) return Math.max(r.montantTotal, plein);
  if (depart < jourUTC(2)) return r.montantTotal;
  return r.montantTotal - (r.nuits - nuits) * r.prixParNuit;
};

const formatDate = (dateStr) => {
  if (!dateStr) return "—";
  const d = new Date(dateStr);
  return new Date(d.getTime() + d.getTimezoneOffset() * 60000).toLocaleDateString("fr-FR");
};

export default function Recettes() {
  const [typeSelectionne, setTypeSelectionne] = useState(null); // type cliqué
  const [showForm, setShowForm]   = useState(false);
  const [formData, setFormData]   = useState({
    numChambre: "", chambreType: "", nom: "", telephone: "",
    dateDebut: today(), dateDepart: "", modePaiement: "", montantRecu: "",
  });
  const [reservations, setReservations] = useState([]);
  const [loading, setLoading] = useState(false);
  const [chambres, setChambres] = useState([]);
  const [filtreMonth, setFiltreMonth] = useState(new Date().getMonth() + 1);
  const [filtreYear,  setFiltreYear]  = useState(new Date().getFullYear());

  const [aAnnuler, setAAnnuler] = useState(null); // réservation à annuler
  const [motif, setMotif] = useState("");

  const [aModifier, setAModifier] = useState(null); // séjour à modifier
  const [nouveauDepart, setNouveauDepart] = useState("");
  const [motifModif, setMotifModif] = useState("");

  const [argent, setArgent] = useState(null); // paiement ou remboursement
  const [somme, setSomme] = useState("");
  const [mode, setMode] = useState("Comptant");
  const [partant, setPartant] = useState(null); // départ avec compte non soldé
  const [motifSolde, setMotifSolde] = useState("");
  const [erreurSaisie, setErreurSaisie] = useState(false);
  const [envoi, setEnvoi] = useState(false);
  const [aDeplacer, setADeplacer] = useState(null); // changement de chambre
  const [nouvelleChambre, setNouvelleChambre] = useState("");
  const [motifChambre, setMotifChambre] = useState("");
  const [detailPanne, setDetailPanne] = useState("");
  const [offert, setOffert] = useState(false);
  const admin = JSON.parse(localStorage.getItem("user") || "{}").role === "admin";

  const token   = localStorage.getItem("token");
  const headers = { Authorization: `Bearer ${token}` };

  const fetchReservations = async () => {
    try {
      const res  = await fetch(`${API}/api/recettes`, { headers });
      const data = await res.json();
      setReservations(Array.isArray(data) ? data : []);
    } catch (err) { console.error(err); }
  };

  const fetchChambres = () =>
    fetch(`${API}/api/chambres`, { headers })
      .then(r => r.json())
      .then(d => setChambres(Array.isArray(d) ? d : []))
      .catch(console.error);

  useEffect(() => {
    fetchReservations();
    fetchChambres();
  }, []);

  // Arrivée depuis une case libre du calendrier : formulaire déjà rempli
  const { state: depuisCalendrier } = useLocation();
  const aller = useNavigate();
  useEffect(() => {
    if (!depuisCalendrier?.numChambre) return;
    const c = chambres.find(x => x.numero === depuisCalendrier.numChambre);
    if (!c) return;
    const lendemain = new Date(Date.parse(depuisCalendrier.dateDebut) + 86400000).toISOString().slice(0, 10);
    setFormData({ numChambre: c.numero, chambreType: c.type, nom: "", telephone: "",
      dateDebut: depuisCalendrier.dateDebut, dateDepart: lendemain, modePaiement: "", montantRecu: "" });
    setShowForm(true);
    aller("/recettes", { replace: true, state: null });
    setTimeout(() => document.getElementById("form-resa")?.scrollIntoView({ behavior: "smooth" }), 200);
  }, [chambres, depuisCalendrier]);

  // Regroupe les chambres par type
  const CHAMBRES_PAR_TYPE = Object.values(chambres.reduce((acc, c) => {
    acc[c.type] ||= { type: c.type, prix: c.prix, nums: [] };
    acc[c.type].nums.push(c.numero);
    return acc;
  }, {}));

  // Chambres occupées AUJOURD'HUI
  const todayDate = new Date(); todayDate.setHours(0, 0, 0, 0);
  const chambresOccupees = new Set(
    reservations.filter(r => {
      const debut  = new Date(r.dateDebut);  debut.setHours(0,0,0,0);
      const depart = new Date(r.dateDepart); depart.setHours(0,0,0,0);
      return !r.annulationTardive && debut <= todayDate && depart > todayDate;
    }).map(r => r.numChambre)
  );

  const etats = Object.fromEntries(chambres.map(c => [c.numero, c.etat]));

  const chambreInfo = CHAMBRES_PAR_TYPE.find(c => c.type === formData.chambreType);
  const nuits        = diffNuits(formData.dateDebut, formData.dateDepart);
  const montantTotal = chambreInfo ? chambreInfo.prix * nuits : 0;

  const handleTypeClick = (groupe) => {
    setTypeSelectionne(typeSelectionne?.type === groupe.type ? null : groupe);
    setShowForm(false);
  };

  const handleNumClick = (num, groupe) => {
    if (chambresOccupees.has(num) || etats[num] === "panne") return;
    setFormData({
      numChambre: num, chambreType: groupe.type,
      nom: "", telephone: "", dateDebut: today(), dateDepart: "", modePaiement: "", montantRecu: "",
    });
    setShowForm(true);
    setTimeout(() => document.getElementById("form-resa")?.scrollIntoView({ behavior: "smooth" }), 100);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!formData.dateDepart)  return signaler("Veuillez saisir une date de départ.");
    if (nuits <= 0)            return signaler("La date de départ doit être après la date d'arrivée.");
    if (!formData.modePaiement) return signaler("Veuillez sélectionner un mode de paiement.");
    setLoading(true);
    try {
      const res = await fetch(`${API}/api/recettes`, {
        method: "POST",
        headers: { ...headers, "Content-Type": "application/json" },
        body: JSON.stringify(formData),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message);
      setShowForm(false);
      setTypeSelectionne(null);
      setFormData({ numChambre:"", chambreType:"", nom:"", telephone:"", dateDebut: today(), dateDepart:"", modePaiement:"", montantRecu:"" });
      fetchReservations();
    } catch (err) { signaler(err.message); }
    finally { setLoading(false); }
  };

  const ouvrirModification = (r) => {
    setAModifier(r); setNouveauDepart(r.dateDepart.slice(0, 10)); setMotifModif(""); setErreurSaisie(false);
  };
  const nuitsModif   = aModifier ? diffNuits(aModifier.dateDebut.slice(0, 10), nouveauDepart) : 0;
  const montantModif = aModifier && nuitsModif > 0 ? nouveauMontant(aModifier, nouveauDepart, erreurSaisie) : 0;
  const solde        = aModifier ? montantModif - paye(aModifier) : 0;
  const inchange     = !aModifier || nouveauDepart === aModifier.dateDepart.slice(0, 10);
  const sansPreavis  = !inchange && !erreurSaisie && nouveauDepart < aModifier.dateDepart.slice(0, 10) && nouveauDepart < jourUTC(2);
  const lendemainArrivee = aModifier
    ? new Date(new Date(aModifier.dateDebut).getTime() + 86400000).toISOString().slice(0, 10)
    : "";

  const confirmerModification = async (e) => {
    e.preventDefault();
    try {
      const res = await fetch(`${API}/api/recettes/${aModifier._id}/sejour`, {
        method: "PATCH",
        headers: { ...headers, "Content-Type": "application/json" },
        body: JSON.stringify({ dateDepart: nouveauDepart, motif: motifModif, erreurSaisie }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message);
      setAModifier(null);
      fetchReservations();
    } catch (err) { signaler(err.message); }
  };

  const confirmerAnnulation = async (e) => {
    e.preventDefault();
    try {
      const res = await fetch(`${API}/api/recettes/${aAnnuler._id}/annuler`, {
        method: "PATCH",
        headers: { ...headers, "Content-Type": "application/json" },
        body: JSON.stringify({ motif, mode, erreurSaisie }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message);
      setAAnnuler(null); setMotif("");
      fetchReservations();
    } catch (err) { signaler(err.message); }
  };

  const appeler = async (r, chemin, method, corps, fermer) => {
    setEnvoi(true);
    try {
      const res = await fetch(`${API}/api/recettes/${r._id}/${chemin}`, {
        method, headers: { ...headers, "Content-Type": "application/json" }, body: JSON.stringify(corps || {}),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message);
      fermer?.();
    } catch (err) { signaler(err.message); }
    await Promise.all([fetchReservations(), fetchChambres()]);
    setEnvoi(false);
  };

  const ouvrirArgent = (r) => {
    setArgent(r); setSomme(String(Math.abs(r.montantTotal - paye(r)))); setMode(r.modePaiement || "Comptant");
  };
  const reste = argent ? argent.montantTotal - paye(argent) : 0;
  const arriver = async (r) => {
    if (await confirmer(`${r.nom} est arrivé ?`, { titre: "Arrivée" })) appeler(r, "arrivee", "PATCH");
  };
  const partir = async (r) => {
    if (r.montantTotal !== paye(r)) { setPartant(r); setMotifSolde(""); }
    else if (await confirmer(`${r.nom} est parti ?`, { titre: "Départ" })) appeler(r, "depart", "PATCH");
  };

  const annulationATemps = aAnnuler && (erreurSaisie || aAnnuler.dateDebut.slice(0, 10) >= jourUTC(2));

  // Chambres libres pour les nuits restantes (le serveur vérifie aussi les demandes en ligne)
  const libresPour = (r) => chambres.filter(c => {
    const debut = r.dateDebut.slice(0, 10) > jourUTC() ? r.dateDebut.slice(0, 10) : jourUTC();
    return c.numero !== r.numChambre && c.etat !== "panne" && !reservations.some(x =>
      x._id !== r._id && !x.annulationTardive && x.numChambre === c.numero &&
      x.dateDebut.slice(0, 10) < r.dateDepart.slice(0, 10) && x.dateDepart.slice(0, 10) > debut);
  });

  // Calcul affiché avant de changer de chambre (même règle que le serveur)
  const choisie = chambres.find(c => String(c.numero) === nouvelleChambre);
  let calcul = null;
  if (aDeplacer && choisie) {
    const debut = aDeplacer.dateDebut.slice(0, 10) > jourUTC() ? aDeplacer.dateDebut.slice(0, 10) : jourUTC();
    const restantes = diffNuits(debut, aDeplacer.dateDepart.slice(0, 10));
    const ecart = choisie.prix - aDeplacer.prixParNuit;
    const total = aDeplacer.montantTotal + (ecart > 0 && offert ? 0 : ecart * restantes);
    calcul = { restantes, ecart, total, solde: total - paye(aDeplacer) };
  }

  const actions = (r) => (
    <>
                    <button onClick={() => telechargerRecu(r)} className="text-blue-700 hover:underline">Reçu</button>
                    {r.annulationTardive ? <span className="text-red-500">Annulée trop tard</span> : (
                      <>
                        {!r.arriveeLe && r.dateDebut.slice(0, 10) <= jourUTC() && (
                          <button onClick={() => arriver(r)} className="bg-green-600 text-white px-3 py-1 rounded-lg">Arrivé</button>
                        )}
                        {r.arriveeLe && !r.departLe && (
                          <button onClick={() => partir(r)} className="bg-primary text-white px-3 py-1 rounded-lg">Parti</button>
                        )}
                        {r.departLe && <span className="text-gray-400">Parti</span>}
                        <button onClick={() => ouvrirArgent(r)} className="text-green-700 hover:underline">Paiement</button>
                        {!r.departLe && <button onClick={() => ouvrirModification(r)} className="text-secondary hover:underline">Modifier</button>}
                        {!r.departLe && <button onClick={() => { setADeplacer(r); setNouvelleChambre(""); setMotifChambre(""); setDetailPanne(""); setOffert(false); }} className="text-purple-700 hover:underline">Changer de chambre</button>}
                        {!r.departLe && (!r.arriveeLe || admin) && (
                          <button onClick={() => { setAAnnuler(r); setMotif(""); setErreurSaisie(false); setMode(r.modePaiement || "Comptant"); }} className="text-red-500 hover:text-red-700">Annuler</button>
                        )}
                      </>
                    )}
    </>
  );

  const champ = "w-full border border-gray-200 rounded-lg px-4 py-3 text-sm focus:outline-none focus:border-primary";
  const caseErreur = admin && (
    <label className="flex items-center gap-2 text-xs text-gray-500">
      <input type="checkbox" checked={erreurSaisie} onChange={e => setErreurSaisie(e.target.checked)} />
      Erreur de saisie (admin) : ne pas appliquer la règle des 48 h
    </label>
  );

  return (
    <div className="p-6 space-y-8">
      {argent && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 px-4">
          <form onSubmit={e => { e.preventDefault(); appeler(argent, "paiements", "POST", { montant: Number(somme), mode }, () => setArgent(null)); }}
            className="bg-white rounded-2xl p-6 w-full max-w-md space-y-4 shadow-2xl max-h-[90vh] overflow-y-auto">
            <h3 className="font-display text-lg text-primary font-bold">Paiements — {argent.nom}</h3>
            <p className="text-sm text-gray-600">Total : <b>{F(argent.montantTotal)}</b> — payé : <b>{F(paye(argent))}</b></p>
            <ul className="text-xs text-gray-500 space-y-1">
              {argent.suiviPaiements ? argent.paiements.map(p => (
                <li key={p._id}>{new Date(p.le).toLocaleString("fr-FR")} — {p.montant < 0 ? "Remboursé" : "Reçu"} {F(Math.abs(p.montant))} ({p.mode}) — {p.par?.name || "—"}</li>
              )) : <li>Ancienne réservation : considérée payée en entier.</li>}
            </ul>
            {reste !== 0 && (
              <>
                <label className={`block text-sm font-bold ${reste > 0 ? "text-green-700" : "text-red-600"}`}>
                  {reste > 0 ? `Reste à payer : ${F(reste)}` : `À rembourser : ${F(-reste)}`}
                  <input type="number" required min="1" max={Math.abs(reste)} value={somme} onChange={e => setSomme(e.target.value)} className={champ + " mt-1"} />
                </label>
                <select value={mode} onChange={e => setMode(e.target.value)} className={champ + " bg-white"}>
                  {MODES_PAIEMENT.map(m => <option key={m}>{m}</option>)}
                </select>
              </>
            )}
            <div className="flex gap-3 justify-end">
              <button type="button" onClick={() => setArgent(null)} className="bg-gray-100 text-gray-600 px-5 py-2.5 rounded-lg text-sm font-medium">Fermer</button>
              {reste !== 0 && (
                <button type="submit" disabled={envoi} className="bg-primary text-white px-5 py-2.5 rounded-lg text-sm font-semibold disabled:opacity-50">
                  {reste > 0 ? "Encaisser" : "Rembourser"}
                </button>
              )}
            </div>
          </form>
        </div>
      )}

      {aDeplacer && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 px-4">
          <form onSubmit={e => { e.preventDefault(); appeler(aDeplacer, "chambre", "PATCH", { numChambre: Number(nouvelleChambre), motif: motifChambre === "Autre" ? detailPanne : motifChambre, offert }, () => setADeplacer(null)); }}
            className="bg-white rounded-2xl p-6 w-full max-w-md space-y-4 shadow-2xl max-h-[90vh] overflow-y-auto">
            <h3 className="font-display text-lg text-primary font-bold">Changer de chambre</h3>
            <p className="text-sm text-gray-600">{aDeplacer.nom} — actuellement chambre #{aDeplacer.numChambre}, qui sera marquée En panne.</p>
            <select required value={motifChambre} onChange={e => setMotifChambre(e.target.value)} className={champ + " bg-white"}>
              <option value="" disabled>Quelle est la panne ?</option>
              {["Ventilateur en panne", "Climatiseur en panne", "Lumière en panne", "Lit cassé", "Autre"].map(m => <option key={m}>{m}</option>)}
            </select>
            {motifChambre === "Autre" && (
              <input required minLength={3} maxLength={200} value={detailPanne} onChange={e => setDetailPanne(e.target.value)}
                placeholder="Décrivez la panne" className={champ} />
            )}
            <select required value={nouvelleChambre} onChange={e => setNouvelleChambre(e.target.value)} className={champ + " bg-white"}>
              <option value="" disabled>Nouvelle chambre...</option>
              {libresPour(aDeplacer).map(c => (
                <option key={c.numero} value={c.numero}>#{c.numero} — {c.type} — {F(c.prix)}{c.etat === "a_nettoyer" ? " (à nettoyer)" : ""}</option>
              ))}
            </select>
            {libresPour(aDeplacer).length === 0 && <p className="text-sm text-red-600">Aucune chambre libre sur ces dates.</p>}
            {calcul && (
              <div className="bg-gray-50 rounded-lg px-4 py-3 text-sm space-y-1">
                <p>Nuits restantes : <b>{calcul.restantes}</b></p>
                <p>Total : {F(aDeplacer.montantTotal)} → <b>{F(calcul.total)}</b></p>
                <p className={`font-bold ${calcul.solde > 0 ? "text-green-700" : calcul.solde < 0 ? "text-red-600" : "text-gray-500"}`}>
                  {calcul.solde > 0 ? `Le client doit payer : ${F(calcul.solde)}` : calcul.solde < 0 ? `À rendre au client : ${F(-calcul.solde)}` : "Rien à payer ni à rendre"}
                </p>
              </div>
            )}
            {calcul?.ecart > 0 && (
              <label className="flex items-center gap-2 text-sm text-gray-600">
                <input type="checkbox" checked={offert} onChange={e => setOffert(e.target.checked)} />
                Ne pas faire payer la différence (geste de l'hôtel)
              </label>
            )}
            <div className="flex gap-3 justify-end">
              <button type="button" onClick={() => setADeplacer(null)} className="bg-gray-100 text-gray-600 px-5 py-2.5 rounded-lg text-sm font-medium">Retour</button>
              <button type="submit" disabled={envoi} className="bg-primary text-white px-5 py-2.5 rounded-lg text-sm font-semibold disabled:opacity-50">Confirmer</button>
            </div>
          </form>
        </div>
      )}

      {partant && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 px-4">
          <form onSubmit={e => { e.preventDefault(); appeler(partant, "depart", "PATCH", { motif: motifSolde }, () => setPartant(null)); }}
            className="bg-white rounded-2xl p-6 w-full max-w-md space-y-4 shadow-2xl max-h-[90vh] overflow-y-auto">
            <h3 className="font-display text-lg text-primary font-bold">Départ de {partant.nom}</h3>
            <p className="text-sm font-bold text-red-600">
              Compte non soldé : {partant.montantTotal > paye(partant) ? "reste à payer" : "à rembourser"} {F(Math.abs(partant.montantTotal - paye(partant)))}
            </p>
            <textarea value={motifSolde} onChange={e => setMotifSolde(e.target.value)} required minLength={3} rows={2}
              placeholder="Pourquoi part-il ainsi ? (obligatoire)" className={champ} />
            <div className="flex gap-3 justify-end">
              <button type="button" onClick={() => setPartant(null)} className="bg-gray-100 text-gray-600 px-5 py-2.5 rounded-lg text-sm font-medium">Retour</button>
              <button type="submit" disabled={envoi} className="bg-primary text-white px-5 py-2.5 rounded-lg text-sm font-semibold">Confirmer le départ</button>
            </div>
          </form>
        </div>
      )}
      <div>
        <h1 className="font-display text-2xl text-gray-800 font-bold">Réservations</h1>
        <p className="text-gray-400 text-sm mt-1">Sélectionnez un type de chambre pour voir les disponibilités</p>
      </div>

      {/* Grille des types de chambres */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {CHAMBRES_PAR_TYPE.map((groupe) => {
          const dispo = groupe.nums.filter(n => !chambresOccupees.has(n) && etats[n] !== "panne").length;
          const total = groupe.nums.length;
          const isOpen = typeSelectionne?.type === groupe.type;

          return (
            <div key={groupe.type} className={`rounded-2xl border-2 shadow-sm transition-all ${
              isOpen ? "border-secondary bg-secondary/5" : "border-gray-100 bg-white hover:shadow-md"
            }`}>
              {/* En-tête du type */}
              <div
                className="p-5 cursor-pointer"
                onClick={() => handleTypeClick(groupe)}
              >
                <div className="flex items-start justify-between mb-3">
                  <h3 className="font-semibold text-gray-800 text-sm">{groupe.type}</h3>
                  <span className="bg-green-100 text-green-700 text-xs font-bold px-2 py-1 rounded-full">
                    {groupe.prix.toLocaleString("fr-FR")} F/nuit
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className={`text-xs font-medium ${dispo > 0 ? "text-green-600" : "text-red-500"}`}>
                    {dispo}/{total} chambre{dispo > 1 ? "s" : ""} disponible{dispo > 1 ? "s" : ""}
                  </span>
                  <ChevronRight size={16} className={`text-gray-400 transition-transform ${isOpen ? "rotate-90" : ""}`} />
                </div>
              </div>

              {/* Numéros de chambres — visible si type sélectionné */}
              {isOpen && (
                <div className="px-5 pb-5 border-t border-gray-100 pt-4">
                  <p className="text-xs text-gray-400 mb-3 font-medium">Choisir une chambre :</p>
                  <div className="flex flex-wrap gap-2">
                    {groupe.nums.map(num => {
                      const panne  = etats[num] === "panne";
                      const occupe = chambresOccupees.has(num) || panne;
                      const resa   = reservations.find(r => {
                        const debut  = new Date(r.dateDebut);  debut.setHours(0,0,0,0);
                        const depart = new Date(r.dateDepart); depart.setHours(0,0,0,0);
                        return !r.annulationTardive && r.numChambre === num && debut <= todayDate && depart > todayDate;
                      });
                      return (
                        <div key={num} className="text-center">
                          <button
                            onClick={() => handleNumClick(num, groupe)}
                            disabled={occupe}
                            title={panne ? "En panne" : occupe && resa ? `Occupée par ${resa.nom} jusqu'au ${formatDate(resa.dateDepart)}` : "Disponible"}
                            className={`w-14 h-14 rounded-xl text-lg font-display font-bold border-2 transition-all ${
                              occupe
                                ? "bg-red-50 border-red-200 text-red-400 cursor-not-allowed"
                                : formData.numChambre === num
                                  ? "bg-secondary border-secondary text-white scale-105"
                                  : "bg-green-50 border-green-200 text-green-700 hover:bg-green-100 hover:scale-105"
                            }`}
                          >
                            {num}
                          </button>
                          <p className={`text-xs mt-1 font-medium ${occupe ? "text-red-400" : "text-green-600"}`}>
                            {panne ? "En panne" : occupe ? "Occupée" : etats[num] === "a_nettoyer" ? "À nettoyer" : "Libre"}
                          </p>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Fenêtre de modification du séjour */}
      {aModifier && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 px-4">
          <form onSubmit={confirmerModification} className="bg-white rounded-2xl p-6 w-full max-w-md space-y-4 shadow-2xl max-h-[90vh] overflow-y-auto">
            <h3 className="font-display text-lg text-primary font-bold">Modifier le séjour</h3>
            <p className="text-sm text-gray-600">
              {aModifier.nom} — chambre #{aModifier.numChambre} — arrivée le {formatDate(aModifier.dateDebut)}
            </p>
            <div>
              <label className="text-sm text-gray-600 font-medium block mb-1">Nouvelle date de départ</label>
              <input type="date" required min={lendemainArrivee} value={nouveauDepart}
                onChange={e => setNouveauDepart(e.target.value)}
                className="w-full border border-gray-200 rounded-lg px-4 py-3 text-sm focus:outline-none focus:border-primary" />
            </div>
            {nuitsModif > 0 && (
              <div className="bg-gray-50 rounded-lg px-4 py-3 text-sm space-y-1">
                <p>{aModifier.nuits} → <b>{nuitsModif} nuit{nuitsModif > 1 ? "s" : ""}</b></p>
                <p>Nouveau total : <b>{montantModif.toLocaleString("fr-FR")} F</b></p>
                {solde !== 0 && (
                  <p className={`font-bold ${solde > 0 ? "text-green-700" : "text-red-600"}`}>
                    {solde > 0 ? "Reste à encaisser" : "À rembourser"} : {F(Math.abs(solde))}
                  </p>
                )}
                {sansPreavis && (
                  <p className="text-red-600">Prévenu moins de 48 h avant : pas de remboursement. Remboursement possible pour un départ à partir du {formatDate(jourUTC(2))}.</p>
                )}
              </div>
            )}
            {caseErreur}
            <textarea value={motifModif} onChange={e => setMotifModif(e.target.value)} required minLength={3} rows={2}
              placeholder="Motif (obligatoire)"
              className="w-full border border-gray-200 rounded-lg px-4 py-3 text-sm focus:outline-none focus:border-primary" />
            <div className="flex gap-3 justify-end">
              <button type="button" onClick={() => setAModifier(null)} className="bg-gray-100 text-gray-600 px-5 py-2.5 rounded-lg text-sm font-medium">Retour</button>
              <button type="submit" disabled={inchange} className="bg-primary text-white px-5 py-2.5 rounded-lg text-sm font-semibold disabled:opacity-50">Confirmer</button>
            </div>
          </form>
        </div>
      )}

      {/* Fenêtre d'annulation */}
      {aAnnuler && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 px-4">
          <form onSubmit={confirmerAnnulation} className="bg-white rounded-2xl p-6 w-full max-w-md space-y-4 shadow-2xl max-h-[90vh] overflow-y-auto">
            <h3 className="font-display text-lg text-primary font-bold">Annuler la réservation</h3>
            <p className="text-sm text-gray-600">
              {aAnnuler.nom} — chambre #{aAnnuler.numChambre} — {aAnnuler.montantTotal?.toLocaleString("fr-FR")} F
            </p>
            <textarea value={motif} onChange={e => setMotif(e.target.value)} required minLength={3} autoFocus rows={3}
              placeholder="Motif de l'annulation (obligatoire)"
              className="w-full border border-gray-200 rounded-lg px-4 py-3 text-sm focus:outline-none focus:border-primary" />
            {paye(aAnnuler) > 0 && (annulationATemps ? (
              <label className="block text-sm font-bold text-red-600">
                Rendez {F(paye(aAnnuler))} au client, par :
                <select value={mode} onChange={e => setMode(e.target.value)} className={champ + " bg-white mt-1"}>
                  {MODES_PAIEMENT.map(m => <option key={m}>{m}</option>)}
                </select>
              </label>
            ) : (
              <p className="text-sm font-bold text-red-600">Prévenu moins de 48 h avant : les {F(paye(aAnnuler))} versés sont gardés.</p>
            ))}
            {caseErreur}
            <div className="flex gap-3 justify-end">
              <button type="button" onClick={() => setAAnnuler(null)} className="bg-gray-100 text-gray-600 px-5 py-2.5 rounded-lg text-sm font-medium">Retour</button>
              <button type="submit" className="bg-primary text-white px-5 py-2.5 rounded-lg text-sm font-semibold">Confirmer l'annulation</button>
            </div>
          </form>
        </div>
      )}

      {/* Formulaire */}
      {showForm && chambreInfo && (
        <div id="form-resa" className="bg-white border border-secondary/20 rounded-2xl p-6 shadow-sm">
          <div className="mb-5">
            <h3 className="font-display text-xl text-primary font-bold">
              Chambre #{formData.numChambre} — {chambreInfo.type}
            </h3>
            <p className="text-secondary text-sm font-semibold mt-0.5">
              {chambreInfo.prix.toLocaleString("fr-FR")} FCFA / nuit
            </p>
          </div>

          <form onSubmit={handleSubmit} className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="text-sm text-gray-600 font-medium block mb-1">Nom du client</label>
              <input type="text" required autoComplete="off" value={formData.nom}
                onChange={e => setFormData(p => ({ ...p, nom: e.target.value }))}
                className="w-full border border-gray-200 rounded-lg px-4 py-3 text-sm focus:outline-none focus:border-primary transition" />
            </div>

            <div>
              <label className="text-sm text-gray-600 font-medium block mb-1">Téléphone</label>
              <input type="tel" required autoComplete="off" value={formData.telephone}
                onChange={e => setFormData(p => ({ ...p, telephone: e.target.value }))}
                className="w-full border border-gray-200 rounded-lg px-4 py-3 text-sm focus:outline-none focus:border-primary transition" />
            </div>

            <div>
              <label className="text-sm text-gray-600 font-medium block mb-1">Date d'arrivée</label>
              <input type="date" required value={formData.dateDebut}
                onChange={e => setFormData(p => ({ ...p, dateDebut: e.target.value }))}
                className="w-full border border-gray-200 rounded-lg px-4 py-3 text-sm focus:outline-none focus:border-primary transition" />
            </div>

            <div>
              <label className="text-sm text-gray-600 font-medium block mb-1">Date de départ</label>
              <input type="date" required value={formData.dateDepart} min={formData.dateDebut}
                onChange={e => setFormData(p => ({ ...p, dateDepart: e.target.value }))}
                className="w-full border border-gray-200 rounded-lg px-4 py-3 text-sm focus:outline-none focus:border-primary transition" />
            </div>

            <div>
              <label className="text-sm text-gray-600 font-medium block mb-1">Mode de paiement</label>
              <select required value={formData.modePaiement}
                onChange={e => setFormData(p => ({ ...p, modePaiement: e.target.value }))}
                className="w-full border border-gray-200 rounded-lg px-4 py-3 text-sm focus:outline-none focus:border-primary transition bg-white">
                <option value="" disabled>Sélectionner...</option>
                {MODES_PAIEMENT.map(m => <option key={m} value={m}>{m}</option>)}
              </select>
            </div>

            <div>
              <label className="text-sm text-gray-600 font-medium block mb-1">Durée du séjour</label>
              <input value={nuits > 0 ? `${nuits} nuit${nuits > 1 ? "s" : ""}` : "—"} readOnly
                className="w-full border border-gray-200 rounded-lg px-4 py-3 text-sm bg-gray-50 text-gray-600" />
            </div>

            <div className="md:col-span-2">
              <label className="text-sm text-gray-600 font-medium block mb-1">Montant reçu maintenant (0 si rien)</label>
              <input type="number" required min="0" max={montantTotal} value={formData.montantRecu}
                onChange={e => setFormData(p => ({ ...p, montantRecu: e.target.value }))}
                className={champ + " mb-4"} />
              <label className="text-sm text-gray-600 font-medium block mb-1">Montant total</label>
              <input
                value={nuits > 0 ? `${montantTotal.toLocaleString("fr-FR")} FCFA` : "—"}
                readOnly
                className="w-full border border-gray-200 rounded-lg px-4 py-3 text-sm bg-gray-50 text-primary font-bold text-lg"
              />
            </div>

            <div className="md:col-span-2 flex gap-3">
              <button type="submit" disabled={loading}
                className="bg-secondary text-white px-6 py-2.5 rounded-lg font-medium text-sm hover:bg-yellow-800 transition disabled:opacity-60">
                {loading ? "Enregistrement..." : "Valider la réservation"}
              </button>
              <button type="button" onClick={() => { setShowForm(false); setTypeSelectionne(null); }}
                className="bg-gray-100 text-gray-600 px-6 py-2.5 rounded-lg font-medium text-sm hover:bg-gray-200 transition">
                Fermer
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Tableau des réservations */}
      <div>
        <div className="flex items-center justify-between mb-4 flex-wrap gap-3">
          <h2 className="font-display text-xl text-gray-800 font-bold">Liste des réservations</h2>
          {/* Sélecteur mois */}
          <div className="flex items-center gap-3 bg-white border border-gray-100 rounded-xl px-4 py-2 shadow-sm">
            <button onClick={() => {
              if (filtreMonth === 1) { setFiltreMonth(12); setFiltreYear(y => y - 1); }
              else setFiltreMonth(m => m - 1);
            }} className="text-gray-400 hover:text-primary transition">
              <ChevronLeft size={18} />
            </button>
            <span className="font-semibold text-gray-700 text-sm min-w-[130px] text-center">
              {MOIS[filtreMonth - 1]} {filtreYear}
            </span>
            <button onClick={() => {
              if (filtreMonth === 12) { setFiltreMonth(1); setFiltreYear(y => y + 1); }
              else setFiltreMonth(m => m + 1);
            }} className="text-gray-400 hover:text-primary transition">
              <ChevronRight size={18} />
            </button>
          </div>
        </div>

        {(() => {
          const resFiltrees = reservations.filter(r => {
            if (!r.dateDebut) return false;
            const d = new Date(r.dateDebut);
            return d.getMonth() + 1 === filtreMonth && d.getFullYear() === filtreYear;
          });
          const totalMois = resFiltrees.reduce((s, r) => s + (r.montantTotal || 0), 0);
          return (
        <>
        {resFiltrees.length > 0 && (
          <div className="flex gap-3 mb-3">
            <span className="text-xs bg-blue-50 text-blue-700 font-semibold px-3 py-1.5 rounded-full">
              {resFiltrees.length} réservation{resFiltrees.length > 1 ? "s" : ""}
            </span>
            <span className="text-xs bg-green-50 text-green-700 font-semibold px-3 py-1.5 rounded-full">
              {totalMois.toLocaleString("fr-FR")} FCFA
            </span>
          </div>
        )}
        {/* Téléphone : une carte par réservation */}
        <div className="md:hidden space-y-3">
          {resFiltrees.length === 0 && <p className="text-gray-400 text-sm">Aucune réservation.</p>}
          {resFiltrees.map(r => (
            <div key={r._id} className="bg-white rounded-2xl border border-gray-100 shadow-sm p-4 space-y-2">
              <div className="flex justify-between gap-3">
                <p className="font-bold text-gray-800">{r.nom}</p>
                <p className="font-bold text-primary whitespace-nowrap">Chambre #{r.numChambre}</p>
              </div>
              <p className="text-sm text-gray-500">{r.telephone} — {r.chambreType}</p>
              <p className="text-sm text-gray-600">{formatDate(r.dateDebut)} → {formatDate(r.dateDepart)} ({r.nuits}n)</p>
              <p className="text-sm">
                <b className="text-green-700">{F(r.montantTotal)}</b> ({r.modePaiement || "—"}) —{" "}
                {r.montantTotal === paye(r) ? <span className="text-gray-400">Soldé</span>
                  : r.montantTotal > paye(r) ? <b className="text-red-600">Reste {F(r.montantTotal - paye(r))}</b>
                  : <b className="text-blue-700">Rendre {F(paye(r) - r.montantTotal)}</b>}
              </p>
              <div className="flex flex-wrap items-center gap-x-5 gap-y-3 pt-2 border-t border-gray-100 text-sm font-semibold">{actions(r)}</div>
            </div>
          ))}
        </div>
        <div className="hidden md:block bg-white rounded-2xl shadow-sm border border-gray-100 overflow-auto" style={{ maxHeight: "420px" }}>
          <table className="min-w-full">
            <thead className="bg-primary text-white sticky top-0 z-10">
              <tr>
                {["#","Client","Téléphone","Chambre","Arrivée","Départ","Nuits","Montant","Reste","Paiement","Action"].map(h => (
                  <th key={h} className={`py-3 px-3 text-left text-xs font-semibold uppercase tracking-wider ${h === "Action" ? "sticky right-0 bg-primary" : ""}`}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-50">
              {resFiltrees.length > 0 ? resFiltrees.map(r => (
                <tr key={r._id} className="hover:bg-gray-50 transition">
                  <td className="py-3 px-3 text-sm font-bold text-primary">#{r.numChambre || "—"}</td>
                  <td className="py-3 px-3 text-sm font-medium text-gray-800">{r.nom}</td>
                  <td className="py-3 px-3 text-sm text-gray-500">{r.telephone}</td>
                  <td className="py-3 px-3 text-xs text-gray-600">{r.chambreType}</td>
                  <td className="py-3 px-3 text-sm text-gray-600">{formatDate(r.dateDebut)}</td>
                  <td className="py-3 px-3 text-sm text-gray-600">{formatDate(r.dateDepart)}</td>
                  <td className="py-3 px-3 text-sm text-gray-600">{r.nuits}n</td>
                  <td className="py-3 px-3 text-sm font-bold text-green-700">{r.montantTotal?.toLocaleString("fr-FR")} F</td>
                  <td className="py-3 px-3 text-sm font-semibold whitespace-nowrap">
                    {r.montantTotal === paye(r) ? <span className="text-gray-400">Soldé</span>
                      : r.montantTotal > paye(r) ? <span className="text-red-600">{F(r.montantTotal - paye(r))}</span>
                      : <span className="text-blue-700">Rendre {F(paye(r) - r.montantTotal)}</span>}
                  </td>
                  <td className="py-3 px-3">
                    <span className={`text-xs font-semibold px-2 py-1 rounded-full whitespace-nowrap ${
                      r.modePaiement === "Wave"         ? "bg-blue-100 text-blue-700"     :
                      r.modePaiement === "Orange Money" ? "bg-orange-100 text-orange-700" :
                      r.modePaiement === "Comptant"     ? "bg-green-100 text-green-700"   :
                      "bg-gray-100 text-gray-600"
                    }`}>{r.modePaiement || "—"}</span>
                  </td>
                  <td className="py-2 px-3 sticky right-0 bg-white shadow-[-6px_0_8px_-6px_rgba(0,0,0,0.15)]">
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-2 text-xs font-semibold w-[190px]">{actions(r)}</div>
                  </td>
                </tr>
              )) : (
                <tr><td colSpan={11} className="py-8 text-center text-gray-400 text-sm">Aucune réservation.</td></tr>
              )}
            </tbody>
          </table>
        </div>
        </>
      );
    })()}
    </div>
  </div>
);
}
