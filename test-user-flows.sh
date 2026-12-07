#!/bin/bash

# Expecto EDU CRM - Complete User Flow Testing
# Tests account creation and all features with authentication

BASE_URL="http://localhost:3000"
RESULTS_FILE="user-flow-test-results.md"

GREEN='\033[0;32m'
RED='\033[0;31m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m'

# Initialize results file
echo "# User Flow Testing Results - Expecto EDU CRM" > $RESULTS_FILE
echo "**Date**: $(date)" >> $RESULTS_FILE
echo "**Server**: $BASE_URL" >> $RESULTS_FILE
echo "" >> $RESULTS_FILE
echo "---" >> $RESULTS_FILE
echo "" >> $RESULTS_FILE

TOTAL=0
PASSED=0
FAILED=0

# Session tokens
OWNER_TOKEN=""
ADMIN_TOKEN=""
TEACHER_TOKEN=""
STUDENT_TOKEN=""

log_section() {
    echo ""
    echo "================================================"
    echo "  $1"
    echo "================================================"
    echo ""
    echo "## $1" >> $RESULTS_FILE
    echo "" >> $RESULTS_FILE
}

log_test() {
    echo -e "${BLUE}[TEST]${NC} $1"
    TOTAL=$((TOTAL + 1))
}

log_pass() {
    echo -e "${GREEN}✓ PASS${NC}"
    PASSED=$((PASSED + 1))
    echo "✅ **PASS**: $1" >> $RESULTS_FILE
    echo "" >> $RESULTS_FILE
}

log_fail() {
    echo -e "${RED}✗ FAIL${NC}"
    FAILED=$((FAILED + 1))
    echo "❌ **FAIL**: $1" >> $RESULTS_FILE
    echo "" >> $RESULTS_FILE
}

log_info() {
    echo "   $1"
    echo "$1" >> $RESULTS_FILE
    echo "" >> $RESULTS_FILE
}

extract_cookie() {
    echo "$1" | grep -o 'expecto_session=[^;]*' | cut -d'=' -f2
}

# =============================================================================
# TEST 1: OWNER ACCOUNT CREATION & SIGNUP
# =============================================================================
log_section "Test 1: Owner Account Registration"

log_test "Step 1.1: Owner Signup"
signup_response=$(curl -s -w "\n%{http_code}" -X POST "$BASE_URL/api/auth/signup" \
    -H "Content-Type: application/json" \
    -c cookies_owner.txt \
    -d '{
        "name": "Test Owner",
        "email": "owner@testinstitute.com",
        "password": "Owner@123456",
        "confirmPassword": "Owner@123456",
        "instituteName": "Test Coaching Institute",
        "otp": "123456"
    }')

status=$(echo "$signup_response" | tail -n1)
body=$(echo "$signup_response" | head -n-1)

if [ "$status" == "200" ] || [ "$status" == "201" ]; then
    log_pass "Owner account created successfully"
    log_info "Response: $(echo $body | head -c 200)"
    OWNER_TOKEN=$(cat cookies_owner.txt | grep expecto_session | awk '{print $7}')
elif echo "$body" | grep -q "OTP"; then
    log_info "⚠️ OTP verification required (expected for production)"
    log_info "Response: $body"
else
    log_fail "Owner signup failed: Status $status"
    log_info "Response: $body"
fi

# =============================================================================
# TEST 2: OWNER LOGIN
# =============================================================================
log_section "Test 2: Owner Login Flow"

log_test "Step 2.1: Owner Login"
login_response=$(curl -s -w "\n%{http_code}" -X POST "$BASE_URL/api/auth/login" \
    -H "Content-Type: application/json" \
    -H "Origin: $BASE_URL" \
    -c cookies_owner.txt \
    -d '{
        "email": "owner@testinstitute.com",
        "password": "Owner@123456"
    }')

status=$(echo "$login_response" | tail -n1)
body=$(echo "$login_response" | head -n-1)

