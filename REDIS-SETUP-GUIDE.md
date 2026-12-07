# Upstash Redis Setup Guide - Rate Limiting

## 🎯 Overview

The rate limiter has been upgraded to use **Upstash Redis** for production deployments. This ensures rate limiting works properly across multiple serverless instances on Vercel.

**Features**:
- ✅ Works in serverless/multi-instance environments
- ✅ Automatic fallback to in-memory for development
- ✅ Fail-open design (allows requests if Redis is down)
- ✅ No code changes needed after setup

---

## 🚀 Quick Setup (5 minutes)

### Step 1: Create Upstash Account

1. Go to [https://upstash.com](https://upstash.com)
2. Sign up (free tier: 10,000 requests/day)
3. Verify your email

### Step 2: Create Redis Database

1. Click **"Create Database"**
2. Choose:
   - **Name**: `expecto-ratelimit` (or any name)
   - **Type**: Regional (cheaper) or Global (faster)
   - **Region**: Choose closest to your Vercel deployment
   - **TLS**: Enabled (default)
3. Click **"Create"**

### Step 3: Get Credentials

1. After creation, go to database details
2. Click on **"REST API"** tab
3. Copy:
   - `UPSTASH_REDIS_REST_URL`
   - `UPSTASH_REDIS_REST_TOKEN`

**Example**:
```
UPSTASH_REDIS_REST_URL=https://us1-amazing-shark-12345.upstash.io
UPSTASH_REDIS_REST_TOKEN=AXlkjflweAABBCCDD...rest_of_token
```

### Step 4: Add to Environment Variables

#### For Local Development (.env):
```bash
# Optional for local dev (will use in-memory fallback if not set)
UPSTASH_REDIS_REST_URL=https://us1-amazing-shark-12345.upstash.io
UPSTASH_REDIS_REST_TOKEN=AXlkjflweAABBCCDD...rest_of_token
```

#### For Production (Vercel):
1. Go to Vercel Dashboard
2. Select your project
3. Go to **Settings** → **Environment Variables**
4. Add both variables:
   - `UPSTASH_REDIS_REST_URL` = `https://your-db.upstash.io`
   - `UPSTASH_REDIS_REST_TOKEN` = `your_token_here`
5. Select: **Production**, **Preview**, and **Development**
6. Click **Save**

---

## ✅ Verification

### Test in Development:

1. Start your dev server:
```bash
npm run dev
```

2. Check terminal for Redis status:
   - If Redis configured: Will use Redis
   - If not configured: Will use in-memory (this is fine for dev)

3. Test rate limiting:
```bash
# Try 6 login attempts rapidly
for i in {1..6}; do 
  curl -X POST http://localhost:3000/api/auth/login \
    -H "Content-Type: application/json" \
    -d '{"email":"test@test.com","password":"wrong"}'
  echo ""
done
```

Expected: 5 attempts succeed (with 401), 6th returns 429 (rate limited)

### Test in Production:

After deploying to Vercel:
1. Try 6 rapid requests to login endpoint
2. 6th should return 429 Too Many Requests
3. Check Upstash dashboard for metrics

---

## 📊 Rate Limit Configuration

Current limits (defined in `lib/server/rate-limit.ts`):

| Endpoint | Limit | Window |
|----------|-------|--------|
| **Auth** (login, signup) | 5 requests | 15 minutes |
| **General API** | 60 requests | 1 minute |
| **Bulk Operations** | 5 requests | 1 minute |
| **Public Widget** | 10 requests | 1 minute |
| **Super Admin** | 3 requests | 1 hour |

To adjust limits, edit `RATE_LIMITS` object in `lib/server/rate-limit.ts`.

---

## 🔧 How It Works

### Architecture:

```
Request → Middleware → Rate Limit Check
                            ↓
                    Redis Available?
                    ↙              ↘
                 Yes               No
                  ↓                 ↓
            Use Redis          Use In-Memory
            (Production)       (Development)
                  ↓                 ↓
            Allow/Block       Allow/Block
```

### Key Features:

1. **Automatic Fallback**: 
   - Production (with Redis): Distributed rate limiting
   - Development (without Redis): In-memory rate limiting
   - Redis failure: Fail-open (allows requests)

2. **Fail-Open Design**:
   - If Redis is down, requests are allowed
   - Prioritizes availability over strict rate limiting
   - Errors are logged for monitoring

3. **Redis Keys**:
   ```
   Pattern: ratelimit:{endpoint}:{ip}:{user-agent}
   Example: ratelimit:login:192.168.1.1:Mozilla/5.0
   TTL: Automatic expiry based on window duration
   ```

---

## 💰 Pricing

### Upstash Free Tier:
- ✅ 10,000 requests per day
- ✅ 256 MB storage
- ✅ No credit card required
- ✅ Perfect for starting out

**Estimate**: For 100 users making 20 API calls/day each = 2,000 requests/day (well within free tier)

### Paid Tier (if needed):
- **Pay-as-you-go**: $0.2 per 100K requests
- **Pro**: $10/month (1M requests + more storage)

**Recommendation**: Start with free tier, upgrade when you hit limits

---

## 🐛 Troubleshooting

### Issue: "Redis connection failed"

**Solution**: Check environment variables are correct
```bash
# Verify in terminal
echo $UPSTASH_REDIS_REST_URL
echo $UPSTASH_REDIS_REST_TOKEN
```

### Issue: Rate limiting not working

**Solution 1**: Check Upstash dashboard for connection status

**Solution 2**: Verify middleware is running:
```bash
# Test rate limiting
curl -v http://localhost:3000/api/auth/login
# Check for X-RateLimit-* headers in response
```

### Issue: Too many requests in development

**Solution**: Clear Redis database or restart dev server
```bash
# In Upstash dashboard: Data Browser → Flush Database
```

---

## 🔐 Security Notes

1. **Never commit credentials**: 
   - `.env` is in `.gitignore` ✅
   - Use Vercel environment variables for production

2. **Rotate tokens**: 
   - Regenerate Redis token if compromised
   - Update Vercel environment variables

3. **Monitor usage**:
   - Check Upstash dashboard regularly
   - Set up alerts for unusual traffic

---

## 📈 Monitoring

### Upstash Dashboard:
- **Requests**: Monitor daily request count
- **Commands**: See Redis operations
- **Latency**: Check performance
- **Storage**: Monitor memory usage

### Vercel Logs:
- Check for "Redis rate limit check failed" errors
- Monitor 429 response counts

---

## 🎯 Next Steps

1. ✅ Set up Upstash account (5 mins)
2. ✅ Add credentials to Vercel (2 mins)
3. ✅ Deploy and test (5 mins)
4. ⏭️ Monitor for first week
5. ⏭️ Adjust rate limits based on actual usage

---

## 📝 Configuration Summary

### Files Modified:
- ✅ `lib/server/rate-limit.ts` - Upgraded to Redis
- ✅ `middleware.ts` - Made rate limit check async
- ✅ `.env.example` - Added Redis variables
- ✅ `package.json` - Added @upstash/redis dependency

### Environment Variables Needed:
```bash
# Production only (optional for dev)
UPSTASH_REDIS_REST_URL=https://your-db.upstash.io
UPSTASH_REDIS_REST_TOKEN=your_token
```

---

## ✅ Benefits

**Before (In-Memory)**:
- ❌ Doesn't work on Vercel (serverless)
- ❌ Each instance has separate counters
- ❌ Easy to bypass by hitting different instances

**After (Redis)**:
- ✅ Works perfectly on Vercel
- ✅ Shared counter across all instances
- ✅ Proper rate limiting protection
- ✅ Automatic fallback for development
- ✅ Production-ready

---

## 🎊 You're Done!

Rate limiting is now **production-ready** and will work correctly on Vercel!

**Next**: Set up email service or deploy to production.
