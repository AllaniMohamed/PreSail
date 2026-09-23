import { useState } from 'react';

const Star = ({ size = 24, filled = false, fillColor = "#EFBF04", onClick }) => (
  <svg xmlns="http://www.w3.org/2000/svg" width={size} height={size}
  viewBox="0 0 24 24" fill={filled ? fillColor : "none"}
  stroke={filled ? fillColor : "var(--ink-50)"} stroke-width="2" stroke-linecap="round"
  stroke-linejoin="round" class="lucide lucide-star preview-icon" onClick={onClick}>
    <path d="M11.525 2.295a.53.53 0 0 1 .95 0l2.31 4.679a2.123 2.123 0 0 0 1.595 1.16l5.166.756a.53.53 0 0 1 .294.904l-3.736
    3.638a2.123 2.123 0 0 0-.611 1.878l.882 5.14a.53.53 0 0 1-.771.56l-4.618-2.428a2.122 2.122 0 0 0-1.973 0L6.396 21.01a.53.53
    0 0 1-.77-.56l.881-5.139a2.122 2.122 0 0 0-.611-1.879L2.16 9.795a.53.53 0 0 1 .294-.906l5.165-.755a2.122 2.122 0 0 0 1.597-1.16z"/>
  </svg>
);

const RATING_LABELS = ['1 star', '2 stars', '3 stars', '4 stars', '5 stars'];

export default function ReviewDrawer({ onSubmitted }) {
  const [stars, setStars] = useState(0);
  const [message, setMessage] = useState('');
  const [includeProfile, setIncludeProfile] = useState(false);
  const [status, setStatus] = useState('idle'); // idle | submitting | sent | error
  const [error, setError] = useState('');

  function detectNextReviewWhen(errorMessage) {
    if (errorMessage.startsWith('RATE_LIMITED:')) {
      const date = new Date(Number(errorMessage.slice('RATE_LIMITED:'.length)));
      const formattedDate = date.toLocaleString('en-GB', {
        hour: '2-digit',
        minute: '2-digit',
      });
      return "Only one review is allowed per 3 hours. Please try again after " + formattedDate + ".";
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
    if (!stars) {
      setError('Pick a star rating before sending.');
      return;
    }

    setError('');
    setStatus('submitting');

    try {
      const res = await fetch('/api/review', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          rating: stars,
          message: trimmed,
          includeProfile,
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
      setError(err instanceof Error ? detectNextReviewWhen(err.message) : 'Something went wrong. Please try again.');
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
        <label className="feedback-form__label" htmlFor="rating-stars">
          Rating
        </label>
        <div className="rating-stars" id="rating-stars" role="radiogroup" aria-label="Rating">
          {[1, 2, 3, 4, 5].map((value) => (
            <button
              key={value}
              type="button"
              className="rating-stars__star"
              role="radio"
              aria-checked={stars === value}
              aria-label={RATING_LABELS[value - 1]}
              onClick={() => {
                setStars(value);
                if (error) setError('');
              }}
            >
              <Star filled={value <= stars} />
            </button>
          ))}
        </div>
      </div>

      <div>
        <label className="feedback-form__label" htmlFor="feedback-message">
          What's on your mind?
        </label>
        <textarea
          id="feedback-message"
          className="feedback-form__textarea"
          placeholder="Tell us your honest thoughts about Preflight."
          value={message}
          onChange={(event) => {
            setMessage(event.target.value);
            if (error) setError('');
          }}
        />
        <p className="feedback-form__hint">Please do not include passwords, access tokens, private code, or other sensitive information. See our <a target='_blank' rel='noopener noreferrer' href="/privacy">Privacy Policy</a>.</p>
        {error && <p className="feedback-form__error">{error}</p>}
      </div>

      <label className="feedback-form__checkbox">
        <input
          type="checkbox"
          checked={includeProfile}
          onChange={(event) => setIncludeProfile(event.target.checked)}
        />
        (Optional) Include my profile with this review
      </label>

      <button
        type="submit"
        className="btn-analyze feedback-form__submit"
        disabled={status === 'submitting'}
      >
        {status === 'submitting' ? 'Sending…' : 'Send Review'}
      </button>
    </form>
  );
}