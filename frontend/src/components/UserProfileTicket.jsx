import { useEffect, useId, useRef, useState } from 'react';
import UserProfilePopover from './UserProfilePopover';

function UserProfileTicket({ user }) {
    const [isOpen, setIsOpen] = useState(false);
    const wrapperRef = useRef(null);
    const popoverId = useId();

    const togglePopover = () => {
        if (window.matchMedia('(max-width: 860px), (hover: none)').matches) return;
        setIsOpen((open) => !open);
    };

    useEffect(() => {
        if (!isOpen) return undefined;

        const closeOnOutsideClick = (event) => {
            if (!wrapperRef.current?.contains(event.target)) setIsOpen(false);
        };
        const closeOnEscape = (event) => {
            if (event.key === 'Escape') setIsOpen(false);
        };

        document.addEventListener('pointerdown', closeOnOutsideClick);
        document.addEventListener('keydown', closeOnEscape);
        return () => {
            document.removeEventListener('pointerdown', closeOnOutsideClick);
            document.removeEventListener('keydown', closeOnEscape);
        };
    }, [isOpen]);

    if (!user) return null;
    return (
        <div className={`app-header__user-wrapper${isOpen ? ' is-open' : ''}`} ref={wrapperRef}>
            <button
                type="button"
                className="app-header__user"
                onClick={togglePopover}
                aria-expanded={isOpen}
                aria-controls={popoverId}
                aria-label={`Account details for ${user.name}`}
            >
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

            <span className="app-header__credits">
                {user.credits ?? 0} 🪙
            </span>
            </button>

            <UserProfilePopover user={user} id={popoverId} />
        </div>
    )
}

export default UserProfileTicket;