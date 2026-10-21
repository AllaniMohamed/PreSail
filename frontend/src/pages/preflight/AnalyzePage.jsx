import { useState, useEffect, useRef } from 'react'
import { useOutletContext } from 'react-router-dom';
import { pdf } from "@react-pdf/renderer"
import PreflightReport from "@/pdf/PreflightReport.jsx";
import Utils from "@/utils.js";

function AnalyzePage({ onCreditsUpdate, getCredits }) {
  const STEPS = ['fetch', 'detect', 'bundle', 'analyze', 'report'];
  const { setIsAnalyzingContext } = useOutletContext()
  const [reportData, setReportData] = useState(null);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [showHint, setShowHint] = useState(true)
  // isAnalyzing (state) drives the UI; this ref is the actual re-entrancy
  // guard. State updates aren't synchronous, so a double-click or a held
  // Enter key (onKeyDown auto-repeat) can call analyze() again before the
  // button's disabled attribute has actually committed -- each call was
  // enqueuing its own /api/analyze job. The ref is set/cleared immediately,
  // so it can't be raced the way the state can.
  const analyzingRef = useRef(false);

  // Microservices picker. null = not showing. Set once /scan comes back
  // with microservices: true; cleared on Cancel or once Continue hands off
  // to runAnalyze. isAnalyzing/analyzingRef stay true the whole time the
  // picker is open -- the flow is paused, not finished, so the top Analyze
  // button stays disabled until Continue or Cancel resolves it.
  const [picker, setPicker] = useState(null); // { repoUrl, scanJobId, services, suggested }
  const [selectedService, setSelectedService] = useState('');

  // Private-repo install prompt. Spring pre-checks repo access before Flask,
  // so this arrives synchronously on the scan POST (HTTP 403 + install_url).
  // null = not showing.
  const [installPrompt, setInstallPrompt] = useState(null); // { url, repoUrl }
  const [installPopup, setInstallPopup] = useState(null);

  // The post-install landing page signals from the popup tab once GitHub
  // redirects back to our origin. Origin-checked: message events fire for
  // ANY page holding a window reference to us.
  useEffect(() => {
    function onInstallMessage(e) {
      if (e.origin !== window.location.origin) return;
      if (e.data?.type === 'preflight:github-app-installed') {
        setInstallPrompt(null);
        // Optional nicety: the App is installed and the repo URL is still in
        // the input, so you could auto-re-run analyze() here.
      }
    }
    window.addEventListener('message', onInstallMessage);
    return () => window.removeEventListener('message', onInstallMessage);
  }, []);

  useEffect(() => {
    if (!installPopup) return;
    const t = setInterval(() => {
      if (installPopup.closed) {
        setInstallPopup(null);
        setInstallPrompt(null);
      }
    }, 1000);
    return () => clearInterval(t);
  }, [installPopup]);

  function detectNextCreditResetWhen(errorMessage) {
    if (errorMessage.startsWith("RESET_TIME:")) {
      const date = new Date(Number(errorMessage.slice('RESET_TIME:'.length)));
      const formattedDate = date.toLocaleString('en-GB', {
        month: 'long',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
      });
      return "Open Beta gives you 3 credits every 48 hours. Please try again after " + formattedDate + ".";
    }
    return errorMessage;
  }

  function handleInstallClick(e) {
    if (!installPrompt) return;
    // Open programmatically rather than letting the anchor navigate: only
    // script-opened tabs honor window.close(), which the post-install
    // landing page relies on. If the browser blocks the popup (returns
    // null), fall through to the anchor's normal target="_blank" navigation
    // -- the install still works, the tab just stays open and shows the
    // manual-close fallback on the landing page.
    const w = window.open(installPrompt.url, '_blank');
    if (w) {
      e.preventDefault();
      setInstallPopup(w);
    }
  }

  function setStep(name, state) {
    const el = document.getElementById(`step-${name}`);
    if (!el) return;
    el.className = `pipe-step ${state !== 'idle' ? state : ''}`;
    if (name === 'analyze' && state === 'active') scrollPipeline('end');
  }
  function resetPipeline() { STEPS.forEach(s => setStep(s, 'idle')); }

  function scrollPipeline(edge) {
    if (!window.matchMedia('(max-width: 640px)').matches) return;
    const pipeline = document.getElementById('pipeline');
    if (!pipeline) return;

    const target = edge === 'end' ? pipeline.scrollWidth : 0;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      pipeline.scrollLeft = target;
    } else {
      pipeline.scrollTo({ left: target, behavior: 'smooth' });
    }
  }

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
    setIsAnalyzingContext(false);
  }

  function highlightFeedbackAfterReport(){
    if (sessionStorage.getItem('firstReportAnimatedBefore')) return;

    const timers = [];
    const btns = document.querySelectorAll('.utility-rail .icon-btn--report-finished');
    const stagger = 1500;
    const visibleFor = 1500;

    btns.forEach((btn, index) => {
      const delay = 500 + index * stagger;
      timers.push(setTimeout(() => btn.classList.add('active'), delay));
      timers.push(setTimeout(() => btn.classList.remove('active'), delay + visibleFor));
    });
    sessionStorage.setItem('firstReportAnimatedBefore', 'true');

    return () => timers.forEach(clearTimeout);
  };

  // Polls any /api/*/status/<job_id> endpoint every 5s -- shared by /scan
  // and /analyze, which both return the same 202-keep-polling / 200-done /
  // other-real-error shape. Resolves with the parsed body on success,
  // throws on real failure. Awaitable (rather than the old setTimeout +
  // component-state-mutating callback chain) because the flow now has to
  // sequence two of these back to back: scan, then -- once the user has
  // picked a service, if there was a choice to make -- analyze.
  async function pollJobStatus(path, retriesLeft = 3) {
    let res;
    try {
      res = await fetch(path, { method: 'GET', credentials: 'include' });
    } catch (err) {
      // fetch() itself threw -- a network/tunnel blip, not a response from
      // our own backend. Retry before giving up on the whole flow.
      if (retriesLeft > 0) {
        await delay(POLL_INTERVAL_MS);
        return pollJobStatus(path, retriesLeft - 1);
      }
      throw new Error('Lost connection while checking status.');
    }

    let parsed;
    try {
      parsed = await res.json();
    } catch (_) {
      // A non-JSON body (an HTML Bad Gateway page, etc) means something in
      // front of our app served this, not our app -- also transient.
      if (retriesLeft > 0) {
        await delay(POLL_INTERVAL_MS);
        return pollJobStatus(path, retriesLeft - 1);
      }
      throw new Error(`Server returned non-JSON response (HTTP ${res.status}).`);
    }

    if (res.status === 202) {
      await delay(POLL_INTERVAL_MS);
      return pollJobStatus(path); // full retry budget resets on real contact
    }

    if (res.status === 402){
      throw new Error(detectNextCreditResetWhen(parsed.message));
    }

    if (!res.ok) {
      // A real, well-formed error body from our own backend -- the job
      // actually failed. Retrying won't change that, so fail immediately.
      throw new Error(parsed.error || `Server error ${res.status}`);
    }

    return parsed;
  }

  // Runs the actual /analyze phase: bundle -> analyze -> report. Shared by
  // both the direct path (single-service/monolithic, no picker needed) and
  // the post-picker path (Continue was clicked). scanJobId lets Flask reuse
  // the tree /scan already fetched instead of hitting GitHub again;
  // serviceDir is null for "don't scope" or a string (possibly "") for a
  // deliberate service choice -- that distinction has to survive as-is,
  // not get collapsed into a truthiness check.
  async function runAnalyze(repoUrl, scanJobId, serviceDir) {
    setStep('bundle', 'active');
    await delay(400); // no distinct backend signal for this phase yet -- same beat as before
    setStep('bundle', 'done'); setStep('analyze', 'active');

    const body = { repo_url: repoUrl };
    if (scanJobId) body.scan_job_id = scanJobId;
    if (serviceDir !== null && serviceDir !== undefined) body.service_dir = serviceDir;

    const res = await fetch('/api/analyze', {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });

    let queued;
    try {
      queued = await res.json();
    } catch (_) {
      throw new Error(`Server returned non-JSON response (HTTP ${res.status}).`);
    }
    if(res.status === 402){
      throw new Error(detectNextCreditResetWhen(queued.message))
    }
    if (!res.ok) {
      throw new Error(queued.error || `Server error ${res.status}`);
    }

    const report = await pollJobStatus(`/api/analyze/status/${queued.job_id}`);
    setStep('analyze', 'done'); setStep('report', 'active');
    await delay(300);
    setStep('report', 'done');

    setReportData(report);
    analyzingRef.current = false;
    setIsAnalyzing(false);
    setIsAnalyzingContext(false);
    if(window.matchMedia('(max-width: 640px)').matches) setShowHint(false);
    if (getCredits() != null) onCreditsUpdate?.(getCredits() - 1);
    highlightFeedbackAfterReport();
  }

  async function analyze() {
    if (analyzingRef.current) return;
    const url = document.getElementById('repoUrl').value.trim();
    if (!url || url === "") return;

    analyzingRef.current = true;
    setIsAnalyzing(true);
    setIsAnalyzingContext(true);
    setSelectedService('');
    setReportData(null);
    setPicker(null)
    setInstallPrompt(null);;

    document.getElementById('errorBox').style.display = 'none';
    document.getElementById('pipeline').style.display = 'flex';
    scrollPipeline('start');
    resetPipeline();

    // "fetch" and "detect" now track the real /scan call + poll (GitHub
    // tree fetch, then architecture detection) instead of a decorative
    // fixed delay -- /scan does exactly that work, for real, before
    // /analyze ever gets a chance to run.
    setStep('fetch', 'active');

    try {
      const scanRes = await fetch('/api/scan', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ repo_url: url }),
      });

      let scanQueued;
      try {
        scanQueued = await scanRes.json();
      } catch (_) {
        throw new Error(`Server returned non-JSON response (HTTP ${scanRes.status}).`);
      }
      if(scanRes.status === 402){
        throw new Error(detectNextCreditResetWhen(scanQueued.message))
      }
      if (!scanRes.ok) {
        if (scanQueued.install_url) {
          // The user is about to leave the site to install the App -- release
          // the flow state (unlike the picker's pause), keep a persistent
          // card with the link. Canceling/re-scanning is free: nothing was
          // enqueued, and Spring-level rejections never touch cooldowns.
          setInstallPrompt({ url: scanQueued.install_url, repoUrl: url });
          document.getElementById('pipeline').style.display = 'none';
          resetPipeline();
          analyzingRef.current = false;
          setIsAnalyzing(false);
          setIsAnalyzingContext(false);
          return;
        }
        throw new Error(scanQueued.error || `Server error ${scanRes.status}`);
      }

      const scanResult = await pollJobStatus(`/api/scan/status/${scanQueued.job_id}`);
      setStep('fetch', 'done'); setStep('detect', 'active');
      await delay(300);
      setStep('detect', 'done');

      if (scanResult.microservices) {
        // Pause here -- nothing downstream runs and no credit is spent
        // until the user picks a service and clicks Continue. Cancel just
        // resets the flow below, which is what makes Cancel free "for
        // free" rather than needing special-case handling.
        const suggested = scanResult.suggested ?? (scanResult.services?.[0]?.path ?? '');
        setPicker({
          repoUrl: url,
          scanJobId: scanResult.scan_job_id,
          services: scanResult.services || [],
          suggested,
        });
        setSelectedService(suggested);
        return;
      }

      // Single-service / monolithic -- no choice to make, proceed straight
      // through with the tree /scan already fetched.
      await runAnalyze(url, scanResult.scan_job_id, null);
    } catch (err) {
      failStep(err.message);
    }
  }

  async function handleContinuePicker() {
    if (!picker) return;
    const { repoUrl, scanJobId } = picker;
    setPicker(null)
    setInstallPrompt(null);;
    try {
      await runAnalyze(repoUrl, scanJobId, selectedService);
    } catch (err) {
      failStep(err.message);
    }
  }

  function handleCancelPicker() {
    setPicker(null)
    setInstallPrompt(null);;
    setSelectedService('');
    analyzingRef.current = false;
    setIsAnalyzing(false);
    setIsAnalyzingContext(false);
    document.getElementById('pipeline').style.display = 'none';
    resetPipeline();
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
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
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
    ['Architecture', stack.architecture],
    [stack.architecture == "Microservices" ? 'Scanned Language' : 'Language', stack.language],
    [stack.architecture == "Microservices" ? 'Scanned Framework' : 'Framework', stack.framework],
    [stack.architecture == "Microservices" ? 'Scanned Database' : 'Database', stack.database],
    ['Deploy target', stack.deploy_target],
    ['Repo files scanned', (d?.files_analyzed || []).length || null],
    ['Total in repo', d?.total_files_in_repo],
    ['Coverage', d?.coverage_ratio != null ? `${Math.round(d.coverage_ratio * 100)}%` : null],
    ['Ignored files', d?.ignored_file_count || null],
  ].filter(([, val]) => val && val !== 'null' && val !== 'None');

  const components = stack.components || {};
  const distinctLangs = new Set(Object.values(components));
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
    <main className="analyze-main">
      <section className="input-card">
        <h1 className={showHint ? "mobile" : ""}>Is this repo ready to deploy?</h1>
        {showHint && (<p>Paste any public GitHub repository URL. Presail fetches the file tree, reads key configs, and produces a structured readiness audit.</p>)}
        <div className="input-row">
          <label className="sr-only" htmlFor="repoUrl">GitHub repository URL</label>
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

      {picker && (
        <section className="card service-picker" id="servicePicker" style={{ maxWidth: '60rem', margin: '0 auto 1.5rem' }}>
          <div className="card-title">Choose a service to scan</div>
          <p style={{ color: 'var(--ink-400)', marginTop: '-0.25rem' }}>
            We detected a microservices architecture in <b>{picker.repoUrl.replace(/^https?:\/\/(www\.)?github\.com\//, '')}</b>.
            Scanning multiple services at once isn't supported yet — pick one to analyze. This won't use a credit unless you continue.
          </p>
          <div className="service-picker__list" style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', margin: '1rem 0' }}>
            {picker.services.map(svc => (
              <label
                key={svc.path || '__root__'}
                className="service-picker__option"
                style={{
                  display: 'flex', alignItems: 'center', gap: '0.75rem',
                  padding: '0.4rem 0.85rem', borderRadius: '8px',
                  border: `1px solid ${selectedService === svc.path ? 'var(--brand-500, var(--green))' : 'var(--ink-200)'}`,
                  cursor: 'pointer',
                }}
              >
                <input
                  type="radio"
                  name="serviceDir"
                  value={svc.path}
                  checked={selectedService === svc.path}
                  onChange={() => setSelectedService(svc.path)}
                />
                <span style={{ fontFamily: 'var(--mono)' }}>{svc.path || '/ (root)'}</span>
                <span style={{ marginLeft: 'auto', color: 'var(--ink-400)', fontSize: '0.85em' }}>
                  {Utils.cleanCapitalize(svc.language || 'unknown')} · {svc.role}
                </span>
              </label>
            ))}
          </div>
          <div style={{ display: 'flex', gap: '0.75rem', justifyContent: 'end' }}>
            <button className="btn-analyze btn-analyze--primary" onClick={handleContinuePicker} style={{ fontFamily: 'var(--mono)' }}>
              Continue →
            </button>
            <button className="btn-analyze" onClick={handleCancelPicker} style={{ fontFamily: 'var(--mono)', backgroundColor: 'var(--signal-danger) !important'  }}>
              Cancel
            </button>
          </div>
        </section>
      )}

      {installPrompt && (
        <section className="card service-picker" style={{ maxWidth: '60rem', margin: '0 auto 1.5rem' }}>
          <div className="card-title">Private repository detected</div>
          <p style={{ color: 'var(--ink-400)', marginTop: '-0.25rem' }}>
            Presail can't access <b>{installPrompt.repoUrl.replace(/^https?:\/\/(www\.)?github\.com\//, '')}</b>.
            If it's private, install the Presail GitHub App on the account or organization that owns it,
            then run the scan again — no credit is used until an analysis completes.
            If the URL is simply wrong, fix it and re-run; we can't tell the two apart.
          </p>
          <div className='install-prompt-btns' style={{ display: 'flex', gap: '0.75rem', justifyContent: 'end', alignItems: 'center' }}>
            <button className="btn-analyze btn-analyze--primary"
              style={{
                  textDecoration: 'none', fontFamily: 'var(--mono)',
                  display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
                  width: '160px',
                }}
              onClick={handleInstallClick}>
              Install GitHub App ↗
            </button>
            <button className="btn-analyze" onClick={() => setInstallPrompt(null)}
                    style={{ fontFamily: 'var(--mono)' }}>
              Cancel
            </button>
          </div>
        </section>
      )}

      {reportData && (
        <div className="report" id="report" style={{ display: 'flex' }}>

          {/* 1. Score + metadata */}
          <div className="card">
            <div className="score-header">
              <div className="ring-wrap">
                <svg width="110" height="110" viewBox="0 0 110 110">
                  <circle className="ring-bg" cx="55" cy="55" r="46" />
                  <circle id="ringArc" className="ring-arc" cx="55" cy="55" r="46" />
                </svg>
                <div className="ring-label">
                  <span className="score-num">{score}</span>
                  <span className="score-unit">/ 100</span>
                </div>
              </div>
              <div className="score-right">
                <div className="repo-name">{d.repo || ''}<span style={{ color: 'var(--ink-300)', display: stack.scanned_service ? 'inline' : 'none' }}>/{stack.scanned_service || ''}</span></div>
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
  )
}

export default AnalyzePage;
