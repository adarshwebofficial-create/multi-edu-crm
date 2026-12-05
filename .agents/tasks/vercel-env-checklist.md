# Vercel Production Environment Variables Checklist

## Mandatory — App will NOT work without these

- [ ] `MONGODB_URI` — MongoDB Atlas connection string
- [ ] `AUTH_SECRET` — Minimum 32-byte random secret for JWT signing (run: `openssl rand -hex 64`)
- [ ] `NEXT_PUBLIC_APP_URL` — Full public URL e.g. `https://app.expecto.online`

## Email (OTP + notifications)
- [ ] `SMTP_HOST` — `smtp-relay.brevo.com` (optional, has default)
- [ ] `SMTP_PORT` — `587` (optional, has default)
- [ ] `SMTP_USER` — Brevo account email (REQUIRED)
- [ ] `SMTP_PASS` — Brevo SMTP key (REQUIRED)
- [ ] `SMTP_FROM` — `Expecto EduCRM <hello@expecto.online>`

> Without email vars, password reset and signup OTP silently skip sending. The app won't crash but users won't receive emails.

## Rate Limiting (Recommended for production)
- [ ] `UPSTASH_REDIS_REST_URL` — From Upstash dashboard
- [ ] `UPSTASH_REDIS_REST_TOKEN` — From Upstash dashboard

> Without these, rate limiting falls back to in-memory (ineffective across serverless instances).

## Optional / Feature-specific
- [ ] `NODE_ENV` — Vercel sets this to `production` automatically
- [ ] `AUTH_SESSION_TTL` — Session lifetime in seconds (default: 604800 = 7 days)

## Steps to Set in Vercel
1. Go to https://vercel.com → Your project
2. Click **Settings** → **Environment Variables**
3. Add each variable with Environment = **Production**
4. Click **Save**
5. **Redeploy** the project (env vars only take effect on new deployments)

## After Deployment, Verify:
- [ ] App loads at production URL
- [ ] Login works
- [ ] Forgot password → OTP arrives in email
- [ ] Rate limiter active (check Upstash dashboard for requests)

---

## Detailed Variable Reference

### Critical Variables

#### `MONGODB_URI`
**Purpose:** Connection string to MongoDB Atlas cluster  
**Format:** `mongodb+srv://<user>:<password>@<cluster>.mongodb.net/<dbname>?retryWrites=true&w=majority`  
**Example:** `mongodb+srv://dbuser:pass123@cluster0.abc123.mongodb.net/expecto_crm?retryWrites=true&w=majority`  
**Get it from:** MongoDB Atlas → Database → Connect → Connect your application  
**Without it:** App crashes on startup with "MongoDB connection failed"

#### `AUTH_SECRET`
**Purpose:** Secret key for signing JWT session tokens  
**Format:** 64+ character hex string (32+ bytes entropy)  
**Generate:** `openssl rand -hex 64` or `node -e "console.log(require('crypto').randomBytes(64).toString('hex'))"`  
**Example:** `a1b2c3d4e5f6...` (128 characters)  
**Without it:** Authentication fails, users cannot log in

#### `NEXT_PUBLIC_APP_URL`
**Purpose:** Public-facing URL of your deployed app  
**Format:** Full HTTPS URL (no trailing slash)  
**Example:** `https://app.expecto.online`  
**Without it:** Cookie domain issues, redirects may fail

---

### Email Variables

#### `SMTP_HOST`
**Purpose:** SMTP server hostname  
**Default:** `smtp-relay.brevo.com` (set in code)  
**Required:** No (optional, uses default)  
**When to set:** Only if using a different email provider

#### `SMTP_PORT`
**Purpose:** SMTP server port  
**Default:** `587` (set in code)  
**Required:** No (optional, uses default)  
**Options:** `587` (TLS/STARTTLS) or `465` (SSL)

#### `SMTP_USER`
**Purpose:** SMTP authentication username  
**Format:** Email address (Brevo login email)  
**Example:** `yourname@gmail.com`  
**Required:** YES — without it, emails silently fail  
**Get it from:** Your Brevo account email (the one you signed up with)

#### `SMTP_PASS`
**Purpose:** SMTP authentication password  
**Format:** SMTP key from Brevo (NOT your login password)  
**Example:** `xsmtpsib-a1b2c3d4e5f6...`  
**Required:** YES — without it, emails silently fail  
**Get it from:** Brevo dashboard → SMTP & API → SMTP → Generate new SMTP key

#### `SMTP_FROM`
**Purpose:** Sender display name and email address  
**Format:** `Display Name <email@domain.com>`  
**Example:** `Expecto EduCRM <hello@expecto.online>`  
**Required:** Recommended (has fallback in code)  
**Note:** Email domain should match verified domain in Brevo for best deliverability

---

### Rate Limiting Variables

