import express from "express";
import FormData from "form-data"; // form-data v4.0.1
import Mailgun from "mailgun.js"; // mailgun.js v11.1.0
import dotenv from "dotenv";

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

app.post("/send", requireInternalKey, async (req, res) => {
  const { to, subject, text, html } = req.body || {};

  if (!to || !subject || (!text && !html)) {
    return res
      .status(400)
      .json({ error: "to, subject, and text or html are required" });
  }

  try {
    const data = await mg.messages.create(MAILGUN_DOMAIN, {
      from: MAILGUN_FROM,
      to: Array.isArray(to) ? to : [to],
      subject,
      ...(text ? { text } : {}),
      ...(html ? { html } : {}),
    });
    res.json({ success: true, id: data.id });
  } catch (error) {
    console.error("Mailgun send failed:", error);
    res.status(502).json({ error: "failed to send email" });
  }
});

app.listen(PORT, () => console.log(`Mailer service listening on ${PORT}`));