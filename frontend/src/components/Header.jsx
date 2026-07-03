import logo_no_text from '../assets/logo_no_text_white.svg'
import { useLocation, useNavigate } from 'react-router-dom'

function Header({ credits }) {
  const location = useLocation();
  const navigate = useNavigate();
  const showActions = location.pathname !== '/login';

  async function handleLogout() {
    await fetch('/api/logout', { method: 'POST', credentials: 'include' });
    navigate('/login');
  }

  return (
    <header>
      <div><img height={30} style={{ verticalAlign: 'middle' }} src={logo_no_text} /></div>
      <div className="logo">Pre<span>flight</span></div>
      <div className="tagline">Deployment Readiness Analyzer</div>

      {showActions && (
        <div style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: '10px' }}>
          {credits != null && (
            <div style={{
              fontFamily: 'var(--mono)',
              fontSize: '0.78rem',
              color: 'var(--text)',
              background: 'var(--surface)',
              border: '1px solid var(--border)',
              borderRadius: '6px',
              padding: '10px 10px',
              lineHeight: 1,
            }}>
              {credits} 🪙
            </div>
          )}
          <button
            onClick={handleLogout}
            style={{
              fontFamily: 'var(--sans)',
              fontSize: '0.78rem',
              fontWeight: 600,
              color: 'var(--muted)',
              background: 'transparent',
              border: '1px solid var(--border)',
              borderRadius: '6px',
              padding: '10px 12px',
              cursor: 'pointer',
              transition: 'color .15s ease, border-color .15s ease, background-color .15s ease',
            }}
            onMouseEnter={e => { e.currentTarget.style.color = 'var(--bright)'; e.currentTarget.style.borderColor = 'var(--muted)'; e.currentTarget.style.background = 'var(--red)' }}
            onMouseLeave={e => { e.currentTarget.style.color = 'var(--muted)'; e.currentTarget.style.borderColor = 'var(--border)'; e.currentTarget.style.background = 'transparent' }}
          >
            Logout
          </button>
        </div>
      )}
    </header>
  )
}

export default Header