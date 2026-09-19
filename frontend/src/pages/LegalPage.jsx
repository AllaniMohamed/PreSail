import { Link, useLocation } from 'react-router-dom';
import '@/marketing.css';

const DOCUMENTS = {
  privacy: {
    title: 'Privacy Policy',
    intro: 'This draft explains how Preflight handles personal data. It is not legal advice or a final privacy notice. [[REQUIRED: legal entity that operates the service, and a privacy contact.]]',
    sections: [
      ['Information we collect about you', [
        'Account information: when you sign in with GitHub, we receive your GitHub user ID, username, profile picture, and email address (if GitHub provides one). We store a GitHub access token for your account in encrypted form so the service can read repositories on your behalf.',
        'Repository content: when you request an audit, we read repository details and selected files from the repository you choose.',
        'Account activity: your account dates, remaining analysis credits and credit history, and records of actions you take in the app, such as running audits.',
        'Messages and preferences: feedback you send us, and your email address if you opt in to product updates.',
        'On your device: a session cookie that keeps you signed in, and a theme preference kept in your browser storage. See the Cookie Policy for details.',
        'Usage analytics: we measure how the site is used with self-hosted analytics. [[REQUIRED: confirm what the analytics tool records (for example page views, IP address, device or browser details) and whether it sets any cookies or identifiers.]]'
      ]],
      ['How we use your information', [
        'We use your information to sign you in, check your access to the repositories you submit, run audits and produce reports, apply and reconcile your credit balance, prevent abuse of free credits, handle feedback, send product updates if you opted in, understand how the service is used, and operate and secure the service.',
        '[[REQUIRED: confirm whether repository content or reports are used for anything beyond providing your audit, such as service improvement or AI model training, and state it here.]]'
      ]],
      ['Who receives your information', [
        'GitHub receives your sign-in and the requests we make to read the repositories you choose. When you sign in, we ask GitHub for access to your profile, email address, and public repositories. Access to private repositories, where supported, is granted separately through GitHub.',
        'OpenRouter (AI model provider): to generate reports, we send repository content and related prompts to OpenRouter, which forwards them to AI models from other providers. Do not submit repositories that contain secrets or content you are not allowed to share. [[REQUIRED: list the model providers OpenRouter may route to, and confirm their data retention and training terms.]]',
        'Cloudflare routes traffic to the service and forwards mail sent to our addresses.',
        'Hosting: the service runs on a virtual server. [[REQUIRED: name the hosting provider and its location.]]',
        'We have not identified advertising or error-monitoring services in the application code. [[REQUIRED: confirm none are enabled in production.]]'
      ]],
      ['How long we keep your information', [
        'When you delete your account, your account record is deleted. We keep a minimal record that your GitHub account has signed up before, to prevent repeat use of free credits. If you unsubscribe from updates, we keep your email address marked as unsubscribed so we do not email you again.',
        '[[REQUIRED: retention and deletion schedule for access tokens, analysis jobs, reports, feedback, analytics data, and activity records, and confirmation of what account deletion removes.]]'
      ]],
      ['Your choices and requests', [
        'You can sign out at any time and delete your account from within the app. You can also revoke access for Preflight in your GitHub settings, and unsubscribe from updates using the link in our emails.',
        '[[REQUIRED: privacy contact, how requests are handled, response timeframe, and any additional rights workflow for users in the operator’s jurisdiction.]]'
      ]],
      ['Required owner inputs', [
        '[[REQUIRED: business address, subprocessors and their locations, international transfer mechanism, security-contact process, and the legal basis for processing under applicable local law (including for keeping the sign-up record after account deletion).]]'
      ]]
    ]
  },
  terms: {
    title: 'Terms of Service',
    intro: 'This draft describes the Preflight service. It is not a complete legal service agreement. [[REQUIRED: legal entity, governing law, support contact, notice address, and dispute provisions.]]',
    sections: [
      ['Service description', ['Preflight is a repository readiness audit tool. It reads a GitHub repository, identifies configuration and deployment evidence, and produces a report with findings, scores, and recommendations. No warranty, service-level commitment, or indemnification terms have been defined yet.']],
      ['Accounts and GitHub access', ['You sign in with your GitHub account. You may only submit repositories that you have the right to access and to disclose to us and to the AI provider described in the Privacy Policy.']],
      ['Credits and pricing', ['Audits are limited by a per-account credit balance. Paid plans are not currently active. [[REQUIRED: pricing, payment provider, and refund/cancellation terms before any paid plan is offered.]]']],
      ['User responsibility', ['You are responsible for the repositories you submit, including any secrets they contain, and for decisions you make based on a report. See the Privacy Policy for how repository content is handled.']],
      ['Feedback and IP', ['Ownership of the software, branding, and feedback you submit has not been defined yet. [[REQUIRED: confirm ownership, licensing, and use rights for the software, branding, sample content, and feedback.]]']],
      ['Required owner inputs', ['[[REQUIRED: final service terms, acceptable-use rules, age eligibility, termination rules, governing law, dispute venue, warranty disclaimer, liability allocation, and any export/sanctions language.]]']]
    ]
  },
  cookies: {
    title: 'Cookie Policy',
    intro: 'This page describes the cookies and browser storage Preflight uses. It is not a complete cookie compliance notice. [[REQUIRED: confirm the production cookie domain, deployment environment, and any cookies added outside the application code.]]',
    sections: [
      ['Sign-in session', ['We use a session cookie to keep you signed in and to authenticate your requests. Sessions expire after a period of inactivity.']],
      ['Browser storage', ['We store your theme preference in your browser local storage. It is not a cookie and is used only for display preferences.']],
      ['Analytics and other trackers', [
        'We run self-hosted analytics to measure how the site is used. [[REQUIRED: confirm whether it sets cookies or identifiers and what it records.]]',
        'We have not identified advertising or tracking scripts from other parties in the application code. This does not rule out tools added outside the code in a real deployment. [[REQUIRED: inventory any CDN, reverse-proxy (including Cloudflare), logging, or additional analytics tools enabled outside the code.]]'
      ]],
      ['Consent', ['The app does not currently show a cookie consent banner. [[REQUIRED: confirm with a qualified professional whether consent is required for the cookies and storage above in the jurisdictions where you operate.]]']],
      ['Required owner inputs', ['[[REQUIRED: verify the production hosting setup, cookie domain, reverse proxy settings, HTTPS enforcement, logout/session invalidation, and any analytics or security tools in the final deployment.]]']]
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
        <div className="mkt-legal-eyebrow">Legal · Draft pending owner input</div>
        <h1 className="mkt-docs-h1">{document.title}</h1>
        <p className="mkt-legal-p">{document.intro}</p>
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
            {paragraphs.map((paragraph) => <p className="mkt-legal-p" key={paragraph}>{paragraph}</p>)}
          </section>
        ))}
      </article>
    </div>
  );
}