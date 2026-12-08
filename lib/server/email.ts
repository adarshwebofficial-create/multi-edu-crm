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
  const appUrl = process.env.NEXT_PUBLIC_APP_URL?.trim();
  const logoHtml = appUrl
    ? `<img src="${appUrl}/logo.png" alt="Expecto EduCRM" style="height:36px;max-height:36px;display:block;border:0;outline:none;" />`
    : "";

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
              ${logoHtml}
              <span style="font-size:18px;font-weight:700;color:#FFFFFF;letter-spacing:-0.02em;${logoHtml ? "display:block;margin-top:8px;" : ""}">Expecto</span>
              <span style="font-size:12px;font-weight:600;color:#0A84FF;margin-left:6px;text-transform:uppercase;letter-spacing:0.08em;${logoHtml ? "display:block;margin-top:2px;margin-left:0;" : ""}">EduCRM</span>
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

  const subject = `Payment Receipt: ${params.planName} Plan Activated — Expecto EduCRM`;

  const featureRows: string[] = [];
  const features = params.features.slice(0, 4);
  for (let i = 0; i < features.length; i += 2) {
    const left = features[i];
    const right = features[i + 1];
    featureRows.push(`
        <tr>
          <td style="padding:8px 8px 8px 0;font-size:13.5px;color:#1D1D1F;line-height:1.4;width:50%;">✓ &nbsp;${escapeHtml(left)}</td>
          <td style="padding:8px 8px 8px 0;font-size:13.5px;color:#1D1D1F;line-height:1.4;width:50%;">${right ? `✓ &nbsp;${escapeHtml(right)}` : ""}</td>
        </tr>`);
  }
  const featuresGridHtml = featureRows.join("");

  const html = wrapEmailLayout(
    subject,
    `
      <div style="text-align:center;margin-bottom:18px;">
        <span style="display:inline-block;padding:4px 14px;border-radius:999px;background:#161618;color:#FFFFFF;font-size:11px;font-weight:700;letter-spacing:0.12em;text-transform:uppercase;">Payment Receipt</span>
      </div>

      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin:0 0 18px;">
        <tr>
          <td style="width:72px;vertical-align:top;">
            <table role="presentation" cellspacing="0" cellpadding="0">
              <tr>
                <td align="center" valign="middle" style="width:56px;height:56px;border-radius:50%;background:#E8F7EE;color:#1B9E4B;font-size:26px;font-weight:700;">✓</td>
              </tr>
            </table>
          </td>
          <td style="vertical-align:middle;padding-left:14px;">
            <h1 style="margin:0 0 4px;font-size:24px;font-weight:700;color:#1D1D1F;letter-spacing:-0.02em;">Payment Successful</h1>
            <p style="margin:0;font-size:14px;font-weight:600;color:#0A84FF;">${escapeHtml(params.instituteName)}</p>
          </td>
        </tr>
      </table>

      <p style="margin:0 0 20px;font-size:14px;color:#48484A;line-height:1.5;">
        Your <strong>${escapeHtml(params.planName)}</strong> subscription is now active. Here is your official receipt:
      </p>

      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#F9F9FB;border:1px solid #E5E5EA;border-radius:14px;margin-bottom:20px;">
        <tr>
          <td style="padding:16px 18px;border-bottom:1px solid #E5E5EA;">
            <div style="font-size:11px;font-weight:600;color:#8E8E93;text-transform:uppercase;letter-spacing:0.08em;margin-bottom:4px;">Plan</div>
            <div style="font-size:15px;font-weight:700;color:#1D1D1F;">${escapeHtml(params.planName)}</div>
          </td>
        </tr>
        <tr>
          <td style="padding:16px 18px;border-bottom:1px solid #E5E5EA;">
            <div style="font-size:11px;font-weight:600;color:#8E8E93;text-transform:uppercase;letter-spacing:0.08em;margin-bottom:4px;">Amount Paid</div>
            <div style="font-size:34px;font-weight:700;color:#0A84FF;line-height:1.1;">₹${params.amountPaid.toLocaleString("en-IN")}</div>
          </td>
        </tr>
        <tr>
          <td style="padding:14px 18px;border-bottom:1px solid #E5E5EA;">
            <div style="font-size:11px;font-weight:600;color:#8E8E93;text-transform:uppercase;letter-spacing:0.08em;margin-bottom:6px;">Transaction ID</div>
            <span style="display:inline-block;padding:4px 10px;background:#F2F2F7;border-radius:8px;font-family:monospace;font-size:13px;color:#48484A;">${escapeHtml(params.transactionId)}</span>
          </td>
        </tr>
        <tr>
          <td style="padding:14px 18px;border-bottom:1px solid #E5E5EA;">
            <table role="presentation" width="100%" cellspacing="0" cellpadding="0">
              <tr>
                <td style="font-size:12px;color:#8E8E93;vertical-align:middle;width:90px;">Validity</td>
                <td style="font-size:13px;font-weight:600;color:#1D1D1F;vertical-align:middle;">${escapeHtml(paidDateStr)} <span style="color:#8E8E93;">→</span> <strong style="color:#1B9E4B;">${escapeHtml(validTillStr)}</strong></td>
              </tr>
            </table>
          </td>
        </tr>
        <tr>
          <td style="padding:14px 18px;">
            <table role="presentation" width="100%" cellspacing="0" cellpadding="0">
              <tr>
                <td style="font-size:12px;color:#8E8E93;vertical-align:middle;width:90px;">Billing Cycle</td>
                <td style="font-size:13px;font-weight:600;color:#1D1D1F;vertical-align:middle;text-transform:capitalize;">${escapeHtml(params.billingCycle)}</td>
              </tr>
            </table>
          </td>
        </tr>
      </table>

      <h3 style="margin:0 0 8px;font-size:14px;font-weight:700;color:#1D1D1F;">What you unlock:</h3>
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin:0 0 24px;">
        ${featuresGridHtml}
      </table>

      <table role="presentation" cellspacing="0" cellpadding="0" style="margin:0 auto;">
        <tr>
          <td style="border-radius:10px;background:#0A84FF;text-align:center;">
            <a href="${process.env.NEXT_PUBLIC_APP_URL}/dashboard" style="display:inline-block;padding:12px 24px;font-size:14px;font-weight:700;color:#FFFFFF;text-decoration:none;border-radius:10px;">
              Go to Dashboard →
            </a>
          </td>
        </tr>
      </table>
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

export async function sendPaymentRejectionEmail(params: {
  to: string;
  instituteName: string;
  planName: string;
  billingCycle: "monthly" | "annual";
  amountPaid: number;
  utrNumber: string;
  rejectionReason: string;
}): Promise<void> {
  const subject = `Payment Not Verified — Action Needed — Expecto EduCRM`;
  const html = wrapEmailLayout(
    subject,
    `
      <div style="display:inline-block;padding:4px 10px;border-radius:999px;background:rgba(180,67,45,0.12);color:#B3432D;font-size:12px;font-weight:600;margin-bottom:12px;">
        Payment Not Verified
      </div>
      <h1 style="margin:0 0 8px;font-size:22px;font-weight:700;color:#1D1D1F;letter-spacing:-0.02em;">
        We couldn't verify your payment, ${escapeHtml(params.instituteName)}
      </h1>
      <p style="margin:0 0 20px;font-size:14px;color:#48484A;line-height:1.5;">
        Your <strong>${escapeHtml(params.planName)} (${escapeHtml(params.billingCycle)})</strong> payment submission
        could not be verified against our bank statement. No amount was deducted from your subscription —
        you can resubmit your payment right away.
      </p>

      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#F9F9FB;border:1px solid #E5E5EA;border-radius:14px;margin-bottom:20px;">
        <tr>
          <td style="padding:12px 16px;font-size:13px;color:#8E8E93;border-bottom:1px solid #E5E5EA;">Plan</td>
          <td align="right" style="padding:12px 16px;font-size:13px;font-weight:600;color:#1D1D1F;border-bottom:1px solid #E5E5EA;">${escapeHtml(params.planName)} (${escapeHtml(params.billingCycle)})</td>
        </tr>
        <tr>
          <td style="padding:12px 16px;font-size:13px;color:#8E8E93;border-bottom:1px solid #E5E5EA;">Amount</td>
          <td align="right" style="padding:12px 16px;font-size:15px;font-weight:700;color:#B45309;border-bottom:1px solid #E5E5EA;">₹${params.amountPaid.toLocaleString("en-IN")}</td>
        </tr>
        <tr>
          <td style="padding:12px 16px;font-size:13px;color:#8E8E93;">UTR / Reference ID</td>
          <td align="right" style="padding:12px 16px;font-size:12.5px;font-family:ui-monospace,monospace;color:#1D1D1F;">${escapeHtml(params.utrNumber)}</td>
        </tr>
      </table>

      <p style="margin:0 0 8px;font-size:13px;color:#48484A;line-height:1.5;">
        <strong style="color:#B45309;">Reason:</strong>
        <strong style="color:#B3432D;">${escapeHtml(params.rejectionReason)}</strong>
      </p>

      <table role="presentation" cellspacing="0" cellpadding="0" style="margin:24px auto 0;">
        <tr>
          <td style="border-radius:12px;background:#B45309;text-align:center;">
            <a href="${process.env.NEXT_PUBLIC_APP_URL}/subscribe" style="display:inline-block;padding:13px 28px;font-size:14px;font-weight:700;color:#FFFFFF;text-decoration:none;border-radius:12px;">
              Submit New Payment
            </a>
          </td>
        </tr>
      </table>

      <p style="margin:18px 0 0;font-size:12px;color:#8E8E93;line-height:1.5;text-align:center;">
        Please re-check the 12-digit UTR number on your UPI payment receipt before resubmitting.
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

  logger.info("Payment rejection email sent", { planName: params.planName });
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
