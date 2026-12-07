# Implementation Plan: Production Email Service Setup

## Overview
Configure production-ready email service using Brevo (formerly Sendinblue) SMTP for Expecto EDU CRM. The email service (`lib/server/email.ts`) is already complete with nodemailer integration. This plan focuses on documentation, configuration, and verification.

---

## Implementation Steps

- [ ] 1. **Update `.env.example` with SMTP configuration section**
      
      Add a complete SMTP section to `.env.example` with all 5 required environment variables and comprehensive setup instructions.
      
      **Files:** `c:\Users\Adarsh\Desktop\agency\multi-edu-crm\expecto-edu-crm\.env.example`
      
      **Changes:**
      - Add new section titled "Email / SMTP (Production Required)" after the Upstash Redis section
      - Include variables: `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM`
      - Add comments explaining Brevo setup (smtp-relay.brevo.com is default, free tier gives 300 emails/day)
      - Provide instructions for getting Brevo SMTP credentials
      - Explain that SMTP_HOST defaults to `smtp-relay.brevo.com` and SMTP_PORT defaults to `587` if not set
      - Note that emails silently fail if SMTP_USER and SMTP_PASS are not configured
      
      **Verify:** Run `git diff .env.example` and confirm all 5 variables are present with clear documentation

---

- [ ] 2. **Create comprehensive email setup guide**
      
      Write a step-by-step guide for setting up Brevo SMTP credentials and configuring DNS records for production email delivery.
      
      **Files:** `c:\Users\Adarsh\Desktop\agency\multi-edu-crm\expecto-edu-crm\.agents\tasks\email-setup-guide.md`
      
      **Content must include:**
      - **Part 1: Create Brevo Account & Get SMTP Credentials** (with exact navigation steps: dashboard → Settings → SMTP & API → SMTP)
      - **Part 2: Configure Environment Variables** (exact variable names and example values for local and Vercel)
      - **Part 3: DNS Configuration for Production Domain (expecto.online)** (SPF and DKIM records with Brevo-specific values)
      - **Part 4: Test the Setup** (use forgot password flow to verify OTP delivery)
      - **Part 5: Monitor & Upgrade** (daily limits: 300/day on free tier, upgrade path for higher volume)
      - **Troubleshooting section** (common issues: wrong credentials, missing DNS records, rate limits)
      
      **Verify:** Read the file and confirm all steps are actionable with specific paths/values, not generic instructions

---

- [ ] 3. **Create Vercel environment variables checklist**
      
      Compile a complete checklist of ALL environment variables that must be configured in Vercel dashboard for production deployment.
      
      **Files:** `c:\Users\Adarsh\Desktop\agency\multi-edu-crm\expecto-edu-crm\.agents\tasks\vercel-env-checklist.md`
      
      **Content must include:**
      - **Critical (Required):** `MONGODB_URI`, `AUTH_SECRET`, `NEXT_PUBLIC_APP_URL`, `NODE_ENV`
      - **Email (Production Required):** `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM` (note: `SMTP_HOST` and `SMTP_PORT` optional, have defaults)
      - **Payment Gateway (If using paid plans):** `CASHFREE_APP_ID`, `CASHFREE_SECRET_KEY`, `CASHFREE_ENV`
      - **Rate Limiting (Recommended for Production):** `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN`
      - **Media Upload (If using Cloudinary):** `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`
      - **Super Admin (Optional):** `SUPER_ADMIN_SECRET`
      - Exact instructions for setting variables in Vercel: Settings → Environment Variables → Production environment
      - Security note: Never commit these values to git, never expose in client-side code
      
      **Verify:** Count all variables — should list 15+ total variables across all categories with clear priority labels (Required/Recommended/Optional)

---

- [ ] 4. **Verify email service implementation is complete**
      
      Review `lib/server/email.ts` to confirm all email functions are production-ready and match the documented environment variable names.
      
      **Files:** `c:\Users\Adarsh\Desktop\agency\multi-edu-crm\expecto-edu-crm\lib\server\email.ts`
      
      **Checks:**
      - Confirm `getSmtpTransporter()` reads `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS` from `process.env`
      - Confirm `getFromAddress()` reads `SMTP_FROM` with fallback to `"Expecto <hello@expecto.online>"`
      - Confirm `isEmailConfigured()` checks for `SMTP_USER` and `SMTP_PASS` presence
      - Verify default host is `smtp-relay.brevo.com` and default port is `587`
      - Confirm all 3 email functions exist: `sendOtpEmail`, `sendPaymentReceiptEmail`, `sendFreeTrialEmail`
      - Verify nodemailer is listed in package.json dependencies (version 10.6.3)
      
      **Verify:** Run `node -e "console.log(require('./package.json').dependencies.nodemailer)"` and confirm version exists. Read `lib/server/email.ts` and check all 5 environment variables match `.env.example` exactly.

---

- [ ] 5. **Document email usage patterns in codebase**
      
      Create a quick reference showing where each email function is called in the codebase.
      
      **Files:** Add section to `c:\Users\Adarsh\Desktop\agency\multi-edu-crm\expecto-edu-crm\.agents\tasks\email-setup-guide.md`
      
      **Content to append:**
      - **Email Functions Usage Map:**
        - `sendOtpEmail`: Called by `lib/server/otp.ts` → `issueEmailOtp()` for signup, login, forgot-password flows
        - `sendPaymentReceiptEmail`: Called by `lib/server/cashfree.ts` after payment webhook verification, and by super admin manual payment approval (`app/api/super-admin/payments/[id]/route.ts`)
        - `sendFreeTrialEmail`: Called by `app/api/subscription/route.ts` when activating free trial
      - Note: All email sends are wrapped with `isEmailConfigured()` checks — missing credentials cause silent failure (no errors thrown)
      - API endpoints that use email: `/api/auth/signup`, `/api/auth/login`, `/api/auth/forgot-password`, `/api/subscription` (free trial), `/api/subscription/cashfree/webhook` (payment receipt)
      
      **Verify:** Grep for `sendOtpEmail|sendPaymentReceiptEmail|sendFreeTrialEmail` in `**/*.ts` files (excluding node_modules) and confirm all 5 call sites match the documentation

