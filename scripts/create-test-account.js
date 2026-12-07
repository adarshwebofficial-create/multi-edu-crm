#!/usr/bin/env node
/**
 * Create Test Account Script
 * 
 * This script creates a full test account for billing testing:
 * - Test institute with free trial subscription
 * - Test owner user with verified email
 * - Membership linking the two
 */

const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const { readFileSync, writeFileSync, mkdirSync } = require('fs');
const { dirname, join } = require('path');

// Load environment variables from .env file
function loadEnv() {
  try {
    const envPath = join(__dirname, '..', '.env');
    const envContent = readFileSync(envPath, 'utf8');
    
    envContent.split('\n').forEach(line => {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) return;
      
      const match = trimmed.match(/^([^=]+)=(.*)$/);
      if (match) {
        const key = match[1].trim();
        let value = match[2].trim();
        
        // Remove quotes if present
        if ((value.startsWith('"') && value.endsWith('"')) || 
            (value.startsWith("'") && value.endsWith("'"))) {
          value = value.slice(1, -1);
        }
        
        process.env[key] = value;
      }
    });
  } catch (error) {
    console.error('Error loading .env file:', error.message);
    process.exit(1);
  }
}

// Define schemas inline (copied from models.ts)
const ACCOUNT_STATUSES = ['pending', 'active', 'suspended', 'deleted'];
const INSTITUTE_STATUSES = ['pending', 'active', 'suspended', 'deleted'];
const MEMBERSHIP_STATUSES = ['active', 'inactive', 'suspended'];
const ALL_MEMBERSHIP_ROLES = ['super_admin', 'institute_owner', 'admin', 'counselor', 'teacher', 'accountant', 'student', 'parent'];

const UserSchema = new mongoose.Schema({
  name: {
    type: String,
    required: true,
    trim: true,
    minlength: 2,
    maxlength: 120,
  },
  email: {
    type: String,
    required: true,
    trim: true,
    maxlength: 254,
  },
  emailNormalized: {
    type: String,
    required: true,
    unique: true,
    lowercase: true,
    trim: true,
  },
  passwordHash: {
    type: String,
    required: true,
  },
  status: {
    type: String,
    enum: ACCOUNT_STATUSES,
    default: 'pending',
  },
  tokenVersion: {
    type: Number,
    default: 0,
  },
  avatarInitials: {
    type: String,
    maxlength: 4,
    trim: true,
  },
  phone: String,
  photoUrl: String,
  designation: String,
  qualification: String,
  experience: String,
  subjects: [String],
  lastLoginAt: Date,
}, { timestamps: true });

const InstituteSchema = new mongoose.Schema({
  name: {
    type: String,
    required: true,
    trim: true,
    minlength: 2,
    maxlength: 120,
  },
  slug: {
    type: String,
    required: true,
    unique: true,
    trim: true,
    lowercase: true,
  },
  status: {
    type: String,
    enum: INSTITUTE_STATUSES,
    default: 'pending',
  },
  logoUrl: String,
  phone: String,
  supportEmail: String,
  website: String,
  address: String,
  onboardingCompleted: {
    type: Boolean,
    default: false,
  },
  subscriptionPlan: {
    type: String,
    enum: ['free_trial', 'starter', 'growth', 'enterprise'],
    default: 'free_trial',
  },
  subscriptionStatus: {
    type: String,
    enum: ['trial', 'active', 'expired', 'grace_period'],
    default: 'trial',
  },
  subscriptionExpiresAt: Date,
  subscriptionBillingCycle: {
    type: String,
    enum: ['monthly', 'annual'],
  },
  subscriptionSelectedAt: Date,
}, { timestamps: true });

const MembershipSchema = new mongoose.Schema({
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
  },
  instituteId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Institute',
    required: true,
  },
  role: {
    type: String,
    required: true,
    enum: ALL_MEMBERSHIP_ROLES,
  },
  status: {
    type: String,
    enum: MEMBERSHIP_STATUSES,
    default: 'active',
  },
  lastActiveAt: Date,
}, { timestamps: true });

// Get or create models
function getOrCreateModel(name, schema) {
  if (mongoose.models[name]) {
    return mongoose.models[name];
  }
  return mongoose.model(name, schema);
}

const User = getOrCreateModel('User', UserSchema);
const Institute = getOrCreateModel('Institute', InstituteSchema);
const Membership = getOrCreateModel('Membership', MembershipSchema);

