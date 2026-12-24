// Thème de l'application : clair, sombre, ou auto (sombre de 19 h à 6 h)
export const lireTheme = () => {
  try { return localStorage.getItem("theme") || "auto"; } catch { return "auto"; }
};

export function appliquerTheme() {
  if (window.location.pathname.startsWith("/reserver")) return; // page publique : toujours claire
  const theme = lireTheme(), heure = new Date().getHours();
  document.documentElement.classList.toggle("sombre", theme === "sombre" || (theme === "auto" && (heure >= 19 || heure < 6)));
}

export function choisirTheme(theme) {
  try { localStorage.setItem("theme", theme); } catch { /* stockage indisponible */ }
  appliquerTheme();
}