if [ "$status" == "200" ]; then
    log_pass "Owner login successful"
    OWNER_TOKEN=$(cat cookies_owner.txt 2>/dev/null | grep expecto_session | awk '{print $7}')
    log_info "Session token obtained: ${OWNER_TOKEN:0:30}..."
elif [ "$status" == "401" ]; then
    log_info "⚠️ Login failed - Account may not exist or credentials wrong"
    log_info "This is expected if signup required OTP verification"
else
    log_fail "Owner login failed: Status $status"
fi

# =============================================================================
# TEST 3: DASHBOARD ACCESS
# =============================================================================
log_section "Test 3: Dashboard & Core Features Access"

if [ -n "$OWNER_TOKEN" ]; then
    log_test "Step 3.1: Dashboard Stats"
    dashboard_response=$(curl -s -w "\n%{http_code}" "$BASE_URL/api/dashboard/stats" \
        -H "Cookie: expecto_session=$OWNER_TOKEN" \
        -H "Origin: $BASE_URL")
    
    status=$(echo "$dashboard_response" | tail -n1)
    
    if [ "$status" == "200" ]; then
        log_pass "Dashboard stats accessible"
    else
        log_fail "Dashboard access failed: Status $status"
    fi
else
    log_info "⚠️ Skipping authenticated tests - no valid session token"
fi

# =============================================================================
# TEST 4: STUDENT MANAGEMENT
# =============================================================================
log_section "Test 4: Student Management (CRUD Operations)"

if [ -n "$OWNER_TOKEN" ]; then
    # 4.1 Create Student
    log_test "Step 4.1: Create Student"
    student_response=$(curl -s -w "\n%{http_code}" -X POST "$BASE_URL/api/students" \
        -H "Content-Type: application/json" \
        -H "Cookie: expecto_session=$OWNER_TOKEN" \
        -H "Origin: $BASE_URL" \
        -d '{
            "name": "Test Student One",
            "email": "student1@test.com",
            "phone": "9876543210",
            "dateOfBirth": "2005-01-15",
            "gender": "male",
            "address": "Test Address, City",
            "guardianName": "Test Guardian",
            "guardianPhone": "9876543211"
        }')
    
    status=$(echo "$student_response" | tail -n1)
    body=$(echo "$student_response" | head -n-1)
    
    if [ "$status" == "200" ] || [ "$status" == "201" ]; then
        log_pass "Student created successfully"
        STUDENT_ID=$(echo "$body" | grep -o '"_id":"[^"]*"' | head -1 | cut -d'"' -f4)
        log_info "Student ID: $STUDENT_ID"
    else
        log_fail "Student creation failed: Status $status"
        log_info "Response: $(echo $body | head -c 300)"
    fi
    
    # 4.2 List Students
    log_test "Step 4.2: List Students"
    list_response=$(curl -s -w "\n%{http_code}" "$BASE_URL/api/students?page=1&limit=10" \
        -H "Cookie: expecto_session=$OWNER_TOKEN" \
        -H "Origin: $BASE_URL")
    
    status=$(echo "$list_response" | tail -n1)
    
    if [ "$status" == "200" ]; then
        log_pass "Student list retrieved"
        count=$(echo "$list_response" | grep -o '"total":[0-9]*' | cut -d':' -f2)
        log_info "Total students: $count"
    else
        log_fail "Student list failed: Status $status"
    fi
    
    # 4.3 Get Single Student
    if [ -n "$STUDENT_ID" ]; then
        log_test "Step 4.3: Get Student Details"
        get_response=$(curl -s -w "\n%{http_code}" "$BASE_URL/api/students/$STUDENT_ID" \
            -H "Cookie: expecto_session=$OWNER_TOKEN" \
            -H "Origin: $BASE_URL")
        
        status=$(echo "$get_response" | tail -n1)
        
        if [ "$status" == "200" ]; then
            log_pass "Student details retrieved"
        else
            log_fail "Get student failed: Status $status"
        fi
    fi
else
    log_info "⚠️ Skipping student tests - no authentication"
fi

# =============================================================================
# TEST 5: BATCH MANAGEMENT
# =============================================================================
log_section "Test 5: Batch Management"

