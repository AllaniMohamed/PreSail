import { useState } from 'react';

const CATEGORIES = [
  { value: 'bug', label: 'Bug' },
  { value: 'idea', label: 'Feature idea' },
  { value: 'general', label: 'General feedback' },
];

export default function FeedbackDrawer({ onSubmitted }) {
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
          onFocus={(event) => event.target.classList.add('open')}
          onBlur={(event) => event.target.classList.remove('open')}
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
        <p className="feedback-form__hint">Please do not include passwords, access tokens, private code, or other sensitive information. See our <a target='_blank' rel='noopener noreferrer' href="/privacy">Privacy Policy</a>.</p>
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

