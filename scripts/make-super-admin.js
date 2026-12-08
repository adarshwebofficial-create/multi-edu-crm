/**
 * Usage:
 *   node scripts/make-super-admin.js <email>
 *
 * Example:
 *   node scripts/make-super-admin.js adarsh@expecto.online
 *
 * What it does:
 *   1. Finds the user by email
 *   2. Sets user.status = "active"
 *   3. Creates (or activates) a super_admin membership for them
 */

// Read .env manually — no dotenv dependency needed
const fs = require("fs");
const path = require("path");
try {
  const envFile = fs.readFileSync(path.join(__dirname, "../.env"), "utf8");
  envFile.split("\n").forEach((line) => {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) return;
    const idx = trimmed.indexOf("=");
    if (idx === -1) return;
    const key = trimmed.slice(0, idx).trim();
    const val = trimmed.slice(idx + 1).trim().replace(/^["']|["']$/g, "");
    if (!process.env[key]) process.env[key] = val;
  });
} catch {}

const { MongoClient } = require("mongodb");

const MONGODB_URI = process.env.MONGODB_URI;
const email = process.argv[2];

if (!email) {
  console.error("❌  Usage: node scripts/make-super-admin.js <email>");
  process.exit(1);
}

if (!MONGODB_URI) {
  console.error("❌  MONGODB_URI not found in .env");
  process.exit(1);
}

async function main() {
  const client = new MongoClient(MONGODB_URI);
  await client.connect();
  const db = client.db();

  // 1. Find user
  const user = await db.collection("users").findOne({
    emailNormalized: email.trim().toLowerCase(),
  });

  if (!user) {
    // Try non-normalized email field too
    const user2 = await db.collection("users").findOne({ email: email.trim().toLowerCase() });
    if (!user2) {
      console.error(`❌  User not found: ${email}`);
      await client.close();
      process.exit(1);
    }
    Object.assign(user || {}, user2);
  }

  const userId = user._id;
  console.log(`✅  Found user: ${user.name} (${user.email}) — ID: ${userId}`);

  // 2. Activate user
  await db.collection("users").updateOne(
    { _id: userId },
    { $set: { status: "active" } }
  );
  console.log("✅  User status set to active");

  // 3. Create or update super_admin membership
  const existing = await db.collection("memberships").findOne({
    userId,
    role: "super_admin",
  });

  const now = new Date();

  if (existing) {
    await db.collection("memberships").updateOne(
      { _id: existing._id },
      { $set: { status: "active", updatedAt: now } }
    );
    console.log("✅  Existing super_admin membership activated");
  } else {
    await db.collection("memberships").insertOne({
      userId,
      instituteId: null,
      role: "super_admin",
      status: "active",
      createdAt: now,
      updatedAt: now,
    });
    console.log("✅  New super_admin membership created");
  }

  console.log(`\n🎉  Done! ${user.email} can now log in as Super Admin.`);
  await client.close();
}

main().catch((err) => {
  console.error("❌  Error:", err.message);
  process.exit(1);
});
