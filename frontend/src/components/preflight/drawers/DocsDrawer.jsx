const TOPICS = [
  { title: 'Overview', href: '/docs#overview' },
  { title: 'Access & credits', href: '/docs#access' },
  { title: 'Running a check', href: '/docs#running' },
  { title: 'The report', href: '/docs#report' },
  { title: 'Limits', href: '/docs#limits' },
];

export default function DocsDrawer() {
  return (
    <>
      <div className="panel-drawer__section-title">Quick reference</div>
      <nav className="panel-nav-list" aria-label="Docs topics">
        {TOPICS.map((topic) => (
          <a
            key={topic.href}
            href={topic.href}
            target="_blank"
            rel="noopener noreferrer"
            className="panel-nav-list__item"
          >
            {topic.title}
            <svg
                className="panel-nav-list__item-icon"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
            >
                <path d="M14 3h7v7" />
                <path d="M10 14 21 3" />
                <path d="M21 14v6a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h6" />
            </svg>
          </a>
        ))}
      </nav>
      <p className="panel-drawer__hint">
        Opens the full docs in a new tab, your analysis stays right where you left it.
      </p>
    </>
  );
}
