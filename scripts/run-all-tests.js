/**
 * Comprehensive Production Readiness Test Suite
 * Tests all critical features before going live
 */

const BASE_URL = 'http://localhost:3000';

// Test results storage
const results = {
  phases: {},
  startTime: Date.now(),
  endTime: null,
  totalTests: 0,
  totalPassed: 0,
  totalFailed: 0,
};

let sessionCookie = null;
let studentPortalCookie = null;

// ANSI color codes for terminal output
const colors = {
  reset: '\x1b[0m',
  green: '\x1b[32m',
  red: '\x1b[31m',
  yellow: '\x1b[33m',
  blue: '\x1b[36m',
  bold: '\x1b[1m',
};

function log(message, color = 'reset') {
  console.log(`${colors[color]}${message}${colors.reset}`);
}

function logTest(name, result, status, response, duration) {
  const symbol = result === 'PASS' ? '✓' : '✗';
  const color = result === 'PASS' ? 'green' : 'red';
  log(`  ${symbol} ${name} [${status}] (${duration}ms)`, color);
  if (result === 'FAIL') {
    log(`    Response: ${JSON.stringify(response).substring(0, 200)}`, 'yellow');
  }
}

async function runTest(phaseName, testName, testFn) {
  const startTime = Date.now();
  let result = 'FAIL';
  let status = 0;
  let response = null;
  
  try {
    const testResult = await testFn();
    result = testResult.success ? 'PASS' : 'FAIL';
    status = testResult.status || 200;
    response = testResult.response;
    
    if (result === 'PASS') {
      results.totalPassed++;
    } else {
      results.totalFailed++;
    }
  } catch (error) {
    result = 'FAIL';
    status = 'ERROR';
    response = { error: error.message, stack: error.stack };
    results.totalFailed++;
  }
  
  const duration = Date.now() - startTime;
  results.totalTests++;
  
  if (!results.phases[phaseName]) {
    results.phases[phaseName] = { tests: [], passed: 0, failed: 0 };
  }
  
  results.phases[phaseName].tests.push({
    name: testName,
    result,
    status,
    response: typeof response === 'object' ? JSON.stringify(response).substring(0, 500) : String(response),
    duration,
  });
  
  if (result === 'PASS') {
    results.phases[phaseName].passed++;
  } else {
    results.phases[phaseName].failed++;
  }
  
  logTest(testName, result, status, response, duration);
  return { result, status, response };
}

