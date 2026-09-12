import { useState, useEffect, useRef } from 'react';

const DUMMY_PREFIX = 'github.com/Dummy-Backends/';
const DUMMY_REPOS = [
  `${DUMMY_PREFIX}laravel-backend`,
  `${DUMMY_PREFIX}spring-boot-backend`,
  `${DUMMY_PREFIX}expressjs-backend`,
  `${DUMMY_PREFIX}spring-boot-blog-api`,
  `${DUMMY_PREFIX}flask-api-books`,
  `${DUMMY_PREFIX}fastapi-agent-api`,
  `${DUMMY_PREFIX}symfony-backend`,
  `${DUMMY_PREFIX}expressjs-backend-2`,
  `${DUMMY_PREFIX}springboot-backend-2`,
  `${DUMMY_PREFIX}laravel-backend-2`,
];

function useTypingLoop(
  items,
  prefix,
  {
    typingSpeed = 45,
    deletingSpeed = 25,
    pauseAfterType = 1400,
    pauseAfterDelete = 400,
  } = {}
) {
  const [text, setText] = useState(prefix);
  const timeoutRef = useRef(null);

  useEffect(() => {
    if (!items || items.length === 0) return;

    let itemIndex = 0;
    let charIndex = prefix.length;
    let state = 'TYPING'; // TYPING -> PAUSE_AFTER_TYPE -> DELETING -> PAUSE_AFTER_DELETE -> loop

    const run = () => {
      const target = items[itemIndex];

      if (state === 'TYPING') {
        charIndex += 1;
        setText(target.slice(0, charIndex));
        if (charIndex >= target.length) {
          state = 'PAUSE_AFTER_TYPE';
          timeoutRef.current = setTimeout(run, pauseAfterType);
        } else {
          timeoutRef.current = setTimeout(run, typingSpeed);
        }
        return;
      }

      if (state === 'PAUSE_AFTER_TYPE') {
        state = 'DELETING';
        timeoutRef.current = setTimeout(run, deletingSpeed);
        return;
      }

      if (state === 'DELETING') {
        charIndex -= 1;
        setText(target.slice(0, charIndex));
        if (charIndex <= prefix.length) {
          itemIndex = (itemIndex + 1) % items.length;
          state = 'PAUSE_AFTER_DELETE';
          timeoutRef.current = setTimeout(run, pauseAfterDelete);
        } else {
          timeoutRef.current = setTimeout(run, deletingSpeed);
        }
        return;
      }

      if (state === 'PAUSE_AFTER_DELETE') {
        state = 'TYPING';
        timeoutRef.current = setTimeout(run, typingSpeed);
        return;
      }
    };

    timeoutRef.current = setTimeout(run, typingSpeed);
    return () => clearTimeout(timeoutRef.current);
  }, [items, prefix, typingSpeed, deletingSpeed, pauseAfterType, pauseAfterDelete]);

  return text;
}

export default function HeroForm({ runPreflight }) {
  const [repoUrl, setRepoUrl] = useState('');
  const animatedValue = useTypingLoop(DUMMY_REPOS, DUMMY_PREFIX);

  // While the user hasn't focused/typed anything real, show the animation.
  // Since input is readOnly, repoUrl never actually changes via user input,
  // so we just always render the animated value.
  return (
    <form className="mkt-hero-form" onSubmit={runPreflight}>
      <label className="sr-only" htmlFor="hero-repo-example">GitHub repository URL</label>
      <input
        id="hero-repo-example"
        readOnly
        className="mkt-input"
        value={animatedValue}
        placeholder="github.com/owner/repo"
        spellCheck="false"
      />
      <button
        type="submit"
        className="mkt-btn-primary"
        style={{
          padding: '14px 24px',
          fontSize: '14.5px',
          boxShadow:
            'inset 0 1px 1px rgba(255,255,255,0.3), 0 8px 30px rgba(11,130,249,0.25)',
        }}
      >
        Run preflight
      </button>
    </form>
  );
}