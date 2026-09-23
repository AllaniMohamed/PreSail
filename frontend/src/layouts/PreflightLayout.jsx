import { useState, lazy } from 'react';
import { Outlet } from 'react-router-dom';
import { Switch, Case } from 'react-if';
import PreflightHeader from '@/components/preflight/PreflightHeader.jsx';
import UtilityRail from '@/components/preflight/UtilityRail.jsx';
import Drawer from '@/components/preflight/Drawer.jsx';
import PreflightFooter from '@/components/preflight/PreflightFooter.jsx';
import '@/preflight-chrome.css';

import DocsDrawer from '@/components/preflight/drawers/DocsDrawer.jsx';
import ReviewDrawer from '@/components/preflight/drawers/ReviewDrawer.jsx';
import FeedbackDrawer from '@/components/preflight/drawers/FeedbackDrawer.jsx';
import ProfileDrawer from '@/components/preflight/drawers/ProfileDrawer.jsx';

export default function PreflightLayout({ user, theme, toggleTheme }) {
  const [activePanel, setActivePanel] = useState(null); // null | 'docs' | 'review' | 'feedback' | profile
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const closePanel = () => setActivePanel(null);
  const TITLES = {
    docs: 'Documentation',
    review: 'Give Review',
    feedback: 'Send Feedback',
    profile: 'Your Profile',
  };

  return (
    <div className="preflight-page">
      <PreflightHeader user={user} theme={theme} toggleTheme={toggleTheme} />
      <Outlet context={{ setIsAnalyzingContext: setIsAnalyzing }} />
      <UtilityRail activePanel={activePanel} onSelect={setActivePanel} />
      <Drawer isOpen={activePanel !== null} onClose={closePanel} title={activePanel ? TITLES[activePanel] : ''}>
        <Switch>
          <Case condition={activePanel === 'docs'}>
            <DocsDrawer />
          </Case>
          <Case condition={activePanel === 'review'}>
            <ReviewDrawer onSubmitted={closePanel} />
          </Case>
          <Case condition={activePanel === 'feedback'}>
            <FeedbackDrawer onSubmitted={closePanel} />
          </Case>
          <Case condition={activePanel === 'profile'}>
            <ProfileDrawer isAnalyzing={isAnalyzing} />
          </Case>
        </Switch>
      </Drawer>
      <PreflightFooter />
    </div>
  );
}