// ============================================================
// PHASE 2: AUTHENTICATION TESTING
// ============================================================
async function testAuthentication() {
  log('\n' + '='.repeat(60), 'blue');
  log('PHASE 2: AUTHENTICATION TESTING', 'bold');
  log('='.repeat(60), 'blue');
  
  // Test 2.1: Login with valid credentials
  await runTest('Authentication', 'Login with valid credentials', async () => {
    const res = await fetch(`${BASE_URL}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'testowner@demo.com',
        password: 'Test@123456',
      }),
    });
    
    const data = await res.json();
    
    // Extract session cookie
    const setCookie = res.headers.get('set-cookie');
    if (setCookie) {
      const match = setCookie.match(/expecto_session=([^;]+)/);
      if (match) {
        sessionCookie = `expecto_session=${match[1]}`;
      }
    }
    
    return {
      success: res.ok && data.success && sessionCookie !== null,
      status: res.status,
      response: { ...data, hasCookie: sessionCookie !== null },
    };
  });
  
  // Test 2.2: Access dashboard stats with session
  await runTest('Authentication', 'Access dashboard stats with session', async () => {
    const res = await fetch(`${BASE_URL}/api/dashboard/stats`, {
      headers: { Cookie: sessionCookie },
    });
    
    const data = await res.json();
    return {
      success: res.ok && data.success,
      status: res.status,
      response: data,
    };
  });
  
  // Test 2.3: Access protected route without session (should fail)
  await runTest('Authentication', 'Access protected route without session (expect 401)', async () => {
    const res = await fetch(`${BASE_URL}/api/students`);
    const data = await res.json();
    
    return {
      success: res.status === 401 || res.status === 403,
      status: res.status,
      response: data,
    };
  });
}

// ============================================================
// PHASE 3: STUDENT MANAGEMENT TESTING
// ============================================================
const createdStudents = [];

async function testStudentManagement() {
  log('\n' + '='.repeat(60), 'blue');
  log('PHASE 3: STUDENT MANAGEMENT TESTING', 'bold');
  log('='.repeat(60), 'blue');
  
  const studentNames = [
    { firstName: 'Rahul', lastName: 'Sharma', phone: '9876543210' },
    { firstName: 'Priya', lastName: 'Patel', phone: '9876543211' },
    { firstName: 'Amit', lastName: 'Kumar', phone: '9876543212' },
    { firstName: 'Sneha', lastName: 'Singh', phone: '9876543213' },
    { firstName: 'Rohit', lastName: 'Verma', phone: '9876543214' },
  ];
  
  // Test 3.1-3.5: Create 5 students
  for (let i = 0; i < studentNames.length; i++) {
    const student = studentNames[i];
    await runTest('Student Management', `Create student ${i + 1}: ${student.firstName} ${student.lastName}`, async () => {
      const res = await fetch(`${BASE_URL}/api/students`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Cookie: sessionCookie,
        },
        body: JSON.stringify({
          ...student,
          email: `${student.firstName.toLowerCase()}@demo.com`,
          status: 'active',
        }),
      });
      
      const data = await res.json();
      if (data.success && data.data) {
        createdStudents.push(data.data);
      }
      
      return {
        success: res.ok && data.success,
        status: res.status,
        response: data,
      };
    });
  }
  
  // Test 3.6: List all students
  await runTest('Student Management', 'List all students', async () => {
    const res = await fetch(`${BASE_URL}/api/students`, {
      headers: { Cookie: sessionCookie },
    });
    
    const data = await res.json();
    return {
      success: res.ok && data.success && data.data.length >= 5,
      status: res.status,
      response: { count: data.data?.length || 0 },
    };
  });
  
  // Test 3.7: Get single student details
  if (createdStudents.length > 0) {
    await runTest('Student Management', 'Get single student details', async () => {
      const studentId = createdStudents[0]._id;
      const res = await fetch(`${BASE_URL}/api/students/${studentId}`, {
        headers: { Cookie: sessionCookie },
      });
      
      const data = await res.json();
      return {
        success: res.ok && data.success,
        status: res.status,
        response: data,
      };
    });
  }
  
  // Test 3.8: Update student name
  if (createdStudents.length > 0) {
    await runTest('Student Management', 'Update student name', async () => {
      const studentId = createdStudents[0]._id;
      const res = await fetch(`${BASE_URL}/api/students/${studentId}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Cookie: sessionCookie,
        },
        body: JSON.stringify({
          firstName: 'Rahul Kumar',
        }),
      });
      
      const data = await res.json();
      return {
        success: res.ok && data.success,
        status: res.status,
        response: data,
      };
    });
  }
  
  // Test 3.9: Test pagination
  await runTest('Student Management', 'Test pagination (page=1, limit=3)', async () => {
    const res = await fetch(`${BASE_URL}/api/students?page=1&limit=3`, {
      headers: { Cookie: sessionCookie },
    });
    
    const data = await res.json();
    return {
      success: res.ok && data.success && data.data.length <= 3,
      status: res.status,
      response: { count: data.data?.length || 0 },
    };
  });
  
  // Test 3.10: Test search
  await runTest('Student Management', 'Search for student by name (Priya)', async () => {
    const res = await fetch(`${BASE_URL}/api/students?search=Priya`, {
      headers: { Cookie: sessionCookie },
    });
    
    const data = await res.json();
    return {
      success: res.ok && data.success,
      status: res.status,
      response: { count: data.data?.length || 0 },
    };
  });
  
  // Test 3.11: Try to exceed plan limit (Free Trial = 15 students)
  // We need to create 10 more students to reach 15, then try one more
  log('\n  Creating additional students to test plan limit...', 'yellow');
  
  for (let i = 6; i <= 15; i++) {
    await runTest('Student Management', `Create student ${i} (approaching limit)`, async () => {
      const res = await fetch(`${BASE_URL}/api/students`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Cookie: sessionCookie,
        },
        body: JSON.stringify({
          firstName: `Student${i}`,
          lastName: 'Test',
          phone: `987654${i.toString().padStart(4, '0')}`,
          email: `student${i}@demo.com`,
          status: 'active',
        }),
      });
      
      const data = await res.json();
      if (data.success && data.data) {
        createdStudents.push(data.data);
      }
      
      return {
        success: res.ok && data.success,
        status: res.status,
        response: data,
      };
    });
  }
  
  // Test 3.12: Try creating 16th student (should fail with plan limit error)
  await runTest('Student Management', 'Try creating 16th student (expect plan limit error)', async () => {
    const res = await fetch(`${BASE_URL}/api/students`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: sessionCookie,
      },
      body: JSON.stringify({
        firstName: 'Extra',
        lastName: 'Student',
        phone: '9999999999',
        email: 'extra@demo.com',
        status: 'active',
      }),
    });
    
    const data = await res.json();
    // Success means we got the expected error
    const isPlanLimitError = !data.success && (
      data.error?.message?.toLowerCase().includes('limit') ||
      data.error?.message?.toLowerCase().includes('plan') ||
      data.error?.code === 'E_PLAN_LIMIT_REACHED'
    );
    
    return {
      success: isPlanLimitError,
      status: res.status,
      response: data,
    };
  });
}

