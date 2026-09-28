import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';

/**
 * Public unsubscribe landing page for marketing-list emails.
 *
 * Reached via the List-Unsubscribe link in mailer-service's "deletion"
 * (and any future marketing) template as:
 *   /unsubscribe?token=…
 *
 * On mount, this page calls POST /api/marketing/unsubscribe itself and
 * renders whatever message the backend returns. Mail clients that support
 * RFC 8058 one-click unsubscribing call that API directly and never load
 * this page — this is the human-facing fallback, which in practice is most
 * unsubscribe clicks (see deletionTemplate.js for why one-click isn't
 * advertised at this URL).
 */
export default function UnsubscribePage() {
    const navigate = useNavigate();
    const [params] = useSearchParams();
    const token = params.get('token');
    const [status, setStatus] = useState('loading'); // loading | done | error
    const [message, setMessage] = useState('');

    useEffect(() => {
        if (!token) {
            setStatus('error');
            setMessage('This unsubscribe link is missing its token.');
            return;
        }

        let cancelled = false;

        (async () => {
            try {
                const res = await fetch(
                    `/api/marketing/unsubscribe?token=${encodeURIComponent(token)}`,
                    { method: 'GET' }
                );
                const data = await res.json().catch(() => ({}));
                if (cancelled) return;

                if (res.ok) {
                    setStatus('done');
                    setMessage(data.success || "You've been unsubscribed.");
                } else {
                    setStatus('error');
                    setMessage(data.message || data.error || 'This unsubscribe link is invalid or has expired.');
                }
            } catch {
                if (!cancelled) {
                    setStatus('error');
                    setMessage('Something went wrong. Please try again later.');
                }
            }
        })();

        return () => {
            cancelled = true;
        };
    }, [token]);

    return (
        <main style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', padding: '1.5rem' }}>
            <section className="card" style={{ maxWidth: '26rem', textAlign: 'center' }}>
                <div className="logo" style={{ textAlign: 'center' }}>
                    Pre<span>Flight</span>
                </div>

                {status === 'loading' ? (
                    // Reuses the app's existing `pulse` keyframe (see .pipe-dot in
                    // preflight-chrome.css) instead of introducing a new animation.
                    <div style={{ display: 'flex', gap: '6px', justifyContent: 'center', margin: '1.25rem 0' }} aria-label="Loading">
                        {[0, 1, 2].map((i) => (
                            <span
                                key={i}
                                style={{
                                    width: '8px',
                                    height: '8px',
                                    borderRadius: '50%',
                                    background: 'var(--accent)',
                                    animation: 'pulse 1s infinite',
                                    animationDelay: `${i * 0.15}s`,
                                }}
                            />
                        ))}
                    </div>
                ) : (
                    <>
                        <p style={{ color: 'var(--ink-400)', fontSize: '0.95rem', marginTop: '0.75rem' }}>
                            {message}{status == "done" && (<br />)}
                            {status == "done" && (<span>You can close this tab now or</span>)}
                        </p>
                        <div style={{ display: 'flex', gap: '0.75rem', justifyContent: 'center', marginTop: '1.25rem' }}>
                            <button onClick={() => navigate('/', { replace: true })} className="btn-analyze" style={{ textDecoration: 'none' }}>
                                Back to Preflight
                            </button>
                        </div>
                    </>
                )}
            </section>
        </main>
    );
}