import nodemailer from "nodemailer";
import type { Transporter } from "nodemailer";
import { logger } from "./logger";
import type { EmailOtpPurpose } from "./models";

let cachedTransporter: Transporter | null = null;

function getSmtpTransporter(): Transporter {
  if (cachedTransporter) return cachedTransporter;

  const host = process.env.SMTP_HOST?.trim() || "smtp-relay.brevo.com";
  const port = Number(process.env.SMTP_PORT || 587);
  const user = process.env.SMTP_USER?.trim();
  const pass = process.env.SMTP_PASS?.trim();

  if (!user || !pass) {
    throw new Error("SMTP credentials (SMTP_USER / SMTP_PASS) are not configured.");
  }

  cachedTransporter = nodemailer.createTransport({
    host,
    port,
    secure: port === 465,
    auth: { user, pass },
  });

  return cachedTransporter;
}

export function isEmailConfigured(): boolean {
  return Boolean(process.env.SMTP_USER?.trim() && process.env.SMTP_PASS?.trim());
}

function getFromAddress(): string {
  return process.env.SMTP_FROM?.trim() || "Expecto <hello@expecto.online>";
}

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function wrapEmailLayout(title: string, bodyHtml: string): string {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(title)}</title>
</head>
<body style="margin:0;padding:0;background-color:#F2F2F7;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#1D1D1F;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="padding:32px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;background:#FFFFFF;border-radius:18px;border:1px solid #E5E5EA;overflow:hidden;box-shadow:0 4px 20px rgba(0,0,0,0.04);">
          <tr>
            <td style="padding:24px 28px;border-bottom:1px solid #F2F2F7;background:#161618;">
              <span style="font-size:18px;font-weight:700;color:#FFFFFF;letter-spacing:-0.02em;">Expecto</span>
              <span style="font-size:12px;font-weight:600;color:#0A84FF;margin-left:6px;text-transform:uppercase;letter-spacing:0.08em;">EduCRM</span>
            </td>
          </tr>
          <tr>
            <td style="padding:28px;">
              ${bodyHtml}
            </td>
          </tr>
          <tr>
            <td style="padding:18px 28px;background:#F9F9FB;border-top:1px solid #F2F2F7;font-size:12px;color:#8E8E93;text-align:center;">
              Expecto EduCRM · Coaching Institute Operating System<br/>
              Need help? Reply to <a href="mailto:hello@expecto.online" style="color:#007AFF;text-decoration:none;">hello@expecto.online</a>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

export async function sendOtpEmail(params: {
  to: string;
  otp: string;
  purpose: EmailOtpPurpose;
  name?: string;
}): Promise<void> {
  const purposeMeta: Record<
    EmailOtpPurpose,
    { subject: string; heading: string; intro: string }
  > = {
    signup: {
      subject: `${params.otp} is your Expecto EduCRM verification code`,
      heading: "Verify your email address",
      intro:
        "Use the 6-digit verification code below to complete your coaching institute registration on Expecto EduCRM.",
    },
    login: {
      subject: `${params.otp} is your Expecto EduCRM login code`,
      heading: "Login verification code",
      intro:
        "Someone is signing in to your Expecto EduCRM account. Enter this 6-digit code to continue:",
    },
    forgot_password: {
      subject: `${params.otp} — Reset your Expecto EduCRM password`,
      heading: "Reset your password",
      intro:
        "Use the 6-digit code below to reset your Expecto EduCRM password. If you didn't request this, you can safely ignore this email.",
    },
  };

  const meta = purposeMeta[params.purpose];
  const greeting = params.name ? `Hi ${escapeHtml(params.name)},` : "Hello,";

  const html = wrapEmailLayout(
    meta.subject,
    `
      <h1 style="margin:0 0 10px;font-size:22px;font-weight:700;color:#1D1D1F;letter-spacing:-0.02em;">${meta.heading}</h1>
      <p style="margin:0 0 18px;font-size:14px;line-height:1.55;color:#48484A;">
        ${greeting}<br/><br/>
        ${meta.intro}
      </p>
      <div style="margin:22px 0;padding:18px;background:#F2F2F7;border-radius:14px;text-align:center;border:1px solid #E5E5EA;">
        <span style="font-family:ui-monospace,'SF Mono',Consolas,monospace;font-size:32px;font-weight:700;letter-spacing:8px;color:#007AFF;">${escapeHtml(params.otp)}</span>
      </div>
      <p style="margin:0;font-size:12.5px;color:#8E8E93;line-height:1.5;">
        This code expires in <strong>10 minutes</strong>. Never share this OTP with anyone — Expecto team will never ask for it.
      </p>
    `
  );

  const transporter = getSmtpTransporter();
  await transporter.sendMail({
    from: getFromAddress(),
    to: params.to,
    subject: meta.subject,
    html,
  });

  logger.info("OTP email sent", { purpose: params.purpose });
}