#### `UPSTASH_REDIS_REST_URL`
**Purpose:** Upstash Redis REST endpoint for distributed rate limiting  
**Format:** `https://<unique-id>.upstash.io`  
**Example:** `https://abc123-def456.upstash.io`  
**Required:** Recommended for production  
**Get it from:** Upstash dashboard → Database → REST API → UPSTASH_REDIS_REST_URL  
**Without it:** Rate limiting uses in-memory storage (doesn't work across serverless functions)

#### `UPSTASH_REDIS_REST_TOKEN`
**Purpose:** Authentication token for Upstash Redis REST API  
**Format:** Long alphanumeric token  
**Example:** `AbC123XyZ789...`  
**Required:** Recommended for production  
**Get it from:** Upstash dashboard → Database → REST API → UPSTASH_REDIS_REST_TOKEN  
**Without it:** Rate limiting falls back to ineffective in-memory storage

---

### Optional Variables

#### `NODE_ENV`
**Purpose:** Node.js environment mode  
**Default:** `production` (Vercel sets automatically)  
**Required:** No (auto-set by Vercel)  
**Options:** `development` | `production` | `test`

#### `AUTH_SESSION_TTL`
**Purpose:** JWT session token lifetime in seconds  
**Default:** `604800` (7 days)  
**Format:** Number (seconds)  
**Example:** `1209600` (14 days) or `2592000` (30 days)  
**Required:** No (uses default)  
**Note:** Longer sessions = less frequent logins but higher security risk if token leaks

---

## Security Best Practices

1. **Never commit secrets to git** — use Vercel env vars only
2. **Use strong AUTH_SECRET** — minimum 32 bytes, generate with openssl or crypto
3. **Rotate SMTP_PASS periodically** — regenerate SMTP key in Brevo every 6 months
4. **Set environment scope correctly** — use "Production" for live deployment, "Preview" for staging
5. **Monitor email usage** — check Brevo dashboard for unusual sending patterns
6. **Enable Upstash Redis** — in-memory rate limiting doesn't work in serverless
7. **Verify domain in Brevo** — add SPF/DKIM records for best email deliverability

---

## Common Mistakes to Avoid

❌ **Using Brevo login password as SMTP_PASS** → Must use SMTP key from dashboard  
❌ **Setting env vars but not redeploying** → Changes only apply on new deployments  
❌ **Forgetting to set environment scope** → Must set "Production" explicitly  
❌ **Using trailing slash in NEXT_PUBLIC_APP_URL** → Should be `https://app.expecto.online` not `https://app.expecto.online/`  
❌ **Skipping Upstash Redis in production** → Rate limiting won't work across serverless instances  
❌ **Not verifying email sending** → Always test forgot-password flow after deployment

---

## Quick Setup Guide

### For Vercel Production:

```bash
# 1. Generate AUTH_SECRET
openssl rand -hex 64

# 2. Get MONGODB_URI from MongoDB Atlas
# → Database → Connect → Connect your application

# 3. Get SMTP credentials from Brevo
# → https://app.brevo.com → SMTP & API → SMTP

# 4. Get Upstash credentials
# → https://upstash.com → Database → REST API

# 5. Set all vars in Vercel
# → Project → Settings → Environment Variables → Production
```

### Minimum Required for Production:
```
MONGODB_URI=mongodb+srv://...
AUTH_SECRET=(64-char hex string)
NEXT_PUBLIC_APP_URL=https://app.expecto.online
SMTP_USER=your@email.com
SMTP_PASS=xsmtpsib-...
SMTP_FROM=Expecto EduCRM <hello@expecto.online>
```

### Full Production Setup (Recommended):
Add Upstash Redis for rate limiting:
```
UPSTASH_REDIS_REST_URL=https://...
UPSTASH_REDIS_REST_TOKEN=...
```

---

## Verification Commands

After setting env vars and redeploying:

```bash
# 1. Check if app is running
curl https://app.expecto.online

# 2. Test forgot password endpoint (should return 200)
curl -X POST https://app.expecto.online/api/auth/forgot-password \
  -H "Content-Type: application/json" \
  -d '{"email":"test@example.com"}'

# 3. Check Brevo dashboard for email delivery
# → Transactional → Email Logs

# 4. Check Upstash dashboard for rate limit requests
# → Database → Data Browser
```

---

## Support Resources

- **Vercel Docs:** https://vercel.com/docs/environment-variables
- **MongoDB Atlas:** https://www.mongodb.com/docs/atlas/
- **Brevo (Email):** https://developers.brevo.com/docs
- **Upstash (Redis):** https://docs.upstash.com/redis

---

## Summary Checklist

Before going live, confirm:

✅ All 3 mandatory variables set (MONGODB_URI, AUTH_SECRET, NEXT_PUBLIC_APP_URL)  
✅ All 5 email variables set (SMTP_USER and SMTP_PASS are critical)  
✅ Upstash Redis configured for rate limiting  
✅ Project redeployed after adding env vars  
✅ Forgot password tested with real email  
✅ Email arrived in inbox (not spam)  
✅ Brevo dashboard shows successful delivery  
✅ Upstash dashboard shows rate limit activity  

**Production-ready when all 8 items checked!** ✨