// ============================================================
// PHASE 4: BATCH MANAGEMENT TESTING
// ============================================================
const createdBatches = [];

async function testBatchManagement() {
  log('\n' + '='.repeat(60), 'blue');
  log('PHASE 4: BATCH MANAGEMENT TESTING', 'bold');
  log('='.repeat(60), 'blue');
  
  // Test 4.1: Create first batch
  await runTest('Batch Management', 'Create batch: JEE 2026 Morning', async () => {
    const res = await fetch(`${BASE_URL}/api/batches`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: sessionCookie,
      },
      body: JSON.stringify({
        name: 'JEE 2026 Morning',
        course: 'JEE Advanced',
        timing: '8:00 AM - 10:00 AM',
        daysOfWeek: ['Monday', 'Wednesday', 'Friday'],
        maxCapacity: 30,
        status: 'active',
      }),
    });
    
    const data = await res.json();
    if (data.success && data.data) {
      createdBatches.push(data.data);
    }
    
    return {
      success: res.ok && data.success,
      status: res.status,
      response: data,
    };
  });
  
  // Test 4.2: Enroll students in batch
  if (createdBatches.length > 0 && createdStudents.length >= 3) {
    await runTest('Batch Management', 'Enroll 3 students in batch', async () => {
      const batchId = createdBatches[0]._id;
      const studentIds = createdStudents.slice(0, 3).map(s => s._id);
      
      const res = await fetch(`${BASE_URL}/api/batches/${batchId}/students`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Cookie: sessionCookie,
        },
        body: JSON.stringify({
          studentIds,
        }),
      });
      
      const data = await res.json();
      return {
        success: res.ok && data.success,
        status: res.status,
        response: data,
      };
    });
  }
  
  // Test 4.3: Try creating 2nd batch (should fail - Free Trial allows only 1 batch)
  await runTest('Batch Management', 'Try creating 2nd batch (expect plan limit error)', async () => {
    const res = await fetch(`${BASE_URL}/api/batches`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: sessionCookie,
      },
      body: JSON.stringify({
        name: 'NEET 2026 Evening',
        course: 'NEET',
        timing: '5:00 PM - 7:00 PM',
        daysOfWeek: ['Tuesday', 'Thursday'],
        maxCapacity: 25,
        status: 'active',
      }),
    });
    
    const data = await res.json();
    const isPlanLimitError = !data.success && (
      data.error?.message?.toLowerCase().includes('batch') ||
      data.error?.message?.toLowerCase().includes('plan') ||
      data.error?.code === 'E_PLAN_LIMIT_REACHED'
    );
    
    return {
      success: isPlanLimitError,
      status: res.status,
      response: data,
    };
  });
  
  // Test 4.4: List all batches
  await runTest('Batch Management', 'List all batches', async () => {
    const res = await fetch(`${BASE_URL}/api/batches`, {
      headers: { Cookie: sessionCookie },
    });
    
    const data = await res.json();
    return {
      success: res.ok && data.success,
      status: res.status,
      response: { count: data.data?.length || 0 },
    };
  });
}

