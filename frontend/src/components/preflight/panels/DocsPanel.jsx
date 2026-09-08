// Intended location: src/components/preflight/panels/DocsPanel.jsx
//
// This is the quick-reference surface for while someone's mid-analysis —
// it links out to /docs (the full marketing docs page) rather than
// duplicating that content. Update the hrefs/anchors as the real docs
// page's section ids are finalized.

const TOPICS = [
  { title: 'How scans work', href: '/docs#scans' },
  { title: 'Score categories', href: '/docs#categories' },
  { title: 'Reading your report', href: '/docs#report' },
  { title: 'Dockerfile recommendations', href: '/docs#dockerfile' },
  { title: 'Credits & usage', href: '/docs#credits' },
];

export default function DocsPanel() {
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
