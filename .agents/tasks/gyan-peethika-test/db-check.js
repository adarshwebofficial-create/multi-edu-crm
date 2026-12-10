const mongoose = require("mongoose");
const fs = require("fs");
const env = fs.readFileSync(".env", "utf8");
const uri = env.match(/MONGODB_URI=(.+)/)[1].trim();
(async () => {
  await mongoose.connect(uri);
  const db = mongoose.connection.db;
  const sa = await db.collection("memberships").find({ role: "super_admin" }).limit(5).toArray();
  for (const m of sa) {
    const u = await db.collection("users").findOne({ _id: m.userId });
    console.log("SUPER_ADMIN:", u ? u.email : m.userId, m.status);
  }
  const inst = await db.collection("institutes").findOne({ slug: "gyan-peethika" });
  console.log("INSTITUTE:", JSON.stringify(inst, null, 1).slice(0, 800));
  const ms = await db.collection("memberships").find({ instituteId: inst._id }).toArray();
  console.log("MEMBERSHIPS:", ms.map((m) => ({ role: m.role, status: m.status })));
  process.exit(0);
})();
