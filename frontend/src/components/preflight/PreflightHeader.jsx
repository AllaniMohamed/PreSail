import logo_no_text_white from '@/assets/logo_no_text_white.svg'
import logo_no_text from '@/assets/logo_no_text.svg'
import { useLocation, useNavigate } from 'react-router-dom'
import { Link } from 'react-router-dom';

const SunIcon = (props) => (
  <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" {...props}>
    <circle cx="12" cy="12" r="4" />
    <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41" />
  </svg>
);

const MoonIcon = (props) => (
  <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" {...props}>
    <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79Z" />
  </svg>
);

function PreflightHeader({ user, theme, toggleTheme }) {
  const location = useLocation();
  const navigate = useNavigate();

  async function handleLogout() {
    if (confirm('Are you sure you want to log out?')) {
      await fetch('/api/auth/logout', { method: 'POST', credentials: 'include' });
      navigate('/');
    }
  }

  return (
    <header className="app-header">
      <Link to="/" className="app-header__brand">
        <img
          className="app-header__mark"
          src={theme === 'dark' ? logo_no_text_white : logo_no_text}
          alt="Preflight"
        />
        <div className="app-header__name">Pre<span>Flight</span></div>
        <div className="app-header__tagline">Deployment Readiness Analyzer</div>
      </Link>

      <div className="app-header__actions">
        <button
            type="button"
            className="mkt-theme-toggle"
            onClick={toggleTheme}
            aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            title={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
        >
            {theme === 'dark' ? <MoonIcon /> : <SunIcon />}
        </button>
        {user && (
          <div className="app-header__user">
            {user.avatarUrl && (
              <img
                src={user.avatarUrl}
                alt={user.name}
                className="app-header__avatar"
              />
            )}
            <span className="app-header__username">{user.name}</span>
            {user.credits != null && (
              <span className="app-header__credits">{user.credits} 🪙</span>
            )}
          </div>
        )}

        <button className="app-header__logout" onClick={handleLogout}>
          Logout
        </button>
      </div>
    </header>
  )
}

export default PreflightHeader;