---

## Design Decisions

### Decision 1: Use Brevo (Sendinblue) as the email provider
**Rationale:** The code already defaults to `smtp-relay.brevo.com`. Brevo is the optimal choice because:
- Free tier provides 300 emails/day (sufficient for small-to-medium coaching institutes)
- Works seamlessly with Vercel's serverless architecture (no persistent connections needed)
- Simple SMTP authentication (no complex AWS IAM policies)
- Easy SPF/DKIM setup for custom domain (expecto.online)
- Upgrade path available when volume exceeds free tier

**Alternatives considered:** SendGrid (more complex setup), AWS SES (requires IAM configuration), Gmail SMTP (not recommended for production)

### Decision 2: Make SMTP_HOST and SMTP_PORT optional with defaults
**Rationale:** `lib/server/email.ts` already implements smart defaults:
- `SMTP_HOST` defaults to `smtp-relay.brevo.com` if not set
- `SMTP_PORT` defaults to `587` if not set
- This reduces configuration burden — users only need to set 3 variables (`SMTP_USER`, `SMTP_PASS`, `SMTP_FROM`) for Brevo

**Impact:** Simpler setup process, fewer variables to track in Vercel dashboard

### Decision 3: Keep silent failure behavior when email is not configured
**Rationale:** The existing code uses `isEmailConfigured()` checks before sending emails and returns success without throwing errors when SMTP credentials are missing. This is correct for development/testing but needs clear documentation for production.

**Why this is acceptable:**
- Allows local development without SMTP setup
- Prevents crashes in forgot-password flow when email is misconfigured
- Generic success messages prevent user enumeration attacks

**Requirement:** Add prominent warnings in setup guide that emails will silently fail in production if credentials are missing

### Decision 4: Document all 15+ environment variables in Vercel checklist
**Rationale:** The codebase uses many environment variables across different features (auth, database, email, payments, rate limiting, media upload, super admin). A single comprehensive checklist prevents deployment issues and ensures nothing is missed.

**Categories:**
- **Critical (4):** Required for app to start
- **Email (3):** Required for production email delivery
- **Payments (3):** Required only if using paid plans
- **Rate Limiting (2):** Recommended for production
- **Media (3):** Optional, for Cloudinary integration
- **Super Admin (1):** Optional security feature

---

## Verification Strategy

After implementing all steps:

1. **Local verification:**
   - Set `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM` in `.env.local` with real Brevo credentials
   - Start dev server: `npm run dev`
   - Create test account: `node scripts/create-test-account.js`
   - Trigger forgot password flow: `POST /api/auth/forgot-password` with test email
   - Confirm OTP arrives in inbox within 30 seconds

2. **Documentation verification:**
   - Open `.env.example` and confirm all 5 SMTP variables are documented
   - Open `email-setup-guide.md` and confirm all 5 parts are present (Brevo setup, env vars, DNS, testing, monitoring)
   - Open `vercel-env-checklist.md` and count total variables (should be 15+)
   - Confirm variable names in docs match exactly what's in `lib/server/email.ts`

3. **Production readiness check:**
   - DNS: Add SPF and DKIM records for expecto.online domain (requires domain admin access)
   - Vercel: Set all email environment variables in production environment
   - Deploy and test: Use production forgot-password flow to verify end-to-end delivery
   - Monitor: Check Brevo dashboard for send statistics and delivery rate

---

## Notes

- **No code changes required:** The email service implementation in `lib/server/email.ts` is already complete and production-ready
- **This is a documentation and configuration task:** Focus is on writing clear guides and checklists
- **Nodemailer (v10.6.3) already installed:** No new packages needed
- **Email templates are production-ready:** HTML emails with Expecto branding already implemented in `wrapEmailLayout()` function
- **Rate limiting:** Brevo free tier (300 emails/day) is sufficient for typical CRM usage. OTP cooldown (60 seconds) prevents abuse.
- **Existing email flows:**
  - Signup OTP (6 digits, expires 10 minutes)
  - Login OTP (6 digits, expires 10 minutes)  
  - Forgot password OTP (6 digits, expires 10 minutes)
  - Free trial activation confirmation
  - Payment receipt (after successful Cashfree payment)

---

## Success Criteria

✅ `.env.example` contains complete SMTP section with all 5 variables and Brevo setup instructions

✅ `email-setup-guide.md` exists with 5 parts: Brevo account setup, env configuration, DNS setup, testing, monitoring

✅ `vercel-env-checklist.md` lists all 15+ environment variables categorized by priority (Critical/Recommended/Optional)

✅ All documented variable names exactly match what's used in `lib/server/email.ts`

✅ Setup guides are actionable with specific steps, not generic instructions

✅ Verification commands are concrete and can be run immediately (e.g., "run this POST request", "check this dashboard")

---

## Implementation Order Rationale

1. **Step 1 first:** Update `.env.example` because it's the source of truth for all environment variables
2. **Step 2 second:** Email setup guide needs `.env.example` as reference for variable names
3. **Step 3 third:** Vercel checklist compiles ALL variables including email ones from previous steps
4. **Step 4 fourth:** Verification step confirms implementation matches documentation
5. **Step 5 last:** Usage documentation is final reference after everything else is confirmed correct
