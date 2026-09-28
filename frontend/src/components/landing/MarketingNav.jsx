import { useState } from 'react';
import { Link, NavLink, useNavigate, useLocation } from 'react-router-dom';
import { Menu, X } from 'lucide-react';
import logo_white from '@/assets/logo_no_text_white.svg';
import logo_black from '@/assets/logo_no_text.svg';
import '@/marketing.css';
import UserProfileTicket from '@/components/UserProfileTicket';
import ThemeIcon from '@/components/ThemeIcon';

/** Sticky marketing nav shared by /, /pricing and /docs. Plain CSS (marketing.css). */
export default function MarketingNav({ user, loginFunc, analyzeFunc, theme, toggleTheme }) {
  const navigate = useNavigate();
  const location = useLocation();
  const [menuOpen, setMenuOpen] = useState(false);

  const goHowItWorks = () => {
    setMenuOpen(false);
    if (location.pathname !== '/') { navigate('/#how-it-works'); return; }
    const el = document.getElementById('how-it-works');
    if (el) window.scrollTo({ top: el.offsetTop - 70, behavior: 'smooth' });
  };

  const linkCls = ({ isActive }) => `mkt-navlink${isActive ? ' active' : ''}`;

  return (
      <div className="mkt-nav">
        <div className="mkt-nav-inner">
          <Link to="/" className="mkt-logo" onClick={() => setMenuOpen(false)}>
            <img src={theme === 'dark' ? logo_white : logo_black} alt="Preflight" />
            <span>Pre<b>Flight</b></span>
          </Link>
          <div className="mkt-nav-mobile-controls">
            <button
              type="button"
              className="mkt-theme-toggle"
              onClick={toggleTheme}
              aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
              title={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            >
              <ThemeIcon theme={theme} width="20" height="20" />
            </button>
            <button
              type="button"
              className="mkt-menu-toggle"
              onClick={() => setMenuOpen((open) => !open)}
              aria-label={menuOpen ? 'Close navigation menu' : 'Open navigation menu'}
              aria-expanded={menuOpen}
              aria-controls="marketing-navigation-links"
            >
              {menuOpen ? <X aria-hidden="true" /> : <Menu aria-hidden="true" />}
            </button>
          </div>
          <div id="marketing-navigation-links" className={`mkt-nav-links${menuOpen ? ' is-open' : ''}`}>
            <button className="mkt-navlink" onClick={goHowItWorks}>How it works</button>
            {/* <NavLink to="/pricing" className={linkCls}>Pricing</NavLink> */}
            <NavLink to="/docs" className={linkCls} onClick={() => setMenuOpen(false)}>Docs</NavLink>
            <span className="mkt-nav-divider" />
            <button
                type="button"
                className="mkt-theme-toggle"
                onClick={toggleTheme}
                aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
                title={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            >
                <ThemeIcon theme={theme} width="20" height="20" />
            </button>
            {user ? <UserProfileTicket user={user} /> : (
                <button
                    className="mkt-navlink"
                    style={{ color: 'var(--ink-200)' }}
                    onClick={() => { setMenuOpen(false); loginFunc(); }}
                >
                    Log in
                </button>
            )}

            <button
                className="mkt-btn-primary small"
                onClick={() => { setMenuOpen(false); (user ? analyzeFunc : loginFunc)(); }}
            >
                Run a check
            </button>
          </div>
        </div>
      </div>
  );
}