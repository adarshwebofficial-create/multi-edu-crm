const mongoose = require("mongoose");
const fs = require("fs");
const env = fs.readFileSync(".env", "utf8");
const uri = env.match(/MONGODB_URI=(.+)/)[1].trim();
(async () => {
  await mongoose.connect(uri);
  const db = mongoose.connection.db;
  const r = await db.collection("institutes").updateOne(
    { slug: "gyan-peethika" },
    {
      $set: {
        subscriptionPlan: "growth",
        subscriptionStatus: "active",
        subscriptionBillingCycle: "monthly",
        subscriptionExpiresAt: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000),
        subscriptionSelectedAt: new Date(),
      },
    }
  );
  console.log("updated:", r.matchedCount);
  process.exit(0);
})();
