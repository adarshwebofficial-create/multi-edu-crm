#!/bin/bash

# Expecto EDU CRM - Runtime API Testing Script
# This script tests all critical endpoints

BASE_URL="http://localhost:3000"
RESULTS_FILE="test-results.md"

echo "# Runtime Testing Results - Expecto EDU CRM" > $RESULTS_FILE
echo "**Date**: $(date)" >> $RESULTS_FILE
echo "**Server**: $BASE_URL" >> $RESULTS_FILE
echo "" >> $RESULTS_FILE
echo "---" >> $RESULTS_FILE
echo "" >> $RESULTS_FILE

# Color codes for output
GREEN='\033[0;32m'
RED='\033[0;31m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

# Test counter
TOTAL=0
PASSED=0
FAILED=0
WARNINGS=0

# Function to test endpoint
test_endpoint() {
    local name=$1
    local method=$2
    local endpoint=$3
    local data=$4
    local expected_status=$5
    
    TOTAL=$((TOTAL + 1))
    
    echo -n "Testing $name... "
    
    if [ "$method" == "GET" ]; then
        response=$(curl -s -w "\n%{http_code}" "$BASE_URL$endpoint")
    else
        response=$(curl -s -w "\n%{http_code}" -X "$method" "$BASE_URL$endpoint" \
            -H "Content-Type: application/json" \
            -d "$data")
    fi
    
    status_code=$(echo "$response" | tail -n1)
    body=$(echo "$response" | head -n-1)
    
    if [ "$status_code" == "$expected_status" ]; then
        echo -e "${GREEN}✓ PASS${NC} (Status: $status_code)"
        PASSED=$((PASSED + 1))
        echo "## ✅ $name" >> $RESULTS_FILE
        echo "- **Method**: $method" >> $RESULTS_FILE
        echo "- **Endpoint**: $endpoint" >> $RESULTS_FILE
        echo "- **Status**: $status_code (Expected: $expected_status)" >> $RESULTS_FILE
        echo "- **Result**: PASS" >> $RESULTS_FILE
        echo "" >> $RESULTS_FILE
    else
        echo -e "${RED}✗ FAIL${NC} (Status: $status_code, Expected: $expected_status)"
        FAILED=$((FAILED + 1))
        echo "## ❌ $name" >> $RESULTS_FILE
        echo "- **Method**: $method" >> $RESULTS_FILE
        echo "- **Endpoint**: $endpoint" >> $RESULTS_FILE
        echo "- **Status**: $status_code (Expected: $expected_status)" >> $RESULTS_FILE
        echo "- **Result**: FAIL" >> $RESULTS_FILE
        echo "- **Response**: \`\`\`json" >> $RESULTS_FILE
        echo "$body" | head -c 500 >> $RESULTS_FILE
        echo "\`\`\`" >> $RESULTS_FILE
        echo "" >> $RESULTS_FILE
    fi
}

echo "=========================================="
echo "  Expecto EDU CRM - Runtime API Testing"
echo "=========================================="
echo ""

# 1. Health Check
echo "## 1. System Health Tests" >> $RESULTS_FILE
echo "" >> $RESULTS_FILE
test_endpoint "Health Check" "GET" "/api/health" "" "200"

# 2. Authentication Tests
echo "" >> $RESULTS_FILE
echo "## 2. Authentication Tests" >> $RESULTS_FILE
echo "" >> $RESULTS_FILE

# Test signup validation
test_endpoint "Signup - Missing Fields" "POST" "/api/auth/signup" \
'{
  "name": "Test",
  "email": "test@test.com"
}' "400"

# Test login without credentials
test_endpoint "Login - No Credentials" "POST" "/api/auth/login" \
'{}' "400"

# Test password reset request
test_endpoint "Forgot Password - Invalid Email" "POST" "/api/auth/forgot-password" \
'{
  "email": "invalid"
}' "400"

# 3. Protected Routes (should return 401 without auth)
echo "" >> $RESULTS_FILE
echo "## 3. Protected Routes Tests (Unauthorized Access)" >> $RESULTS_FILE
echo "" >> $RESULTS_FILE

test_endpoint "Dashboard Stats - No Auth" "GET" "/api/dashboard/stats" "" "401"
test_endpoint "Students List - No Auth" "GET" "/api/students" "" "401"
test_endpoint "Batches List - No Auth" "GET" "/api/batches" "" "401"
test_endpoint "Attendance - No Auth" "GET" "/api/attendance" "" "401"
test_endpoint "Fees - No Auth" "GET" "/api/fees" "" "401"
test_endpoint "Faculty - No Auth" "GET" "/api/faculty" "" "401"
test_endpoint "Exams - No Auth" "GET" "/api/exams" "" "401"
test_endpoint "Materials - No Auth" "GET" "/api/materials" "" "401"
test_endpoint "Announcements - No Auth" "GET" "/api/announcements" "" "401"
test_endpoint "Leads - No Auth" "GET" "/api/leads" "" "401"
test_endpoint "Reports - No Auth" "GET" "/api/reports" "" "401"

