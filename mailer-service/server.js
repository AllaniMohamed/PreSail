import express from "express";
import FormData from "form-data"; // form-data v4.0.1
import Mailgun from "mailgun.js"; // mailgun.js v11.1.0
import dotenv from "dotenv";
import { templates } from "./templates/index.js";

dotenv.config();

const PORT = process.env.PORT || 8082;
const INTERNAL_API_KEY = process.env.INTERNAL_API_KEY;
const MAILGUN_DOMAIN = process.env.MAILGUN_DOMAIN;
const MAILGUN_FROM = `Preflight <no-reply@${MAILGUN_DOMAIN}>`;

if (!INTERNAL_API_KEY) {
  console.error("INTERNAL_API_KEY is not set — refusing to start.");
  process.exit(1);
}
if (!MAILGUN_DOMAIN || !process.env.MAILGUN_API_KEY) {
  console.error("MAILGUN_DOMAIN / MAILGUN_API_KEY are not set — refusing to start.");
  process.exit(1);
}

const mailgun = new Mailgun(FormData);
const mg = mailgun.client({
  username: "api",
  key: process.env.MAILGUN_API_KEY,
  // EU-region Mailgun domains need: url: "https://api.eu.mailgun.net"
});

const app = express();
app.use(express.json());

// This service only ever sits on internal-network (no published port),
// but a shared secret still stops any other container on that network
// from sending mail through us.
function requireInternalKey(req, res, next) {
  if (req.get("X-Internal-Key") !== INTERNAL_API_KEY) {
    return res.status(401).json({ error: "unauthorized" });
  }
  next();
}

app.get("/health", (req, res) => res.json({ status: "ok" }));

app.post("/api/send", requireInternalKey, async (req, res) => {
  const { template, to, data } = req.body || {};
 
  if (!template || !to) {
    return res.status(400).json({ error: "template and to are required" });
  }
 
  const render = templates[template];
  if (!render) {
    return res.status(400).json({ error: `unknown template: ${template}` });
  }
 
  let rendered;
  try {
    rendered = render(data || {});
  } catch (error) {
    console.error(`Template "${template}" failed to render:`, error);
    return res.status(400).json({ error: "invalid template data" });
  }
 
  const { subject, html, text, replyTo, headers } = rendered;
 
  try {
    const result = await mg.messages.create(MAILGUN_DOMAIN, {
      from: MAILGUN_FROM,
      to: Array.isArray(to) ? to : [to],
      subject,
      ...(html ? { html } : {}),
      ...(text ? { text } : {}),
      ...(replyTo ? { "h:Reply-To": replyTo } : {}),
      ...(headers ? Object.fromEntries(Object.entries(headers).map(([k, v]) => [`h:${k}`, v])) : {})
    });
    res.json({ success: true, id: result.id });
  } catch (error) {
    console.error("Mailgun send failed:", error);
    res.status(502).json({ error: "failed to send email" });
  }
});

app.listen(PORT, () => console.log(`Mailer service listening on ${PORT}`));