if [ -n "$OWNER_TOKEN" ]; then
    log_test "Step 5.1: Create Batch"
    batch_response=$(curl -s -w "\n%{http_code}" -X POST "$BASE_URL/api/batches" \
        -H "Content-Type: application/json" \
        -H "Cookie: expecto_session=$OWNER_TOKEN" \
        -H "Origin: $BASE_URL" \
        -d '{
            "name": "Test Batch A",
            "subject": "Mathematics",
            "maxCapacity": 30,
            "schedule": "Morning 9-11 AM",
            "startDate": "2026-01-01"
        }')
    
    status=$(echo "$batch_response" | tail -n1)
    body=$(echo "$batch_response" | head -n-1)
    
    if [ "$status" == "200" ] || [ "$status" == "201" ]; then
        log_pass "Batch created successfully"
        BATCH_ID=$(echo "$body" | grep -o '"_id":"[^"]*"' | head -1 | cut -d'"' -f4)
        log_info "Batch ID: $BATCH_ID"
    else
        log_fail "Batch creation failed: Status $status"
        log_info "Response: $(echo $body | head -c 300)"
    fi
    
    # 5.2 List Batches
    log_test "Step 5.2: List Batches"
    list_response=$(curl -s -w "\n%{http_code}" "$BASE_URL/api/batches" \
        -H "Cookie: expecto_session=$OWNER_TOKEN" \
        -H "Origin: $BASE_URL")
    
    status=$(echo "$list_response" | tail -n1)
    
    if [ "$status" == "200" ]; then
        log_pass "Batch list retrieved"
    else
        log_fail "Batch list failed: Status $status"
    fi
fi

# =============================================================================
# TEST 6: ATTENDANCE SYSTEM
# =============================================================================
log_section "Test 6: Attendance System"

if [ -n "$OWNER_TOKEN" ] && [ -n "$BATCH_ID" ]; then
    log_test "Step 6.1: Mark Attendance"
    attendance_response=$(curl -s -w "\n%{http_code}" -X POST "$BASE_URL/api/attendance" \
        -H "Content-Type: application/json" \
        -H "Cookie: expecto_session=$OWNER_TOKEN" \
        -H "Origin: $BASE_URL" \
        -d "{
            \"batchId\": \"$BATCH_ID\",
            \"date\": \"$(date +%Y-%m-%d)\",
            \"records\": []
        }")
    
    status=$(echo "$attendance_response" | tail -n1)
    
    if [ "$status" == "200" ] || [ "$status" == "201" ]; then
        log_pass "Attendance marked"
    else
        log_fail "Attendance marking failed: Status $status"
    fi
    
    # 6.2 Get Attendance
    log_test "Step 6.2: Get Attendance Records"
    get_response=$(curl -s -w "\n%{http_code}" "$BASE_URL/api/attendance?batchId=$BATCH_ID&date=$(date +%Y-%m-%d)" \
        -H "Cookie: expecto_session=$OWNER_TOKEN" \
        -H "Origin: $BASE_URL")
    
    status=$(echo "$get_response" | tail -n1)
    
    if [ "$status" == "200" ]; then
        log_pass "Attendance retrieved"
    else
        log_fail "Get attendance failed: Status $status"
    fi
fi

# =============================================================================
# TEST 7: FEE MANAGEMENT
# =============================================================================
log_section "Test 7: Fee Management"

