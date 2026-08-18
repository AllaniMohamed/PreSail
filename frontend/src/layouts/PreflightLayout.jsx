import { Outlet } from 'react-router-dom';
import PreflightHeader from '@/components/preflight/PreflightHeader.jsx';

export default function PreflightLayout({ user, theme, toggleTheme }) {
  return (
    <div className="preflight-page">
      <PreflightHeader user={user} theme={theme} toggleTheme={toggleTheme} />
      <Outlet />
    </div>
  );
}