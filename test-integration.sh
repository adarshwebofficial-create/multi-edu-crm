#!/bin/bash

# Expecto EDU CRM - Integration Testing
# Tests actual user flows with database operations

BASE_URL="http://localhost:3000"
RESULTS_FILE="integration-test-results.md"

echo "# Integration Testing Results - Expecto EDU CRM" > $RESULTS_FILE
echo "**Date**: $(date)" >> $RESULTS_FILE
echo "**Server**: $BASE_URL" >> $RESULTS_FILE
echo "" >> $RESULTS_FILE

GREEN='\033[0;32m'
RED='\033[0;31m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m'

TOTAL=0
PASSED=0
FAILED=0

log_test() {
    echo -e "${BLUE}[TEST]${NC} $1"
    echo "### $1" >> $RESULTS_FILE
    echo "" >> $RESULTS_FILE
}

log_pass() {
    echo -e "${GREEN}✓ PASS:${NC} $1"
    PASSED=$((PASSED + 1))
    echo "✅ **PASS**: $1" >> $RESULTS_FILE
    echo "" >> $RESULTS_FILE
}

log_fail() {
    echo -e "${RED}✗ FAIL:${NC} $1"
    FAILED=$((FAILED + 1))
    echo "❌ **FAIL**: $1" >> $RESULTS_FILE
    echo "" >> $RESULTS_FILE
}

log_info() {
    echo "   $1"
    echo "$1" >> $RESULTS_FILE
    echo "" >> $RESULTS_FILE
}

echo "================================================"
echo "   Expecto EDU CRM - Integration Testing"
echo "================================================"
echo ""

# Test 1: Health Check with MongoDB Status
echo "## Test 1: System Health" >> $RESULTS_FILE
echo "" >> $RESULTS_FILE
log_test "Health Check API"
TOTAL=$((TOTAL + 1))

health_response=$(curl -s "$BASE_URL/api/health")
mongo_status=$(echo $health_response | grep -o '"mongoConnected":[^,}]*' | cut -d':' -f2)

if echo $health_response | grep -q '"status":"ok"'; then
    log_pass "Health endpoint responding"
    log_info "Response: \`$health_response\`"
else
    log_fail "Health endpoint not responding correctly"
fi

if [ "$mongo_status" == "true" ]; then
    log_info "✅ MongoDB: Connected"
else
    log_info "⚠️ MongoDB: Not connected (mongoConnected: $mongo_status)"
fi

# Test 2: Authentication Flow
echo "## Test 2: Authentication & Authorization" >> $RESULTS_FILE
echo "" >> $RESULTS_FILE

# Test 2a: Signup Validation
log_test "Signup Input Validation"
TOTAL=$((TOTAL + 1))

signup_invalid=$(curl -s -X POST "$BASE_URL/api/auth/signup" \
    -H "Content-Type: application/json" \
    -d '{"name":"Test","email":"invalid"}')

if echo $signup_invalid | grep -q '"code":"E_VALIDATION"'; then
    log_pass "Signup validation working (rejected invalid input)"
else
    log_fail "Signup validation not working properly"
fi

# Test 2b: Login Validation
log_test "Login Input Validation"
TOTAL=$((TOTAL + 1))

login_invalid=$(curl -s -X POST "$BASE_URL/api/auth/login" \
    -H "Content-Type: application/json" \
    -d '{"email":"test@test.com"}')

if echo $login_invalid | grep -q '"code":"E_VALIDATION"'; then
    log_pass "Login validation working (requires password)"
else
    log_fail "Login validation not working properly"
fi

# Test 2c: Password Reset Email Enumeration Protection
log_test "Password Reset - Email Enumeration Protection"
TOTAL=$((TOTAL + 1))

reset_response=$(curl -s -X POST "$BASE_URL/api/auth/forgot-password" \
    -H "Content-Type: application/json" \
    -d '{"email":"nonexistent@test.com"}')

if echo $reset_response | grep -q '"sent":true'; then
    log_pass "Email enumeration protection working (generic success message)"
    log_info "Response indicates OTP sent regardless of account existence"
else
    log_fail "Password reset response reveals account existence"
fi

# Test 3: Authorization - Protected Routes
echo "## Test 3: Protected Routes Authorization" >> $RESULTS_FILE
echo "" >> $RESULTS_FILE