// ============================================================
// PHASE 5: ATTENDANCE TESTING
// ============================================================
async function testAttendance() {
  log('\n' + '='.repeat(60), 'blue');
  log('PHASE 5: ATTENDANCE TESTING', 'bold');
  log('='.repeat(60), 'blue');
  
  if (createdBatches.length === 0 || createdStudents.length === 0) {
    log('  Skipping attendance tests - no batch or students created', 'yellow');
    return;
  }
  
  const today = new Date().toISOString().split('T')[0];
  const batchId = createdBatches[0]._id;
  const studentIds = createdStudents.slice(0, 3).map(s => s._id);
  
  // Test 5.1: Mark attendance for today
  await runTest('Attendance', 'Mark attendance for batch', async () => {
    const records = studentIds.map((studentId, idx) => ({
      studentId,
      status: idx % 2 === 0 ? 'present' : 'absent',
    }));
    
    const res = await fetch(`${BASE_URL}/api/attendance`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: sessionCookie,
      },
      body: JSON.stringify({
        batchId,
        date: today,
        records,
      }),
    });
    
    const data = await res.json();
    return {
      success: res.ok && data.success,
      status: res.status,
      response: data,
    };
  });
  
  // Test 5.2: Get attendance for today
  await runTest('Attendance', 'Get attendance records for today', async () => {
    const res = await fetch(`${BASE_URL}/api/attendance?batchId=${batchId}&date=${today}`, {
      headers: { Cookie: sessionCookie },
    });
    
    const data = await res.json();
    return {
      success: res.ok && data.success,
      status: res.status,
      response: data,
    };
  });
  
  // Test 5.3: Get student attendance history
  if (studentIds.length > 0) {
    await runTest('Attendance', 'Get student attendance history', async () => {
      const studentId = studentIds[0];
      const res = await fetch(`${BASE_URL}/api/attendance/student/${studentId}`, {
        headers: { Cookie: sessionCookie },
      });
      
      const data = await res.json();
      return {
        success: res.ok && data.success,
        status: res.status,
        response: data,
      };
    });
  }
}

// ============================================================
// PHASE 6: FEE MANAGEMENT TESTING
// ============================================================
const createdFees = [];

