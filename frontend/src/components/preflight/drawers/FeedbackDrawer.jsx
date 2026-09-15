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

  function detectNextFeedbackWhen(errorMessage) {
    if (errorMessage.startsWith('RATE_LIMITED:')) {
      const date = new Date(Number(errorMessage.slice('RATE_LIMITED:'.length)));
      const formattedDate = date.toLocaleString('en-GB', {
        hour: '2-digit',
        minute: '2-digit',
      });
      return "Only one feedback is allowed per hour. Please try again after " + formattedDate + ".";
    }
    return errorMessage;
  }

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
        }),
      });
      if (!res.ok) {
        let errorMessage = 'Something went wrong. Please try again.';
        try {
          const data = await res.json();
          errorMessage = data.message || data.error || errorMessage;
        } catch (e) {
          // Ignore JSON parsing errors
        }
        throw new Error(errorMessage);
      }

      setStatus('sent');
      setMessage('');
      // Let the confirmation register before the panel auto-closes.
      window.setTimeout(() => onSubmitted?.(), 1200);
    } catch (err) {
      setStatus('error');
      setError(err instanceof Error ? detectNextFeedbackWhen(err.message) : 'Something went wrong. Please try again.');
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