# 4. Rate Limiting Tests
echo "" >> $RESULTS_FILE
echo "## 4. Rate Limiting Tests" >> $RESULTS_FILE
echo "" >> $RESULTS_FILE

echo -n "Testing Rate Limiting on Login (should block after 5 attempts)... "
rate_limit_triggered=false
for i in {1..7}; do
    response=$(curl -s -w "\n%{http_code}" -X POST "$BASE_URL/api/auth/login" \
        -H "Content-Type: application/json" \
        -d '{"email":"test@test.com","password":"wrong"}' 2>/dev/null)
    status=$(echo "$response" | tail -n1)
    if [ "$status" == "429" ]; then
        rate_limit_triggered=true
        echo -e "${GREEN}✓ PASS${NC} (Rate limit triggered at attempt $i)"
        PASSED=$((PASSED + 1))
        echo "## ✅ Rate Limiting on Login" >> $RESULTS_FILE
        echo "- **Result**: PASS (Triggered at attempt $i)" >> $RESULTS_FILE
        echo "" >> $RESULTS_FILE
        break
    fi
done

TOTAL=$((TOTAL + 1))
if [ "$rate_limit_triggered" = false ]; then
    echo -e "${YELLOW}⚠ WARNING${NC} (Rate limit not triggered after 7 attempts)"
    WARNINGS=$((WARNINGS + 1))
    echo "## ⚠️ Rate Limiting on Login" >> $RESULTS_FILE
    echo "- **Result**: WARNING (Not triggered after 7 attempts)" >> $RESULTS_FILE
    echo "" >> $RESULTS_FILE
fi

# 5. CSRF Tests
echo "" >> $RESULTS_FILE
echo "## 5. CSRF Protection Tests" >> $RESULTS_FILE
echo "" >> $RESULTS_FILE

test_endpoint "CSRF - Missing Origin" "POST" "/api/students" \
'{
  "name": "Test Student"
}' "403"

# 6. Input Validation Tests
echo "" >> $RESULTS_FILE
echo "## 6. Input Validation Tests" >> $RESULTS_FILE
echo "" >> $RESULTS_FILE

test_endpoint "Invalid JSON Body" "POST" "/api/auth/login" \
'invalid json' "400"

test_endpoint "XSS in Input" "POST" "/api/auth/signup" \
'{
  "name": "<script>alert(1)</script>",
  "email": "test@test.com",
  "password": "Test@123456",
  "confirmPassword": "Test@123456",
  "instituteName": "Test",
  "otp": "123456"
}' "400"

# 7. Public Widget Test
echo "" >> $RESULTS_FILE
echo "## 7. Public Widget Tests" >> $RESULTS_FILE
echo "" >> $RESULTS_FILE

test_endpoint "Public Enquiry - Spam Protection" "POST" "/api/widget/enquiry" \
'{
  "instituteSlug": "test",
  "name": "Test Lead",
  "phone": "9999999999",
  "email": "lead@test.com",
  "course": "Test Course",
  "message": "Test message",
  "website": "filled by bot",
  "_ts": "'"$(date +%s)000"'"
}' "200"

# Summary
echo ""
echo "=========================================="
echo "             Test Summary"
echo "=========================================="
echo ""
echo -e "Total Tests:    $TOTAL"
echo -e "${GREEN}Passed:        $PASSED${NC}"
echo -e "${RED}Failed:        $FAILED${NC}"
echo -e "${YELLOW}Warnings:      $WARNINGS${NC}"
echo ""

# Append summary to results file
echo "---" >> $RESULTS_FILE
echo "" >> $RESULTS_FILE
echo "## 📊 Test Summary" >> $RESULTS_FILE
echo "" >> $RESULTS_FILE
echo "- **Total Tests**: $TOTAL" >> $RESULTS_FILE
echo "- **✅ Passed**: $PASSED" >> $RESULTS_FILE
echo "- **❌ Failed**: $FAILED" >> $RESULTS_FILE
echo "- **⚠️ Warnings**: $WARNINGS" >> $RESULTS_FILE
echo "" >> $RESULTS_FILE

success_rate=$(awk "BEGIN {printf \"%.1f\", ($PASSED/$TOTAL)*100}")
echo "- **Success Rate**: $success_rate%" >> $RESULTS_FILE
echo "" >> $RESULTS_FILE

if [ $FAILED -eq 0 ] && [ $WARNINGS -eq 0 ]; then
    echo -e "${GREEN}✅ All tests passed!${NC}"
    echo "**Status**: ✅ ALL TESTS PASSED" >> $RESULTS_FILE
elif [ $FAILED -eq 0 ]; then
    echo -e "${YELLOW}⚠️  All tests passed with warnings${NC}"
    echo "**Status**: ⚠️ PASSED WITH WARNINGS" >> $RESULTS_FILE
else
    echo -e "${RED}❌ Some tests failed${NC}"
    echo "**Status**: ❌ SOME TESTS FAILED" >> $RESULTS_FILE
fi

echo ""
echo "Results saved to: $RESULTS_FILE"
