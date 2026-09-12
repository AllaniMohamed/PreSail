/**
 * branding.js — Preflight white-label config
 *
 * For white-label clients, swap these values via env vars or a
 * per-tenant config loader before bundling. Every field here flows
 * directly into the PDF metadata and cover page — nothing else needs
 * to change.
 */

const branding = {
  // ── Visible identity ──────────────────────────────────────────
  productName: 'Preflight',
  tagline: 'Deployment Readiness Analyzer',
  reportTitle: 'Deployment Readiness Audit',
  coverSubtitle: 'Confidential Technical Assessment',

  // ── PDF document metadata (visible in Acrobat / Preview info) ─
  author: 'Preflight',
  subject: 'Deployment Readiness Audit Report',
  keywords: 'deployment, readiness, docker, ci/cd',
  creator: 'Preflight (preflight.dpdns.org)',

  // ── Logo paths (relative to /src/assets/) ─────────────────────
  // Import in PreflightReport.jsx via: import logo from `./assets/${branding.logoFile}`
  // react-pdf needs the raw file, not a URL — keep these as asset imports in the component.
  logoFile: 'logo_with_text.png',

  // ── Accent color — drives cover bar, section headers ──────────
  accentColor: '#4f8ef7',

  // ── Footer text ───────────────────────────────────────────────
  footerLeft: 'AI-generated Report',
  footerRight: 'preflight.dpdns.org',
};

export default branding;
