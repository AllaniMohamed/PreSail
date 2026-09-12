import { Link, useLocation } from 'react-router-dom';
import '@/marketing.css';

const DOCUMENTS = {
  privacy: {
    title: 'Privacy Policy',
    intro: 'Draft for review. This page describes the processing visible in the current application code. It is not a substitute for legal review.',
    sections: [
      ['Information processed', [
        'When you sign in, the application receives GitHub account information including your GitHub numeric ID, username/display name, avatar URL, and email address when GitHub provides it. The application also requests a GitHub access token so it can read repositories you ask it to analyze.',
        'When you request an analysis, you submit a GitHub repository URL and, where applicable, a service path. The application retrieves repository file-tree metadata and selected text files, including configuration, dependency, and source files. The current code can send that analysis context to OpenRouter for model processing.',
        'The application records account credits and timestamps in PostgreSQL. Analysis and scan jobs, including repository-related job metadata and cached analysis material, are placed in Redis. Exact retention and deletion periods are not defined in this repository and require an owner decision.',
        'The browser stores a light/dark theme preference in localStorage. The application uses an authentication session cookie. No analytics, advertising pixels, or payment SDK were found in the inspected source.'
      ]],
      ['How information is used', [
        'The observed purposes are authentication, repository access, running the requested readiness analysis, producing a report/PDF, enforcing credits and cooldowns, and maintaining the service. Do not publish additional purposes until confirmed by the service owner.'
      ]],
      ['Service providers and disclosures', [
        'GitHub receives OAuth authorization requests and repository API requests. OpenRouter receives model requests containing analysis context. PostgreSQL and Redis are used by the deployed application. Hosting, logging, email, error-monitoring, and infrastructure providers are not fully identifiable from this repository and must be added after inventory.',
        'The application currently requests the GitHub repo scope, which is broad and can include private repositories. Confirm that this scope is necessary, explain it before authorization, and reduce it if the product can work with a narrower permission.'
      ]],
      ['Your choices and rights', [
        'The code provides logout but does not expose an account deletion, data export, repository-data deletion, or privacy-request workflow. Add the correct process and contact details before launch.',
        'Rights and obligations depend on the locations of the business and users. The applicable controller identity, request method, response deadlines, and supervisory-authority information require owner and legal review.'
      ]],
      ['Required owner inputs', [
        'Legal entity/controller name, business address, privacy contact, applicable regions, lawful bases, retention/deletion schedule for account/token/job/report data, subprocessors and locations, transfer mechanism, and a verified process for privacy requests.'
      ]]
    ]
  },
  terms: {
    title: 'Terms of Service',
    intro: 'Draft for review. The service rules below reflect visible product behavior only; the missing commercial and legal terms must be completed before launch.',
    sections: [
      ['Service description', ['Preflight is currently presented as a GitHub repository deployment-readiness analyzer that generates scores, findings, recommendations, and PDF exports. Reports are informational and are not a guarantee of security, compliance, deployability, or fitness for a particular purpose.']],
      ['Accounts and GitHub authorization', ['Users authenticate through GitHub OAuth. Users must have authority to authorize access to repositories they submit and must not submit repositories or material they are not permitted to disclose. The owner must confirm account eligibility, acceptable-use rules, and any age requirements.']],
      ['Credits and availability', ['The code currently grants 3 credits on first account creation and charges one credit after a completed analysis. Pricing, paid plans, renewals, service availability, support levels, suspension, and credit expiration are not implemented or verified in this repository. Do not publish paid-plan terms until the commercial flow exists and is tested.']],
      ['User content and responsibility', ['Users remain responsible for repository content, permissions, secrets, and decisions made from reports. The owner must decide whether submitted repository content may be retained, used for service improvement, or used to train models; the current code does not establish those policies.']],
      ['Intellectual property and feedback', ['The owner must identify ownership and license terms for the Preflight software, branding, sample report, demo media, fonts, icons, and user feedback before publishing this section.']],
      ['Required owner inputs', ['Legal entity and notice address, governing law and venue, support contact, acceptable-use rules, warranty disclaimers, liability limits, indemnity terms, termination rules, dispute process, export/sanctions wording if applicable, and effective date. These require qualified legal review.']]
    ]
  },
  cookies: {
    title: 'Cookie Policy',
    intro: 'Draft for review. The inspected code uses a session cookie and browser storage; it does not include an analytics or advertising cookie system.',
    sections: [
      ['Authentication session', ['Spring Security manages an HTTP-only session cookie configured with SameSite=Lax and a 30-minute server session timeout. The configured Secure attribute is false in application.properties, so production HTTPS hardening is required before launch. The cookie is used for sign-in and authenticated requests.']],
      ['Local storage', ['The frontend stores only the selected light/dark theme under the key theme. This is browser storage rather than a cookie and is not used for analytics or advertising.']],
      ['Consent', ['A consent banner is not currently implemented. Whether consent is required depends on the jurisdiction and whether any non-essential cookies, local storage, fingerprinting, or server-side analytics are added at deployment. Keep authentication storage strictly necessary and obtain the required consent before adding optional tracking.']],
      ['Required owner inputs', ['Confirm the production cookie domain, HTTPS deployment, logout/session invalidation behavior, reverse-proxy behavior, any CDN/security cookies, and every operational or analytics tool enabled outside this repository.']]
    ]
  },
  refunds: {
    title: 'Refund and Cancellation Policy',
    intro: 'Draft status: no refund or cancellation terms can be finalized from this repository.',
    sections: [
      ['Current verified state', ['The frontend contains an un-routed pricing page with example plan prices, but no payment processor, checkout, subscription, cancellation, or refund implementation was found. Do not represent those plans as purchasable until the flow and terms are live.']],
      ['Required owner inputs', ['Decide whether any paid product will launch, identify the merchant of record and payment processor, define subscription cancellation timing, unused-credit treatment, renewal notices, refund eligibility, statutory withdrawal rights, taxes/fees, chargebacks, and support contact. Consumer-law review is required for each target market.']]
    ]
  }
};

export default function LegalPage() {
  const { pathname } = useLocation();
  const key = pathname.split('/').filter(Boolean)[0] || 'privacy';
  const document = DOCUMENTS[key] || DOCUMENTS.privacy;

  return (
    <div className="mkt-section legal-page">
      <article className="legal-page__content">
        <Link to="/" className="legal-page__back">← Back to Preflight</Link>
        <div className="mkt-eyebrow">Legal · Draft pending owner input</div>
        <h1 className="mkt-docs-h1">{document.title}</h1>
        <p className="mkt-docs-p legal-page__intro">{document.intro}</p>
        <div className="legal-page__nav" aria-label="Legal documents">
          {Object.entries(DOCUMENTS).map(([id, item]) => (
            <Link key={id} className={id === key ? 'active' : ''} to={`/${id}`}>
              {item.title}
            </Link>
          ))}
        </div>
        {document.sections.map(([heading, paragraphs]) => (
          <section className="legal-page__section" key={heading}>
            <h2 className="mkt-docs-h2">{heading}</h2>
            {paragraphs.map((paragraph) => <p className="mkt-docs-p" key={paragraph}>{paragraph}</p>)}
          </section>
        ))}
      </article>
    </div>
  );
}
