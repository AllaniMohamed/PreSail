/**
 * PreflightReport.jsx
 * react-pdf document matching the Preflight web UI design.
 * Import branding from branding.js — all white-label overrides live there.
 *
 * Install:  npm install @react-pdf/renderer
 * Usage:    pdf(<PreflightReport data={reportData} />).toBlob()
 */
import {
  Document, Page, View, Text, Image, StyleSheet, Font,
} from '@react-pdf/renderer';
import branding from './branding.js';
import inter_bold from '../assets/fonts/inter.28pt-bold.ttf'
import inter_semibold from '../assets/fonts/inter.28pt-semibold.ttf'
import inter_regular from '../assets/fonts/inter.regular.ttf'
import Utils from "../utils.js";

// ─── Logo ────────────────────────────────────────────────────────────────────
// react-pdf cannot use SVG imports — convert logo_with_text.svg to PNG and
// place it at src/assets/logo_with_text.png, then import it here.
// Vite: `import logo from './assets/logo_with_text.png'`
// If you only have SVG, run: npx sharp-cli input.svg -o output.png
import logo from '../assets/logo_with_text.png';

// ─── Fonts ───────────────────────────────────────────────────────────────────
// react-pdf bundles Helvetica. Register Inter for brand fidelity (optional).
// If the font files aren't available, remove these calls — Helvetica is fine.
Font.register({
  family: 'Inter',
  fonts: [
    { src: inter_regular, fontWeight: 400 },
    { src: inter_semibold, fontWeight: 600 },
    { src: inter_bold, fontWeight: 700 },
  ],
});

// ─── Design tokens ───────────────────────────────────────────────────────────
const C = {
  accent:   branding.accentColor,
  white:    '#ffffff',
  light:    '#f3f4f6',
  border:   '#9ca3af',
  borderLt: '#e5e7eb',
  text:     '#1f2937',
  textMid:  '#374151',
  textMut:  '#6b7280',
  textSub:  '#4b5563',
  ink300:   '#8794ae',
  red:      '#b91c1c',   redBg:  '#fee2e2', redBd:  '#ef4444',
  orange:   '#c2410c',   orBg:   '#ffedd5', orBd:   '#f97316',
  yellow:   '#a16207',   ylBg:   '#fef9c3', ylBd:   '#eab308',
  green:    '#15803d',   gnBg:   '#dcfce7', gnBd:   '#22c55e',
  blue:     '#1d4ed8',   blBg:   '#dbeafe', blBd:   '#93c5fd',
  riskBg:   '#fff7ed',   riskBd: '#fb923c', riskLb: '#c2410c',
};

function scoreColor(s) {
  if (s >= 75) return C.green;
  if (s >= 45) return C.yellow;
  return C.red;
}
function barColor(v, max) {
  const p = v / max;
  if (p >= 0.75) return C.green;
  if (p >= 0.45) return C.yellow;
  return C.red;
}

