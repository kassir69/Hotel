// Sans Internet, on continue à CONSULTER ce qui a déjà été chargé.
// Rien n'est enregistré sur l'appareil : la copie disparaît en fermant l'application.
const API = import.meta.env.VITE_API_URL || "http://localhost:5000";
const LISTES = ["/api/chambres", "/api/recettes", "/api/demandes", "/api/dashboard", "/api/caisse"];
const copies = new Map();
const fetchNormal = window.fetch.bind(window);

export const etat = { coupe: false, depuis: null }; // depuis = dernière mise à jour reçue
const signaler = (coupe) => {
  etat.coupe = coupe;
  window.dispatchEvent(new Event("connexion-changee"));
};

window.fetch = async (url, options = {}) => {
  if (!String(url).startsWith(`${API}/api/`)) return fetchNormal(url, options);
  const lecture = !options.method || options.method === "GET";
  const cle = `${url} ${options.headers?.Authorization || ""}`;
  try {
    const res = await fetchNormal(url, options);
    if (lecture && res.ok) {
      copies.set(cle, await res.clone().text());
      etat.depuis = new Date();
    }
    if (etat.coupe) signaler(false);
    return res;
  } catch (err) {
    if (err.name === "AbortError") throw err;
    signaler(true);
    if (!lecture) throw new Error("Pas d'Internet : rien n'a été enregistré.");
    if (copies.has(cle)) return new Response(copies.get(cle), { status: 200, headers: { "Content-Type": "application/json" } });
    throw err;
  }
};

// Charge à l'avance les pages principales, puis toutes les 2 minutes
export function preparer() {
  const token = localStorage.getItem("token");
  if (!token) return;
  LISTES.forEach(u => window.fetch(`${API}${u}`, { headers: { Authorization: `Bearer ${token}` } }).catch(() => {}));
}

window.addEventListener("offline", () => signaler(true));
window.addEventListener("online", () => { signaler(false); preparer(); });