async function createTestAccount() {
  try {
    console.log('🚀 Starting test account creation...\n');
    
    // Load environment variables
    loadEnv();
    
    const mongoUri = process.env.MONGODB_URI;
    if (!mongoUri) {
      throw new Error('MONGODB_URI not found in .env file');
    }
    
    console.log('📡 Connecting to MongoDB...');
    await mongoose.connect(mongoUri);
    console.log('✅ Connected to MongoDB\n');
    
    // Check if test account already exists
    const existingUser = await User.findOne({ emailNormalized: 'testowner@demo.com' });
    if (existingUser) {
      console.log('⚠️  Test account already exists!');
      
      const membership = await Membership.findOne({ userId: existingUser._id });
      const institute = membership ? await Institute.findById(membership.instituteId) : null;
      
      const result = {
        userId: existingUser._id.toString(),
        email: existingUser.email,
        instituteId: institute?._id.toString() || null,
        instituteName: institute?.name || null,
        membershipId: membership?._id.toString() || null,
        message: 'Account already exists',
      };
      
      console.log('\n📋 Existing Account Details:');
      console.log(JSON.stringify(result, null, 2));
      
      // Save to file
      const outputPath = join(__dirname, 'test-account-ids.json');
      writeFileSync(outputPath, JSON.stringify(result, null, 2));
      console.log(`\n💾 Details saved to: ${outputPath}`);
      
      return result;
    }
    
    // Create test institute
    console.log('🏫 Creating test institute...');
    const institute = new Institute({
      name: 'Test Coaching Institute',
      slug: 'test-coaching-institute-' + Date.now(),
      status: 'active',
      onboardingCompleted: true,
      subscriptionPlan: 'free_trial',
      subscriptionStatus: 'trial',
      subscriptionExpiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000), // 7 days from now
      subscriptionSelectedAt: new Date(),
    });
    await institute.save();
    console.log(`✅ Institute created: ${institute.name} (ID: ${institute._id})\n`);
    
    // Create test user
    console.log('👤 Creating test owner user...');
    const passwordHash = await bcrypt.hash('Test@123456', 12);
    
    const user = new User({
      name: 'Test Owner',
      email: 'testowner@demo.com',
      emailNormalized: 'testowner@demo.com',
      passwordHash: passwordHash,
      status: 'active',
      tokenVersion: 0,
      avatarInitials: 'TO',
    });
    await user.save();
    console.log(`✅ User created: ${user.name} (ID: ${user._id})`);
    console.log(`   Email: ${user.email}`);
    console.log(`   Password: Test@123456\n`);
    
    // Create membership
    console.log('🔗 Creating membership...');
    const membership = new Membership({
      userId: user._id,
      instituteId: institute._id,
      role: 'institute_owner',
      status: 'active',
      lastActiveAt: new Date(),
    });
    await membership.save();
    console.log(`✅ Membership created (ID: ${membership._id})\n`);
    
    // Prepare result
    const result = {
      userId: user._id.toString(),
      email: user.email,
      password: 'Test@123456',
      instituteId: institute._id.toString(),
      instituteName: institute.name,
      instituteSlug: institute.slug,
      membershipId: membership._id.toString(),
      subscriptionPlan: institute.subscriptionPlan,
      subscriptionExpiresAt: institute.subscriptionExpiresAt.toISOString(),
    };
    
    // Print result
    console.log('✨ Test Account Created Successfully!\n');
    console.log('📋 Account Details:');
    console.log(JSON.stringify(result, null, 2));
    
    // Save to file
    const outputPath = join(__dirname, 'test-account-ids.json');
    mkdirSync(dirname(outputPath), { recursive: true });
    writeFileSync(outputPath, JSON.stringify(result, null, 2));
    console.log(`\n💾 Details saved to: ${outputPath}`);
    
    console.log('\n🎯 You can now login with:');
    console.log('   Email: testowner@demo.com');
    console.log('   Password: Test@123456');
    
    return result;
    
  } catch (error) {
    console.error('\n❌ Error creating test account:', error);
    throw error;
  } finally {
    await mongoose.disconnect();
    console.log('\n📡 Disconnected from MongoDB');
  }
}

// Run the script
if (require.main === module) {
  createTestAccount()
    .then(() => {
      console.log('\n✅ Script completed successfully');
      process.exit(0);
    })
    .catch((error) => {
      console.error('\n❌ Script failed:', error.message);
      process.exit(1);
    });
}

module.exports = { createTestAccount };
