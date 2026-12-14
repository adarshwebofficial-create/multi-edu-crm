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
  if (!user || !pass) throw new Error("SMTP credentials (SMTP_USER / SMTP_PASS) are not configured.");
  cachedTransporter = nodemailer.createTransport({ host, port, secure: port === 465, auth: { user, pass } });
  return cachedTransporter;
}

export function isEmailConfigured(): boolean {
  return Boolean(process.env.SMTP_USER?.trim() && process.env.SMTP_PASS?.trim());
}

function getFromAddress(): string {
  return process.env.SMTP_FROM?.trim() || "Expecto <hello@expecto.online>";
}

function escapeHtml(str: string): string {
  return str.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/\"/g, "&quot;").replace(/'/g, "&#39;");
}

function appUrl(path = ""): string {
  const base = process.env.NEXT_PUBLIC_APP_URL?.trim()?.replace(/\/$/, "");
  return base ? `${base}${path}` : "";
}

/** Table based, inline-styled markup keeps the visual system reliable in Gmail and Outlook. */
function wrapEmailLayout(title: string, bodyHtml: string, preheader: string): string {
  const safeTitle = escapeHtml(title);
  return `<!DOCTYPE html>
<html lang="en"><head><meta charset="UTF-8"/><meta name="viewport" content="width=device-width, initial-scale=1.0"/><meta name="x-apple-disable-message-reformatting"/><title>${safeTitle}</title></head>
<body style="margin:0;padding:0;background:#f2f4f8;color:#172033;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Arial,sans-serif;-webkit-font-smoothing:antialiased;">
  <div style="display:none;font-size:1px;color:#f2f4f8;line-height:1px;max-height:0;max-width:0;opacity:0;overflow:hidden;">${escapeHtml(preheader)}&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;</div>
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background:#f2f4f8;"><tr><td align="center" style="padding:36px 14px;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width:600px;background:#ffffff;border:1px solid #e5e9f0;border-radius:18px;overflow:hidden;">
      <tr><td style="padding:23px 30px;background:#111827;border-bottom:3px solid #d6ae68;">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0"><tr>
          <td valign="middle" style="width:42px;"><table role="presentation" cellspacing="0" cellpadding="0" border="0"><tr><td align="center" valign="middle" style="width:36px;height:36px;border:1px solid #d6ae68;border-radius:11px;color:#f4d594;font-size:17px;font-weight:700;">E</td></tr></table></td>
          <td valign="middle" style="padding-left:11px;"><div style="font-size:17px;font-weight:700;letter-spacing:-.3px;color:#ffffff;">Expecto</div><div style="margin-top:2px;font-size:10px;font-weight:700;letter-spacing:2px;text-transform:uppercase;color:#d6ae68;">EduCRM</div></td>
          <td align="right" valign="middle" style="font-size:10px;letter-spacing:1.1px;text-transform:uppercase;color:#aab3c2;">INSTITUTE OPERATIONS</td>
        </tr></table>
      </td></tr>
      <tr><td style="padding:36px 38px 34px;">${bodyHtml}</td></tr>
      <tr><td style="padding:20px 30px;background:#f8f9fb;border-top:1px solid #e9edf3;text-align:center;">
        <div style="font-size:11px;line-height:1.7;color:#738096;">A clearer way to run your institute.<br/>Need a hand? <a href="mailto:hello@expecto.online" style="color:#425c7e;text-decoration:underline;">hello@expecto.online</a></div>
        <div style="margin-top:9px;font-size:10px;color:#9aa4b3;">© Expecto EduCRM · Coaching Institute Operating System</div>
      </td></tr>
    </table>
    <div style="padding:14px 10px 0;font-size:10px;line-height:1.5;color:#99a2af;text-align:center;">This email was sent by Expecto EduCRM. Please keep account codes and payment details private.</div>
  </td></tr></table>
</body></html>`;
}

function eyebrow(label: string, color = "#a47732"): string {
  return `<div style="margin-bottom:13px;font-size:10px;font-weight:700;letter-spacing:1.7px;text-transform:uppercase;color:${color};">${label}</div>`;
}