// ─── Styles ──────────────────────────────────────────────────────────────────
const s = StyleSheet.create({
  page: {
    fontFamily: 'Inter',
    fontSize: 9,
    color: C.text,
    backgroundColor: C.white,
    paddingTop: 36,
    paddingBottom: 40,
    paddingHorizontal: 36,
  },

  // Cover header
  cover: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-end',
    borderBottomWidth: 1.5,
    borderBottomColor: C.borderLt,
    paddingBottom: 10,
    marginBottom: 14,
  },
  coverLogo: { height: 30, objectFit: 'contain' },
  coverRight: { alignItems: 'flex-end' },
  coverSub: { fontSize: 9, color: C.textMut },
  coverDate: { fontSize: 9, color: C.textMut, marginTop: 2 },

  // Cards
  card: {
    backgroundColor: C.white,
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: 6,
    padding: 14,
    marginBottom: 10,
  },
  cardTitle: {
    fontSize: 6.5,
    fontWeight: 600,
    letterSpacing: 0.8,
    textTransform: 'uppercase',
    color: C.textMut,
    marginBottom: 8,
  },

  // Score card
  scoreRow: { flexDirection: 'row', gap: 20, alignItems: 'flex-start' },
  scoreBlock: { alignItems: 'center', minWidth: 64 },
  scoreNum: { fontSize: 36, fontWeight: 700, lineHeight: 1 },
  scoreUnit: { fontSize: 7, color: C.textMut, marginTop: 2 },
  scoreRight: { flex: 1 },
  repoName: { fontSize: 8.5, color: C.accent, marginBottom: 4, fontWeight: 600 },
  summaryText: { fontSize: 8.5, color: C.text, lineHeight: 1.5, marginBottom: 7 },

  // Score ring (drawn as a simple arc-like block — react-pdf has no SVG arc)
  ringWrap: {
    width: 64, height: 64,
    borderRadius: 32,
    borderWidth: 5,
    borderColor: C.borderLt,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
    position: 'relative',
  },

  // Meta pills
  pillRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 4 },
  pill: {
    fontSize: 7,
    paddingVertical: 2,
    paddingHorizontal: 6,
    borderRadius: 3,
    borderWidth: 1,
    borderColor: C.border,
    backgroundColor: C.light,
    color: C.textMid,
  },
  pillBold: { fontWeight: 600, color: C.text, textTransform: "capitalize", },
  componentsLine: { fontSize: 7.5, color: C.textMut, marginTop: 4 },

  // Risk banner
  riskBanner: {
    flexDirection: 'row',
    gap: 8,
    backgroundColor: C.riskBg,
    borderWidth: 1.5,
    borderColor: C.riskBd,
    borderRadius: 6,
    padding: 10,
    marginBottom: 10,
    alignItems: 'flex-start',
  },
  riskIcon: { fontSize: 10 },
  riskLabel: { fontSize: 6.5, fontWeight: 700, color: C.riskLb, letterSpacing: 0.6, marginBottom: 3 },
  riskText: { fontSize: 8.5, color: C.text, lineHeight: 1.5 },

  coverageBanner: {
    flexDirection: 'row',
    gap: 8,
    backgroundColor: C.ylBg,
    borderWidth: 1.5,
    borderColor: C.ylBd,
    borderRadius: 6,
    padding: 10,
    marginBottom: 10,
    alignItems: 'flex-start',
  },
  coverageLabel: { fontSize: 6.5, fontWeight: 700, color: C.yellow, letterSpacing: 0.6, marginBottom: 3 },
  coverageText: { fontSize: 8.5, color: C.text, lineHeight: 1.5 },

  // Grid
  grid2: { flexDirection: 'row', gap: 10, flexWrap: 'wrap' },
  half: { flex: 1, minWidth: '45%' },
  full: { width: '100%' },

  // Score breakdown
  bkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 5,
    borderTopWidth: 0,
    gap: 8,
  },
  bkRowBorder: { borderTopWidth: 1, borderTopColor: C.borderLt },
  bkLabel: { width: 90, fontSize: 8.5, color: C.text },
  bkBarWrap: { flex: 1, backgroundColor: C.borderLt, borderRadius: 3, height: 5, overflow: 'hidden' },
  bkBarFill: { height: 5, borderRadius: 3 },
  bkScore: { width: 30, fontSize: 8, color: C.textMid, textAlign: 'right', fontFamily: 'Courier' },

  // Missing configs
  tagRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 5 },
  tagMissing: {
    fontSize: 7.5,
    paddingVertical: 2,
    paddingHorizontal: 7,
    borderRadius: 3,
    borderWidth: 1,
    borderColor: C.redBd,
    backgroundColor: C.redBg,
    color: C.red,
  },

  coverageBarRow:  { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 6 },
  coverageBarWrap: { flex: 1, backgroundColor: C.white, borderWidth: 1, borderColor: C.border, borderRadius: 4, height: 7, overflow: 'hidden' },
  coverageBarFill: { height: '100%', backgroundColor: C.yellow, borderRadius: 4 },
  coverageBarPct:  { width: 32, fontSize: 8, fontWeight: 700, color: C.yellow, textAlign: 'right', fontFamily: 'Courier' },

  // Issues
  issueRow: {
    flexDirection: 'row',
    gap: 8,
    alignItems: 'flex-start',
    backgroundColor: C.light,
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: 5,
    padding: 8,
    marginBottom: 5,
  },
  badge: {
    fontSize: 6,
    fontWeight: 700,
    letterSpacing: 0.4,
    paddingVertical: 2,
    paddingHorizontal: 5,
    borderRadius: 3,
    borderWidth: 1,
  },
  badgeCritical: { color: C.red,    backgroundColor: C.redBg, borderColor: C.redBd },
  badgeHigh:     { color: C.orange, backgroundColor: C.orBg,  borderColor: C.orBd  },
  badgeMedium:   { color: C.yellow, backgroundColor: C.ylBg,  borderColor: C.ylBd  },
  issueTitle: { fontSize: 8.5, fontWeight: 600, color: C.text, marginBottom: 2 },
  issueCtx:   { fontSize: 7.5, color: C.textSub, lineHeight: 1.4 },

  // Fixes
  fixRow: { flexDirection: 'row', gap: 8, alignItems: 'flex-start', marginBottom: 6 },
  fixNum: {
    fontSize: 7.5, fontWeight: 700,
    color: C.blue,
    backgroundColor: C.blBg,
    borderWidth: 1, borderColor: C.blBd,
    borderRadius: 10,
    width: 16, height: 16,
    alignItems: 'center', justifyContent: 'center',
  },
  fixNumText: { fontSize: 7, fontWeight: 700, color: C.blue },
  fixAction: { flex: 1, fontSize: 8.5, color: C.text, lineHeight: 1.45, paddingTop: 2 },

  // Dockerfile
  dockerBox: {
    backgroundColor: C.light,
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: 5,
    padding: 10,
    fontFamily: 'Courier',
    fontSize: 7.5,
    color: C.text,
    lineHeight: 1.6,
  },

  // Files
  fileTagRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 4 },
  fileTag: {
    fontSize: 7,
    paddingVertical: 2,
    paddingHorizontal: 6,
    borderRadius: 3,
    borderWidth: 1,
    borderColor: C.borderLt,
    backgroundColor: C.light,
    color: C.textMut,
  },

  // Footer
  footer: {
    position: 'absolute',
    bottom: 18,
    left: 36,
    right: 36,
    flexDirection: 'row',
    justifyContent: 'space-between',
    borderTopWidth: 1,
    borderTopColor: C.borderLt,
    paddingTop: 6,
  },
  footerText: { fontSize: 6.5, color: C.textMut },

  emptyState: { fontSize: 8, color: C.textMut, fontStyle: 'italic' },
});

