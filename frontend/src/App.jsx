import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { useEffect, useState, lazy, Suspense } from "react";
import LandingPage from "./pages/LandingPage.jsx";
import LandingLayout from "./layouts/LandingLayout.jsx";
import LoadingIndicator from "./components/LoadingIndicator.jsx";
import LegalPage from './pages/LegalPage.jsx';
import GithubAppInstalledPage from './pages/preflight/GithubAppInstalledPage.jsx';
import UnsubscribePage from './pages/preflight/UnsubscribePage.jsx';

const AnalyzePage = lazy(() => import('./pages/preflight/AnalyzePage.jsx'));
const PreflightLayout = lazy(() => import('./layouts/PreflightLayout.jsx'));
const PricingPage = lazy(() => import('./pages/PricingPage.jsx'));
const DocsPage = lazy(() => import('./pages/DocsPage.jsx'));
const LoadingIndicatorCentered = ({ label = "Loading..." }) => (
  <div className="flex items-center justify-center h-[50vh]">
    <LoadingIndicator label={label} />
  </div>
);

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

  if (loading) return <LoadingIndicatorCentered label="Checking your session..." />;
  return isAuthenticated ? children : <Navigate to="/" replace />;
}

function App() {
    const [theme, setTheme] = useState(() => {
        const stored = localStorage.getItem('theme');
        if (stored === 'dark' || stored === 'light') return stored;
        return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
    });

    useEffect(() => {
        document.documentElement.classList.toggle('light', theme === 'light');
        localStorage.setItem('theme', theme);
    }, [theme]);

    function toggleTheme() {
        setTheme(prev => (prev === 'dark' ? 'light' : 'dark'));
    }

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
      <AppRoutes user={user} getCredits={getCredits} updateCredits={updateCredits} toggleTheme={toggleTheme} theme={theme} />
    </BrowserRouter>
  );
}

function AppRoutes({ user, getCredits, updateCredits, toggleTheme, theme }) {
  return (
    <main>
      <Routes>
        <Route element={<LandingLayout theme={theme} toggleTheme={toggleTheme} />}>
          <Route path="/" element={<LandingPage />} />
          {/* <Route path="/pricing" element={<Suspense fallback={<LoadingIndicatorCentered />}><PricingPage /></Suspense>} /> */}
          <Route path="/docs" element={<Suspense fallback={<LoadingIndicatorCentered />}><DocsPage /></Suspense>} />
          <Route path="/privacy" element={<LegalPage />} />
          <Route path="/terms" element={<LegalPage />} />
          <Route path="/cookies" element={<LegalPage />} />
          {/* <Route path="/refunds" element={<LegalPage />} /> */}
        </Route>

        <Route path="/github-app/setup" element={<GithubAppInstalledPage />} />
        <Route path="/unsubscribe" element={<UnsubscribePage />} />

        <Route path="/main" element={
          <ProtectedRoute>
            <Suspense fallback={<LoadingIndicatorCentered />}>
              <PreflightLayout user={user} theme={theme} toggleTheme={toggleTheme} />
            </Suspense>
          </ProtectedRoute>
        }>
          <Route index element={
            <Suspense fallback={<LoadingIndicatorCentered />}>
              <AnalyzePage onCreditsUpdate={updateCredits} getCredits={getCredits} />
            </Suspense>
          } />
        </Route>
      </Routes>
    </main>
  );
}

export default App;