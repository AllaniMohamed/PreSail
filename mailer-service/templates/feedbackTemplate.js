import { escapeHtml } from "./escapeHtml.js";

// Mirrors FeedbackEmailTemplates.java: inline styles (most clients strip
// <style> blocks) and every user-supplied field escaped before interpolation.
// Swap the markup below for your real copy — the contract (subject/html/text/replyTo)
// is what server.js relies on.
export function feedbackTemplate({ name, email, message } = {}) {
  if (!name || !email || !message) {
    throw new Error("feedback template requires name, email, and message");
  }

  const safeName = escapeHtml(name);
  const safeEmail = escapeHtml(email);
  const safeMessage = escapeHtml(message).replace(/\n/g, "<br>");

  return {
    subject: `New feedback from ${name}`,
    // Replies from whoever reads this inbox go straight back to the submitter.
    replyTo: email,
    html: `
      <div style="font-family: sans-serif; font-size: 14px; color: #1a1a1a; line-height: 1.5;">
        <p><strong>From:</strong> ${safeName} (${safeEmail})</p>
        <p style="margin-top: 16px; white-space: pre-wrap;">${safeMessage}</p>
      </div>
    `.trim(),
    text: `From: ${name} (${email})\n\n${message}`,
  };
}