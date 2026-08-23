import { Link, NavLink, useNavigate, useLocation } from 'react-router-dom';
import logo_white from '@/assets/logo_no_text_white.svg';
import logo_black from '@/assets/logo_no_text.svg';
import '@/marketing.css';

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

/** Sticky marketing nav shared by /, /pricing and /docs. Plain CSS (marketing.css). */
export default function MarketingNav({ user, loginFunc, analyzeFunc, theme, toggleTheme }) {
  const navigate = useNavigate();
  const location = useLocation();

  const goHowItWorks = () => {
    if (location.pathname !== '/') { navigate('/#how-it-works'); return; }
    const el = document.getElementById('how-it-works');
    if (el) window.scrollTo({ top: el.offsetTop - 70, behavior: 'smooth' });
  };

  const linkCls = ({ isActive }) => `mkt-navlink${isActive ? ' active' : ''}`;

  return (
      <div className="mkt-nav">
        <div className="mkt-nav-inner">
          <Link to="/" className="mkt-logo">
            <img src={theme === 'dark' ? logo_white : logo_black} alt="Preflight" />
            <span>Pre<b>Flight</b></span>
          </Link>
          <div className="mkt-nav-links">
            <button className="mkt-navlink" onClick={goHowItWorks}>How it works</button>
            {/* <NavLink to="/pricing" className={linkCls}>Pricing</NavLink> */}
            <NavLink to="/docs" className={linkCls}>Docs</NavLink>
            <span className="mkt-nav-divider" />
            <button
                type="button"
                className="mkt-theme-toggle"
                onClick={toggleTheme}
                aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
                title={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            >
                {theme === 'dark' ? <MoonIcon /> : <SunIcon />}
            </button>
            {user ? (
                <div className="app-header__user" style={{ marginRight: '-0.8rem', marginLeft: '-0.8rem' }}>
                    {user.avatarUrl && (
                        <img
                            src={user.avatarUrl}
                            alt={user.name}
                            className="app-header__avatar"
                        />
                    )}

                    <span className="app-header__username">
                        {user.name}
                    </span>

                    {user.credits != null && (
                        <span className="app-header__credits">
                            {user.credits} 🪙
                        </span>
                    )}
                </div>
            ) : (
                <button
                    className="mkt-navlink"
                    style={{ color: 'var(--ink-200)' }}
                    onClick={loginFunc}
                >
                    Log in
                </button>
            )}

            <button
                className="mkt-btn-primary small"
                onClick={user ? analyzeFunc : loginFunc}
            >
                Run a check
            </button>
          </div>
        </div>
      </div>
  );
}