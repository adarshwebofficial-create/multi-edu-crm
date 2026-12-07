#!/usr/bin/env node
/**
 * Fix Membership Role
 * Updates the test account membership from 'owner' to 'institute_owner'
 */

const mongoose = require('mongoose');
const { readFileSync } = require('fs');
const { join } = require('path');

// Load environment variables
function loadEnv() {
  const envPath = join(__dirname, '..', '.env');
  const envContent = readFileSync(envPath, 'utf8');
  
  envContent.split('\n').forEach(line => {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) return;
    
    const match = trimmed.match(/^([^=]+)=(.*)$/);
    if (match) {
      const key = match[1].trim();
      let value = match[2].trim();
      if ((value.startsWith('"') && value.endsWith('"')) || 
          (value.startsWith("'") && value.endsWith("'"))) {
        value = value.slice(1, -1);
      }
      process.env[key] = value;
    }
  });
}

const MembershipSchema = new mongoose.Schema({
  userId: mongoose.Schema.Types.ObjectId,
  instituteId: mongoose.Schema.Types.ObjectId,
  role: String,
  status: String,
  lastActiveAt: Date,
}, { timestamps: true, strict: false });

async function fixMembershipRole() {
  try {
    loadEnv();
    
    console.log('📡 Connecting to MongoDB...');
    await mongoose.connect(process.env.MONGODB_URI);
    console.log('✅ Connected\n');
    
    const Membership = mongoose.models.Membership || mongoose.model('Membership', MembershipSchema);
    
    // Find memberships with wrong role
    const wrongMemberships = await Membership.find({ role: 'owner' });
    
    console.log(`Found ${wrongMemberships.length} memberships with role 'owner'\n`);
    
    for (const membership of wrongMemberships) {
      console.log(`Updating membership ${membership._id}...`);
      await Membership.updateOne(
        { _id: membership._id },
        { $set: { role: 'institute_owner' } }
      );
      console.log('✅ Updated to institute_owner\n');
    }
    
    // Verify
    const fixed = await Membership.find({ role: 'institute_owner' });
    console.log(`✅ Total memberships with 'institute_owner' role: ${fixed.length}`);
    
  } catch (error) {
    console.error('❌ Error:', error.message);
    throw error;
  } finally {
    await mongoose.disconnect();
  }
}

fixMembershipRole()
  .then(() => process.exit(0))
  .catch(() => process.exit(1));
