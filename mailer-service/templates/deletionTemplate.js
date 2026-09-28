import { escapeHtml } from "./escapeHtml.js";
import { URLS } from "./urls.js"

// Same header/footer chrome and color tokens as reviewTemplate.js. This is a
// notice, not a coupon, so the card is a plain solid border rather than the
// dashed ticket look.
export function deletionTemplate({ token } = {}) {
  if (!token) {
    throw new Error("deletion template requires token");
  }

  const unsubscribeUrl = `${URLS.SITE_URL}/unsubscribe?token=${encodeURIComponent(token)}`;
  const safeUnsubscribeUrl = escapeHtml(unsubscribeUrl);

  const html = `
    <div style="background:#0c0f14;padding:32px 16px;">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;margin:0 auto;">
        <tr>
          <td style="padding-bottom:28px;text-align:center;">
            <a href="${URLS.SITE_URL}" target="_blank" style="text-decoration:none;">
              <img src="${URLS.LOGO_URL}" width="32" height="32" alt="Preflight" style="display:inline-block;vertical-align:middle;border:0;border-radius:6px;" />
              <span style="display:inline-block;vertical-align:middle;margin-left:8px;font-family:'JetBrains Mono',Menlo,Consolas,monospace;font-size:18px;font-weight:600;letter-spacing:-0.02em;color:#eef2ff;">Pre<span style="color:#0b82f9;">Flight</span></span>
            </a>
          </td>
        </tr>
        <tr>
          <td>
            <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#131720;border:1px solid #1e2535;border-radius:14px;">
              <tr>
                <td style="padding:28px 28px 8px;text-align:center;">
                  <p style="margin:0 0 10px;font-family:'Inter',-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;font-size:19px;font-weight:700;color:#eef2ff;">Your account has been deleted</p>
                  <p style="margin:0;font-family:'Inter',-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;font-size:14px;line-height:1.6;color:#8794ae;">
                    We've deleted your Preflight account and all associated data, as requested.
                  </p>
                </td>
              </tr>
              <tr>
                <td style="padding:16px 28px 28px;">
                  <div style="border-top:1px solid #1e2535;margin-bottom:18px;"></div>
                  <p style="margin:0 0 16px;font-family:'Inter',-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;font-size:13px;line-height:1.6;color:#8794ae;">
                    You're still getting this because your email is separately subscribed to our marketing list — that subscription wasn't affected by the account deletion.
                  </p>
                  <table role="presentation" cellpadding="0" cellspacing="0" style="margin:0 auto;">
                    <tr>
                      <td style="border-radius:6px;background:#0b82f9;">
                        <a href="${safeUnsubscribeUrl}" target="_blank" style="display:inline-block;padding:11px 22px;text-align:center;font-family:'Inter',-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;font-size:13px;font-weight:600;color:#ffffff;text-decoration:none;border-radius:6px;">
                          Unsubscribe from marketing emails
                        </a>
                      </td>
                    </tr>
                  </table>
                </td>
              </tr>
            </table>
          </td>
        </tr>
        <tr>
          <td style="padding-top:26px;text-align:center;">
            <p style="margin:0;font-family:'Inter',-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;font-size:12px;color:#5c6a88;">
              — The Preflight team · <a href="${URLS.SITE_URL}" style="color:#5c6a88;text-decoration:underline;">preflight.dpdns.org</a>
            </p>
          </td>
        </tr>
      </table>
    </div>
  `.trim();

  const text = [
    "Your account has been deleted",
    "",
    "We've deleted your Preflight account and all associated data, as requested.",
    "",
    "You're still getting this because your email is separately subscribed to our marketing list — that subscription wasn't affected by the account deletion.",
    "",
    `Unsubscribe: ${unsubscribeUrl}`,
    "",
    "— The Preflight team",
  ].join("\n");

  return {
    replyTo: "Preflight Team <contact@preflight.dpdns.org>",
    subject: "Your Preflight account has been deleted",
    html,
    text,
    // Gmail/Outlook read these as the one-click "Unsubscribe" flag next to
    // the sender name. List-Unsubscribe-Post triggers Gmail to POST here
    // directly with no landing page — drop that line if /unsubscribe only
    // accepts GET with a confirmation step.
    headers: {
      "List-Unsubscribe": `<${unsubscribeUrl}>`,
    },
  };
}
