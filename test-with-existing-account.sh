#!/bin/bash

# Test with existing account or create via browser
# This script assumes you have an account already or will create one manually

BASE_URL="http://localhost:3000"
RESULTS_FILE="authenticated-flow-test.md"

GREEN='\033[0;32m'
RED='\033[0;31m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m'

echo "# Authenticated Flow Testing - Expecto EDU CRM" > $RESULTS_FILE
echo "**Date**: $(date)" >> $RESULTS_FILE
echo "" >> $RESULTS_FILE

TOTAL=0
PASSED=0
FAILED=0

log_test() {
    echo -e "${BLUE}[TEST]${NC} $1"
    TOTAL=$((TOTAL + 1))
}

log_pass() {
    echo -e "${GREEN}✓ PASS${NC}: $1"
    PASSED=$((PASSED + 1))
    echo "✅ $1" >> $RESULTS_FILE
}

log_fail() {
    echo -e "${RED}✗ FAIL${NC}: $1"
    FAILED=$((FAILED + 1))
    echo "❌ $1" >> $RESULTS_FILE
}

log_info() {
    echo "   $1"
    echo "$1" >> $RESULTS_FILE
}

echo ""
echo "================================================"
echo "   Testing Instructions"
echo "================================================"
echo ""
echo "This test requires a manual step:"
echo "1. Open browser: $BASE_URL"
echo "2. Create an account (Owner signup)"
echo "3. Complete OTP verification"
echo "4. Login to dashboard"
echo "5. Press Enter to continue with API tests..."
echo ""
read -p "Press Enter when you're logged in: "

echo ""
echo "Now testing API endpoints that require authentication..."
echo ""

# Test with browser cookies
COOKIE_FILE="browser_cookies.txt"

echo "## Test Results" >> $RESULTS_FILE
echo "" >> $RESULTS_FILE

# Get session cookie from browser (manual step)
echo "To get your session cookie:"
echo "1. Open browser DevTools (F12)"
echo "2. Go to Application/Storage > Cookies"
echo "3. Copy the 'expecto_session' value"
echo "4. Paste it here:"
read -p "Session Token: " SESSION_TOKEN

if [ -z "$SESSION_TOKEN" ]; then
    echo ""
    echo "No session token provided. Cannot continue with authenticated tests."
    echo "Please run the browser tests manually or provide a valid session token."
    exit 1
fi

echo ""
echo "Testing with provided session token..."
echo ""

# TEST 1: Dashboard Stats
log_test "Dashboard Stats API"
response=$(curl -s -w "\n%{http_code}" "$BASE_URL/api/dashboard/stats" \
    -H "Cookie: expecto_session=$SESSION_TOKEN" \
    -H "Origin: $BASE_URL")

status=$(echo "$response" | tail -n1)
body=$(echo "$response" | head -n-1)

if [ "$status" == "200" ]; then
    log_pass "Dashboard stats accessible"
    log_info "Response: $(echo $body | head -c 150)"
else
    log_fail "Dashboard stats failed (Status: $status)"
fi

# TEST 2: Students List
log_test "Students List API"
response=$(curl -s -w "\n%{http_code}" "$BASE_URL/api/students" \
    -H "Cookie: expecto_session=$SESSION_TOKEN" \
    -H "Origin: $BASE_URL")

status=$(echo "$response" | tail -n1)
body=$(echo "$response" | head -n-1)

if [ "$status" == "200" ]; then
    log_pass "Students list accessible"
    count=$(echo "$body" | grep -o '"total":[0-9]*' | cut -d':' -f2 | head -1)
    log_info "Total students: ${count:-0}"
else
    log_fail "Students list failed (Status: $status)"
fi

# TEST 3: Batches List
log_test "Batches List API"
response=$(curl -s -w "\n%{http_code}" "$BASE_URL/api/batches" \
    -H "Cookie: expecto_session=$SESSION_TOKEN" \
    -H "Origin: $BASE_URL")

status=$(echo "$response" | tail -n1)

if [ "$status" == "200" ]; then
    log_pass "Batches list accessible"
else
    log_fail "Batches list failed (Status: $status)"
fi

# TEST 4: Fees List
log_test "Fees List API"
response=$(curl -s -w "\n%{http_code}" "$BASE_URL/api/fees" \
    -H "Cookie: expecto_session=$SESSION_TOKEN" \
    -H "Origin: $BASE_URL")

status=$(echo "$response" | tail -n1)

if [ "$status" == "200" ]; then
    log_pass "Fees list accessible"
else
    log_fail "Fees list failed (Status: $status)"
fi

# TEST 5: Leads List
log_test "Leads List API"
response=$(curl -s -w "\n%{http_code}" "$BASE_URL/api/leads" \
    -H "Cookie: expecto_session=$SESSION_TOKEN" \
    -H "Origin: $BASE_URL")

status=$(echo "$response" | tail -n1)

if [ "$status" == "200" ]; then
    log_pass "Leads list accessible"
else
    log_fail "Leads list failed (Status: $status)"
fi

# TEST 6: Faculty List
log_test "Faculty List API"
response=$(curl -s -w "\n%{http_code}" "$BASE_URL/api/faculty" \
    -H "Cookie: expecto_session=$SESSION_TOKEN" \
    -H "Origin: $BASE_URL")

