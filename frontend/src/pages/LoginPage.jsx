// components/Login.jsx
function LoginPage() {
  return (
    <>
      <div className="input-card">
          <h1>👋 Welcome Beta Tester</h1>
          <p>Sign in with GitHub to start your demo</p>

          <div className="input-row" style={{ marginTop: '22px' }}>
            <a
              className="btn-analyze"
              href="/api/auth/login"
              style={{ textDecoration: 'none', display: 'inline-block', textAlign: 'center' }}
            >
              Continue with GitHub →
            </a>
          </div>
        </div>

        <div className="card" style={{ marginTop: '0' }}>
          <div className="card-title">Tips</div>
          <ul style={{ listStyle: 'none', display: 'flex', flexDirection: 'column', gap: '10px' }}>
            {[
              'Paste any public GitHub repo URL or private url you own to test.',
              'You can also use our collection of dummy repos under github.com/Dummy-Backends.',
              'The analyzer reads configs, CI files, and dependency manifests, not your business logic.',
              'Each analysis costs 1 credit. Your key comes with a fixed 3 credits of successful runs.',
              'Download your report as a PDF once the audit completes.',
              'Your feedback is vital to us, tell the developers once you finish your demo.',
            ].map((tip, i) => (
              <li key={i} style={{ display: 'flex', gap: '10px', alignItems: 'flex-start' }}>
                <span style={{
                  fontFamily: 'var(--mono)',
                  fontSize: '0.7rem',
                  color: 'var(--accent)',
                  background: 'rgba(79,142,247,.1)',
                  border: '1px solid rgba(79,142,247,.25)',
                  borderRadius: '50%',
                  width: '18px', height: '18px',
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  flexShrink: 0, marginTop: '1px',
                }}>
                  {i + 1}
                </span>
                <span style={{ fontSize: '0.83rem', color: 'var(--muted)', lineHeight: '1.5' }}>
                  {i !== 1 && (tip)}{i === 1 && (<>
                    {tip.split('github.com/Dummy-Backends').map((part, j) => (
                      <span key={j}>
                        {part}
                        {j < 1 && (
                          <a style={{ color: 'var(--accent)', textDecoration: 'underline' }} href="https://github.com/Dummy-Backends" target="_blank" rel="noopener noreferrer">
                            github.com/Dummy-Backends
                          </a>
                        )}
                      </span>
                    ))}
                  </>)}
                </span>
              </li>
            ))}
          </ul>
        </div>
    </>
  );
}

export default LoginPage