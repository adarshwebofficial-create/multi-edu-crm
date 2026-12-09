# Communication Hub — Investigation Report

**Date:** Investigation of `app/(dashboard)/communication/page.tsx` and related backend

---

## Summary (TL;DR)

The Communication Hub is a **fully gated, placeholder UI with zero backend wiring**. Every actionable feature — creating templates, sending broadcasts, toggling automation rules — is behind plan walls that show upgrade modals rather than forms, and no API routes, no third-party WhatsApp/SMS SDK, and no env keys exist for any messaging service. The only real outbound communication in the whole codebase is a `wa.me/` deep-link (opens WhatsApp Web on the user's device in the fees page) and email via SMTP/Nodemailer. Everything in the Communication Hub is currently non-functional UI scaffolding.

---

## Question 1: What does the Broadcast feature do?

### Current state
The Broadcast tab renders one of two states based on `hasPlanFeature(user?.subscriptionPlan, ..., "whatsAppQueue")`:

- **If plan < Pro Enterprise:** Shows a lock screen with text "Bulk WhatsApp broadcast queue aur custom templates Pro Enterprise plan (₹100/mo) mein available hain." and an "Upgrade to Pro" button that opens `UpgradePlanModal`.
- **If plan = Pro Enterprise:** Shows a placeholder card with the text "Broadcast composer — select audience, template, preview, and send." and a "Start Broadcast" button with **no `onClick` handler** — clicking it does nothing.

### What it is supposed to do
Based on the UI copy and the plan feature key `whatsAppQueue`, the intended feature is **bulk WhatsApp message blasting** — selecting an audience (batch, all students, or leads), picking a saved template, previewing it, and queuing mass delivery. The audience scope is not defined anywhere in the UI code; the composer was never built.

### Evidence
- File: `app/(dashboard)/communication/page.tsx`, lines ~185–210
- The "Start Broadcast" `<Button>` has no `onClick` prop
- Plan feature key: `whatsAppQueue` in `lib/plans.ts` (Growth plan has it `false`, Enterprise has it `true`)

---

## Question 2: What does "New Template" do?

### Current state
The "New Template" button in the page header:
- **If plan < Growth:** Opens `UpgradePlanModal` with the message about WhatsApp templates being a Growth feature.
- **If plan ≥ Growth:** Has no `onClick` handler at all — clicking the button when `canUseWhatsApp` is `true` does **nothing**. The condition only fires the upgrade modal; there is no `else` branch with a form or modal.

### What it is supposed to create
WhatsApp message templates with these fields (inferred from the `CommunicationTemplate` type in `lib/data/types.ts` and existing mock data in `lib/data/mock.ts`):
- `name` (string) — e.g. "Fee Reminder — 3 Days Overdue"
- `category` (enum: `fee_reminder`, `absent_alert`, `result_share`, `announcement`, `promotional`)
- `channel` (always `"whatsapp"` based on the icon and UI copy)
- `body` (string with `{{variable}}` placeholders)
- `variables` (string[] — the placeholder names)

### Evidence
- `app/(dashboard)/communication/page.tsx`, lines ~59–72 (the "New Template" button's `onClick`)
- `lib/data/mock.ts`, `communicationTemplates` array — 4 sample templates show the full shape
- The templates list in the page uses `const [templates] = useState<Template[]>([])` — hardcoded empty array, never fetches from any API

---

## Question 3: Existing backend for communication

### API routes
There is **no `app/api/communication/` directory**. The directory does not exist. No broadcast, template, or messaging API routes exist anywhere.

```
app/api/ contains: announcements/, attendance/, auth/, batches/, 
  batch-transfer/, bulk/, courses/, dashboard/, dropout/, exams/, 
  export/, faculty/, fees/, followups/, health/, import/, institute/, 
  leads/, materials/, notifications/, plans/, portal/, public/, 
  rejoin/, reports/, results/, storage/, students/, subscription/, 
  super-admin/, upload/, webhooks/, widget/
```

No `communication/` subdirectory.

### lib/server/ services
No WhatsApp, SMS, broadcast, or template service files exist. The `lib/server/` directory contains 36 service files; the closest are:
- `email.ts` — SMTP via Nodemailer (Brevo by default). Used for OTP and password reset only.
- `notification-service.ts` — in-app database notifications only (MongoDB `NotificationModel`), no outbound channel.

### No third-party WhatsApp/SMS SDK
`package.json` contains **no** WhatsApp, Twilio, WATI, Meta Cloud API, or SMS SDK packages. Full dependency list checked — only `nodemailer` for email.

---

## Question 4: Third-party communication service configured?

**None.** Checked both `.env` and `.env.example`.

`.env.example` only defines:
```
MONGODB_URI, AUTH_SECRET, AUTH_SESSION_TTL, NEXT_PUBLIC_APP_URL, NODE_ENV,
UPSTASH_REDIS_REST_URL, UPSTASH_REDIS_REST_TOKEN,
SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, SMTP_FROM
```

No `WATI_API_KEY`, `TWILIO_*`, `META_WHATSAPP_*`, `WHATSAPP_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`, or any messaging service key exists in either file.

The only "WhatsApp" in the codebase is a `wa.me/` link in `app/(dashboard)/fees/page.tsx` line 242:
```ts
window.open(`https://wa.me/91${fee.phone}?text=${text}`, "_blank");
```
This opens WhatsApp Web on the teacher's own device — it is not an API call; it requires the teacher to manually press Send.

---

## Question 5: Automation Rules tab — current state

The Automation Rules tab renders 4 **hardcoded, static rules** directly in the JSX. They are not stored in the database, not toggleable (the toggle switches have no `onClick` and no state update), and do not trigger any real action.

| # | Trigger | Action | Toggle state |
|---|---------|---------|--------------|
| 1 | Fee overdue by 3 days | Send Fee Reminder template via WhatsApp | Active (green) |
| 2 | Student absent | Send Absent Alert to parent same day | Active (green) |
| 3 | Test result published | Send Result Share template to parent | Inactive (grey) |
| 4 | Lead in New Enquiry for 2+ days | Assign follow-up task to counselor | Active (green) |

The toggle `div` has no `onClick` handler. The rules array is defined as a plain JS array literal inside JSX with no state. The "Add Rule" button at the bottom has no `onClick` handler.

Evidence: `app/(dashboard)/communication/page.tsx`, lines ~145–185

---

## Conclusions

| Feature | Status |
|---------|--------|
| Template list (read) | Empty — always shows "No templates yet" (useState initialized to `[]`, no API fetch) |
| New Template (create) | Upgrade modal for Starter; **does nothing** for Growth/Enterprise — missing form/modal |
| Template edit/use | Shows upgrade modal for Starter; for paid plans, no backend route |
| Broadcast (compose & send) | Upgrade modal for Starter/Growth; **button does nothing** for Enterprise — no backend |
| Automation Rules (toggle) | Toggles are purely decorative — no state, no API, no backend |
| "Add Rule" button | No handler |
| WhatsApp API integration | Does not exist |
| SMS integration | Does not exist |

---

## Recommendations (do not implement — awaiting user decision)

### Option A: Wire to WhatsApp Business Cloud API (Meta)
Best for real bulk messaging. Requires:
1. Meta Business account + WhatsApp Business API phone number
2. Add `WHATSAPP_TOKEN` and `WHATSAPP_PHONE_NUMBER_ID` to `.env.example`
3. Build `app/api/communication/templates/route.ts` (CRUD against MongoDB)
4. Build `app/api/communication/broadcast/route.ts` (calls Meta API)
5. Build `app/api/communication/automation/route.ts` (rule storage and cron trigger)

### Option B: Wire to WATI (WhatsApp Team Inbox — popular in India)
Simpler for small coaching centers. Requires `WATI_API_KEY` + `WATI_API_ENDPOINT`.

### Option C: Keep wa.me links pattern, add template management only
Lowest effort. Store templates in MongoDB, let teachers copy pre-filled `wa.me` links per student. No broadcast, no automation. Removes the "features that don't work" problem without requiring a third-party API contract.

### Immediate minimum fix (regardless of chosen option)
The "New Template" button for Growth/Enterprise plan users clicks to nothing. This should either:
- Open a creation modal (if template storage is built), or
- Show a "coming soon" notice so users are not confused by a silent no-op click.

Same for the "Start Broadcast" button and all automation rule toggles.
