// Fenêtres blanches qui remplacent les messages du navigateur
import { useState } from "react";
import { createRoot } from "react-dom/client";

function Fenetre({ titre, message, saisie, annuler, ok, danger, fermer }) {
  const [valeur, setValeur] = useState("");
  return (
    <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-[100] px-4"
      onKeyDown={e => e.key === "Escape" && fermer(null)}>
      <form role="dialog" aria-modal="true" aria-label={titre}
        onSubmit={e => { e.preventDefault(); fermer(saisie ? valeur.trim() : true); }}
        className="bg-white rounded-2xl p-6 w-full max-w-sm space-y-4 shadow-2xl">
        <h3 className="font-display text-lg text-primary font-bold">{titre}</h3>
        <p className="text-sm text-gray-600">{message}</p>
        {saisie && (
          <textarea autoFocus required minLength={3} maxLength={200} rows={3} value={valeur}
            onChange={e => setValeur(e.target.value)} placeholder={saisie}
            className="w-full border border-gray-200 rounded-lg px-4 py-3 text-sm focus:outline-none focus:border-primary" />
        )}
        <div className="flex gap-3 justify-end">
          {annuler && (
            <button type="button" onClick={() => fermer(null)} className="bg-gray-100 text-gray-600 px-5 py-2.5 rounded-lg text-sm font-medium">
              {annuler}
            </button>
          )}
          <button type="submit" autoFocus={!saisie}
            className={`${danger ? "bg-red-600" : "bg-primary"} text-white px-5 py-2.5 rounded-lg text-sm font-semibold`}>
            {ok}
          </button>
        </div>
      </form>
    </div>
  );
}

const ouvrir = (options) => new Promise((resolve) => {
  const zone = document.body.appendChild(document.createElement("div"));
  const racine = createRoot(zone);
  const fermer = (resultat) => { racine.unmount(); zone.remove(); resolve(resultat); };
  racine.render(<Fenetre {...options} fermer={fermer} />);
});

export const informer = (message, titre = "Information") => ouvrir({ titre, message, ok: "OK" });
export const erreur = (message) => informer(message, "Impossible");
export const confirmer = async (message, { titre = "Confirmation", ok = "Oui", danger = false } = {}) =>
  (await ouvrir({ titre, message, ok, danger, annuler: "Retour" })) === true;
export const demander = (message, { titre, saisie }) =>
  ouvrir({ titre, message, saisie, ok: "Enregistrer", annuler: "Retour" });
