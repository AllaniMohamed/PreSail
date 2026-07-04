// components/Login.jsx
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

function LoginPage({ onLogin }) {
  const [key, setKey] = useState('');
  const [error, setError] = useState('');
  const navigate = useNavigate();

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    try {
      const res = await fetch('/api/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',          // 👈 important for cookies
        body: JSON.stringify({ "key": key }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Login failed');
      }
      // success – redirect to dashboard or analyze
      if(data.remaining_tries != null) onLogin?.(data.remaining_tries)
      if(data.email == null){
        var email = prompt("(Optional) Enter your email address for beta testing:");
        var trimmed = email != null && email.trim() !== "";
        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        while(trimmed && emailRegex.test(email.trim()) === false){
          email = prompt("Please enter a valid email address or cancel to skip:");
          trimmed = email != null && email.trim() !== "";
        }
        if(trimmed && emailRegex.test(email.trim())){
          await fetch('/api/set-email', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            credentials: 'include',
            body: JSON.stringify({ "email": email.trim() }),
          });
        }
      }
      navigate('/analyze');
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <>
      <div className="input-card">
          <h1>👋 Welcome Beta Tester</h1>
          <p>Login with your given api_key to start your demo</p>

          <div className="input-row" style={{ marginTop: '22px' }}>
            <input
              className="url-input"
              type="text"
              placeholder="Enter your API key"
              value={key}
              onChange={(e) => setKey(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleSubmit(e)}
            />
            <button className="btn-analyze" onClick={handleSubmit}>
              Login →
            </button>
          </div>

          {error && (
            <div className="error-box" style={{ display: 'block', marginTop: '14px' }}>
              {error}
            </div>
          )}
        </div>

        <div className="card" style={{ marginTop: '0' }}>
          <div className="card-title">Tips</div>
          <ul style={{ listStyle: 'none', display: 'flex', flexDirection: 'column', gap: '10px' }}>
            {[
              'Paste any public GitHub repo URL to test.',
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
                  {i != 1 && (tip)}{i == 1 && (<>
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