function button(label: string, href: string, color = "#18253b"): string {
  if (!href) return "";
  return `<table role="presentation" cellspacing="0" cellpadding="0" border="0" style="margin:24px 0 0;"><tr><td align="center" bgcolor="${color}" style="border-radius:9px;"><a href="${escapeHtml(href)}" style="display:inline-block;padding:13px 21px;border:1px solid ${color};border-radius:9px;color:#ffffff;text-decoration:none;font-size:13px;font-weight:700;">${label} &nbsp;→</a></td></tr></table>`;
}

export async function sendOtpEmail(params: { to: string; otp: string; purpose: EmailOtpPurpose; name?: string }): Promise<void> {
  const purposeMeta: Record<EmailOtpPurpose, { subject: string; eyebrow: string; heading: string; intro: string; preheader: string }> = {
    signup: { subject: `${params.otp} is your Expecto EduCRM verification code`, eyebrow: "Account verification", heading: "Your institute starts here.", intro: "Enter this one-time code to verify your email and finish setting up your Expecto account.", preheader: "Your one-time code to complete your Expecto account setup." },
    login: { subject: `${params.otp} is your Expecto EduCRM login code`, eyebrow: "Secure sign in", heading: "Your sign-in code is ready.", intro: "Use this one-time code to securely continue to your Expecto EduCRM account.", preheader: "Use this one-time code to sign in to Expecto EduCRM." },
    forgot_password: { subject: `${params.otp} — Reset your Expecto EduCRM password`, eyebrow: "Account security", heading: "Let’s get you back in.", intro: "Use this one-time code to reset your Expecto EduCRM password. If you didn’t request a reset, you can ignore this email.", preheader: "Your one-time password reset code. It expires in 10 minutes." },
  };
  const meta = purposeMeta[params.purpose];
  const greeting = params.name ? `Hi ${escapeHtml(params.name)},` : "Hello,";
  const body = `${eyebrow(meta.eyebrow)}<h1 style="margin:0 0 12px;font-size:27px;line-height:1.2;letter-spacing:-.7px;color:#172033;">${meta.heading}</h1><p style="margin:0 0 8px;font-size:14px;line-height:1.65;color:#536176;">${greeting}</p><p style="margin:0;font-size:14px;line-height:1.65;color:#536176;">${meta.intro}</p>
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin:25px 0 20px;background:#f7f8fa;border:1px solid #e6eaf0;border-radius:13px;"><tr><td align="center" style="padding:21px 12px 19px;"><div style="margin-bottom:9px;font-size:9px;font-weight:700;letter-spacing:1.8px;text-transform:uppercase;color:#8792a2;">ONE-TIME CODE</div><div style="font-family:'Courier New',monospace;font-size:32px;font-weight:700;letter-spacing:9px;color:#18253b;">${escapeHtml(params.otp)}</div></td></tr></table>
    <table role="presentation" cellspacing="0" cellpadding="0" border="0"><tr><td valign="top" style="padding:0 10px 0 0;color:#a47732;font-size:15px;">●</td><td style="font-size:12px;line-height:1.6;color:#788498;">This code expires in <strong style="color:#36445a;">10 minutes</strong>. For your security, never share it. Expecto will never ask you for this code.</td></tr></table>`;
  const html = wrapEmailLayout(meta.subject, body, meta.preheader);
  await getSmtpTransporter().sendMail({ from: getFromAddress(), to: params.to, subject: meta.subject, html });
  logger.info("OTP email sent", { purpose: params.purpose });
}

