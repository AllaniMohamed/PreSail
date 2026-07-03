import { useState } from 'react'
import logo_with_text from './assets/logo_with_text.svg'

function App() {
  const STEPS = ['fetch','detect','bundle','analyze','report'];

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

  async function analyze() {
    const url = document.getElementById('repoUrl').value.trim();
    if (!url) return;
    const btn = document.getElementById('analyzeBtn');
    btn.disabled = true;

    const dlBtn = document.getElementById('downloadBtn');
    dlBtn.style.display = 'none';

    document.getElementById('errorBox').style.display = 'none';
    document.getElementById('report').style.display = 'none';
    document.getElementById('pipeline').style.display = 'flex';
    resetPipeline();

    // Animate the pre-request steps while the server is working
    setStep('fetch', 'active');
    await delay(600);
    setStep('fetch', 'done'); setStep('detect', 'active');
    await delay(600);
    setStep('detect', 'done'); setStep('bundle', 'active');
    await delay(400);
    setStep('bundle', 'done'); setStep('analyze', 'active');

    let data;
    try {
      const res = await fetch('http://127.0.0.1:5000/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ repo_url: url }),
      });

      // Always parse JSON — Flask returns {error:...} even on non-2xx
      let parsed;
      try {
        parsed = await res.json();
      } catch (_) {
        throw new Error(`Server returned non-JSON response (HTTP ${res.status}). Check the Flask console for details.`);
      }

      if (!res.ok) {
        throw new Error(parsed.error || `Server error ${res.status}`);
      }

      data = parsed;
      setStep('analyze', 'done'); setStep('report', 'active');
      await delay(300);
      setStep('report', 'done');
    } catch (err) {
      STEPS.forEach(s => {
        const el = document.getElementById(`step-${s}`);
        if (el && el.classList.contains('active')) setStep(s, 'error');
      });
      document.getElementById('errorBox').textContent = `Error: ${err.message}`;
      document.getElementById('errorBox').style.display = 'block';
      btn.disabled = false;
      return;
    }

    renderReport(data);
    btn.disabled = false;
  }

  function renderReport(d) {
    const score = d.deployability_score ?? 0;
    const C = 2 * Math.PI * 46;
    const arc = document.getElementById('ringArc');
    arc.style.strokeDasharray = C;
    arc.style.strokeDashoffset = C * (1 - score / 100);
    arc.style.stroke = scoreColor(score);
    document.getElementById('scoreNum').textContent = score;
    document.getElementById('repoName').textContent = d.repo || '';
    document.getElementById('summaryText').textContent = d.summary || '';

    // Meta pills (detected stack + file counts)
    const pills = document.getElementById('metaPills');
    pills.innerHTML = '';
    const stack = d.detected_stack || {};
    const pillData = [
      ['Language', stack.language],
      ['Framework', stack.framework],
      ['Database', stack.database],
      ['Deploy target', stack.deploy_target],
      ['Files scanned', (d.files_analyzed || []).length],
      ['Total in repo', d.total_files_in_repo],
    ];
    pillData.forEach(([label, val]) => {
      if (!val || val === 'null' || val === 'None') return;
      const p = document.createElement('span');
      p.className = 'meta-pill';
      p.innerHTML = `${label}: <b>${val}</b>`;
      pills.appendChild(p);
    });

    // Deploy risk
    document.getElementById('riskText').textContent = d.deploy_risk || 'No specific risk identified.';

    // Score breakdown
    const breakdown = d.score_breakdown || {};
    const tbody = document.getElementById('scoreBreakdown');
    tbody.innerHTML = '';
    const maxPerCat = 20;
    Object.entries(breakdown).forEach(([cat, val]) => {
      const pct = Math.min(100, Math.round((val / maxPerCat) * 100));
      const color = barColor(val, maxPerCat);
      tbody.innerHTML += `
        <tr>
          <td>${cat}</td>
          <td><div class="bar-track"><div class="bar-fill" style="width:${pct}%;background:${color}"></div></div></td>
          <td>${val}/${maxPerCat}</td>
        </tr>`;
    });
    if (!Object.keys(breakdown).length) {
      tbody.innerHTML = '<tr><td colspan="3" class="empty-state">Not available</td></tr>';
    }

    // Missing configs
    const mc = document.getElementById('missingConfigs');
    const configs = d.missing_configs || [];
    mc.innerHTML = configs.length
      ? configs.map(c => `<span class="tag missing">${c}</span>`).join('')
      : '<span class="empty-state">None detected</span>';

    // Issues with severity
    const issueList = document.getElementById('issueList');
    const issues = d.issues || [];
    if (!issues.length) {
      issueList.innerHTML = '<span class="empty-state">No issues detected</span>';
    } else {
      // Sort: CRITICAL first, then HIGH, then MEDIUM
      const order = { CRITICAL: 0, HIGH: 1, MEDIUM: 2 };
      const sorted = [...issues].sort((a, b) =>
        (order[a.severity] ?? 3) - (order[b.severity] ?? 3));
      issueList.innerHTML = sorted.map(issue => `
        <div class="issue-row">
          <span class="sev-badge ${issue.severity}">${issue.severity}</span>
          <div class="issue-body">
            <div class="issue-title">${issue.title}</div>
            ${issue.context ? `<div class="issue-context">${issue.context}</div>` : ''}
          </div>
        </div>`).join('');
    }

    // Top fixes checklist
    const fixList = document.getElementById('topFixes');
    const fixes = d.top_fixes || [];
    if (!fixes.length) {
      fixList.innerHTML = '<span class="empty-state">No fixes suggested</span>';
    } else {
      const sorted = [...fixes].sort((a, b) => a.priority - b.priority);
      fixList.innerHTML = sorted.map(f => `
        <div class="fix-row">
          <div class="fix-num">${f.priority}</div>
          <div class="fix-action">${f.action}</div>
        </div>`).join('');
    }

    // Dockerfile
    const dockerContent = d.dockerfile_recommendation || 'No recommendation provided.';
    document.getElementById('dockerRec').textContent = dockerContent;
    document.getElementById('dockerRec').dataset.content = dockerContent;

    // Files
    document.getElementById('filesMeta').textContent =
      `(${(d.files_analyzed || []).length} of ${d.total_files_in_repo || '?'})`;
    document.getElementById('filesList').innerHTML =
      (d.files_analyzed || []).map(f => `<span class="file-tag">${f}</span>`).join('');

    document.getElementById('report').style.display = 'flex';

    const dlBtn = document.getElementById('downloadBtn');
    dlBtn.style.display = '';
    dlBtn.style.background = '#3eaf8e';
  }

  function copyDockerfile() {
    const content = document.getElementById('dockerRec').dataset.content || '';
    navigator.clipboard.writeText(content).then(() => {
      const btn = document.getElementById('copyDockerBtn');
      btn.textContent = 'copied!';
      setTimeout(() => { btn.textContent = 'copy'; }, 1800);
    });
  }

  function downloadPDF() {
    // Set today's date on the cover
    const coverDate = document.getElementById('coverDate');
    if (coverDate) {
      coverDate.textContent = new Date().toLocaleDateString('en-GB', {
        day: 'numeric', month: 'long', year: 'numeric'
      });
    }
    window.print();
  }

  return (
    <>
      <header>
        <div className="logo">Pre<span>flight</span></div>
        <div className="tagline">Deployment Readiness Analyzer</div>
      </header>

      <main>

        <div className="input-card">
          <h1>Is this repo ready to deploy?</h1>
          <p>Paste any public GitHub repository URL. Preflight fetches the file tree, reads key configs, and produces a structured readiness audit.</p>
          <div className="input-row">
            <input id="repoUrl" className="url-input" type="text" onKeyDown={(e) => e.key === 'Enter' && analyze()} placeholder="https://github.com/owner/repo" />
            <button id="analyzeBtn" className="btn-analyze" onClick={analyze}>Analyze →</button>
            <button id="downloadBtn" className="btn-analyze" onClick={downloadPDF} style={{ background: 'var(--muted)', display: 'none' }}>↓ Download PDF</button>
          </div>
        </div>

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

        <div className="report" id="report">

          <div className="pdf-cover">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <img src={logo_with_text} className="pdf-logo" alt="Preflight" />
              <div className="cover-sub" style={{ textAlign: 'right' }}>
                Confidential Technical Assessment<br />
                <span id="coverDate"></span>
              </div>
            </div>
          </div>

          {/* <!-- 1. Score + metadata --> */}
          <div className="card">
            <div className="score-header">
              <div className="ring-wrap">
                <svg width="110" height="110" viewBox="0 0 110 110">
                  <circle className="ring-bg" cx="55" cy="55" r="46"/>
                  <circle id="ringArc" className="ring-arc" cx="55" cy="55" r="46"/>
                </svg>
                <div className="ring-label">
                  <span className="score-num" id="scoreNum">--</span>
                  <span className="score-unit">/ 100</span>
                </div>
              </div>
              <div className="score-right">
                <div className="repo-name" id="repoName"></div>
                <div className="summary-text" id="summaryText"></div>
                <div className="meta-pills" id="metaPills"></div>
              </div>
            </div>
          </div>

          {/* <!-- 2. Deploy risk banner --> */}
          <div className="risk-banner" id="riskBanner">
            <div className="risk-icon">⚠️</div>
            <div>
              <div className="risk-label">Deploy Risk</div>
              <div className="risk-text" id="riskText"></div>
            </div>
          </div>

          <div className="grid-2">

            {/* <!-- 3. Score breakdown --> */}
            <div className="card">
              <div className="card-title">Score Breakdown</div>
              <table className="breakdown-table" id="scoreBreakdown"></table>
            </div>

            {/* <!-- 4. Missing configs --> */}
            <div className="card">
              <div className="card-title">Missing Configs</div>
              <div className="tag-list" id="missingConfigs"></div>
            </div>

            {/* <!-- 5. Issues with severity --> */}
            <div className="card full">
              <div className="card-title">Issues</div>
              <div className="issue-list" id="issueList"></div>
            </div>

            {/* <!-- 6. Top fixes checklist --> */}
            <div className="card full">
              <div className="card-title">Fix These First</div>
              <div className="fix-list" id="topFixes"></div>
            </div>

            {/* <!-- 7. Dockerfile recommendation --> */}
            <div className="card full">
              <div className="card-title">Dockerfile Recommendation</div>
              <div className="dockerfile-wrap">
                <button className="copy-btn" id="copyDockerBtn" onClick={copyDockerfile}>copy</button>
                <div className="dockerfile-box" id="dockerRec"></div>
              </div>
            </div>

            {/* <!-- 8. Files analyzed --> */}
            <div className="card full" id="filesCard">
              <div className="card-title">Files Analyzed
                <span style={{ fontWeight: '400', marginLeft: '8px' }} id="filesMeta"></span>
              </div>
              <div className="files-list" id="filesList"></div>
            </div>

          </div>
        </div>
      </main>
    </>
  )
}

export default App;
