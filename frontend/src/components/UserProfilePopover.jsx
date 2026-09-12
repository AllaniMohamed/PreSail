function UserProfilePopover({ user }) {
  if (!user) return null;

  return (
    <div className="user-profile-popover">
      <div className="user-profile-popover__header">
        {user.avatarUrl ? (
          <img
            src={user.avatarUrl}
            alt={user.name}
            className="user-profile-popover__avatar"
          />
        ) : (
          <div className="user-profile-popover__avatar user-profile-popover__avatar--fallback">
            {user.name?.charAt(0)?.toUpperCase() || '?'}
          </div>
        )}

        <div className="user-profile-popover__identity">
          <div className="user-profile-popover__name">
            {user.name}
          </div>

          {user.email && (
            <div className="user-profile-popover__email">
              {user.email}
            </div>
          )}
        </div>
      </div>

      <div className="user-profile-popover__divider" />

      <div className="user-profile-popover__details">
        <div className="user-profile-popover__row">
          <span>Credits</span>
          <strong>{user.credits ?? 0} 🪙</strong>
        </div>

        {user.role && (
          <div className="user-profile-popover__row">
            <span>Role</span>
            <strong>{user.role}</strong>
          </div>
        )}
      </div>

      <div className="user-profile-popover__divider" />

      <a
        className="user-profile-popover__account"
        href="https://github.com/settings/profile"
        target="_blank"
        rel="noopener noreferrer"
      >
        <span className="user-profile-popover__account-content">Manage your profile</span>

        <svg
            className="user-profile-popover__external-icon"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
        >
            <path d="M14 3h7v7" />
            <path d="M10 14 21 3" />
            <path d="M21 14v6a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h6" />
        </svg>
        </a>
    </div>
  );
}

export default UserProfilePopover;