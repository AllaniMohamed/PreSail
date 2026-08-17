import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { useEffect, useState, lazy, Suspense } from "react";
import LandingPage from "./pages/LandingPage.jsx";
import LandingLayout from "./pages/LandingLayout.jsx";  

const AnalyzePage = lazy(() => import('./pages/AnalyzePage.jsx'));
const PricingPage = lazy(() => import('./pages/PricingPage.jsx'));
const DocsPage = lazy(() => import('./pages/DocsPage.jsx'));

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
      <main>
        <Routes>
          <Route element={<LandingLayout />}>
            <Route path="/" element={<LandingPage />} />
            <Route path="/pricing" element={<Suspense fallback={<div>Loading...</div>}><PricingPage /></Suspense>} />
            <Route path="/docs" element={<Suspense fallback={<div>Loading...</div>}><DocsPage /></Suspense>} />
          </Route>
          <Route path="/analyze" element={
            <ProtectedRoute>
              <AnalyzePage onCreditsUpdate={updateCredits} getCredits={getCredits} user={user} />
            </ProtectedRoute>
          } />
        </Routes>
      </main>
    </BrowserRouter>
  );
}
export default App;