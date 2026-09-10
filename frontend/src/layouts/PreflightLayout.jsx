import { useState, lazy } from 'react';
import { Outlet } from 'react-router-dom';
import { Switch, Case } from 'react-if';
import PreflightHeader from '@/components/preflight/PreflightHeader.jsx';
import UtilityRail from '@/components/preflight/UtilityRail.jsx';
import Drawer from '@/components/preflight/Drawer.jsx';
import PreflightFooter from '@/components/preflight/PreflightFooter.jsx';
import '@/preflight-chrome.css';

import DocsDrawer from '@/components/preflight/drawers/DocsDrawer.jsx';
import ChangelogDrawer from '@/components/preflight/drawers/ChangelogDrawer.jsx';
import FeedbackDrawer from '@/components/preflight/drawers/FeedbackDrawer.jsx';

export default function PreflightLayout({ user, theme, toggleTheme }) {
  const [activePanel, setActivePanel] = useState(null); // null | 'docs' | 'changelog' | 'feedback'
  const closePanel = () => setActivePanel(null);
  const TITLES = {
    docs: 'Docs',
    changelog: 'What\'s new',
    feedback: 'Feedback',
  };

  return (
    <div className="preflight-page">
      <PreflightHeader user={user} theme={theme} toggleTheme={toggleTheme} />
      <Outlet />
      <UtilityRail activePanel={activePanel} onSelect={setActivePanel} />
      <Drawer isOpen={activePanel !== null} onClose={closePanel} title={activePanel ? TITLES[activePanel] : ''}>
        <Switch>
          <Case condition={activePanel === 'docs'}>
            <DocsDrawer />
          </Case>
          <Case condition={activePanel === 'changelog'}>
            <ChangelogDrawer />
          </Case>
          <Case condition={activePanel === 'feedback'}>
            <FeedbackDrawer onSubmitted={closePanel} />
          </Case>
        </Switch>
      </Drawer>
      <PreflightFooter />
    </div>
  );
}