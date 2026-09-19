import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { createPortal } from 'react-dom';
import { ExternalLink, Trash2, AlertTriangle, Loader2 } from 'lucide-react';

function formatMemberSince(isoString) {
  if (!isoString) return '—';
  try {
    return new Date(isoString).toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: '2-digit' });
  } catch {
    return '—';
  }
}

function DeleteAccountModal({ userName, hasEmail, keepMarketing, onKeepMarketingChange, deleting, error, onCancel, onConfirm }) {
  return createPortal(
    <div className="confirm-overlay" role="dialog" aria-modal="true" aria-labelledby="delete-account-title">
      <div className="confirm-modal">
        <div className="confirm-modal__icon">
          <AlertTriangle size={20} />
        </div>
        <h2 id="delete-account-title" className="confirm-modal__title">Delete your account?</h2>
        <p className="confirm-modal__text">
          This permanently deletes <strong>{userName}</strong>'s Preflight account, including
          remaining credits and scan history. This can't be undone.
        </p>

        {hasEmail && (
          <label className="confirm-modal__optin">
            <input
              type="checkbox"
              checked={keepMarketing}
              onChange={e => onKeepMarketingChange(e.target.checked)}
              disabled={deleting}
            />
            <span>
              Keep my email so Preflight can send me product updates and offers.
              {/* <small>Optional. You can unsubscribe at any time.</small> */}
            </span>
          </label>
        )}

        {error && <p className="confirm-modal__error">{error}</p>}
        <div className="confirm-modal__actions">
          <button className="confirm-modal__cancel" onClick={onCancel} disabled={deleting}>
            Cancel
          </button>
          <button className="confirm-modal__confirm" onClick={onConfirm} disabled={deleting}>
            {deleting ? <Loader2 size={15} className="animate-spin" /> : <Trash2 size={15} />}
            {deleting ? 'Deleting…' : 'Yes, delete my account'}
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}

export default function ProfileDrawer({ isAnalyzing = false }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(null);

  const [confirmOpen, setConfirmOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState(null);

  const [keepMarketing, setKeepMarketing] = useState(false);

  const navigate = useNavigate();

  useEffect(() => {
    let cancelled = false;
    fetch('/api/auth/me', { credentials: 'include' })
      .then(res => {
        if (!res.ok) throw new Error('not-logged-in');
        return res.json();
      })
      .then(data => { if (!cancelled) setUser(data); })
      .catch(() => { if (!cancelled) setLoadError("We couldn't load your profile. Try again in a moment."); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, []);

  async function handleConfirmDelete() {
    setDeleting(true);
    setDeleteError(null);
    try {
      const res = await fetch(`/api/auth/me?keepMarketing=${keepMarketing}`, {
        method: 'DELETE',
        credentials: 'include',
      });
      if (!res.ok) throw new Error('delete-failed');
      navigate('/', { replace: true });
    } catch {
      setDeleteError('Something went wrong deleting your account. Please try again.');
      setDeleting(false);
    }
  }

  if (loading) {
    return <p className="empty-state">Loading your profile…</p>;
  }
  if (loadError || !user) {
    return <p className="empty-state">{loadError || "We couldn't load your profile."}</p>;
  }

  return (
    <>
      <div className="profile-drawer__header">
        {user.avatarUrl ? (
          <img src={user.avatarUrl} alt={user.name} className="profile-drawer__avatar" />
        ) : (
          <div className="profile-drawer__avatar profile-drawer__avatar--fallback">
            {user.name?.[0]?.toUpperCase() ?? '?'}
          </div>
        )}
        <div className="profile-drawer__identity">
          <div className="profile-drawer__name">{user.name}</div>
          <div className="profile-drawer__email">{user.email || 'No public email on GitHub'}</div>
        </div>
      </div>

      <div className="profile-drawer__meta-pills">
        <span className="meta-pill">GitHub ID <b>{user.githubId}</b></span>
        <span className="meta-pill">Member since <b>{formatMemberSince(user.createdAt)}</b></span>
      </div>

      <div className="profile-drawer__credits">
        <span className="profile-drawer__credits-num">{user.credits ?? 0}</span>
        <span className="profile-drawer__credits-label">Credits left</span>
      </div>

      <div className="panel-drawer__section-title">Account</div>
      <a
        href="https://github.com/settings/profile"
        target="_blank"
        rel="noopener noreferrer"
        className="btn-manage-github"
      >
        <svg fill="#fff" width="15" height="15"
          viewBox="0 -0.5 25 25" xmlns="http://www.w3.org/2000/svg">
          <g id="SVGRepo_bgCarrier" stroke-width="0"></g>
          <g id="SVGRepo_tracerCarrier" stroke-linecap="round" stroke-linejoin="round"></g>
          <g id="SVGRepo_iconCarrier">
            <path d="m12.301 0h.093c2.242 0 4.34.613 6.137 1.68l-.055-.031c1.871 1.094 3.386 2.609 4.449 4.422l.031.058c1.04 1.769 1.654 3.896 1.654 6.166 0 5.406-3.483 10-8.327 11.658l-.087.026c-.063.02-.135.031-.209.031-.162 0-.312-.054-.433-.144l.002.001c-.128-.115-.208-.281-.208-.466 0-.005 0-.01 0-.014v.001q0-.048.008-1.226t.008-2.154c.007-.075.011-.161.011-.249 0-.792-.323-1.508-.844-2.025.618-.061 1.176-.163 1.718-.305l-.076.017c.573-.16 1.073-.373 1.537-.642l-.031.017c.508-.28.938-.636 1.292-1.058l.006-.007c.372-.476.663-1.036.84-1.645l.009-.035c.209-.683.329-1.468.329-2.281 0-.045 0-.091-.001-.136v.007c0-.022.001-.047.001-.072 0-1.248-.482-2.383-1.269-3.23l.003.003c.168-.44.265-.948.265-1.479 0-.649-.145-1.263-.404-1.814l.011.026c-.115-.022-.246-.035-.381-.035-.334 0-.649.078-.929.216l.012-.005c-.568.21-1.054.448-1.512.726l.038-.022-.609.384c-.922-.264-1.981-.416-3.075-.416s-2.153.152-3.157.436l.081-.02q-.256-.176-.681-.433c-.373-.214-.814-.421-1.272-.595l-.066-.022c-.293-.154-.64-.244-1.009-.244-.124 0-.246.01-.364.03l.013-.002c-.248.524-.393 1.139-.393 1.788 0 .531.097 1.04.275 1.509l-.01-.029c-.785.844-1.266 1.979-1.266 3.227 0 .025 0 .051.001.076v-.004c-.001.039-.001.084-.001.13 0 .809.12 1.591.344 2.327l-.015-.057c.189.643.476 1.202.85 1.693l-.009-.013c.354.435.782.793 1.267 1.062l.022.011c.432.252.933.465 1.46.614l.046.011c.466.125 1.024.227 1.595.284l.046.004c-.431.428-.718 1-.784 1.638l-.001.012c-.207.101-.448.183-.699.236l-.021.004c-.256.051-.549.08-.85.08-.022 0-.044 0-.066 0h.003c-.394-.008-.756-.136-1.055-.348l.006.004c-.371-.259-.671-.595-.881-.986l-.007-.015c-.198-.336-.459-.614-.768-.827l-.009-.006c-.225-.169-.49-.301-.776-.38l-.016-.004-.32-.048c-.023-.002-.05-.003-.077-.003-.14 0-.273.028-.394.077l.007-.003q-.128.072-.08.184c.039.086.087.16.145.225l-.001-.001c.061.072.13.135.205.19l.003.002.112.08c.283.148.516.354.693.603l.004.006c.191.237.359.505.494.792l.01.024.16.368c.135.402.38.738.7.981l.005.004c.3.234.662.402 1.057.478l.016.002c.33.064.714.104 1.106.112h.007c.045.002.097.002.15.002.261 0 .517-.021.767-.062l-.027.004.368-.064q0 .609.008 1.418t.008.873v.014c0 .185-.08.351-.208.466h-.001c-.119.089-.268.143-.431.143-.075 0-.147-.011-.214-.032l.005.001c-4.929-1.689-8.409-6.283-8.409-11.69 0-2.268.612-4.393 1.681-6.219l-.032.058c1.094-1.871 2.609-3.386 4.422-4.449l.058-.031c1.739-1.034 3.835-1.645 6.073-1.645h.098-.005zm-7.64 17.666q.048-.112-.112-.192-.16-.048-.208.032-.048.112.112.192.144.096.208-.032zm.497.545q.112-.08-.032-.256-.16-.144-.256-.048-.112.08.032.256.159.157.256.047zm.48.72q.144-.112 0-.304-.128-.208-.272-.096-.144.08 0 .288t.272.112zm.672.673q.128-.128-.064-.304-.192-.192-.32-.048-.144.128.064.304.192.192.32.044zm.913.4q.048-.176-.208-.256-.24-.064-.304.112t.208.24q.24.097.304-.096zm1.009.08q0-.208-.272-.176-.256 0-.256.176 0 .208.272.176.256.001.256-.175zm.929-.16q-.032-.176-.288-.144-.256.048-.224.24t.288.128.225-.224z"></path>
            </g>
        </svg>
        Manage on GitHub
        <ExternalLink size={13} />
      </a>

      <div className="profile-drawer__danger-zone">
        <div className="panel-drawer__section-title">Danger zone</div>
        <p className="panel-drawer__hint">
          Permanently deletes your account, remaining credits, and scan history. This can't be undone.
        </p>
        <button
          className="btn-delete-account"
          onClick={() => setConfirmOpen(true)}
          disabled={isAnalyzing}
          title={isAnalyzing ? 'Finish or wait out the current analysis first' : undefined}
        >
          <Trash2 size={15} />
          Delete account
        </button>
        {isAnalyzing && (
          <p className="panel-drawer__hint profile-drawer__hint--warn">
            Delete is disabled while an analysis is running.
          </p>
        )}
      </div>

      {confirmOpen && (
        <DeleteAccountModal
          userName={user.name}
          hasEmail={!!user.email}
          keepMarketing={keepMarketing}
          onKeepMarketingChange={setKeepMarketing}
          deleting={deleting}
          error={deleteError}
          onCancel={() => { setConfirmOpen(false); setDeleteError(null); setKeepMarketing(false); }}
          onConfirm={handleConfirmDelete}
        />
      )}
    </>
  );
}