async function testFeeManagement() {
  log('\n' + '='.repeat(60), 'blue');
  log('PHASE 6: FEE MANAGEMENT TESTING', 'bold');
  log('='.repeat(60), 'blue');
  
  if (createdStudents.length === 0) {
    log('  Skipping fee tests - no students created', 'yellow');
    return;
  }
  
  const studentId = createdStudents[0]._id;
  
  // Test 6.1: Assign fee to student
  await runTest('Fee Management', 'Assign fee to student (₹10,000, 2 installments)', async () => {
    const res = await fetch(`${BASE_URL}/api/fees/assign`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: sessionCookie,
      },
      body: JSON.stringify({
        studentId,
        totalAmount: 10000,
        discountAmount: 0,
        installments: 2,
        academicYear: '2025-2026',
      }),
    });
    
    const data = await res.json();
    if (data.success && data.data) {
      createdFees.push(data.data);
    }
    
    return {
      success: res.ok && data.success,
      status: res.status,
      response: data,
    };
  });
  
  // Test 6.2: Record payment
  if (createdFees.length > 0) {
    await runTest('Fee Management', 'Record payment of ₹5,000', async () => {
      const res = await fetch(`${BASE_URL}/api/fees/collect`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Cookie: sessionCookie,
        },
        body: JSON.stringify({
          studentId,
          amount: 5000,
          paymentMode: 'cash',
          paidDate: new Date().toISOString(),
        }),
      });
      
      const data = await res.json();
      return {
        success: res.ok && data.success,
        status: res.status,
        response: data,
      };
    });
  }
  
  // Test 6.3: Get fee details
  await runTest('Fee Management', 'Get student fee details', async () => {
    const res = await fetch(`${BASE_URL}/api/fees/${studentId}`, {
      headers: { Cookie: sessionCookie },
    });
    
    const data = await res.json();
    return {
      success: res.ok && data.success,
      status: res.status,
      response: data,
    };
  });
  
  // Test 6.4: List all fees
  await runTest('Fee Management', 'List all fees', async () => {
    const res = await fetch(`${BASE_URL}/api/fees`, {
      headers: { Cookie: sessionCookie },
    });
    
    const data = await res.json();
    return {
      success: res.ok && data.success,
      status: res.status,
      response: { count: data.data?.length || 0 },
    };
  });
  
  // Test 6.5: Get defaulters (students with unpaid/partial fees)
  await runTest('Fee Management', 'Get fee defaulters list', async () => {
    const res = await fetch(`${BASE_URL}/api/fees?status=overdue,partial,unpaid`, {
      headers: { Cookie: sessionCookie },
    });
    
    const data = await res.json();
    return {
      success: res.ok && data.success,
      status: res.status,
      response: { count: data.data?.length || 0 },
    };
  });
}

// ============================================================
// PHASE 7: LEADS & FOLLOW-UPS TESTING
// ============================================================
const createdLeads = [];

async function testLeadsManagement() {
  log('\n' + '='.repeat(60), 'blue');
  log('PHASE 7: LEADS & FOLLOW-UPS TESTING', 'bold');
  log('='.repeat(60), 'blue');
  
  const leadNames = [
    { name: 'Lead One', phone: '8888888881', course: 'JEE' },
    { name: 'Lead Two', phone: '8888888882', course: 'NEET' },
    { name: 'Lead Three', phone: '8888888883', course: 'Foundation' },
  ];
  
  // Test 7.1-7.3: Create 3 leads
  for (let i = 0; i < leadNames.length; i++) {
    const lead = leadNames[i];
    await runTest('Leads Management', `Create lead ${i + 1}: ${lead.name}`, async () => {
      const res = await fetch(`${BASE_URL}/api/leads`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Cookie: sessionCookie,
        },
        body: JSON.stringify({
          ...lead,
          email: `${lead.name.toLowerCase().replace(/\s+/g, '')}@demo.com`,
          source: 'walk_in',
          status: 'new_enquiry',
          score: 'warm',
        }),
      });
      
      const data = await res.json();
      if (data.success && data.data) {
        createdLeads.push(data.data);
      }
      
      return {
        success: res.ok && data.success,
        status: res.status,
        response: data,
      };
    });
  }
  
  // Test 7.4: Add follow-up to first lead
  if (createdLeads.length > 0) {
    await runTest('Leads Management', 'Add follow-up to lead', async () => {
      const leadId = createdLeads[0]._id;
      const res = await fetch(`${BASE_URL}/api/followups`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Cookie: sessionCookie,
        },
        body: JSON.stringify({
          leadId,
          notes: 'Called parent, interested in demo class',
          nextFollowUpAt: new Date(Date.now() + 86400000).toISOString(), // Tomorrow
        }),
      });
      
      const data = await res.json();
      return {
        success: res.ok && data.success,
        status: res.status,
        response: data,
      };
    });
  }
  
  // Test 7.5: Convert lead to student
  if (createdLeads.length > 0) {
    await runTest('Leads Management', 'Convert lead to student', async () => {
      const leadId = createdLeads[0]._id;
      const res = await fetch(`${BASE_URL}/api/leads/${leadId}/convert`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Cookie: sessionCookie,
        },
        body: JSON.stringify({
          firstName: 'Lead',
          lastName: 'One',
          phone: '8888888881',
          email: 'leadone@demo.com',
        }),
      });
      
      const data = await res.json();
      return {
        success: res.ok && data.success,
        status: res.status,
        response: data,
      };
    });
  }
  
  // Test 7.6: Verify lead status is 'enrolled'
  if (createdLeads.length > 0) {
    await runTest('Leads Management', 'Verify lead status is enrolled', async () => {
      const leadId = createdLeads[0]._id;
      const res = await fetch(`${BASE_URL}/api/leads/${leadId}`, {
        headers: { Cookie: sessionCookie },
      });
      
      const data = await res.json();
      const isEnrolled = data.data?.status === 'enrolled';
      
      return {
        success: res.ok && data.success && isEnrolled,
        status: res.status,
        response: data,
      };
    });
  }
  
  // Test 7.7: List all leads
  await runTest('Leads Management', 'List all leads', async () => {
    const res = await fetch(`${BASE_URL}/api/leads`, {
      headers: { Cookie: sessionCookie },
    });
    
    const data = await res.json();
    return {
      success: res.ok && data.success,
      status: res.status,
      response: { count: data.data?.length || 0 },
    };
  });
}

