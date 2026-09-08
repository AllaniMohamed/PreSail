// Intended location: src/components/preflight/Drawer.jsx
//
// Presentational drawer shared by PanelOverlay (route-driven: docs/changelog)
// and FeedbackPanel (state-driven, non-routed). Owns the backdrop, slide-in/
// out transition, focus handling, scroll lock, and Escape-to-close.
//
// onExited fires once the exit transition finishes and the drawer has
// actually unmounted — callers that need to defer a side effect (like
// PanelOverlay's navigate(-1)) until the visuals are done should hook this
// instead of onClose. Callers with no such side effect (like Feedback) can
// ignore it.
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';

const TRANSITION_MS = 220;

export default function Drawer({ isOpen, onClose, onExited, title, children }) {
  const [rendered, setRendered] = useState(isOpen);
  const [visible, setVisible] = useState(false);
  const drawerRef = useRef(null);
  const previouslyFocused = useRef(null);
  const closeTimeout = useRef(null);

  useEffect(() => {
    if (isOpen) {
      clearTimeout(closeTimeout.current);
      setRendered(true);
      previouslyFocused.current = document.activeElement;
      document.body.style.overflow = 'hidden';
      const raf = requestAnimationFrame(() => setVisible(true));
      return () => cancelAnimationFrame(raf);
    }

    if (!rendered) return;

    // Closing: play the exit transition before unmounting.
    setVisible(false);
    closeTimeout.current = window.setTimeout(() => {
      setRendered(false);
      document.body.style.overflow = '';
      if (previouslyFocused.current instanceof HTMLElement) {
        previouslyFocused.current.focus();
      }
      onExited?.();
    }, TRANSITION_MS);
    return () => clearTimeout(closeTimeout.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  useEffect(() => {
    if (rendered) drawerRef.current?.focus();
  }, [rendered]);

  useEffect(() => {
    if (!isOpen) return;
    function handleKeyDown(event) {
      if (event.key === 'Escape') onClose();
    }
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!rendered) return null;

  return createPortal(
    <div
      className={`panel-overlay${visible ? ' panel-overlay--visible' : ''}`}
      onClick={(event) => event.target === event.currentTarget && onClose()}
    >
      <div
        className="panel-drawer"
        role="dialog"
        aria-modal="true"
        aria-label={title}
        ref={drawerRef}
        tabIndex={-1}
      >
        <div className="panel-drawer__header">
          <span className="panel-drawer__title">{title}</span>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close panel">
            <X aria-hidden="true" />
          </button>
        </div>
        <div className="panel-drawer__body">{children}</div>
      </div>
    </div>,
    document.body
  );
}