status=$(echo "$response" | tail -n1)

if [ "$status" == "200" ]; then
    log_pass "Faculty list accessible"
else
    log_fail "Faculty list failed (Status: $status)"
fi

# TEST 7: Institute Profile
log_test "Institute Profile API"
response=$(curl -s -w "\n%{http_code}" "$BASE_URL/api/institute/profile" \
    -H "Cookie: expecto_session=$SESSION_TOKEN" \
    -H "Origin: $BASE_URL")

status=$(echo "$response" | tail -n1)

if [ "$status" == "200" ]; then
    log_pass "Institute profile accessible"
else
    log_fail "Institute profile failed (Status: $status)"
fi

# TEST 8: Create Student
log_test "Create Student API"
response=$(curl -s -w "\n%{http_code}" -X POST "$BASE_URL/api/students" \
    -H "Content-Type: application/json" \
    -H "Cookie: expecto_session=$SESSION_TOKEN" \
    -H "Origin: $BASE_URL" \
    -d "{
        \"name\": \"Test Student $(date +%s)\",
        \"email\": \"student$(date +%s)@test.com\",
        \"phone\": \"98765$(date +%s | tail -c 6)\",
        \"dateOfBirth\": \"2005-01-15\",
        \"gender\": \"male\",
        \"address\": \"Test Address\",
        \"guardianName\": \"Test Guardian\",
        \"guardianPhone\": \"9876543211\"
    }")

status=$(echo "$response" | tail -n1)
body=$(echo "$response" | head -n-1)

if [ "$status" == "200" ] || [ "$status" == "201" ]; then
    log_pass "Student created successfully"
    STUDENT_ID=$(echo "$body" | grep -o '"_id":"[^"]*"' | head -1 | cut -d'"' -f4)
    log_info "Student ID: $STUDENT_ID"
elif [ "$status" == "403" ] && echo "$body" | grep -q "plan"; then
    log_info "⚠️ Student limit reached (Free trial: 15 students)"
    log_pass "Plan limit enforcement working correctly"
else
    log_fail "Student creation failed (Status: $status)"
    log_info "Response: $(echo $body | head -c 200)"
fi

# TEST 9: Create Batch
log_test "Create Batch API"
response=$(curl -s -w "\n%{http_code}" -X POST "$BASE_URL/api/batches" \
    -H "Content-Type: application/json" \
    -H "Cookie: expecto_session=$SESSION_TOKEN" \
    -H "Origin: $BASE_URL" \
    -d "{
        \"name\": \"Test Batch $(date +%s | tail -c 4)\",
        \"subject\": \"Mathematics\",
        \"maxCapacity\": 30,
        \"schedule\": \"Morning\",
        \"startDate\": \"2026-01-15\"
    }")

status=$(echo "$response" | tail -n1)
body=$(echo "$response" | head -n-1)

if [ "$status" == "200" ] || [ "$status" == "201" ]; then
    log_pass "Batch created successfully"
    BATCH_ID=$(echo "$body" | grep -o '"_id":"[^"]*"' | head -1 | cut -d'"' -f4)
    log_info "Batch ID: $BATCH_ID"
elif [ "$status" == "403" ] && echo "$body" | grep -q "plan"; then
    log_info "⚠️ Batch limit reached (Free trial: 1 batch)"
    log_pass "Plan limit enforcement working correctly"
else
    log_fail "Batch creation failed (Status: $status)"
fi

# TEST 10: Create Lead
log_test "Create Lead API"
response=$(curl -s -w "\n%{http_code}" -X POST "$BASE_URL/api/leads" \
    -H "Content-Type: application/json" \
    -H "Cookie: expecto_session=$SESSION_TOKEN" \
    -H "Origin: $BASE_URL" \
    -d "{
        \"name\": \"Test Lead\",
        \"phone\": \"99998$(date +%s | tail -c 6)\",
        \"email\": \"lead$(date +%s)@test.com\",
        \"course\": \"Test Course\",
        \"source\": \"website\",
        \"status\": \"new\"
    }")

status=$(echo "$response" | tail -n1)

if [ "$status" == "200" ] || [ "$status" == "201" ]; then
    log_pass "Lead created successfully"
else
    log_fail "Lead creation failed (Status: $status)"
fi

echo ""
echo "================================================"
echo "             Test Summary"
echo "================================================"
echo ""
echo -e "Total Tests:    $TOTAL"
echo -e "${GREEN}Passed:        $PASSED${NC}"
echo -e "${RED}Failed:        $FAILED${NC}"
echo ""

echo "" >> $RESULTS_FILE
echo "---" >> $RESULTS_FILE
echo "" >> $RESULTS_FILE
echo "**Total**: $TOTAL | **Passed**: $PASSED | **Failed**: $FAILED" >> $RESULTS_FILE

success_rate=$(awk "BEGIN {printf \"%.1f\", ($PASSED/$TOTAL)*100}")
echo "**Success Rate**: $success_rate%" >> $RESULTS_FILE

if [ $FAILED -eq 0 ]; then
    echo -e "${GREEN}✅ All authenticated flow tests passed!${NC}"
else
    echo -e "${YELLOW}⚠️  Some tests failed${NC}"
fi

echo ""
echo "Results saved to: $RESULTS_FILE"