// ─── Sub-components ───────────────────────────────────────────────────────────

const CoverageBar = ({ percentage }) => (
  <View style={s.coverageBarRow}>
    <View style={s.coverageBarWrap}>
      <View style={[s.coverageBarFill, { width: `${Math.min(100, Math.max(0, percentage ?? 0))}%` }]} />
    </View>
    <Text style={s.coverageBarPct}>{percentage ?? '?'}%</Text>
  </View>
);

function SectionCard({ title, children, style, wrap = true, forceBreak = false }) {
  return (
    <View style={[s.card, style]} wrap={wrap} break={forceBreak}>
      {title && <Text style={s.cardTitle}>{title}</Text>}
      {children}
    </View>
  );
}

function ScoreRing({ score }) {
  const color = scoreColor(score);
  return (
    <View style={s.scoreBlock}>
      <View style={[s.ringWrap, { borderColor: color }]}>
        <Text style={[s.scoreNum, { color }]}>{score}</Text>
        <Text style={s.scoreUnit}>/ 100</Text>
      </View>
    </View>
  );
}

function SevBadge({ sev }) {
  const style =
    sev === 'CRITICAL' ? s.badgeCritical :
    sev === 'HIGH'     ? s.badgeHigh :
                         s.badgeMedium;
  return <Text style={[s.badge, style]}>{sev}</Text>;
}

function Footer({ page, date }) {
  return (
    <View style={s.footer} fixed>
      <Text style={s.footerText}>{branding.footerLeft} • {date}</Text>
      <Text style={s.footerText} render={({ pageNumber, totalPages }) =>
        `${branding.footerRight}  ·  Page ${pageNumber} / ${totalPages}`
      } />
    </View>
  );
}

// ─── Main document ────────────────────────────────────────────────────────────

