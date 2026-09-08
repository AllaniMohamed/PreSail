import { useState } from 'react';
import { Outlet } from 'react-router-dom';
import PreflightHeader from '@/components/preflight/PreflightHeader.jsx';
import UtilityRail from '@/components/preflight/UtilityRail.jsx';
import PanelOverlay from '@/components/preflight/PanelOverlay.jsx';
import FeedbackPanel from '@/components/preflight/panels/FeedbackPanel.jsx';
import '@/preflight-chrome.css';

export default function PreflightLayout({ user, theme, toggleTheme }) {
  const [feedbackOpen, setFeedbackOpen] = useState(false);

  return (
    <div className="preflight-page">
      <PreflightHeader user={user} theme={theme} toggleTheme={toggleTheme} />
      <Outlet />
      <UtilityRail onOpenFeedback={() => setFeedbackOpen(true)} feedbackOpen={feedbackOpen} />
      <PanelOverlay />
      <FeedbackPanel isOpen={feedbackOpen} onClose={() => setFeedbackOpen(false)} />
    </div>
  );
}