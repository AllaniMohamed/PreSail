import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { useEffect, useState } from "react";
import AnalyzePage from './pages/AnalyzePage.jsx';
import LoginPage from "./pages/LoginPage.jsx";
import Header from "./components/Header.jsx";

function ProtectedRoute({ children }) {
  const [isAuthenticated, setIsAuthenticated] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch('/api/me', { credentials: 'include' })
      .then(res => {
        if (res.ok) return res.json();
        throw new Error('Not logged in');
      })
      .then(() => setIsAuthenticated(true))
      .catch(() => setIsAuthenticated(false))
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <div>Loading...</div>;
  return isAuthenticated ? children : <Navigate to="/login" replace />;
}

function App() {
    const [credits, setCredits] = useState(null)

    function getCredits(){return credits}

    // Fetch credits on mount (covers page refresh while logged in)
      useEffect(() => {
        fetch('/api/me', { credentials: 'include' })
          .then(res => res.ok ? res.json() : null)
          .then(data => { if (data?.remaining_tries != null) setCredits(data.remaining_tries); })
          .catch(() => {});
      }, []);

  return (
    <BrowserRouter>
      <Header credits={credits} />
      <main>
        <Routes>
          <Route path="/" element={<Navigate to="/login" />} />
          <Route path="/login" element={<LoginPage onLogin={setCredits} />} />
          <Route path="/analyze" element={
            <ProtectedRoute>
              <AnalyzePage onCreditsUpdate={setCredits} getCredis={getCredits} />
            </ProtectedRoute>
          } />
        </Routes>
      </main>
    </BrowserRouter>
  );
}
export default App;