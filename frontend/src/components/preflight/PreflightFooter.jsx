const TERMS_LINKS = {
  privacy: '/privacy',
  terms: '/terms',
  cookies: '/cookies',
  // refunds: '/refunds'
}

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
        {Object.entries(TERMS_LINKS).map(([label, url]) => (
          <a key={label} href={url} target="_blank" rel="noopener noreferrer">
            {label.charAt(0).toUpperCase() + label.slice(1)}
          </a>
        ))}
      </div>
    </footer>
  );
}
