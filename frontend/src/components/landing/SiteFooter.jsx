import { Link } from 'react-router-dom';
import logo_white from '@/assets/logo_no_text_white.svg';
import logo from '@/assets/logo_no_text.svg';
import '@/marketing.css';

export default function SiteFooter({ theme }) {
  return (
    <div className="mkt-footer">
      <div className="mkt-footer-inner">
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: 3 }}>
          <img src={theme === 'dark' ? logo_white : logo} alt="" style={{ width: 22, height: 22, opacity: 0.7 }} />
          <span style={{ fontFamily: 'var(--mono)', fontSize: 13, color: 'var(--ink-400)' }}>PreFlight</span>
        </div>
        <span className="mkt-footer-tag">Built for the last mile before production</span>
        <div style={{ flex: 1 }} />
        <div style={{ display: 'flex', gap: 22 }}>
          <Link to="/#how-it-works" className="mkt-footer-link">How it works</Link>
          {/* <Link to="/pricing" className="mkt-footer-link">Pricing</Link> */}
          <Link to="/docs" className="mkt-footer-link">Docs</Link>
        </div>
      </div>
    </div>
  );
}
