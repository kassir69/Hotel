// Bandeau affiché quand Internet est coupé
import { useState, useEffect } from "react";
import { etat, preparer } from "../horsConnexion";

export default function Bandeau() {
  const [, rafraichir] = useState(0);
  useEffect(() => {
    const maj = () => rafraichir(n => n + 1);
    window.addEventListener("connexion-changee", maj);
    preparer();
    const minuteur = setInterval(preparer, 120000);
    return () => { window.removeEventListener("connexion-changee", maj); clearInterval(minuteur); };
  }, []);

  if (!etat.coupe) return null;
  return (
    <div role="status" className="bg-amber-500 text-black text-sm font-semibold text-center px-3 py-2">
      📡 Pas d'Internet : consultation seulement
      {etat.depuis && ` (données de ${etat.depuis.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })})`}.
      Gardez l'application ouverte.
    </div>
  );
}
