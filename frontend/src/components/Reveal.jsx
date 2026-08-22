import { useEffect, useRef } from 'react';

/**
 * Scroll-reveal wrapper — IntersectionObserver + CSS (.mkt-reveal in
 * marketing.css). No animation library required.
 */
export default function Reveal({ children, delay = 0, className = '', style }) {
  const ref = useRef(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      el.classList.add('is-in');
      return;
    }
    const io = new IntersectionObserver(
      (entries) => {
        entries.forEach((en) => {
          if (en.isIntersecting) {
            el.style.transitionDelay = `${delay}s`;
            el.classList.add('is-in');
            io.disconnect();
          }
        });
      },
      { threshold: 0.12, rootMargin: '0px 0px -8% 0px' }
    );
    io.observe(el);
    return () => io.disconnect();
  }, [delay]);

  return (
    <div ref={ref} className={`mkt-reveal ${className}`} style={style}>
      {children}
    </div>
  );
}
