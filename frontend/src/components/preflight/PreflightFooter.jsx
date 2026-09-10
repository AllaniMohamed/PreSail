// Placeholders to swap in: the contact address, and /privacy + /terms once
// those pages exist (needed before Lemon Squeezy goes live — most payment
// processors expect visible Privacy/Terms links).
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
      </div>
    </footer>
  );
}
