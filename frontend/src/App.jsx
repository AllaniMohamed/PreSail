import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { useEffect, useState, lazy, Suspense } from "react";
import LandingPage from "./pages/LandingPage.jsx";
import LandingLayout from "./layouts/LandingLayout.jsx";
import LoadingIndicator from "./components/LoadingIndicator.jsx";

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

  if (loading) return;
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
  const location = useLocation();
  const backgroundLocation = location.state?.backgroundLocation;

  return (
    <main>
      <Routes>
        <Route element={<LandingLayout theme={theme} toggleTheme={toggleTheme} />}>
          <Route path="/" element={<LandingPage />} />
          {/* <Route path="/pricing" element={<Suspense fallback={<LoadingIndicatorCentered />}><PricingPage /></Suspense>} /> */}
          <Route path="/docs" element={<Suspense fallback={<LoadingIndicatorCentered />}><DocsPage /></Suspense>} />
        </Route>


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

      {backgroundLocation && (
        <Routes>
          <Route path="/main/docs" element={
            <Suspense fallback={<LoadingIndicatorCentered />}>
              <DocsPanel />
            </Suspense>
          } />
          <Route path="/main/changelog" element={
            <Suspense fallback={<LoadingIndicatorCentered />}>
              <ChangelogPanel />
            </Suspense>
          } />
        </Routes>
      )}
    </main>
  );
}

export default App;