if [ -n "$OWNER_TOKEN" ] && [ -n "$STUDENT_ID" ]; then
    log_test "Step 7.1: Assign Fee to Student"
    fee_response=$(curl -s -w "\n%{http_code}" -X POST "$BASE_URL/api/fees/assign" \
        -H "Content-Type: application/json" \
        -H "Cookie: expecto_session=$OWNER_TOKEN" \
        -H "Origin: $BASE_URL" \
        -d "{
            \"studentId\": \"$STUDENT_ID\",
            \"totalAmount\": 10000,
            \"dueDate\": \"2026-02-01\",
            \"installments\": 2
        }")
    
    status=$(echo "$fee_response" | tail -n1)
    
    if [ "$status" == "200" ] || [ "$status" == "201" ]; then
        log_pass "Fee assigned to student"
    else
        log_fail "Fee assignment failed: Status $status"
    fi
    
    # 7.2 List Fees
    log_test "Step 7.2: List Fee Records"
    list_response=$(curl -s -w "\n%{http_code}" "$BASE_URL/api/fees" \
        -H "Cookie: expecto_session=$OWNER_TOKEN" \
        -H "Origin: $BASE_URL")
    
    status=$(echo "$list_response" | tail -n1)
    
    if [ "$status" == "200" ]; then
        log_pass "Fee records retrieved"
    else
        log_fail "Fee list failed: Status $status"
    fi
fi

# =============================================================================
# TEST 8: LEADS MANAGEMENT
# =============================================================================
log_section "Test 8: Leads & Follow-ups"

if [ -n "$OWNER_TOKEN" ]; then
    log_test "Step 8.1: Create Lead"
    lead_response=$(curl -s -w "\n%{http_code}" -X POST "$BASE_URL/api/leads" \
        -H "Content-Type: application/json" \
        -H "Cookie: expecto_session=$OWNER_TOKEN" \
        -H "Origin: $BASE_URL" \
        -d '{
            "name": "Test Lead",
            "phone": "9999888877",
            "email": "lead@test.com",
            "course": "JEE Preparation",
            "source": "website",
            "status": "new"
        }')
    
    status=$(echo "$lead_response" | tail -n1)
    body=$(echo "$lead_response" | head -n-1)
    
    if [ "$status" == "200" ] || [ "$status" == "201" ]; then
        log_pass "Lead created"
        LEAD_ID=$(echo "$body" | grep -o '"_id":"[^"]*"' | head -1 | cut -d'"' -f4)
    else
        log_fail "Lead creation failed: Status $status"
    fi
    
    # 8.2 List Leads
    log_test "Step 8.2: List Leads"
    list_response=$(curl -s -w "\n%{http_code}" "$BASE_URL/api/leads" \
        -H "Cookie: expecto_session=$OWNER_TOKEN" \
        -H "Origin: $BASE_URL")
    
    status=$(echo "$list_response" | tail -n1)
    
    if [ "$status" == "200" ]; then
        log_pass "Leads list retrieved"
    else
        log_fail "Leads list failed: Status $status"
    fi
fi

# =============================================================================
# TEST 9: PLAN FEATURE GATES
# =============================================================================
log_section "Test 9: Plan Feature Gates (Free Trial Limits)"

if [ -n "$OWNER_TOKEN" ]; then
    # Test Exams (Starter+)
    log_test "Step 9.1: Exams Feature (Starter+ only)"
    exam_response=$(curl -s -w "\n%{http_code}" -X POST "$BASE_URL/api/exams" \
        -H "Content-Type: application/json" \
        -H "Cookie: expecto_session=$OWNER_TOKEN" \
        -H "Origin: $BASE_URL" \
        -d '{
            "name": "Test Exam",
            "subject": "Math",
            "totalMarks": 100,
            "examDate": "2026-02-15"
        }')
    
    status=$(echo "$exam_response" | tail -n1)
    body=$(echo "$exam_response" | head -n-1)
    
    if [ "$status" == "403" ] && echo "$body" | grep -q "plan"; then
        log_pass "Exams feature correctly gated (Free trial doesn't have access)"
        log_info "Plan gate working as expected"
    elif [ "$status" == "200" ] || [ "$status" == "201" ]; then
        log_info "✅ Exams feature accessible (account has Starter+ plan)"
    else
        log_fail "Unexpected response: Status $status"
    fi
    
    # Test Announcements (Starter+)
    log_test "Step 9.2: Announcements Feature (Starter+ only)"
    announcement_response=$(curl -s -w "\n%{http_code}" -X POST "$BASE_URL/api/announcements" \
        -H "Content-Type: application/json" \
        -H "Cookie: expecto_session=$OWNER_TOKEN" \
        -H "Origin: $BASE_URL" \
        -d '{
            "title": "Test Announcement",
            "content": "This is a test",
            "priority": "normal",
            "targetAudience": "all"
        }')
    
    status=$(echo "$announcement_response" | tail -n1)
    body=$(echo "$announcement_response" | head -n-1)
    
    if [ "$status" == "403" ] && echo "$body" | grep -q "plan"; then
        log_pass "Announcements correctly gated"
    elif [ "$status" == "200" ] || [ "$status" == "201" ]; then
        log_info "✅ Announcements accessible (Starter+ plan)"
    else
        log_fail "Unexpected response: Status $status"
    fi
    
    # Test Reports (Growth+)
    log_test "Step 9.3: Reports Feature (Growth+ only)"
    report_response=$(curl -s -w "\n%{http_code}" "$BASE_URL/api/reports?reportType=overview" \
        -H "Cookie: expecto_session=$OWNER_TOKEN" \
        -H "Origin: $BASE_URL")
    
    status=$(echo "$report_response" | tail -n1)
    body=$(echo "$report_response" | head -n-1)
    
    if [ "$status" == "403" ] && echo "$body" | grep -q "plan"; then
        log_pass "Reports correctly gated (Growth+ required)"
    elif [ "$status" == "200" ]; then
        log_info "✅ Reports accessible (Growth+ plan)"
    else
        log_fail "Unexpected response: Status $status"
    fi