export async function sendPaymentReceiptEmail(params: {
  to: string;
  instituteName: string;
  planName: string;
  billingCycle: "monthly" | "annual";
  amountPaid: number;
  transactionId: string;
  paidAt: Date;
  validTill: Date;
  features: string[];
}): Promise<void> {
  const paidDateStr = params.paidAt.toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
  const validTillStr = params.validTill.toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });

  const featuresHtml = params.features
    .map(
      (f) =>
        `<li style="margin:6px 0;font-size:13.5px;color:#1D1D1F;">✓ &nbsp;${escapeHtml(f)}</li>`
    )
    .join("");

  const subject = `Payment Receipt: ${params.planName} Plan Activated — Expecto EduCRM`;
  const html = wrapEmailLayout(
    subject,
    `
      <div style="display:inline-block;padding:4px 10px;border-radius:999px;background:rgba(52,199,89,0.12);color:#248A3D;font-size:12px;font-weight:600;margin-bottom:12px;">
        Payment Successful
      </div>
      <h1 style="margin:0 0 8px;font-size:22px;font-weight:700;color:#1D1D1F;letter-spacing:-0.02em;">
        Thank you, ${escapeHtml(params.instituteName)}!
      </h1>
      <p style="margin:0 0 20px;font-size:14px;color:#48484A;line-height:1.5;">
        Your <strong>${escapeHtml(params.planName)} (${escapeHtml(params.billingCycle)})</strong> subscription has been activated. Here is your official payment receipt:
      </p>

      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#F9F9FB;border:1px solid #E5E5EA;border-radius:14px;margin-bottom:20px;">
        <tr>
          <td style="padding:12px 16px;font-size:13px;color:#8E8E93;border-bottom:1px solid #E5E5EA;">Plan</td>
          <td align="right" style="padding:12px 16px;font-size:13px;font-weight:600;color:#1D1D1F;border-bottom:1px solid #E5E5EA;">${escapeHtml(params.planName)} (${escapeHtml(params.billingCycle)})</td>
        </tr>
        <tr>
          <td style="padding:12px 16px;font-size:13px;color:#8E8E93;border-bottom:1px solid #E5E5EA;">Amount Paid</td>
          <td align="right" style="padding:12px 16px;font-size:15px;font-weight:700;color:#007AFF;border-bottom:1px solid #E5E5EA;">₹${params.amountPaid.toLocaleString("en-IN")}</td>
        </tr>
        <tr>
          <td style="padding:12px 16px;font-size:13px;color:#8E8E93;border-bottom:1px solid #E5E5EA;">Transaction / Ref ID</td>
          <td align="right" style="padding:12px 16px;font-size:12.5px;font-family:ui-monospace,monospace;color:#1D1D1F;border-bottom:1px solid #E5E5EA;">${escapeHtml(params.transactionId)}</td>
        </tr>
        <tr>
          <td style="padding:12px 16px;font-size:13px;color:#8E8E93;border-bottom:1px solid #E5E5EA;">Payment Date</td>
          <td align="right" style="padding:12px 16px;font-size:13px;color:#1D1D1F;border-bottom:1px solid #E5E5EA;">${escapeHtml(paidDateStr)}</td>
        </tr>
        <tr>
          <td style="padding:12px 16px;font-size:13px;color:#8E8E93;">Valid Till (Expiry Date)</td>
          <td align="right" style="padding:12px 16px;font-size:13px;font-weight:700;color:#248A3D;">${escapeHtml(validTillStr)}</td>
        </tr>
      </table>

      <h3 style="margin:0 0 8px;font-size:14px;font-weight:700;color:#1D1D1F;">Features Unlocked in Your Plan:</h3>
      <ul style="margin:0;padding:0;list-style:none;">
        ${featuresHtml}
      </ul>
    `
  );

  const transporter = getSmtpTransporter();
  await transporter.sendMail({
    from: getFromAddress(),
    to: params.to,
    subject,
    html,
  });

  logger.info("Payment receipt email sent", { planName: params.planName });
}

export async function sendFreeTrialEmail(params: {
  to: string;
  instituteName: string;
  validTill: Date;
  features: string[];
}): Promise<void> {
  const validTillStr = params.validTill.toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });

  const featuresHtml = params.features
    .map(
      (f) =>
        `<li style="margin:6px 0;font-size:13.5px;color:#1D1D1F;">✓ &nbsp;${escapeHtml(f)}</li>`
    )
    .join("");

  const subject = `Your 7-Day Free Trial is Active — Expecto EduCRM`;
  const html = wrapEmailLayout(
    subject,
    `
      <div style="display:inline-block;padding:4px 10px;border-radius:999px;background:rgba(0,122,255,0.12);color:#007AFF;font-size:12px;font-weight:600;margin-bottom:12px;">
        7-Day Free Trial Active
      </div>
      <h1 style="margin:0 0 8px;font-size:22px;font-weight:700;color:#1D1D1F;letter-spacing:-0.02em;">
        Welcome, ${escapeHtml(params.instituteName)}!
      </h1>
      <p style="margin:0 0 18px;font-size:14px;color:#48484A;line-height:1.5;">
        Your <strong>7-Day Free Trial</strong> on Expecto EduCRM is now active and valid until <strong>${escapeHtml(validTillStr)}</strong>.
      </p>

      <h3 style="margin:0 0 8px;font-size:14px;font-weight:700;color:#1D1D1F;">Included in Your Free Trial:</h3>
      <ul style="margin:0 0 18px;padding:0;list-style:none;">
        ${featuresHtml}
      </ul>

      <p style="margin:0;font-size:13px;color:#8E8E93;line-height:1.5;">
        You can upgrade anytime from <strong>Settings → Billing</strong> to unlock Tests &amp; Results, Study Materials, WhatsApp Alerts, and QR ID Cards.
      </p>
    `
  );

  const transporter = getSmtpTransporter();
  await transporter.sendMail({
    from: getFromAddress(),
    to: params.to,
    subject,
    html,
  });

  logger.info("Free trial activation email sent");
}
