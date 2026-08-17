import { Link, NavLink, useNavigate, useLocation } from 'react-router-dom';
import logo from '@/assets/logo_no_text_white.svg';
import '../marketing.css';

/** Sticky marketing nav shared by /, /pricing and /docs. Plain CSS (marketing.css). */
export default function MarketingNav({ showLogin }) {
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
            <img src={logo} alt="Preflight" />
            <span>Pre<b>Flight</b></span>
          </Link>
          <div className="mkt-nav-links">
            <button className="mkt-navlink" onClick={goHowItWorks}>How it works</button>
            <NavLink to="/pricing" className={linkCls}>Pricing</NavLink>
            <NavLink to="/docs" className={linkCls}>Docs</NavLink>
            <span className="mkt-nav-divider" />
            <button className="mkt-navlink" style={{ color: 'var(--ink-200)' }} onClick={showLogin}>
              Log in
            </button>
            <button className="mkt-btn-primary small" onClick={showLogin}>
              Run a check
            </button>
          </div>
        </div>
      </div>
  );
}