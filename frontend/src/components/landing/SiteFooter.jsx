import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Menu, X } from 'lucide-react';
import logo_white from '@/assets/logo_no_text_white.svg';
import logo from '@/assets/logo_no_text.svg';
import '@/marketing.css';

export default function SiteFooter({ theme }) {
  const [menuOpen, setMenuOpen] = useState(false);

  return (
    <div className="mkt-footer">
      <div className="mkt-footer-inner">
        <div className="mkt-footer-brand-row">
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: 3 }}>
            <img src={theme === 'dark' ? logo_white : logo} alt="" style={{ width: 22, height: 22, opacity: 0.7, scale: 1.6 }} />
            <span style={{ fontFamily: 'var(--mono)', fontSize: 13, color: 'var(--ink-400)' }}>PreSail</span>
          </div>
          <button
            type="button"
            className="mkt-menu-toggle mkt-footer-menu-toggle"
            onClick={() => setMenuOpen((open) => !open)}
            aria-label={menuOpen ? 'Close footer menu' : 'Open footer menu'}
            aria-expanded={menuOpen}
            aria-controls="marketing-footer-links"
          >
            {menuOpen ? <X aria-hidden="true" /> : <Menu aria-hidden="true" />}
          </button>
        </div>
        <span className="mkt-footer-tag">Built for the last mile before production</span>
        <div className="mkt-footer-spacer" />
        <nav id="marketing-footer-links" className={`mkt-footer-links${menuOpen ? ' is-open' : ''}`} aria-label="Footer navigation">
          <Link to="/#how-it-works" className="mkt-footer-link" onClick={() => setMenuOpen(false)}>How it works</Link>
          {/* <Link to="/pricing" className="mkt-footer-link">Pricing</Link> */}
          <Link to="/docs" className="mkt-footer-link" onClick={() => setMenuOpen(false)}>Docs</Link>
          <Link to="/privacy" className="mkt-footer-link" onClick={() => setMenuOpen(false)}>Privacy</Link>
          <Link to="/terms" className="mkt-footer-link" onClick={() => setMenuOpen(false)}>Terms</Link>
          <Link to="/cookies" className="mkt-footer-link" onClick={() => setMenuOpen(false)}>Cookies</Link>
          {/* <Link to="/refunds" className="mkt-footer-link">Refunds</Link> */}
        </nav>
      </div>
    </div>
  );
}
