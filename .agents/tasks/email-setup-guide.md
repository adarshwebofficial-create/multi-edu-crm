# Email Setup Guide — Expecto EduCRM

## Why Brevo?
- 300 free emails/day (plenty for beta)
- Works perfectly with Vercel serverless (stateless SMTP, no persistent connections needed)
- One-click SPF/DKIM from their dashboard
- Upgrade from free to paid seamlessly — no code changes

## Step 1: Create Brevo Account
1. Go to https://app.brevo.com and sign up (free)
2. Verify your email and complete account setup
3. Navigate to: **SMTP & API** (top menu) → **SMTP** tab
4. You will see:
   - SMTP Server: `smtp-relay.brevo.com`
   - Port: `587`
   - Login: your Brevo account email
   - Master Password: click **Generate a new SMTP key** to get your SMTP password

## Step 2: Set Environment Variables in Vercel

Go to Vercel Dashboard → Your Project → **Settings** → **Environment Variables** and add:

| Variable | Value | Example |
|----------|-------|----------|
| `SMTP_HOST` | Brevo SMTP server | `smtp-relay.brevo.com` |
| `SMTP_PORT` | SMTP port | `587` |
| `SMTP_USER` | Your Brevo login email | `you@gmail.com` |
| `SMTP_PASS` | Brevo SMTP key (NOT login password) | `xsmtpsib-...` |
| `SMTP_FROM` | Sender display name + email | `Expecto EduCRM <hello@expecto.online>` |

> ⚠️ Set Environment for: **Production** (and optionally Preview)

After adding variables, **redeploy** the project for them to take effect.

## Step 3: Verify Your Sending Domain (Recommended for Production)

For emails to arrive in inbox (not spam), verify your sending domain `expecto.online` in Brevo:

1. In Brevo: **Senders & IPs** → **Domains** → **Add a domain** → enter `expecto.online`
2. Brevo shows DNS records to add. Add them in your domain registrar (GoDaddy/Namecheap/Cloudflare):

### SPF Record (TXT record on `expecto.online`)
```
Type:  TXT
Name:  @ (or expecto.online)
Value: v=spf1 include:spf.sendinblue.com mx ~all
```
> If you already have an SPF record, add `include:spf.sendinblue.com` inside the existing one.

### DKIM Record (TXT record)
Brevo auto-generates your DKIM key. It will look like:
```
Type:  TXT
Name:  mail._domainkey.expecto.online
Value: (long key provided by Brevo — copy exactly from their dashboard)
```

### DMARC Record (optional but recommended)
```
Type:  TXT
Name:  _dmarc.expecto.online
Value: v=DMARC1; p=none; rua=mailto:hello@expecto.online
```

3. Click **Verify** in Brevo dashboard after adding DNS records
4. DNS propagation can take up to 24–48 hours

## Step 4: Test Email Sending

1. Deploy to Vercel with the new env vars
2. Go to your app → Login page → **Forgot Password**
3. Enter a real email address → click **Send Reset OTP**
4. Check inbox (and spam folder) for the 6-digit OTP email
5. Enter the OTP and new password → confirm reset works end-to-end

## Step 5: Monitor Sending

In Brevo dashboard: **Transactional** → **Email Logs** — you can see delivery status, opens, and bounces.

## Free Tier Limits

| Limit | Value |
|-------|-------|
| Daily emails | 300/day |
| Monthly emails | 9,000/month |
| Upgrade trigger | When you exceed 300/day consistently |

Upgrade to Brevo Starter (from $25/month for 20k emails) when needed — only change billing, no code changes.

## Troubleshooting

- **OTP emails not arriving**: Check Brevo Email Logs for bounce/block reason
- **Going to spam**: Complete domain verification (Step 3) and add SPF/DKIM
- **Authentication failed**: Make sure SMTP_PASS is the SMTP key (not your login password)
- **Connection refused**: Confirm SMTP_HOST=smtp-relay.brevo.com and SMTP_PORT=587

---

## Email Functions Usage Map

The Expecto EduCRM codebase has 3 email functions in `lib/server/email.ts`:

### 1. `sendOtpEmail()`
**Purpose:** Send 6-digit OTP for verification  
**Used by:** `lib/server/otp.ts` → `issueEmailOtp()`  
**Triggers:**
- User signup (`POST /api/auth/signup`)
- User login with email OTP (`POST /api/auth/login`)
- Forgot password (`POST /api/auth/forgot-password`)

**OTP expires:** 10 minutes  
**Rate limit:** 60 seconds cooldown between sends

### 2. `sendPaymentReceiptEmail()`
**Purpose:** Send official payment receipt after successful subscription payment  
**Used by:**
- `lib/server/cashfree.ts` → after Cashfree webhook verification
- `app/api/super-admin/payments/[id]/route.ts` → manual payment approval by super admin

**Triggers:**
- Successful Cashfree payment webhook (`POST /api/subscription/cashfree/webhook`)
- Super admin approves payment manually

**Contains:** Plan name, amount paid, transaction ID, validity dates, feature list

### 3. `sendFreeTrialEmail()`
**Purpose:** Confirm free trial activation  
**Used by:** `app/api/subscription/route.ts`  
**Triggers:**
- User activates 7-day free trial (`POST /api/subscription`)

**Contains:** Trial expiry date, included features, upgrade prompt

---

## Important: Silent Failure Behavior

All email functions in the codebase check `isEmailConfigured()` before sending. If SMTP credentials are missing:

- ✅ **API calls succeed** (return 200 OK)
- ❌ **No email is sent** (silent failure, no error thrown)
- ⚠️ **User sees generic success message** (prevents email enumeration attacks)

**This is intentional for development** but means **you MUST set email env vars in production Vercel** or users won't receive OTPs/receipts.

### How to verify email is working in production:
1. Check Vercel env vars: `SMTP_USER` and `SMTP_PASS` must be set
2. Test forgot password flow with a real email
3. Check Brevo dashboard → Transactional → Email Logs for delivery confirmation

---

## Security Notes

- Never commit SMTP credentials to git
- Brevo SMTP key (SMTP_PASS) is different from your Brevo login password
- Use environment variables only — never hardcode in source files
- OTPs expire in 10 minutes automatically
- Rate limiting prevents abuse (60s cooldown + Upstash Redis in production)
