// components/Header.jsx
import { useState } from "react";
import { LogOut, Moon, Sun, SunMoon } from "lucide-react";
import { lireTheme, choisirTheme } from "../theme";
import { useNavigate } from "react-router-dom";

export default function Header({ user, onLogout }) {
  const navigate = useNavigate();

  // Thème : clair → sombre → auto ; le choix reste sur cet appareil
  const THEMES = { clair: ["Clair", Sun, "sombre"], sombre: ["Sombre", Moon, "auto"], auto: ["Auto", SunMoon, "clair"] };
  const [theme, setTheme] = useState(lireTheme);
  const [nom, Icone, suivant] = THEMES[theme] || THEMES.auto;
  const changerTheme = () => { choisirTheme(suivant); setTheme(suivant); };

  const handleLogout = () => {
    onLogout();
    navigate("/login");
  };

  const now = new Date();
  const dateStr = now.toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long", year: "numeric" });

  return (
    <header className="bg-white border-b border-gray-200 pl-16 pr-3 md:px-6 py-4 flex items-center justify-between shadow-sm">
      <div>
        <p className="text-gray-400 text-xs capitalize">{dateStr}</p>
        <h2 className="text-gray-800 font-semibold text-sm mt-0.5">
          Bonjour, <span className="text-primary">{user?.name}</span> 👋
        </h2>
      </div>
      <div className="flex items-center gap-1">
      <button onClick={changerTheme} aria-label={`Thème : ${nom}. Toucher pour changer`} title="Clair, sombre ou automatique (19 h à 6 h)"
        className="flex items-center gap-1.5 p-2 rounded-lg text-xs text-gray-500 hover:bg-gray-100">
        <Icone size={18} /> {nom}
      </button>
      <button
        onClick={handleLogout}
        className="flex items-center gap-2 text-sm text-gray-500 hover:text-primary transition px-3 py-2 rounded-lg hover:bg-red-50"
      >
        <LogOut size={16} />
        Déconnexion
      </button>
      </div>
    </header>
  );
}