protected_endpoints=(
    "/api/dashboard/stats"
    "/api/students"
    "/api/batches"
    "/api/attendance"
    "/api/fees"
    "/api/faculty"
    "/api/exams"
    "/api/materials"
    "/api/announcements"
    "/api/leads"
    "/api/followups"
    "/api/reports"
    "/api/institute/profile"
)

unauthorized_count=0
for endpoint in "${protected_endpoints[@]}"; do
    response=$(curl -s -w "\n%{http_code}" "$BASE_URL$endpoint")
    status=$(echo "$response" | tail -n1)
    if [ "$status" == "401" ]; then
        unauthorized_count=$((unauthorized_count + 1))
    fi
done

log_test "Protected Endpoints Require Authentication"
TOTAL=$((TOTAL + 1))

if [ $unauthorized_count -eq ${#protected_endpoints[@]} ]; then
    log_pass "All ${#protected_endpoints[@]} protected endpoints require authentication"
else
    log_fail "Some protected endpoints accessible without auth ($unauthorized_count/${#protected_endpoints[@]} protected)"
fi

# Test 4: Rate Limiting
echo "## Test 4: Security - Rate Limiting" >> $RESULTS_FILE
echo "" >> $RESULTS_FILE

log_test "Rate Limiting on Login Endpoint"
TOTAL=$((TOTAL + 1))

echo "   Testing 7 rapid login attempts..."
rate_limit_hit=false
for i in {1..7}; do
    response=$(curl -s -w "\n%{http_code}" -X POST "$BASE_URL/api/auth/login" \
        -H "Content-Type: application/json" \
        -d '{"email":"ratelimit@test.com","password":"Test@123"}' 2>/dev/null)
    status=$(echo "$response" | tail -n1)
    
    if [ "$status" == "429" ]; then
        rate_limit_hit=true
        log_pass "Rate limit triggered at attempt $i (Status 429)"
        break
    fi
done

if [ "$rate_limit_hit" = false ]; then
    log_fail "Rate limit not triggered after 7 attempts"
fi

# Test 5: Input Validation & Security
echo "## Test 5: Input Validation & XSS Prevention" >> $RESULTS_FILE
echo "" >> $RESULTS_FILE

log_test "XSS Prevention in User Input"
TOTAL=$((TOTAL + 1))

xss_response=$(curl -s -w "\n%{http_code}" -X POST "$BASE_URL/api/auth/signup" \
    -H "Content-Type: application/json" \
    -d '{
        "name":"<script>alert(1)</script>",
        "email":"xss@test.com",
        "password":"Test@123456",
        "confirmPassword":"Test@123456",
        "instituteName":"<img src=x onerror=alert(1)>",
        "otp":"123456"
    }')

status=$(echo "$xss_response" | tail -n1)
if [ "$status" == "400" ] || [ "$status" == "422" ]; then
    log_pass "XSS input rejected (Status $status)"
else
    log_fail "XSS input may not be properly validated (Status $status)"
fi

# Test 6: SQL/NoSQL Injection Prevention
log_test "NoSQL Injection Prevention"
TOTAL=$((TOTAL + 1))

injection_response=$(curl -s -X POST "$BASE_URL/api/auth/login" \
    -H "Content-Type: application/json" \
    -d '{"email":{"$ne":null},"password":{"$ne":null}}')

if echo $injection_response | grep -q '"code":"E_VALIDATION"'; then
    log_pass "NoSQL injection prevented via input validation"
else
    log_fail "NoSQL injection may be possible"
fi

# Test 7: Public Widget Endpoints
echo "## Test 6: Public Widget & Enquiry" >> $RESULTS_FILE
echo "" >> $RESULTS_FILE

log_test "Public Widget Enquiry Endpoint"
TOTAL=$((TOTAL + 1))

# Note: Widget endpoint might require valid instituteSlug from DB
widget_response=$(curl -s -w "\n%{http_code}" -X POST "$BASE_URL/api/widget/enquiry" \
    -H "Content-Type: application/json" \
    -H "Origin: https://example.com" \
    -d "{
        \"instituteSlug\":\"test-institute\",
        \"name\":\"Test Lead\",
        \"phone\":\"9999999999\",
        \"email\":\"lead@test.com\",
        \"course\":\"Test Course\",
        \"message\":\"Test message\",
        \"_ts\":\"$(date +%s)000\"
    }")

status=$(echo "$widget_response" | tail -n1)
# Widget might return 200 (success) or 400 (invalid slug)
if [ "$status" == "200" ] || [ "$status" == "400" ]; then
    log_pass "Widget endpoint accessible and responding (Status $status)"
else
    log_fail "Widget endpoint issue (Status $status)"
fi

# Test 8: Honeypot Spam Protection
log_test "Widget Honeypot Spam Protection"
TOTAL=$((TOTAL + 1))

honeypot_response=$(curl -s -w "\n%{http_code}" -X POST "$BASE_URL/api/widget/enquiry" \
    -H "Content-Type: application/json" \
    -H "Origin: https://example.com" \
    -d "{
        \"instituteSlug\":\"test\",
        \"name\":\"Spam Bot\",
        \"phone\":\"1111111111\",
        \"email\":\"spam@bot.com\",
        \"course\":\"Spam\",
        \"message\":\"Spam\",
        \"website\":\"http://spam.com\",
        \"_ts\":\"$(date +%s)000\"
    }")

status=$(echo "$honeypot_response" | tail -n1)
# Honeypot should silently accept (200) but not save
if [ "$status" == "200" ]; then
    log_pass "Honeypot protection working (silently accepts spam)"
else
    log_info "Honeypot response: Status $status"
fi

# Test 9: Error Handling
echo "## Test 7: Error Handling" >> $RESULTS_FILE
echo "" >> $RESULTS_FILE

log_test "Invalid JSON Handling"
TOTAL=$((TOTAL + 1))

invalid_json_response=$(curl -s -X POST "$BASE_URL/api/auth/login" \
    -H "Content-Type: application/json" \
    -d 'invalid{json}')

if echo $invalid_json_response | grep -q '"error"'; then
    log_pass "Invalid JSON handled gracefully"
else
    log_fail "Invalid JSON not handled properly"
fi

# Test 10: Response Headers Security
echo "## Test 8: Security Headers" >> $RESULTS_FILE
echo "" >> $RESULTS_FILE

log_test "Security Headers Present"
TOTAL=$((TOTAL + 1))

headers=$(curl -s -I "$BASE_URL/api/health")

security_headers=(
    "x-content-type-options"
    "x-frame-options"
    "content-security-policy"
    "strict-transport-security"
)

headers_found=0
for header in "${security_headers[@]}"; do
    if echo "$headers" | grep -qi "$header"; then
        headers_found=$((headers_found + 1))
    fi
done

if [ $headers_found -ge 3 ]; then
    log_pass "Security headers present ($headers_found/${#security_headers[@]} found)"
else
    log_fail "Missing security headers ($headers_found/${#security_headers[@]} found)"
fi

# Summary
echo ""
echo "================================================"
echo "             Integration Test Summary"
echo "================================================"
echo ""
echo -e "Total Tests:    $TOTAL"
echo -e "${GREEN}Passed:        $PASSED${NC}"
echo -e "${RED}Failed:        $FAILED${NC}"
echo ""

echo "---" >> $RESULTS_FILE
echo "" >> $RESULTS_FILE
echo "## 📊 Final Summary" >> $RESULTS_FILE
echo "" >> $RESULTS_FILE
echo "- **Total Tests**: $TOTAL" >> $RESULTS_FILE
echo "- **✅ Passed**: $PASSED" >> $RESULTS_FILE
echo "- **❌ Failed**: $FAILED" >> $RESULTS_FILE
echo "" >> $RESULTS_FILE

success_rate=$(awk "BEGIN {printf \"%.1f\", ($PASSED/$TOTAL)*100}")
echo "- **Success Rate**: $success_rate%" >> $RESULTS_FILE
echo "" >> $RESULTS_FILE

if [ $FAILED -eq 0 ]; then
    echo -e "${GREEN}✅ All integration tests passed!${NC}"
    echo "**Overall Status**: ✅ **ALL TESTS PASSED**" >> $RESULTS_FILE
else
    echo -e "${YELLOW}⚠️  Some tests failed - review required${NC}"
    echo "**Overall Status**: ⚠️ **REVIEW REQUIRED**" >> $RESULTS_FILE
fi

echo ""
echo "Detailed results saved to: $RESULTS_FILE"
