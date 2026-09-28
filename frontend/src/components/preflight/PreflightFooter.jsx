import { useState } from 'react';
import { Menu, X } from 'lucide-react';

const TERMS_LINKS = {
  privacy: '/privacy',
  terms: '/terms',
  cookies: '/cookies',
  // refunds: '/refunds'
}

export default function PreflightFooter() {
  const year = new Date().getFullYear();
  const [menuOpen, setMenuOpen] = useState(false);

  return (
    <footer className="preflight-footer">
      <div className="preflight-footer__brand-row">
        <div className="preflight-footer__brand">
          © {year} Preflight
          <span className="preflight-footer__badge">Beta</span>
        </div>
        <button
          type="button"
          className="preflight-footer__menu-toggle"
          onClick={() => setMenuOpen((open) => !open)}
          aria-label={menuOpen ? 'Close footer menu' : 'Open footer menu'}
          aria-expanded={menuOpen}
          aria-controls="preflight-footer-links"
        >
          {menuOpen ? <X aria-hidden="true" /> : <Menu aria-hidden="true" />}
        </button>
      </div>
      <nav id="preflight-footer-links" className={`preflight-footer__links${menuOpen ? ' is-open' : ''}`} aria-label="Footer navigation">
        <a href="mailto:contact@preflight.dpdns.org">Contact</a>
        {Object.entries(TERMS_LINKS).map(([label, url]) => (
          <a key={label} href={url} target="_blank" rel="noopener noreferrer">
            {label.charAt(0).toUpperCase() + label.slice(1)}
          </a>
        ))}
      </nav>
    </footer>
  );
}