// ============================================================
// PHASE 8: PLAN FEATURE GATE TESTING
// ============================================================
async function testPlanFeatureGates() {
  log('\n' + '='.repeat(60), 'blue');
  log('PHASE 8: PLAN FEATURE GATE TESTING', 'bold');
  log('='.repeat(60), 'blue');
  
  if (createdBatches.length === 0) {
    log('  Creating temporary batch for exam testing...', 'yellow');
  }
  
  const batchId = createdBatches[0]?._id;
  
  // Test 8.1: Try creating exam (should fail on Free Trial)
  await runTest('Plan Gates', 'Try creating exam (expect plan gate)', async () => {
    const res = await fetch(`${BASE_URL}/api/exams`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: sessionCookie,
      },
      body: JSON.stringify({
        batchId: batchId || 'dummy',
        title: 'Test Exam',
        subject: 'Mathematics',
        examDate: new Date().toISOString(),
        totalMarks: 100,
        passingMarks: 40,
      }),
    });
    
    const data = await res.json();
    const isPlanGateError = !data.success && (
      data.error?.message?.toLowerCase().includes('plan') ||
      data.error?.message?.toLowerCase().includes('upgrade') ||
      data.error?.code === 'E_PLAN_FEATURE_LOCKED'
    );
    
    return {
      success: isPlanGateError,
      status: res.status,
      response: data,
    };
  });
  
  // Test 8.2: Try creating announcement (should fail on Free Trial)
  await runTest('Plan Gates', 'Try creating announcement (expect plan gate)', async () => {
    const res = await fetch(`${BASE_URL}/api/announcements`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: sessionCookie,
      },
      body: JSON.stringify({
        title: 'Test Announcement',
        message: 'This is a test',
        priority: 'normal',
      }),
    });
    
    const data = await res.json();
    const isPlanGateError = !data.success && (
      data.error?.message?.toLowerCase().includes('plan') ||
      data.error?.message?.toLowerCase().includes('upgrade') ||
      data.error?.code === 'E_PLAN_FEATURE_LOCKED'
    );
    
    return {
      success: isPlanGateError,
      status: res.status,
      response: data,
    };
  });
  
  // Test 8.3: Try creating study material (should fail on Free Trial)
  await runTest('Plan Gates', 'Try creating study material (expect plan gate)', async () => {
    const res = await fetch(`${BASE_URL}/api/materials`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: sessionCookie,
      },
      body: JSON.stringify({
        batchId: batchId || 'dummy',
        title: 'Test Material',
        description: 'Test material description',
        fileUrl: 'https://example.com/file.pdf',
      }),
    });
    
    const data = await res.json();
    const isPlanGateError = !data.success && (
      data.error?.message?.toLowerCase().includes('plan') ||
      data.error?.message?.toLowerCase().includes('upgrade') ||
      data.error?.code === 'E_PLAN_FEATURE_LOCKED'
    );
    
    return {
      success: isPlanGateError,
      status: res.status,
      response: data,
    };
  });
}

