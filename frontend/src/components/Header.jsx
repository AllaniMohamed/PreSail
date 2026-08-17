import logo_no_text from '../assets/logo_no_text_white.svg'
import { useLocation, useNavigate } from 'react-router-dom'
import { Link } from 'react-router-dom';

function Header({ user }) {
  const location = useLocation();
  const navigate = useNavigate();
  const showActions = location.pathname !== '/';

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
          src={logo_no_text}
          alt="Preflight"
        />
        <div className="app-header__name">Pre<span>Flight</span></div>
        <div className="app-header__tagline">Deployment Readiness Analyzer</div>
      </Link>

      {showActions && (
        <div className="app-header__actions">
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
      )}
    </header>
  )
}

export default Header
