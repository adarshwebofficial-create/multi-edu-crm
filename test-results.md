# Runtime Testing Results - Expecto EDU CRM
**Date**: Sat, Dec  5, 2026  6:51:34 PM
**Server**: http://localhost:3000

---

## 1. System Health Tests

## ✅ Health Check
- **Method**: GET
- **Endpoint**: /api/health
- **Status**: 200 (Expected: 200)
- **Result**: PASS


## 2. Authentication Tests

## ❌ Signup - Missing Fields
- **Method**: POST
- **Endpoint**: /api/auth/signup
- **Status**: 422 (Expected: 400)
- **Result**: FAIL
- **Response**: ```json
{"success":false,"error":{"code":"E_VALIDATION","message":"Validation failed.","details":[{"path":"password","message":"Invalid input: expected string, received undefined"},{"path":"confirmPassword","message":"Invalid input: expected string, received undefined"},{"path":"instituteName","message":"Invalid input: expected string, received undefined"},{"path":"otp","message":"Invalid input: expected string, received undefined"}]}}
```

## ❌ Login - No Credentials
- **Method**: POST
- **Endpoint**: /api/auth/login
- **Status**: 422 (Expected: 400)
- **Result**: FAIL
- **Response**: ```json
{"success":false,"error":{"code":"E_VALIDATION","message":"Validation failed.","details":[{"path":"email","message":"Invalid input: expected string, received undefined"},{"path":"password","message":"Invalid input: expected string, received undefined"}]}}
```

## ❌ Forgot Password - Invalid Email
- **Method**: POST
- **Endpoint**: /api/auth/forgot-password
- **Status**: 200 (Expected: 400)
- **Result**: FAIL
- **Response**: ```json
{"success":true,"data":{"sent":true,"cooldownSeconds":60,"message":"If an account exists with this email, a 6-digit reset OTP has been sent."}}
```


## 3. Protected Routes Tests (Unauthorized Access)

## ✅ Dashboard Stats - No Auth
- **Method**: GET
- **Endpoint**: /api/dashboard/stats
- **Status**: 401 (Expected: 401)
- **Result**: PASS

## ✅ Students List - No Auth
- **Method**: GET
- **Endpoint**: /api/students
- **Status**: 401 (Expected: 401)
- **Result**: PASS

## ✅ Batches List - No Auth
- **Method**: GET
- **Endpoint**: /api/batches
- **Status**: 401 (Expected: 401)
- **Result**: PASS

## ✅ Attendance - No Auth
- **Method**: GET
- **Endpoint**: /api/attendance
- **Status**: 401 (Expected: 401)
- **Result**: PASS

## ✅ Fees - No Auth
- **Method**: GET
- **Endpoint**: /api/fees
- **Status**: 401 (Expected: 401)
- **Result**: PASS

## ✅ Faculty - No Auth
- **Method**: GET
- **Endpoint**: /api/faculty
- **Status**: 401 (Expected: 401)
- **Result**: PASS

## ✅ Exams - No Auth
- **Method**: GET
- **Endpoint**: /api/exams
- **Status**: 401 (Expected: 401)
- **Result**: PASS

## ✅ Materials - No Auth
- **Method**: GET
- **Endpoint**: /api/materials
- **Status**: 401 (Expected: 401)
- **Result**: PASS

## ✅ Announcements - No Auth
- **Method**: GET
- **Endpoint**: /api/announcements
- **Status**: 401 (Expected: 401)
- **Result**: PASS

## ✅ Leads - No Auth
- **Method**: GET
- **Endpoint**: /api/leads
- **Status**: 401 (Expected: 401)
- **Result**: PASS

## ✅ Reports - No Auth
- **Method**: GET
- **Endpoint**: /api/reports
- **Status**: 401 (Expected: 401)
- **Result**: PASS


## 4. Rate Limiting Tests

## ✅ Rate Limiting on Login
- **Result**: PASS (Triggered at attempt 5)


## 5. CSRF Protection Tests

## ❌ CSRF - Missing Origin
- **Method**: POST
- **Endpoint**: /api/students
- **Status**: 401 (Expected: 403)
- **Result**: FAIL
- **Response**: ```json
{"success":false,"error":{"code":"E_UNAUTHORIZED","message":"Not authenticated."}}
```


## 6. Input Validation Tests

## ❌ Invalid JSON Body
- **Method**: POST
- **Endpoint**: /api/auth/login
- **Status**: 429 (Expected: 400)
- **Result**: FAIL
- **Response**: ```json
{"success":false,"error":{"code":"E_RATE_LIMITED","message":"Too many requests. Please try again later."}}
```

## ✅ XSS in Input
- **Method**: POST
- **Endpoint**: /api/auth/signup
- **Status**: 400 (Expected: 400)
- **Result**: PASS


## 7. Public Widget Tests

## ❌ Public Enquiry - Spam Protection
- **Method**: POST
- **Endpoint**: /api/widget/enquiry
- **Status**: 401 (Expected: 200)
- **Result**: FAIL
- **Response**: ```json
{"success":false,"error":{"code":"E_UNAUTHORIZED","message":"Not authenticated."}}
```

---

## 📊 Test Summary

- **Total Tests**: 20
- **✅ Passed**: 14
- **❌ Failed**: 6
- **⚠️ Warnings**: 0

- **Success Rate**: 70.0%

**Status**: ❌ SOME TESTS FAILED
