import { escapeHtml } from "./escapeHtml.js";

// Static marketing policy, not request data — kept here so Spring doesn't
// need to know about tiers or resend them on every call. Discount applies
// per distinct person who checks out with the code, capped at 5 uses.
const DISCOUNT_TIERS = [
  { uses: 1, discount: "10%" },
  { uses: 3, discount: "20%" },
  { uses: 5, discount: "35%", isMax: true },
];

const LOGO_URL = "https://preflight.dpdns.org/email/logo.png"; // TODO: point at the real asset URL
const SITE_URL = "https://preflight.dpdns.org";

function tiersRowsHtml() {
  return DISCOUNT_TIERS.map((tier, i) => {
    const usesLabel = `${tier.uses}${tier.isMax ? "+" : ""} use${tier.uses > 1 ? "s" : ""}`;
    return `
      <tr style="background:${i % 2 === 0 ? "#161b26" : "transparent"};">
        <td style="padding:10px 24px;font-family:'JetBrains Mono',Menlo,Consolas,monospace;font-size:13px;color:#c9d1e0;border-bottom:1px solid #1e2535;">
          ${usesLabel}
        </td>
        <td style="padding:10px 24px;font-family:'JetBrains Mono',Menlo,Consolas,monospace;font-size:13px;font-weight:600;color:#0b82f9;text-align:right;border-bottom:1px solid #1e2535;">
          ${tier.discount}
        </td>
      </tr>`;
  }).join("");
}

// Inline styles only (email clients strip <style> blocks and don't support
// CSS variables) — colors below are literal copies of the site's ink/brand
// tokens from index.css. Every user-supplied field is escaped before
// interpolation, same contract as feedbackTemplate.js.
export function reviewTemplate({ code, name } = {}) {
  if (!code) {
    throw new Error("review template requires code");
  }

  const safeCode = escapeHtml(code);
  const greeting = name ? `Thanks, ${escapeHtml(name)}!` : "Thanks for the review!";

  const html = `
    <div style="background:#0c0f14;padding:32px 16px;">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;margin:0 auto;">
        <tr>
          <td style="padding-bottom:28px;text-align:center;">
            <a href="${SITE_URL}" target="_blank" style="text-decoration:none;">
              <img src="${LOGO_URL}" width="32" height="32" alt="Preflight" style="display:inline-block;vertical-align:middle;border:0;border-radius:6px;" />
              <span style="display:inline-block;vertical-align:middle;margin-left:8px;font-family:'JetBrains Mono',Menlo,Consolas,monospace;font-size:18px;font-weight:600;letter-spacing:-0.02em;color:#eef2ff;">Pre<span style="color:#0b82f9;">Flight</span></span>
            </a>
          </td>
        </tr>
        <tr>
          <td style="text-align:center;padding-bottom:22px;">
            <p style="margin:0 0 6px;font-family:'Inter',-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;font-size:19px;font-weight:700;color:#eef2ff;">${greeting}</p>
            <p style="margin:0;font-family:'Inter',-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;font-size:14px;line-height:1.6;color:#8794ae;">
              We read every review — here's your referral code as a thank-you.
            </p>
          </td>
        </tr>
        <tr>
          <td>
            <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#131720;border:1px dashed #3a4560;border-radius:14px;overflow:hidden;">
              <tr>
                <td style="padding:26px 24px 20px;text-align:center;">
                  <p style="margin:0 0 10px;font-family:'JetBrains Mono',Menlo,Consolas,monospace;font-size:11px;font-weight:600;letter-spacing:.12em;text-transform:uppercase;color:#5c6a88;">Your referral code</p>
                  <p style="margin:0;font-family:'JetBrains Mono',Menlo,Consolas,monospace;font-size:28px;font-weight:700;letter-spacing:.08em;color:#0b82f9;">${safeCode}</p>
                </td>
              </tr>
              <tr>
                <td style="padding:0 24px;">
                  <div style="border-top:2px dashed #1e2535;"></div>
                </td>
              </tr>
              <tr>
                <td style="padding:18px 0 4px;">
                  <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
                    <tr>
                      <td colspan="2" style="padding:0 24px 8px;font-family:'JetBrains Mono',Menlo,Consolas,monospace;font-size:10px;font-weight:600;letter-spacing:.1em;text-transform:uppercase;color:#5c6a88;">
                        Discount tiers
                      </td>
                    </tr>
                    ${tiersRowsHtml()}
                  </table>
                </td>
              </tr>
              <tr>
                <td style="padding:16px 24px 24px;">
                  <p style="margin:0;font-family:'Inter',-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;font-size:12.5px;line-height:1.6;color:#5c6a88;">
                    Your tier is set by how many different people check out with this code — it applies automatically once paid plans go live.
                  </p>
                </td>
              </tr>
            </table>
          </td>
        </tr>
        <tr>
          <td style="padding-top:26px;text-align:center;">
            <p style="margin:0;font-family:'Inter',-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;font-size:12px;color:#5c6a88;">
              — The Preflight team · <a href="${SITE_URL}" style="color:#5c6a88;text-decoration:underline;">preflight.dpdns.org</a>
            </p>
          </td>
        </tr>
      </table>
    </div>
  `.trim();

  const text = [
    greeting,
    "",
    `Your referral code: ${code}`,
    "",
    "Discount tiers (by distinct people who use your code at checkout, capped at 5):",
    ...DISCOUNT_TIERS.map(
      (t) => `  ${t.uses}${t.isMax ? "+" : ""} use${t.uses > 1 ? "s" : ""} -> ${t.discount}`
    ),
    "",
    "Applies automatically once paid plans go live.",
    "— The Preflight team",
  ].join("\n");

  return {
    replyTo: "Preflight Team <contact@preflight.dpdns.org>",
    subject: "Thanks for the review — here's your referral code",
    html,
    text,
  };
}
