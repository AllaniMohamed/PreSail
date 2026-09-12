export default function PreflightFooter() {
  const year = new Date().getFullYear();

  return (
    <footer className="preflight-footer">
      <div className="preflight-footer__brand">
        Made by <b>LosSyntro</b> · © {year} Preflight
        <span className="preflight-footer__badge">Beta</span>
      </div>
      <div className="preflight-footer__links">
        <a href="mailto:contact@preflight.dpdns.org">Contact</a>
        <a href="/privacy">Privacy</a>
        <a href="/terms">Terms</a>
        <a href="/cookies">Cookies</a>
        <a href="/refunds">Refunds</a>
      </div>
    </footer>
  );
}
