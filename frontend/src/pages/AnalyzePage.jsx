import { useState, useEffect, useRef } from 'react'
import { pdf } from "@react-pdf/renderer"
import PreflightReport from "../pdf/PreflightReport.jsx";
import Header from "../components/Header.jsx";
import Utils from "../utils.js";

function AnalyzePage({ onCreditsUpdate, getCredits, user, theme, toggleTheme }) {
  const STEPS = ['fetch','detect','bundle','analyze','report'];
  const [reportData, setReportData] = useState(null);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  // isAnalyzing (state) drives the UI; this ref is the actual re-entrancy
  // guard. State updates aren't synchronous, so a double-click or a held
  // Enter key (onKeyDown auto-repeat) can call analyze() again before the
  // button's disabled attribute has actually committed -- each call was
  // enqueuing its own /api/analyze job. The ref is set/cleared immediately,
  // so it can't be raced the way the state can.
  const analyzingRef = useRef(false);

  function setStep(name, state) {
    const el = document.getElementById(`step-${name}`);
    if (!el) return;
    el.className = `pipe-step ${state !== 'idle' ? state : ''}`;
  }
  function resetPipeline() { STEPS.forEach(s => setStep(s, 'idle')); }
  function delay(ms) { return new Promise(r => setTimeout(r, ms)); }

  function scoreColor(s) {
    if (s >= 75) return 'var(--green)';
    if (s >= 45) return 'var(--yellow)';
    return 'var(--red)';
  }

  function barColor(v, max) {
    const pct = v / max;
    if (pct >= 0.75) return 'var(--green)';
    if (pct >= 0.45) return 'var(--yellow)';
    return 'var(--red)';
  }

  const POLL_INTERVAL_MS = 5000;

  function failStep(message) {
    STEPS.forEach(s => {
      const el = document.getElementById(`step-${s}`);
      if (el && el.classList.contains('active')) setStep(s, 'error');
    });
    document.getElementById('errorBox').textContent = `Error: ${message}`;
    document.getElementById('errorBox').style.display = 'block';
    analyzingRef.current = false;
    setIsAnalyzing(false);
  }

  // Polls /api/analyze/status/<job_id> every 5s. 202 means still queued/running
  // and keeps polling; 200 means the job finished with a valid report; any
  // other status means the job finished with an error (or the request itself failed).
  async function pollJobStatus(jobId, retriesLeft = 3) {
      let res;
      try {
        res = await fetch(`/api/analyze/status/${jobId}`, {
          method: 'GET',
          credentials: 'include',
        });
      } catch (err) {
        // fetch() itself threw -- a network/tunnel blip, not a response from
        // our own backend. Retry before giving up on the whole analysis.
        if (retriesLeft > 0) {
          setTimeout(() => pollJobStatus(jobId, retriesLeft - 1), POLL_INTERVAL_MS);
          return;
        }
        failStep('Lost connection while checking analysis status.');
        return;
      }

      let parsed;
      try {
        parsed = await res.json();
      } catch (_) {
        // A non-JSON body (an HTML Bad Gateway page, etc) means something in
        // front of our app served this, not our app -- also transient.
        if (retriesLeft > 0) {
          setTimeout(() => pollJobStatus(jobId, retriesLeft - 1), POLL_INTERVAL_MS);
          return;
        }
        failStep(`Server returned non-JSON response (HTTP ${res.status}).`);
        return;
      }

      if (res.status === 202) {
        setTimeout(() => pollJobStatus(jobId), POLL_INTERVAL_MS);  // full retry budget resets on real contact
        return;
      }

      if (!res.ok) {
        // A real, well-formed error body from our own backend -- the job
        // actually failed. Retrying won't change that, so fail immediately.
        failStep(parsed.error || `Server error ${res.status}`);
        return;
      }

      setStep('analyze', 'done'); setStep('report', 'active');
      await delay(300);
      setStep('report', 'done');

      setReportData(parsed);
      analyzingRef.current = false;
      setIsAnalyzing(false);
      if (getCredits() != null) onCreditsUpdate?.(getCredits() - 1);
  }

  async function analyze() {
    if (analyzingRef.current) return;
    const url = document.getElementById('repoUrl').value.trim();
    if (!url || url === "") return;

    analyzingRef.current = true;
    setIsAnalyzing(true);
    setReportData(null);

    document.getElementById('errorBox').style.display = 'none';
    document.getElementById('pipeline').style.display = 'flex';
    resetPipeline();

    // Animate the pre-request steps while the job gets queued
    setStep('fetch', 'active');
    await delay(600);
    setStep('fetch', 'done'); setStep('detect', 'active');
    await delay(600);
    setStep('detect', 'done'); setStep('bundle', 'active');
    await delay(400);
    setStep('bundle', 'done'); setStep('analyze', 'active');

    try {
      const res = await fetch('/api/analyze', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ repo_url: url }),
      });

      let parsed;
      try {
        parsed = await res.json();
      } catch (_) {
        throw new Error(`Server returned non-JSON response (HTTP ${res.status}).`);
      }

      if (!res.ok) {
        throw new Error(parsed.error || `Server error ${res.status}`);
      }

      // parsed = { job_id, status: "queued" }
      pollJobStatus(parsed.job_id);
    } catch (err) {
      failStep(err.message);
    }
  }

  // Animate the SVG ring whenever reportData changes
  useEffect(() => {
    if (!reportData) return;
    const score = reportData.deployability_score ?? 0;
    const C = 2 * Math.PI * 46;
    const arc = document.getElementById('ringArc');
    if (!arc) return;
    arc.style.strokeDasharray = C;
    arc.style.strokeDashoffset = C * (1 - score / 100);
    arc.style.stroke = scoreColor(score);
  }, [reportData]);

  function copyDockerfile() {
    const content = document.getElementById('dockerRec').dataset.content || '';
    navigator.clipboard.writeText(content).then(() => {
      const btn = document.getElementById('copyDockerBtn');
      btn.textContent = 'copied!';
      setTimeout(() => { btn.textContent = 'copy'; }, 1800);
    });
  }

  async function downloadPDF() {
    if (!reportData) return;
    const blob = await pdf(<PreflightReport data={reportData} />).toBlob();
    const url  = URL.createObjectURL(blob);
    const a    = document.createElement('a');
    a.href     = url;
    a.download = `preflight-${(reportData.repo ?? 'report').replace('/', '-')}.pdf`;
    a.click();
    URL.revokeObjectURL(url);
  }

  const d = reportData;
  const score = d?.deployability_score ?? 0;
  const maxPerCat = 20;
  const breakdown = d?.score_breakdown || {};
  const stack = d?.detected_stack || {};
  const pillData = [
    ['Language', stack.language],
    ['Framework', stack.framework],
    ['Database', stack.database],
    ['Deploy target', stack.deploy_target],
    ['Files scanned', (d?.files_analyzed || []).length || null],
    ['Total in repo', d?.total_files_in_repo],
    ['Coverage', d?.coverage_ratio != null ? `${Math.round(d.coverage_ratio * 100)}%` : null],
    ['Ignored files', d?.ignored_file_count || null],
  ].filter(([, val]) => val && val !== 'null' && val !== 'None');

  const components     = stack.components || {};
  const distinctLangs  = new Set(Object.values(components));
  const showComponents = distinctLangs.size > 1;
  let componentsInitText = Object.entries(components)
    .map(([dir, lang]) => `${Utils.cleanCapitalize(lang.toString())} (${dir === '' ? 'root' : dir})`)
    .join(', ');
  const componentsText = Utils.componentsBetterText(componentsInitText);

  const issueOrder = { CRITICAL: 0, HIGH: 1, MEDIUM: 2 };
  const sortedIssues = [...(d?.issues || [])].sort((a, b) =>
    (issueOrder[a.severity] ?? 3) - (issueOrder[b.severity] ?? 3));
  const sortedFixes = [...(d?.top_fixes || [])].sort((a, b) => a.priority - b.priority);
  const dockerContent = d?.dockerfile_recommendation || 'No recommendation provided.';

  return (
    <div className="analyze-page">
      <Header user={user} theme={theme} toggleTheme={toggleTheme} />

      <main className="analyze-main">
        <section className="input-card">
          <h1>Is this repo ready to deploy?</h1>
          <p>Paste any public GitHub repository URL. Preflight fetches the file tree, reads key configs, and produces a structured readiness audit.</p>
          <div className="input-row">
            <input id="repoUrl" className="url-input" type="text" onKeyDown={(e) => e.key === 'Enter' && analyze()} placeholder="https://github.com/owner/repo" />
            <button id="analyzeBtn" className="btn-analyze btn-analyze--primary" onClick={analyze} disabled={isAnalyzing} style={{ fontFamily: 'var(--mono)' }}>
              Analyze →
            </button>
            {reportData && !isAnalyzing && (
              <button className="btn-analyze btn-analyze--download" onClick={downloadPDF} style={{ fontFamily: 'var(--mono)' }}>
                ↓ Download PDF
              </button>
            )}
          </div>
        </section>

        <div className="pipeline" id="pipeline" style={{ display: 'none' }}>
          <div className="pipe-step" id="step-fetch"><span className="pipe-dot"></span> FETCH</div>
          <div className="pipe-arrow"></div>
          <div className="pipe-step" id="step-detect"><span className="pipe-dot"></span> DETECT</div>
          <div className="pipe-arrow"></div>
          <div className="pipe-step" id="step-bundle"><span className="pipe-dot"></span> BUNDLE</div>
          <div className="pipe-arrow"></div>
          <div className="pipe-step" id="step-analyze"><span className="pipe-dot"></span> ANALYZE</div>
          <div className="pipe-arrow"></div>
          <div className="pipe-step" id="step-report"><span className="pipe-dot"></span> REPORT</div>
        </div>

        <div className="error-box" id="errorBox"></div>

        {reportData && (
          <div className="report" id="report" style={{ display: 'flex' }}>

            {/* 1. Score + metadata */}
            <div className="card">
              <div className="score-header">
                <div className="ring-wrap">
                  <svg width="110" height="110" viewBox="0 0 110 110">
                    <circle className="ring-bg" cx="55" cy="55" r="46"/>
                    <circle id="ringArc" className="ring-arc" cx="55" cy="55" r="46"/>
                  </svg>
                  <div className="ring-label">
                    <span className="score-num">{score}</span>
                    <span className="score-unit">/ 100</span>
                  </div>
                </div>
                <div className="score-right">
                  <div className="repo-name">{d.repo || ''}</div>
                  <div className="summary-text">{d.summary || ''}</div>
                  <div className="meta-pills">
                    {pillData.map(([label, val]) => (
                      <span key={label} className="meta-pill">{label}: <b>{val}</b></span>
                    ))}
                  </div>
                  {showComponents && (
                    <div className="components-line" style={{ marginTop: '0.5rem', color: 'var(--ink-400)' }}>
                      <div>Also detected:</div>
                      <ul style={{ margin: 0, paddingLeft: '1.5rem' }}>
                        {Object.entries(componentsText).map(([lang, dirs]) => (
                          <li key={lang}>
                            <strong>{lang}:</strong> {dirs}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* 2. Deploy risk banner */}
            <div className="risk-banner">
              <div className="risk-icon">⚠️</div>
              <div>
                <div className="risk-label">Deploy Risk</div>
                <div className="risk-text">{d.deploy_risk || 'No specific risk identified.'}</div>
              </div>
            </div>

            {/* 2b. Coverage warning — only shown when scan coverage is low */}
            {d.low_coverage_warning && (
              <div className="coverage-banner">
                <div className="risk-icon">📊</div>
                <div>
                  <div className="coverage-label">Low Coverage</div>
                  <div className="coverage-text">
                    Only {(d.files_analyzed || []).length} of {d.total_files_in_repo || '?'} files
                    were analyzed ({Math.round((d.coverage_ratio || 0) * 100)}%). This often means the
                    repo has multiple services or a structure the scan didn't fully cover, treat the
                    detected stack and score with extra caution.
                  </div>
                </div>
              </div>
            )}

            <div className="grid-2">

              {/* 3. Score breakdown */}
              <div className="card">
                <div className="card-title">Score Breakdown</div>
                <table className="breakdown-table">
                  <tbody>
                    {Object.keys(breakdown).length ? (
                      Object.entries(breakdown).map(([cat, val]) => {
                        const pct = Math.min(100, Math.round((val / maxPerCat) * 100));
                        return (
                          <tr key={cat}>
                            <td>{cat}</td>
                            <td><div className="bar-track"><div className="bar-fill" style={{ width: `${pct}%`, background: barColor(val, maxPerCat) }}></div></div></td>
                            <td>{val}/{maxPerCat}</td>
                          </tr>
                        );
                      })
                    ) : (
                      <tr><td colSpan="3" className="empty-state">Not available</td></tr>
                    )}
                  </tbody>
                </table>
              </div>

              {/* 4. Missing configs */}
              <div className="card">
                <div className="card-title">Missing Configs</div>
                <div className="tag-list">
                  {(d.missing_configs || []).length
                    ? (d.missing_configs).map(c => <span key={c} className="tag missing">{c}</span>)
                    : <span className="empty-state">None detected</span>}
                </div>
              </div>

              {/* 5. Issues */}
              <div className="card full">
                <div className="card-title">Issues</div>
                <div className="issue-list">
                  {sortedIssues.length ? sortedIssues.map((issue, i) => (
                    <div key={i} className="issue-row">
                      <span className={`sev-badge ${issue.severity}`}>{issue.severity}</span>
                      <div className="issue-body">
                        <div className="issue-title">{issue.title}</div>
                        {issue.context && <div className="issue-context">{issue.context}</div>}
                      </div>
                    </div>
                  )) : <span className="empty-state">No issues detected</span>}
                </div>
              </div>

              {/* 6. Top fixes */}
              <div className="card full">
                <div className="card-title">Fix These First</div>
                <div className="fix-list">
                  {sortedFixes.length ? sortedFixes.map(f => (
                    <div key={f.priority} className="fix-row">
                      <div className="fix-num">{f.priority}</div>
                      <div className="fix-action">{f.action}</div>
                    </div>
                  )) : <span className="empty-state">No fixes suggested</span>}
                </div>
              </div>

              {/* 7. Dockerfile */}
              <div className="card full">
                <div className="card-title">Dockerfile Recommendation</div>
                <div className="dockerfile-wrap">
                  <button className="copy-btn" id="copyDockerBtn" onClick={copyDockerfile}>copy</button>
                  <div className="dockerfile-box" id="dockerRec" data-content={dockerContent}>{dockerContent}</div>
                </div>
              </div>

              {/* 8. Files analyzed */}
              <div className="card full" id="filesCard">
                <div className="card-title">
                  Files Analyzed
                  <span style={{ fontWeight: '400', marginLeft: '8px' }}>
                    ({(d.files_analyzed || []).length} of {d.total_files_in_repo || '?'})
                  </span>
                </div>
                <div className="files-list">
                  {(d.files_analyzed || []).map(f => <span key={f} className="file-tag">{f}</span>)}
                </div>

                {(d.failed_fetches || []).length > 0 && (
                  <>
                    <div className="card-title" style={{ marginTop: '16px' }}>
                      Failed To Fetch
                      <span style={{ fontWeight: '400', marginLeft: '8px' }}>
                        ({d.failed_fetches.length})
                      </span>
                    </div>
                    <div className="files-list">
                      {d.failed_fetches.map(f => <span key={f} className="file-tag failed">{f}</span>)}
                    </div>
                  </>
                )}
              </div>

            </div>
          </div>
        )}
      </main>
    </div>
  )
}

export default AnalyzePage;
