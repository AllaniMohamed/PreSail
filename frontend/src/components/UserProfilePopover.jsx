function UserProfilePopover({ user, id }) {
  if (!user) return null;

  return (
    <div className="user-profile-popover" id={id}>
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
    </div>
  );
}

export default UserProfilePopover;