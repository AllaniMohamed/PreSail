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
          </a>
        ))}
      </nav>
      <p className="panel-drawer__hint">
        Opens the full docs in a new tab — your analysis stays right where you left it.
      </p>
    </>
  );
}
