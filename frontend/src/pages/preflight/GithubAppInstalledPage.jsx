import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';

/**
 * Post-install landing page for the Preflight GitHub App.
 *
 * The App's Setup URL points here; after a user installs (or updates the
 * repository/permission selection of an existing installation), GitHub
 * redirects that tab to:
 *   /github-app/installed?installation_id=…&setup_action=install|update
 *
 * Nothing needs persisting on our side -- Spring discovers installations
 * lazily on the next scan -- so this page's whole job is to confirm
 * success and get the tab out of the way. It can self-close only because
 * the analyzer opened the install flow via window.open(): script-opened
 * tabs are the only ones browsers allow to close themselves. For any other
 * arrival path (anchor fallback, direct navigation, opener gone), a
 * manual close note appears instead.
 */
export default function GithubAppInstalledPage() {
  const [params] = useSearchParams();
  const installationId = params.get('installation_id');
  const setupAction = params.get('setup_action');
  const [closeBlocked, setCloseBlocked] = useState(false);

  useEffect(() => {
    // Tell the analyzer tab the install finished, so it clears the install
    // prompt. Origin-targeted here and origin-checked on the receiving
    // side, so no other page can spoof this message.
    if (window.opener) {
      window.opener.postMessage(
        { type: 'preflight:github-app-installed', installationId, setupAction },
        window.location.origin
      );
    }
    // A beat so the confirmation registers before the tab vanishes --
    // closing in the same frame as the redirect reads as "nothing
    // happened". If the tab survives window.close(), it wasn't
    // script-opened, and the manual fallback below appears.
    const t = setTimeout(() => {
      window.close();
      setCloseBlocked(true);
    }, 2000);
    return () => clearTimeout(t);
  }, [installationId, setupAction]);

  const isUpdate = setupAction === 'update';

  return (
    <main style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', padding: '1.5rem' }}>
      <section className="card" style={{ maxWidth: '26rem', textAlign: 'center' }}>
        <div style={{ fontSize: '2.5rem', lineHeight: 1 }}>✅</div>
        <div className="card-title" style={{ justifyContent: 'center', marginTop: '0.5rem' }}>
          {isUpdate ? 'Preflight App updated' : 'Preflight App installed'}
        </div>
        <p style={{ color: 'var(--ink-400)', fontSize: '0.95rem' }}>
          {installationId && (
            <>GitHub installation <b style={{ fontFamily: 'var(--mono)' }}>#{installationId}</b> is active.<br /></>
          )}
          Head back to the analyzer and re-run your scan — private repositories
          are now accessible to Preflight.
        </p>
        {closeBlocked && (
          <p style={{ color: 'var(--ink-400)', fontSize: '0.85rem', marginTop: '1rem' }}>
            This tab didn't auto-close (it wasn't opened from Preflight).
            You can close it manually, or <Link to="/">head back to Preflight</Link>.
          </p>
        )}
      </section>
    </main>
  );
}