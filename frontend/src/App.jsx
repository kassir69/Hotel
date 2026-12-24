// App.jsx
import { useState, useEffect } from "react";
import { BrowserRouter as Router, Routes, Route, Navigate } from "react-router-dom";
import Sidebar from "./components/Sidebar";
import Header from "./components/Header";
import Bandeau from "./components/Bandeau";
import PrivateRoute from "./components/PrivateRoute";
import Login from "./pages/Login";
import Dashboard from "./pages/Dashboard";
import Recettes from "./pages/Recettes";
import Depenses from "./pages/Depenses";
import Calendrier from "./pages/Calendrier";
import Reserver from "./pages/Reserver";
import Demandes from "./pages/Demandes";
import Caisse from "./pages/Caisse";
import EtatChambres from "./pages/EtatChambres";
import RapportFinancier from "./pages/admin/RapportFinancier";
import GestionUtilisateurs from "./pages/admin/GestionUtilisateurs";
import Clients from "./pages/admin/Clients";
import Chambres from "./pages/admin/Chambres";
import DepensesAdmin from "./pages/admin/DepensesAdmin";

function App() {
  const [user, setUser] = useState(null);

  useEffect(() => {
    const stored = localStorage.getItem("user");
    if (stored) setUser(JSON.parse(stored));
  }, []);

  // ✅ Déconnexion automatique à la fermeture
  useEffect(() => {
    if (window.location.pathname.startsWith("/reserver")) return;
    const handleBeforeUnload = () => {
      localStorage.removeItem("token");
      localStorage.removeItem("user");
    };
    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, []);

  const handleLogin  = (userData) => setUser(userData);
  const handleLogout = () => { localStorage.removeItem("token"); localStorage.removeItem("user"); setUser(null); };

  const isLoggedIn = !!user;
  // La page publique s'affiche sans le menu du personnel
  const pagePublique = window.location.pathname.startsWith("/reserver");

  return (
    <Router>
      <div className="flex h-[100dvh] overflow-hidden">
        {isLoggedIn && !pagePublique && <Sidebar user={user} />}
        <div className="flex-1 flex flex-col min-h-0 min-w-0">
          {isLoggedIn && !pagePublique && <Header user={user} onLogout={handleLogout} />}
          {isLoggedIn && !pagePublique && <Bandeau />}
          <main className="flex-1 overflow-y-auto bg-[#f8f5f0]">
            <Routes>
              <Route path="/reserver" element={<Reserver />} />
              <Route path="/login"    element={!isLoggedIn ? <Login onLogin={handleLogin} /> : <Navigate to="/" />} />

              <Route path="/"         element={<PrivateRoute user={user}><Dashboard /></PrivateRoute>} />
              <Route path="/recettes" element={<PrivateRoute user={user}><Recettes /></PrivateRoute>} />
              <Route path="/demandes"   element={<PrivateRoute user={user}><Demandes /></PrivateRoute>} />
              <Route path="/etat-chambres" element={<PrivateRoute user={user}><EtatChambres /></PrivateRoute>} />
              <Route path="/caisse" element={<PrivateRoute user={user}><Caisse /></PrivateRoute>} />
              <Route path="/calendrier" element={<PrivateRoute user={user}><Calendrier /></PrivateRoute>} />
              <Route path="/depenses" element={<PrivateRoute user={user}><Depenses /></PrivateRoute>} />

              <Route path="/rapport"        element={<PrivateRoute user={user} role="admin"><RapportFinancier /></PrivateRoute>} />
              <Route path="/utilisateurs"   element={<PrivateRoute user={user} role="admin"><GestionUtilisateurs /></PrivateRoute>} />
              <Route path="/chambres"       element={<PrivateRoute user={user} role="admin"><Chambres /></PrivateRoute>} />
              <Route path="/clients"        element={<PrivateRoute user={user} role="admin"><Clients /></PrivateRoute>} />
              <Route path="/depenses-admin" element={<PrivateRoute user={user} role="admin"><DepensesAdmin /></PrivateRoute>} />

              <Route path="*" element={<Navigate to={isLoggedIn ? "/" : "/login"} />} />
            </Routes>
          </main>
        </div>
      </div>
    </Router>
  );
}

export default App;
