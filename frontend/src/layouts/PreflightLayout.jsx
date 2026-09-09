import { useState } from 'react';
import { Outlet } from 'react-router-dom';
import PreflightHeader from '@/components/preflight/PreflightHeader.jsx';
import UtilityRail from '@/components/preflight/UtilityRail.jsx';
import DocsPanel from '@/components/preflight/panels/DocsPanel.jsx';
import ChangelogPanel from '@/components/preflight/panels/ChangelogPanel.jsx';
import FeedbackPanel from '@/components/preflight/panels/FeedbackPanel.jsx';
import '@/preflight-chrome.css';

export default function PreflightLayout({ user, theme, toggleTheme }) {
  const [activePanel, setActivePanel] = useState(null); // null | 'docs' | 'changelog' | 'feedback'
  const closePanel = () => setActivePanel(null);

  return (
    <div className="preflight-page">
      <PreflightHeader user={user} theme={theme} toggleTheme={toggleTheme} />
      <Outlet />
      <UtilityRail activePanel={activePanel} onSelect={setActivePanel} />
      <DocsPanel isOpen={activePanel === 'docs'} onClose={closePanel} />
      <ChangelogPanel isOpen={activePanel === 'changelog'} onClose={closePanel} />
      <FeedbackPanel isOpen={activePanel === 'feedback'} onClose={closePanel} />
    </div>
  );
}