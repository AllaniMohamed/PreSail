// Intended location: src/components/preflight/PanelOverlay.jsx
import { useState, lazy, Suspense } from 'react';
import { useLocation, useNavigate, Routes, Route } from 'react-router-dom';
import Drawer from './Drawer.jsx';
import LoadingIndicator from '@/components/LoadingIndicator.jsx';

const DocsPanel = lazy(() => import('./panels/DocsPanel.jsx'));
const ChangelogPanel = lazy(() => import('./panels/ChangelogPanel.jsx'));

const PANEL_TITLES = {
  '/main/docs': 'Docs',
  '/main/changelog': "What's new",
};

export default function PanelOverlay() {
  const location = useLocation();
  const navigate = useNavigate();
  const isRouteOpen = Boolean(location.state?.backgroundLocation);

  // True as soon as the person clicks close/Escape/backdrop, before the
  // route actually changes — lets Drawer finish its exit transition against
  // still-valid content instead of against a blank match.
  const [closeRequested, setCloseRequested] = useState(false);

  const isOpen = isRouteOpen && !closeRequested;
  const title = PANEL_TITLES[location.pathname] || '';

  return (
    <Drawer
      isOpen={isOpen}
      onClose={() => setCloseRequested(true)}
      onExited={() => {
        setCloseRequested(false);
        navigate(-1);
      }}
      title={title}
    >
      <Suspense fallback={<LoadingIndicator label="Loading..." />}>
        <Routes>
          <Route path="/main/docs" element={<DocsPanel />} />
          <Route path="/main/changelog" element={<ChangelogPanel />} />
        </Routes>
      </Suspense>
    </Drawer>
  );
}