export default function PreflightReport({ data, meta = {} }) {
  if (!data) return null;

  const d = data;
  const score       = d.deployability_score ?? 0;
  const breakdown   = d.score_breakdown || {};
  const stack       = d.detected_stack || {};
  const issues      = [...(d.issues || [])].sort((a, b) =>
    (['CRITICAL','HIGH','MEDIUM'].indexOf(a.severity)) -
    (['CRITICAL','HIGH','MEDIUM'].indexOf(b.severity)));
  const fixes       = [...(d.top_fixes || [])].sort((a, b) => a.priority - b.priority);
  const configs     = d.missing_configs || [];
  const files       = d.files_analyzed || [];
  const docker      = d.dockerfile_recommendation || 'No recommendation provided.';
  const maxPerCat   = 20;
  const coveragePct = d.coverage_ratio != null ? Math.round(d.coverage_ratio * 100) : null;

  // White-label metadata merged with defaults from branding.js
  const reportMeta = {
    title:    meta.reportTitle   ?? branding.reportTitle,
    author:   meta.author        ?? branding.author,
    subject:  meta.subject       ?? branding.subject,
    keywords: meta.keywords      ?? branding.keywords,
    creator:  meta.creator       ?? branding.creator,
    subtitle: meta.coverSubtitle ?? branding.coverSubtitle,
  };

  const date = new Date().toLocaleDateString('en-GB', {
    day: 'numeric', month: 'long', year: 'numeric',
  });

  const pillData = [
    ['Architecture', stack.architecture],
    [stack.architecture == "Microservices" ? 'Scanned Language' : 'Language', stack.language],
    [stack.architecture == "Microservices" ? 'Scanned Framework' : 'Framework', stack.framework],
    [stack.architecture == "Microservices" ? 'Scanned Database' : 'Database', stack.database],
    ['Deploy target',stack.deploy_target],
    ['Repo files scanned',files.length || null],
    ['Total in repo',d.total_files_in_repo],
    ['Coverage',     coveragePct != null ? `${coveragePct}%` : null],
    ['Ignored files',d.ignored_file_count || null],
  ].filter(([, v]) => v && v !== 'null' && v !== 'None');

  const components     = stack.components || {};
  const distinctLangs   = new Set(Object.values(components));
  const showComponents  = distinctLangs.size > 1;
  let componentsInitText  = Object.entries(components)
    .map(([dir, lang]) => `${Utils.cleanCapitalize(lang.toString())} (${dir === '' ? 'root' : dir})`)
    .join(', ');
  const componentsText = Utils.componentsBetterText(componentsInitText)

  return (
    <Document
      title={`${reportMeta.title} — ${d.repo ?? 'Report'}`}
      author={reportMeta.author}
      subject={reportMeta.subject}
      keywords={reportMeta.keywords}
      creator={reportMeta.creator}
      producer={reportMeta.creator}
    >
      <Page size="A4" orientation="landscape" style={s.page}>

        {/* ── Cover bar ── */}
        <View style={s.cover} fixed>
          <Image src={logo} style={s.coverLogo} />
          <View style={s.coverRight}>
            <Text style={s.coverSub}>{reportMeta.subtitle}</Text>
            <Text style={s.coverDate}>{date}</Text>
          </View>
        </View>

        {/* ── 1. Score + metadata ── */}
        <SectionCard wrap={false}>
          <View style={s.scoreRow}>
            <ScoreRing score={score} />
            <View style={s.scoreRight}>
              <Text style={s.repoName}>{d.repo || ''}<Text style={{ color: C.ink300, display: stack.scanned_service ? 'inline' : 'none' }}>/{stack.scanned_service || ''}</Text></Text>
              <Text style={s.summaryText}>{d.summary || ''}</Text>
              <View style={s.pillRow}>
                {pillData.map(([label, val]) => (
                  <Text key={label} style={s.pill}>
                    {label}: <Text style={s.pillBold}>{String(val)}</Text>
                  </Text>
                ))}
              </View>
              {showComponents && (
                <View style={s.componentsLine}>
                  <Text>Also detected:</Text>
                  <View style={{ marginLeft: 15, marginTop: 4 }}>
                    {Object.entries(componentsText).map(([lang, dirs]) => (
                      <View key={lang} style={{ flexDirection: 'row', marginBottom: 2 }}>
                        <Text style={{ width: 40 }}>• {lang}:</Text>
                        <Text style={{ flex: 1 }}>{dirs}</Text>
                      </View>
                    )
                )
              }
        </View>
      </View>
              )}
            </View>
          </View>
        </SectionCard>

        {/* ── 2. Deploy risk banner ── */}
        <View style={s.riskBanner}>
          <Text style={s.riskIcon}>⚠</Text>
          <View style={{ flex: 1 }}>
            <Text style={s.riskLabel}>DEPLOY RISK</Text>
            <Text style={s.riskText}>{d.deploy_risk || 'No specific risk identified.'}</Text>
          </View>
        </View>

        {/* ── 2b. Coverage warning ── */}
        {d.low_coverage_warning && (
          <View style={s.coverageBanner}>
            <View style={{ flex: 1 }}>
              <Text style={s.coverageLabel}>LOW COVERAGE</Text>
              <CoverageBar percentage={coveragePct} />
              <Text style={s.coverageText}>
                Only {files.length} of {d.total_files_in_repo ?? '?'} files were analyzed. Results may not
                reflect the full repository, especially for multi-service architectures.
              </Text>
            </View>
          </View>
        )}

        {/* ── 3+4. Score breakdown + Missing configs (2-col) ── */}
        <View style={s.grid2}>

          <SectionCard title="Score Breakdown" style={s.half} wrap={false}>
            {Object.keys(breakdown).length ? (
              Object.entries(breakdown).map(([cat, val], i) => (
                <View key={cat} style={[s.bkRow, i > 0 && s.bkRowBorder]}>
                  <Text style={s.bkLabel}>{cat}</Text>
                  <View style={s.bkBarWrap}>
                    <View style={[s.bkBarFill, {
                      width: `${Math.min(100, Math.round((val / maxPerCat) * 100))}%`,
                      backgroundColor: barColor(val, maxPerCat),
                    }]} />
                  </View>
                  <Text style={s.bkScore}>{val}/{maxPerCat}</Text>
                </View>
              ))
            ) : <Text style={s.emptyState}>Not available</Text>}
          </SectionCard>

          <SectionCard title="Missing Configs" style={s.half} wrap={false}>
            {configs.length ? (
              <View style={s.tagRow}>
                {configs.map(c => <Text key={c} style={s.tagMissing}>{c}</Text>)}
              </View>
            ) : <Text style={s.emptyState}>None detected</Text>}
          </SectionCard>

        </View>

        {/* ── 5. Issues ── */}
        <SectionCard title="Issues" style={s.full} wrap={false}>
          {issues.length ? issues.map((issue, i) => (
            <View key={i} style={s.issueRow} >
              <SevBadge sev={issue.severity} />
              <View style={{ flex: 1 }}>
                <Text style={s.issueTitle}>{issue.title}</Text>
                {issue.context && <Text style={s.issueCtx}>{issue.context}</Text>}
              </View>
            </View>
          )) : <Text style={s.emptyState}>No issues detected</Text>}
        </SectionCard>

        {/* ── 6. Top fixes ── */}
        <SectionCard title="Fix These First" style={s.full} wrap={false}>
          {fixes.length ? fixes.map(f => (
            <View key={f.priority} style={s.fixRow} >
              <View style={s.fixNum}>
                <Text style={s.fixNumText}>{f.priority}</Text>
              </View>
              <Text style={s.fixAction}>{f.action}</Text>
            </View>
          )) : <Text style={s.emptyState}>No fixes suggested</Text>}
        </SectionCard>

        {/* ── 7. Dockerfile ── */}
        <SectionCard title="Dockerfile Recommendation" style={s.full} forceBreak={true}>
          <Text style={s.dockerBox}>{docker}</Text>
        </SectionCard>

        {/* ── 8. Files analyzed ──
        <SectionCard
          title={`Files Analyzed (${files.length} of ${d.total_files_in_repo ?? '?'})`}
          style={s.full}
        >
          {files.length ? (
            <View style={s.fileTagRow}>
              {files.map(f => <Text key={f} style={s.fileTag}>{f}</Text>)}
            </View>
          ) : <Text style={s.emptyState}>No files listed</Text>}
        </SectionCard> */}

        {/* ── Footer (repeats on every page) ── */}
        <Footer date={date} />

      </Page>
    </Document>
  );
}