export async function sendPaymentReceiptEmail(params: { to: string; instituteName: string; planName: string; billingCycle: "monthly" | "annual"; amountPaid: number; transactionId: string; paidAt: Date; validTill: Date; features: string[] }): Promise<void> {
  const paidDateStr = params.paidAt.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
  const validTillStr = params.validTill.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
  const subject = `Payment confirmed · ${params.planName} · Expecto EduCRM`;
  const rows = [
    ["PLAN", escapeHtml(params.planName)],
    ["BILLING CYCLE", escapeHtml(params.billingCycle === "annual" ? "Annual" : "Monthly")],
    ["TRANSACTION ID", escapeHtml(params.transactionId)],
    ["ACTIVE FROM", `${escapeHtml(paidDateStr)} <span style="color:#9aa4b3;">to</span> <strong style="color:#237a57;">${escapeHtml(validTillStr)}</strong>`],
  ].map(([label, value], index) => `<tr><td style="padding:12px 15px;${index ? "border-top:1px solid #e9edf2;" : ""}font-size:10px;letter-spacing:.7px;color:#7b8798;">${label}</td><td align="right" style="padding:12px 15px;${index ? "border-top:1px solid #e9edf2;" : ""}font-size:12px;font-weight:600;color:#26344a;">${value}</td></tr>`).join("");
  const features = params.features.slice(0, 4).map((feature) => `<tr><td valign="top" style="padding:5px 8px 5px 0;color:#a47732;font-size:13px;">✓</td><td style="padding:5px 12px 5px 0;font-size:12px;line-height:1.45;color:#536176;">${escapeHtml(feature)}</td></tr>`).join("");
  const body = `${eyebrow("Payment receipt", "#237a57")}<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin:0 0 20px;"><tr><td valign="top"><h1 style="margin:0 0 7px;font-size:27px;line-height:1.2;letter-spacing:-.7px;color:#172033;">Payment confirmed.</h1><p style="margin:0;font-size:14px;color:#536176;line-height:1.5;">${escapeHtml(params.instituteName)} · ${escapeHtml(params.planName)}</p></td><td align="right" valign="top" style="padding-left:10px;"><span style="display:inline-block;padding:6px 9px;border-radius:20px;background:#edf7f1;color:#237a57;font-size:10px;font-weight:700;">ACTIVE</span></td></tr></table>
    <p style="margin:0 0 18px;font-size:13px;line-height:1.6;color:#536176;">Thank you for choosing Expecto. Your subscription is active, and your payment details are below.</p>
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin-bottom:18px;background:#f8f9fb;border:1px solid #e6eaf0;border-radius:12px;overflow:hidden;"><tr><td colspan="2" style="padding:17px 15px 14px;border-bottom:1px solid #e9edf2;"><div style="font-size:9px;font-weight:700;letter-spacing:1.1px;color:#7b8798;">AMOUNT PAID</div><div style="margin-top:5px;font-size:30px;font-weight:700;letter-spacing:-.7px;color:#172033;">₹${params.amountPaid.toLocaleString("en-IN")}</div></td></tr>${rows}</table>
    ${features ? `<div style="margin:0 0 8px;font-size:12px;font-weight:700;color:#26344a;">Included with your plan</div><table role="presentation" cellspacing="0" cellpadding="0" border="0" style="margin-bottom:8px;">${features}</table>` : ""}
    ${button("Open your dashboard", appUrl("/dashboard"))}`;
  const html = wrapEmailLayout(subject, body, `Payment confirmed for ${params.planName}. Your subscription is active.`);
  await getSmtpTransporter().sendMail({ from: getFromAddress(), to: params.to, subject, html });
  logger.info("Payment receipt email sent", { planName: params.planName });
}