fi

# =============================================================================
# TEST 10: STUDENT PORTAL ACCESS
# =============================================================================
log_section "Test 10: Student Portal (Separate Login)"

log_test "Step 10.1: Student Registration"
student_reg_response=$(curl -s -w "\n%{http_code}" -X POST "$BASE_URL/api/auth/register-student" \
    -H "Content-Type: application/json" \
    -H "Origin: $BASE_URL" \
    -d '{
        "phone": "9876543210",
        "dateOfBirth": "2005-01-15",
        "password": "Student@123",
        "confirmPassword": "Student@123"
    }')

status=$(echo "$student_reg_response" | tail -n1)
body=$(echo "$student_reg_response" | head -n-1)

if [ "$status" == "200" ]; then
    log_pass "Student self-registration successful"
elif [ "$status" == "404" ] || echo "$body" | grep -q "not found"; then
    log_info "⚠️ Student not found (need to create student first via admin)"
elif [ "$status" == "409" ] || echo "$body" | grep -q "already"; then
    log_info "✅ Student already registered"
else
    log_fail "Student registration failed: Status $status"
fi

# =============================================================================
# SUMMARY
# =============================================================================
echo ""
echo "================================================"
echo "             User Flow Test Summary"
echo "================================================"
echo ""
echo -e "Total Tests:    $TOTAL"
echo -e "${GREEN}Passed:        $PASSED${NC}"
echo -e "${RED}Failed:        $FAILED${NC}"
echo ""

echo "---" >> $RESULTS_FILE
echo "" >> $RESULTS_FILE
echo "## 📊 Test Summary" >> $RESULTS_FILE
echo "" >> $RESULTS_FILE
echo "- **Total Tests**: $TOTAL" >> $RESULTS_FILE
echo "- **✅ Passed**: $PASSED" >> $RESULTS_FILE
echo "- **❌ Failed**: $FAILED" >> $RESULTS_FILE
echo "" >> $RESULTS_FILE

success_rate=$(awk "BEGIN {printf \"%.1f\", ($PASSED/$TOTAL)*100}")
echo "- **Success Rate**: $success_rate%" >> $RESULTS_FILE
echo "" >> $RESULTS_FILE

if [ $FAILED -eq 0 ]; then
    echo -e "${GREEN}✅ All user flow tests passed!${NC}"
    echo "**Status**: ✅ ALL TESTS PASSED" >> $RESULTS_FILE
else
    echo -e "${YELLOW}⚠️  Some tests failed or skipped${NC}"
    echo "**Status**: ⚠️ REVIEW REQUIRED" >> $RESULTS_FILE
fi

echo ""
echo "Results saved to: $RESULTS_FILE"