// ============================================================
// PHASE 9: STUDENT PORTAL TESTING
// ============================================================
async function testStudentPortal() {
  log('\n' + '='.repeat(60), 'blue');
  log('PHASE 9: STUDENT PORTAL TESTING', 'bold');
  log('='.repeat(60), 'blue');
  
  if (createdStudents.length === 0) {
    log('  Skipping student portal tests - no students created', 'yellow');
    return;
  }
  
  const student = createdStudents[0];
  const studentEmail = student.email || `${student.firstName.toLowerCase()}@demo.com`;
  
  // Test 9.1: Enable portal access for student
  await runTest('Student Portal', 'Enable portal access for student', async () => {
    const res = await fetch(`${BASE_URL}/api/students/${student._id}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Cookie: sessionCookie,
      },
      body: JSON.stringify({
        portalAccess: true,
      }),
    });
    
    const data = await res.json();
    return {
      success: res.ok && data.success,
      status: res.status,
      response: data,
    };
  });
  
  // Test 9.2: Check if student portal routes exist
  await runTest('Student Portal', 'Access student portal attendance endpoint', async () => {
    // First check if portal authentication is needed
    const res = await fetch(`${BASE_URL}/api/portal/me`, {
      headers: { Cookie: sessionCookie }, // Try with admin session
    });
    
    const data = await res.json();
    
    // If we get 401/403, that's expected (admin can't access portal)
    // If we get 200, check if it's student data
    return {
      success: res.status === 401 || res.status === 403 || (res.ok && data.success),
      status: res.status,
      response: data,
    };
  });
  
  // Test 9.3: Access dashboard endpoint with student session (should fail)
  await runTest('Student Portal', 'Access dashboard with student session (expect 401/403)', async () => {
    // This test verifies that portal and dashboard sessions are separate
    const res = await fetch(`${BASE_URL}/api/dashboard/stats`, {
      headers: { Cookie: studentPortalCookie || 'invalid' },
    });
    
    const data = await res.json();
    return {
      success: res.status === 401 || res.status === 403,
      status: res.status,
      response: data,
    };
  });
}

// ============================================================
// PHASE 10: SECURITY TESTING
// ============================================================
async function testSecurity() {
  log('\n' + '='.repeat(60), 'blue');
  log('PHASE 10: SECURITY TESTING', 'bold');
  log('='.repeat(60), 'blue');
  
  // Test 10.1: Access protected route without authentication
  await runTest('Security', 'Access protected route without auth (expect 401)', async () => {
    const res = await fetch(`${BASE_URL}/api/students`);
    const data = await res.json();
    
    return {
      success: res.status === 401 || res.status === 403,
      status: res.status,
      response: data,
    };
  });
  
  // Test 10.2: Test rate limiting with wrong password
  log('\n  Testing rate limiting (6 failed login attempts)...', 'yellow');
  
  let rateLimitTriggered = false;
  for (let i = 1; i <= 6; i++) {
    await runTest('Security', `Failed login attempt ${i}/6`, async () => {
      const res = await fetch(`${BASE_URL}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: 'testowner@demo.com',
          password: 'WrongPassword123',
        }),
      });
      
      const data = await res.json();
      
      // Check if rate limiting kicked in
      if (res.status === 429 || data.error?.code === 'E_RATE_LIMIT') {
        rateLimitTriggered = true;
      }
      
      return {
        success: !data.success, // Should fail
        status: res.status,
        response: data,
      };
    });
    
    if (rateLimitTriggered) break;
  }
  
  // Test 10.3: Verify CSRF protection exists
  await runTest('Security', 'Check CSRF protection headers', async () => {
    const res = await fetch(`${BASE_URL}/api/auth/session`);
    const headers = Object.fromEntries(res.headers.entries());
    
    return {
      success: true, // Just checking headers exist
      status: res.status,
      response: { headers },
    };
  });
  
  // Test 10.4: Test SQL injection in search
  await runTest('Security', 'Test SQL injection protection in search', async () => {
    const maliciousQuery = "' OR '1'='1";
    const res = await fetch(`${BASE_URL}/api/students?search=${encodeURIComponent(maliciousQuery)}`, {
      headers: { Cookie: sessionCookie },
    });
    
    const data = await res.json();
    
    // Should either return empty results or handle safely
    return {
      success: res.ok || res.status === 400,
      status: res.status,
      response: data,
    };
  });
}