export async function sendPaymentRejectionEmail(params: { to: string; instituteName: string; planName: string; billingCycle: "monthly" | "annual"; amountPaid: number; utrNumber: string; rejectionReason: string }): Promise<void> {
  const subject = "Action needed: payment could not be verified · Expecto EduCRM";
  const body = `${eyebrow("Payment update", "#a45b45")}<h1 style="margin:0 0 11px;font-size:26px;line-height:1.25;letter-spacing:-.6px;color:#172033;">We couldn’t verify this payment.</h1><p style="margin:0 0 19px;font-size:14px;line-height:1.65;color:#536176;">Hi ${escapeHtml(params.instituteName)}, we couldn’t match your submitted payment to our records. Review the details below, then submit it again with the correct reference number. No subscription payment was applied.</p>
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin-bottom:16px;background:#f8f9fb;border:1px solid #e6eaf0;border-radius:12px;"><tr><td style="padding:12px 15px;border-bottom:1px solid #e9edf2;font-size:11px;color:#7b8798;">Plan</td><td align="right" style="padding:12px 15px;border-bottom:1px solid #e9edf2;font-size:12px;font-weight:600;color:#26344a;">${escapeHtml(params.planName)} · ${escapeHtml(params.billingCycle)}</td></tr><tr><td style="padding:12px 15px;border-bottom:1px solid #e9edf2;font-size:11px;color:#7b8798;">Amount submitted</td><td align="right" style="padding:12px 15px;border-bottom:1px solid #e9edf2;font-size:13px;font-weight:700;color:#26344a;">₹${params.amountPaid.toLocaleString("en-IN")}</td></tr><tr><td style="padding:12px 15px;font-size:11px;color:#7b8798;">Reference ID</td><td align="right" style="padding:12px 15px;font-family:'Courier New',monospace;font-size:11px;color:#26344a;">${escapeHtml(params.utrNumber)}</td></tr></table>
    <div style="padding:13px 15px;border-left:3px solid #c17d5d;background:#fbf6f3;border-radius:0 8px 8px 0;"><div style="margin-bottom:4px;font-size:9px;font-weight:700;letter-spacing:1px;text-transform:uppercase;color:#9a624c;">Review note</div><div style="font-size:12px;line-height:1.55;color:#684b40;">${escapeHtml(params.rejectionReason)}</div></div>
    <p style="margin:16px 0 0;font-size:12px;line-height:1.6;color:#788498;">Please check the 12-digit UTR/reference number on your UPI receipt before resubmitting. Need help? Reply to this email and our team will assist.</p>${button("Review subscription payment", appUrl("/subscribe"), "#8d543e")}`;
  const html = wrapEmailLayout(subject, body, "Your payment submission needs a quick review. See the details and next step inside.");
  await getSmtpTransporter().sendMail({ from: getFromAddress(), to: params.to, subject, html });
  logger.info("Payment rejection email sent", { planName: params.planName });
}

export async function sendFreeTrialEmail(params: { to: string; instituteName: string; validTill: Date; features: string[] }): Promise<void> {
  const validTillStr = params.validTill.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
  const subject = "Your Expecto 7-day trial is ready";
  const features = params.features.slice(0, 6).map((feature) => `<tr><td valign="top" style="padding:5px 8px 5px 0;color:#a47732;font-size:13px;">✓</td><td style="padding:5px 12px 5px 0;font-size:12px;line-height:1.45;color:#536176;">${escapeHtml(feature)}</td></tr>`).join("");
  const body = `${eyebrow("Your trial is live")}<h1 style="margin:0 0 11px;font-size:27px;line-height:1.2;letter-spacing:-.7px;color:#172033;">Welcome to a more organised institute.</h1><p style="margin:0 0 20px;font-size:14px;line-height:1.65;color:#536176;">${escapeHtml(params.instituteName)} is ready to get started. Your 7-day Expecto EduCRM trial is active through <strong style="color:#26344a;">${escapeHtml(validTillStr)}</strong>.</p>
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin-bottom:20px;background:#f8f9fb;border:1px solid #e6eaf0;border-radius:12px;"><tr><td style="padding:15px 16px;"><div style="font-size:9px;font-weight:700;letter-spacing:1px;color:#7b8798;">YOUR FIRST WEEK</div><div style="margin-top:6px;font-size:15px;font-weight:700;color:#26344a;">Everything in one clear workspace.</div><div style="margin-top:5px;font-size:12px;color:#788498;">Students, batches, fees and daily operations.</div></td></tr></table>
    ${features ? `<div style="margin:0 0 8px;font-size:12px;font-weight:700;color:#26344a;">Ready for you</div><table role="presentation" cellspacing="0" cellpadding="0" border="0" style="margin-bottom:9px;">${features}</table>` : ""}<p style="margin:14px 0 0;font-size:12px;line-height:1.6;color:#788498;">Explore at your own pace. You can review plans any time from Settings → Billing.</p>${button("Set up your institute", appUrl("/dashboard"))}`;
  const html = wrapEmailLayout(subject, body, `Your 7-day Expecto trial is active through ${validTillStr}.`);
  await getSmtpTransporter().sendMail({ from: getFromAddress(), to: params.to, subject, html });
  logger.info("Free trial activation email sent");
}
