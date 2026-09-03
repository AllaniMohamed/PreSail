import UserProfilePopover from './UserProfilePopover';

function UserProfileTicket({ user }) {
    if (!user) return null;
    return (
        <div className="app-header__user-wrapper">
            <div className="app-header__user">
            {user.avatarUrl ? (
                <img
                src={user.avatarUrl}
                alt={user.name}
                className="app-header__avatar"
                />
            ) : (
                <div className="app-header__avatar app-header__avatar--fallback">
                {user.name?.charAt(0)?.toUpperCase() || '?'}
                </div>
            )}

            <span className="app-header__username">
                {user.name}
            </span>

            {user.credits != null && (
                <span className="app-header__credits">
                {user.credits} 🪙
                </span>
            )}
            </div>

            <UserProfilePopover user={user} />
        </div>
    )
}

export default UserProfileTicket;