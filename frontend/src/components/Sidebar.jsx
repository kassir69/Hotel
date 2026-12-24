// components/Sidebar.jsx
import { useState, useEffect } from "react";
import { Link, useLocation } from "react-router-dom";
import { LayoutDashboard, DollarSign, ArrowDownCircle, FileText, Users, UserCheck, BedDouble, CalendarDays, Inbox, Menu, Sparkles, Wallet } from "lucide-react";

const API = import.meta.env.VITE_API_URL || "http://localhost:5000";

export default function Sidebar({ user }) {
  const location = useLocation();
  const [enAttente, setEnAttente] = useState(0);
  const [ouvert, setOuvert] = useState(false); // menu sur téléphone

  useEffect(() => { setOuvert(false); }, [location.pathname]);

  // Vérifie les nouvelles demandes : toutes les 30 s, à chaque changement de page et après un traitement
  useEffect(() => {
    const compter = () =>
      fetch(`${API}/api/demandes`, { headers: { Authorization: `Bearer ${localStorage.getItem("token")}` } })
        .then(r => r.json())
        .then(d => { if (Array.isArray(d)) setEnAttente(d.length); })
        .catch(() => {});
    compter();
    const minuteur = setInterval(compter, 30000);
    window.addEventListener("demandes-changees", compter);
    return () => { clearInterval(minuteur); window.removeEventListener("demandes-changees", compter); };
  }, [location.pathname]);

  const [aValider, setAValider] = useState(0);
  useEffect(() => {
    if (user?.role !== "admin") return setAValider(0);
    const compter = () =>
      fetch(`${API}/api/caisse`, { headers: { Authorization: `Bearer ${localStorage.getItem("token")}` } })
        .then(r => r.json())
        .then(d => { if (Array.isArray(d.attente)) setAValider(d.attente.length); })
        .catch(() => {});
    compter();
    const minuteur = setInterval(compter, 30000);
    window.addEventListener("caisse-changee", compter);
    return () => { clearInterval(minuteur); window.removeEventListener("caisse-changee", compter); };
  }, [location.pathname, user?.role]);

  // Le nombre apparaît aussi dans le titre de l'onglet
  useEffect(() => {
    document.title = enAttente > 0 ? `(${enAttente}) Hôtel Appolon` : "Hôtel Appolon";
  }, [enAttente]);

  const employeLinks = [
    { to: "/",         icon: <LayoutDashboard size={18} />, label: "Tableau de bord" },
    { to: "/demandes",      icon: <Inbox size={18} />,           label: "Demandes" },
    { to: "/calendrier",    icon: <CalendarDays size={18} />,    label: "Calendrier" },
    { to: "/etat-chambres", icon: <Sparkles size={18} />,        label: "État des chambres" },
    { to: "/recettes", icon: <DollarSign size={18} />,      label: "Réservations" },
    { to: "/depenses", icon: <ArrowDownCircle size={18} />, label: "Dépenses" },
    { to: "/caisse",   icon: <Wallet size={18} />,          label: "Caisse" },
  ];

  const adminLinks = [
    { to: "/",              icon: <LayoutDashboard size={18} />, label: "Tableau de bord" },
    { to: "/demandes",      icon: <Inbox size={18} />,           label: "Demandes" },
    { to: "/calendrier",    icon: <CalendarDays size={18} />,    label: "Calendrier" },
    { to: "/etat-chambres", icon: <Sparkles size={18} />,        label: "État des chambres" },
    { to: "/clients",       icon: <UserCheck size={18} />,       label: "Clients" },
    { to: "/depenses-admin",icon: <ArrowDownCircle size={18} />, label: "Dépenses" },
    { to: "/caisse",   icon: <Wallet size={18} />,          label: "Caisse" },
    { to: "/rapport",       icon: <FileText size={18} />,        label: "Rapports" },
    { to: "/chambres",      icon: <BedDouble size={18} />,       label: "Chambres" },
    { to: "/utilisateurs",  icon: <Users size={18} />,           label: "Utilisateurs" },
  ];

  const links = user?.role === "admin" ? adminLinks : employeLinks;

  // Menu rangé par groupes
  const groupes = [
    ["", ["/"]],
    ["Hébergement", ["/demandes", "/calendrier", "/etat-chambres", "/recettes", "/clients", "/chambres"]],
    ["Argent", ["/depenses", "/depenses-admin", "/caisse", "/rapport"]],
    ["Réglages", ["/utilisateurs"]],
  ].map(([titre, chemins]) => [titre, chemins.map(c => links.find(l => l.to === c)).filter(Boolean)])
   .filter(([, liste]) => liste.length);

  return (
    <>
    <button onClick={() => setOuvert(true)} aria-label="Ouvrir le menu"
      className="md:hidden fixed top-4 left-3 z-30 bg-primary text-white p-2 rounded-lg shadow">
      <Menu size={22} />
      {enAttente + aValider > 0 && (
        <span className="absolute -top-2 -right-2 min-w-[20px] h-5 px-1 rounded-full bg-red-600 text-white text-xs font-bold flex items-center justify-center ring-2 ring-white">
          {enAttente + aValider > 99 ? "99+" : enAttente + aValider}
        </span>
      )}
    </button>
    {ouvert && <div onClick={() => setOuvert(false)} className="md:hidden fixed inset-0 bg-black/40 z-30" />}
    <div className={`w-60 shrink-0 bg-white border-r-4 border-secondary flex flex-col h-full fixed md:static inset-y-0 left-0 z-40 transition-transform md:translate-x-0 ${ouvert ? "translate-x-0 shadow-xl" : "-translate-x-full"}`}>
      <div className="px-4 py-4 border-b border-gray-100 flex justify-center">
        <img src="/Logo.png" alt="Hôtel Appolon" className="h-20 object-contain" />
      </div>
      <nav className="flex-1 overflow-y-auto px-3 py-3">
        {groupes.map(([titre, liste]) => (
        <div key={titre || "accueil"} className="space-y-1">
        {titre && <p className="px-3 pt-4 pb-1 text-[11px] font-bold uppercase tracking-wider text-secondary">{titre}</p>}
        {liste.map(({ to, icon, label }) => {
          const active = location.pathname === to;
          return (
            <Link key={to} to={to} onClick={() => setOuvert(false)}
              className={`flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-all ${
                active ? "bg-primary text-white" : "text-gray-600 hover:bg-[#F3F1E6] hover:text-primary"
              }`}>
              {icon}{label}
              {to === "/caisse" && aValider > 0 && (
                <span className="ml-auto min-w-[20px] h-5 px-1.5 rounded-full bg-red-600 text-white text-xs font-bold flex items-center justify-center ring-2 ring-white/70">{aValider}</span>
              )}
              {to === "/demandes" && enAttente > 0 && (
                <span className="ml-auto min-w-[20px] h-5 px-1.5 rounded-full bg-red-600 text-white text-xs font-bold flex items-center justify-center ring-2 ring-white/70">
                  {enAttente > 99 ? "99+" : enAttente}
                </span>
              )}
            </Link>
          );
        })}
        </div>
        ))}
      </nav>
      <div className="px-6 py-4 border-t border-gray-100">
        <p className="text-gray-400 text-xs uppercase tracking-widest mb-1">Connecté</p>
        <p className="text-gray-800 text-sm font-semibold truncate">{user?.name}</p>
      </div>
    </div>
    </>
  );
}
