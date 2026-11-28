// Email transport. Picks the first configured option:
//   1. SMTP (Gmail Workspace, Zoho, Amazon SES SMTP, Brevo, Mailgun…)   → SMTP_HOST etc.
//   2. Resend HTTP API                                                  → RESEND_API_KEY
//   3. Nothing configured → prints the email to the server console (development)
import nodemailer from 'nodemailer'
import { config } from '../config.js'

let transport
const smtp = () => (transport ??= nodemailer.createTransport(config.mail.smtp))

export async function sendMail({ to, subject, text, html, attachments }) {
  const base = { from: config.mail.from, to, subject, text, html, ...(config.mail.replyTo && { replyTo: config.mail.replyTo }) }

  if (config.mail.smtp) {
    await smtp().sendMail({ ...base, attachments })
    return
  }
  if (config.mail.resendKey) {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${config.mail.resendKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...base,
        reply_to: config.mail.replyTo,
        attachments: attachments?.map((a) => ({ filename: a.filename, content: Buffer.from(a.content).toString('base64') })),
      }),
    })
    if (!res.ok) throw new Error(`Resend error ${res.status}: ${await res.text()}`)
    return
  }
  console.log(`\n📧  Email to ${to}\n    Subject: ${subject}\n    ${text?.replace(/\n/g, '\n    ')}\n`)
}
