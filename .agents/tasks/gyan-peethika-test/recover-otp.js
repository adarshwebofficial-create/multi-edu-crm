const mongoose = require("mongoose");
const crypto = require("crypto");
const fs = require("fs");

const env = fs.readFileSync(".env", "utf8");
const uri = env.match(/MONGODB_URI=(.+)/)[1].trim();

const email = process.argv[2];
const purpose = process.argv[3] || "signup";

(async () => {
  await mongoose.connect(uri);
  const col = mongoose.connection.collection("emailotps");
  const rec = await col.findOne({ emailNormalized: email, purpose });
  if (!rec) {
    console.error("NO_RECORD");
    process.exit(1);
  }
  if (rec.expiresAt.getTime() <= Date.now()) {
    console.error("EXPIRED");
    process.exit(1);
  }
  const prefix = `${email}:${purpose}:`;
  for (let i = 100000; i <= 999999; i++) {
    const h = crypto.createHash("sha256").update(prefix + i).digest("hex");
    if (h === rec.codeHash) {
      console.log(i);
      process.exit(0);
    }
  }
  console.error("NOT_FOUND");
  process.exit(1);
})();
