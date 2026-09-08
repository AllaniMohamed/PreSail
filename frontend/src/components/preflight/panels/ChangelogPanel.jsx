// Intended location: src/components/preflight/panels/ChangelogPanel.jsx
//
// Placeholder entries below — swap for real release notes. Newest first.
// If/when this moves to a backend-driven list, this component is the only
// thing that needs to change (fetch + loading/empty states); PanelOverlay
// and the routing don't need to know.

const ENTRIES = [
  {
    date: 'Sep 2026',
    title: 'Compound cooldown keys for microservice repos',
    body: 'Scan cooldowns are now scoped per service directory, so re-scanning one service in a monorepo no longer blocks the others.',
  },
  {
    date: 'Aug 2026',
    title: 'Split /scan and /analyze',
    body: 'Architecture detection now runs separately from the full LLM report, so repeat analyses reuse cached scan results.',
  },
  {
    date: 'Jul 2026',
    title: 'AI pipeline refactor',
    body: 'The scoring and report-generation pipeline moved into its own package for easier maintenance and testing.',
  },
];

export default function ChangelogPanel() {
  if (ENTRIES.length === 0) {
    return <p className="empty-state">Nothing to show yet.</p>;
  }

  return (
    <ul className="changelog-list">
      {ENTRIES.map((entry) => (
        <li key={entry.title} className="changelog-entry">
          <div className="changelog-entry__date">{entry.date}</div>
          <div className="changelog-entry__title">{entry.title}</div>
          <p className="changelog-entry__body">{entry.body}</p>
        </li>
      ))}
    </ul>
  );
}
