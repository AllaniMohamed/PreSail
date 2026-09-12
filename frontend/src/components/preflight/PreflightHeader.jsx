import logo_no_text_white from '@/assets/logo_no_text_white.svg'
import logo_no_text from '@/assets/logo_no_text.svg'
import { useNavigate } from 'react-router-dom'
import { Link } from 'react-router-dom';
import UserProfileTicket from '@/components/UserProfileTicket';
import ThemeIcon from '@/components/ThemeIcon';

function PreflightHeader({ user, theme, toggleTheme }) {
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
            <ThemeIcon theme={theme} width="20" height="20" />
        </button>
        {user && <UserProfileTicket user={user} />}

        <button type="button" className="app-header__logout" onClick={handleLogout}>
          Logout
        </button>
      </div>
    </header>
  )
}

export default PreflightHeader;
