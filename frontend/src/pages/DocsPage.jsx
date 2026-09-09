import { useState, useEffect } from 'react';
import Reveal from '@/components/Reveal.jsx';

// Functional documentation only — no endpoints, examples or schema by design.
const SECTIONS = [
    { id: 'overview', label: 'Overview' },
    { id: 'access', label: 'Access & credits' },
    { id: 'running', label: 'Running a check' },
    { id: 'report', label: 'The report' },
    { id: 'limits', label: 'Limits' },
];

const VALID_IDS = new Set(SECTIONS.map((s) => s.id));
const DEFAULT_ID = SECTIONS[0].id; // 'overview'

// Empty, malformed, or unrecognized hashes all fall back to overview — this
// is the single place that decides what counts as a valid section.
function readHashId() {
    const raw = window.location.hash.replace('#', '');
    return VALID_IDS.has(raw) ? raw : DEFAULT_ID;
}

function OverviewSection() {
    return (
        <div>
            <h1 className="mkt-docs-h1">Overview</h1>
            <p className="mkt-docs-p" style={{ marginTop: 16, fontSize: '15.5px' }}>
                Preflight inspects a public GitHub repository and returns a structured
                deployment-readiness report: a 0-100 score, a category breakdown, detected stack,
                ranked issues, prioritized fixes, and a recommended Dockerfile. One check does the work.
            </p>
        </div>
    );
}

function AccessSection() {
    return (
        <div>
            <h2 className="mkt-docs-h2">Access &amp; credits</h2>
            <p className="mkt-docs-p">
                You sign in once with your Github account and stay signed in for the session. Each user
                on first sign-in receives 3 free credits. Each analysis consumes 1 credit.
            </p>
        </div>
    );
}

function RunningSection() {
    return (
        <div>
            <h2 className="mkt-docs-h2">Running a check</h2>
            <ol className="mkt-docs-ol">
                <li>
                    <b>Paste a public GitHub repository URL</b> and start the analysis.
                </li>
                <li>
                    <b>Preflight reads the repository</b>, nothing is executed or modified.
                </li>
                <li>
                    <b>Inspects configuration, secrets hygiene, dependencies, build setup and runtime
                        readiness.</b>
                </li>
                <li>
                    <b>Returns the report</b> in about ~3 minutes for a mid-sized repo, 4+ minutes for a large one.
                </li>
            </ol>
        </div>
    );
}

function ReportSection() {
    const REPORT_CONTENTS = [
        { name: 'Readiness score', desc: 'A 0-100 verdict computed from a fixed rubric, never a model\u2019s guess.' },
        { name: 'Category breakdown', desc: 'Five areas scored separately, so you can see exactly where points were lost.' },
        { name: 'Detected stack', desc: 'The language and framework the inspection verified from your manifests.' },
        { name: 'Ranked issues', desc: 'Findings ordered by severity, each with the context to act on it.' },
        { name: 'Top fixes', desc: 'The shortest path to a higher score, in order.' },
        { name: 'Dockerfile recommendation', desc: 'A container recipe matched to your stack, ready to use.' },
        { name: 'PDF export', desc: 'The whole report as a shareable document.' },
    ];
    return (
        <div>
            <h2 className="mkt-docs-h2">What the report contains</h2>
            <div style={{ marginTop: 18, display: 'flex', flexDirection: 'column', maxWidth: 640 }}>
                {REPORT_CONTENTS.map((rc) => (
                    <div key={rc.name} className="mkt-docs-row">
                        <b>{rc.name}</b>
                        <span>{rc.desc}</span>
                    </div>
                ))}
            </div>
        </div>
    );
}

function LimitsSection() {
    return (
        <div>
            <h2 className="mkt-docs-h2">Limits</h2>
            <p className="mkt-docs-p">
                One analysis at a time per session, you can't run multiple analyses simultaneously.<br/>
                Credits are the only quota, when the balance
                reads zero, the tower stops answering until you top up.
            </p>
        </div>
    );
}

const SECTION_COMPONENTS = {
    overview: OverviewSection,
    access: AccessSection,
    running: RunningSection,
    report: ReportSection,
    limits: LimitsSection,
};

export default function DocsPage() {
    const [activeId, setActiveId] = useState(() => readHashId());
    const ActiveSection = SECTION_COMPONENTS[activeId];

    // Keep activeId in sync with the hash — covers back/forward navigation
    // and same-tab anchor jumps to /docs#section.
    useEffect(() => {
        function handleHashChange() {
            setActiveId(readHashId());
        }
        window.addEventListener('hashchange', handleHashChange);
        return () => window.removeEventListener('hashchange', handleHashChange);
    }, []);

    function selectSection(id) {
        setActiveId(id);
        // replaceState, not pushState — these are tabs, not distinct pages,
        // so switching between them shouldn't fill up back-button history.
        // Default section keeps the URL bare; others get an explicit hash.
        const hash = id === DEFAULT_ID ? '' : `#${id}`;
        window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}${hash}`);
    }

    return (
        <div className="mkt-section">
            <div className="mkt-docs-grid">
                <div className="mkt-docs-side">
                    <div className="mkt-docs-side-title">Documentation</div>
                    {SECTIONS.map(({ id, label }) => (
                        <div
                            key={id}
                            role="button"
                            tabIndex={0}
                            onClick={() => selectSection(id)}
                            onKeyDown={(e) => (e.key === 'Enter' ? selectSection(id) : null)}
                            className={`mkt-docs-navitem${id === activeId ? ' active' : ''}`}
                            style={{ cursor: 'pointer' }}
                        >
                            {label}
                        </div>
                    ))}
                </div>

                <div style={{ minWidth: 0 }}>
                    {/* key={activeId} forces Reveal to remount and replay its enter animation on every switch */}
                    <Reveal key={activeId}>
                        <ActiveSection />
                    </Reveal>
                </div>
            </div>
        </div>
    );
}