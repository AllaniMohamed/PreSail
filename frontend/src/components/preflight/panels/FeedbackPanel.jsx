// Intended location: src/components/preflight/panels/FeedbackPanel.jsx
import Drawer from '../Drawer.jsx';

export default function FeedbackPanel({ isOpen, onClose }) {
  return (
    <Drawer isOpen={isOpen} onClose={onClose} title="Feedback">
      <FeedbackForm onSubmitted={onClose} />
    </Drawer>
  );
}

// Intended location: src/components/preflight/panels/FeedbackForm.jsx
//
// Posts to /api/feedback with credentials: 'include', matching the session-
// cookie pattern already used for /api/auth/me — the backend associates the
// feedback with whoever's logged in, so there's no separate email field.
// The /api/feedback endpoint itself doesn't exist yet; this is the frontend
// half.
import { useState } from 'react';

const CATEGORIES = [
  { value: 'bug', label: 'Bug' },
  { value: 'idea', label: 'Feature idea' },
  { value: 'general', label: 'General feedback' },
];

function FeedbackForm({ onSubmitted }) {
  const [category, setCategory] = useState('general');
  const [message, setMessage] = useState('');
  const [status, setStatus] = useState('idle'); // idle | submitting | sent | error
  const [error, setError] = useState('');

  async function handleSubmit(event) {
    event.preventDefault();

    const trimmed = message.trim();
    if (!trimmed) {
      setError('Add a message before sending.');
      return;
    }

    setError('');
    setStatus('submitting');

    try {
      const res = await fetch('/api/feedback', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          category,
          message: trimmed,
          path: window.location.pathname,
        }),
      });
      if (!res.ok) throw new Error('Request failed');

      setStatus('sent');
      setMessage('');
      // Let the confirmation register before the panel auto-closes.
      window.setTimeout(() => onSubmitted?.(), 1200);
    } catch {
      setStatus('error');
      setError("Couldn't send that — try again in a moment.");
    }
  }

  if (status === 'sent') {
    return (
      <div className="feedback-success">
        <div className="feedback-success__title">Thanks — got it.</div>
        <p className="feedback-success__body">We read every one of these.</p>
      </div>
    );
  }

  return (
    <form className="feedback-form" onSubmit={handleSubmit}>
      <div>
        <label className="feedback-form__label" htmlFor="feedback-category">
          Type
        </label>
        <select
          id="feedback-category"
          className="feedback-form__select"
          value={category}
          onChange={(event) => setCategory(event.target.value)}
        >
          {CATEGORIES.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      </div>

      <div>
        <label className="feedback-form__label" htmlFor="feedback-message">
          What's on your mind?
        </label>
        <textarea
          id="feedback-message"
          className="feedback-form__textarea"
          placeholder="Found a bug, want a feature, or just have a thought — tell us."
          value={message}
          onChange={(event) => {
            setMessage(event.target.value);
            if (error) setError('');
          }}
        />
        {error && <p className="feedback-form__error">{error}</p>}
      </div>

      <button
        type="submit"
        className="btn-analyze feedback-form__submit"
        disabled={status === 'submitting'}
      >
        {status === 'submitting' ? 'Sending…' : 'Send feedback'}
      </button>
    </form>
  );
}

