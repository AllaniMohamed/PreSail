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
        <span className="user-profile-popover__account-content">
            <svg
            className="user-profile-popover__github-icon"
            viewBox="0 0 24 24"
            fill="currentColor"
            aria-hidden="true"
            >
            <path d="M12 .5C5.65.5.5 5.65.5 12c0 5.08 3.29 9.39 7.86 10.91.58.11.79-.25.79-.56v-2.17c-3.2.7-3.87-1.54-3.87-1.54-.53-1.33-1.28-1.68-1.28-1.68-1.05-.72.08-.71.08-.71 1.16.08 1.77 1.19 1.77 1.19 1.03 1.77 2.7 1.26 3.36.96.1-.75.4-1.26.73-1.55-2.55-.29-5.23-1.28-5.23-5.69 0-1.26.45-2.29 1.19-3.1-.12-.29-.52-1.47.11-3.06 0 0 .97-.31 3.17 1.18a11 11 0 0 1 5.78 0c2.2-1.49 3.17-1.18 3.17-1.18.63 1.59.23 2.77.11 3.06.74.81 1.19 1.84 1.19 3.1 0 4.42-2.69 5.4-5.25 5.69.41.35.78 1.04.78 2.1v3.1c0 .31.21.67.8.56A10.99 10.99 0 0 0 23.5 12C23.5 5.65 18.35.5 12 .5Z"
            />
            </svg>

            <span>Manage your profile</span>
        </span>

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