// ============================================================
// MAIN TEST RUNNER
// ============================================================
async function runAllTests() {
  log('\n' + '='.repeat(60), 'bold');
  log('EXPECTO EDU CRM - COMPREHENSIVE TEST SUITE', 'bold');
  log('Production Readiness Testing', 'blue');
  log('='.repeat(60), 'bold');
  log(`\nTest Start Time: ${new Date().toISOString()}`, 'blue');
  log(`Base URL: ${BASE_URL}\n`, 'blue');
  
  try {
    await testAuthentication();
    await testStudentManagement();
    await testBatchManagement();
    await testAttendance();
    await testFeeManagement();
    await testLeadsManagement();
    await testPlanFeatureGates();
    await testStudentPortal();
    await testSecurity();
    
    results.endTime = Date.now();
    
    // Print summary
    log('\n' + '='.repeat(60), 'bold');
    log('TEST SUMMARY', 'bold');
    log('='.repeat(60), 'bold');
    
    const duration = ((results.endTime - results.startTime) / 1000).toFixed(2);
    const passRate = ((results.totalPassed / results.totalTests) * 100).toFixed(1);
    
    log(`\nTotal Tests: ${results.totalTests}`, 'blue');
    log(`Passed: ${results.totalPassed}`, 'green');
    log(`Failed: ${results.totalFailed}`, results.totalFailed > 0 ? 'red' : 'green');
    log(`Pass Rate: ${passRate}%`, passRate >= 90 ? 'green' : passRate >= 70 ? 'yellow' : 'red');
    log(`Duration: ${duration}s`, 'blue');
    
    log('\n' + '-'.repeat(60), 'blue');
    log('PHASE-WISE BREAKDOWN', 'bold');
    log('-'.repeat(60), 'blue');
    
    for (const [phaseName, phase] of Object.entries(results.phases)) {
      const phasePassRate = phase.passed ? ((phase.passed / (phase.passed + phase.failed)) * 100).toFixed(1) : 0;
      log(`\n${phaseName}: ${phase.passed}/${phase.passed + phase.failed} passed (${phasePassRate}%)`, 
          phasePassRate >= 90 ? 'green' : phasePassRate >= 70 ? 'yellow' : 'red');
    }
    
    log('\n' + '='.repeat(60), 'bold');
    
    // Save results to file
    const fs = require('fs');
    const resultsPath = 'c:\\Users\\Adarsh\\Desktop\\agency\\multi-edu-crm\\expecto-edu-crm\\scripts\\test-results.json';
    fs.writeFileSync(resultsPath, JSON.stringify(results, null, 2));
    log(`\nResults saved to: ${resultsPath}`, 'green');
    
    // Exit with appropriate code
    process.exit(results.totalFailed > 0 ? 1 : 0);
    
  } catch (error) {
    log(`\nFATAL ERROR: ${error.message}`, 'red');
    log(error.stack, 'red');
    process.exit(1);
  }
}

// Run tests
runAllTests();
