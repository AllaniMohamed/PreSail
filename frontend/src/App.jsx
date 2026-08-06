import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { useEffect, useState } from "react";
import AnalyzePage from './pages/AnalyzePage.jsx';
import LoginPage from "./pages/LoginPage.jsx";
import Header from "./components/Header.jsx";

function ProtectedRoute({ children }) {
  const [isAuthenticated, setIsAuthenticated] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch('/api/auth/me', { credentials: 'include' })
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
    const [user, setUser] = useState(null); // { name, email, avatarUrl, credits }

    function getCredits() { return user?.credits }

    function updateCredits(newCredits) {
        setUser(prev => (prev ? { ...prev, credits: newCredits } : prev));
    }

      // Fetch the current user + credits on mount -- covers page refresh while
      // logged in, and is also how the app learns who's logged in right after
      // landing back from the GitHub OAuth redirect.
    useEffect(() => {
        fetch('/api/auth/me', { credentials: 'include' })
            .then(res => res.ok ? res.json() : null)
            .then(data => { if (data) setUser(data); })
            .catch(() => {});
        }, []);

  return (
    <BrowserRouter>
      <Header user={user} />
      <main>
        <Routes>
          <Route path="/" element={<Navigate to="/login" />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/analyze" element={
            <ProtectedRoute>
              <AnalyzePage onCreditsUpdate={updateCredits} getCredis={getCredits} />
            </ProtectedRoute>
          } />
        </Routes>
      </main>
    </BrowserRouter>
  );
}
export default App;