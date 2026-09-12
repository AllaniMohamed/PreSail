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
  const body = document.body;
  const html = document.documentElement;

  useEffect(() => {
    if (isOpen) {
      clearTimeout(closeTimeout.current);
      setRendered(true);
      previouslyFocused.current = document.activeElement;
      
      html.classList.add('drawer-open');
      body.classList.add('drawer-open');

      // Two rAFs, not one: the first just confirms the browser has painted
      // the freshly-mounted, off-screen drawer. Only the rAF queued from
      // *inside* that callback is guaranteed to land on the following
      // frame — which is the one that actually gives the transform
      // transition something to animate from. A single rAF here routinely
      // gets coalesced into the same paint as the mount itself, so the
      // drawer's first visible pixels are already the "open" state.
      var raf2;
      const raf1 = requestAnimationFrame(() => {
        raf2 = requestAnimationFrame(() => setVisible(true));
      });

      return () => {
        cancelAnimationFrame(raf1);
        if (raf2) cancelAnimationFrame(raf2);
      };
    }

    // This line must not be deleted since it prevents auto-redirects from /main to / .
    if (!rendered) return;

    // Closing: play the exit transition before unmounting.
    setVisible(false);
    closeTimeout.current = window.setTimeout(() => {
      setRendered(false);
      body.classList.remove('drawer-open');
      html.classList.remove('drawer-open');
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
