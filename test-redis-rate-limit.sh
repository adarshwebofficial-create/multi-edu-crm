#!/bin/bash

# Test Redis Rate Limiting
# This will test if Redis rate limiter is working by making multiple requests

echo "🧪 Testing Redis Rate Limiter for Expecto EDU CRM"
echo "=================================================="
echo ""

BASE_URL="http://localhost:3000"
TEST_EMAIL="ratelimit-test@example.com"

echo "📋 Test: Login Rate Limiting (Max 10 attempts per 15 minutes)"
echo "Will make 12 login attempts - last 2 should be blocked"
echo ""

SUCCESS_COUNT=0
BLOCKED_COUNT=0

for i in {1..12}; do
    echo -n "Attempt $i: "
    
    RESPONSE=$(curl -s -X POST "$BASE_URL/api/auth/login" \
        -H "Content-Type: application/json" \
        -d "{\"email\":\"$TEST_EMAIL\",\"password\":\"WrongPassword123\"}" \
        -w "\n%{http_code}")
    
    HTTP_CODE=$(echo "$RESPONSE" | tail -n1)
    BODY=$(echo "$RESPONSE" | head -n-1)
    
    if [ "$HTTP_CODE" = "429" ]; then
        echo "❌ BLOCKED (429 Too Many Requests) ✅"
        BLOCKED_COUNT=$((BLOCKED_COUNT + 1))
    elif [ "$HTTP_CODE" = "401" ]; then
        echo "✅ Request Allowed (401 Invalid Credentials)"
        SUCCESS_COUNT=$((SUCCESS_COUNT + 1))
    else
        echo "⚠️  Unexpected Response ($HTTP_CODE)"
        echo "   Response: $BODY"
    fi
    
    sleep 0.5
done

echo ""
echo "=================================================="
echo "📊 Test Results:"
echo "   Allowed Requests: $SUCCESS_COUNT (Expected: 10)"
echo "   Blocked Requests: $BLOCKED_COUNT (Expected: 2)"
echo ""

if [ $BLOCKED_COUNT -ge 2 ]; then
    echo "✅ Redis Rate Limiting is WORKING!"
    echo "   Upstash Redis successfully blocking requests after limit"
else
    echo "❌ Rate Limiting NOT working properly"
    echo "   Check Redis credentials in .env file"
fi

echo ""
echo "🔍 To verify in Upstash Dashboard:"
echo "   1. Go to: https://console.upstash.com"
echo "   2. Click your database: known-bulldog-248767"
echo "   3. Go to 'Data Browser' tab"
echo "   4. You should see keys like: rate-limit:auth:login:*"
echo ""
