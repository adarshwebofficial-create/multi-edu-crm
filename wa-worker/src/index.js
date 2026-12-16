import "dotenv/config";
import express from "express";
import cors from "cors";
import { MongoClient } from "mongodb";
import { SessionManager } from "./sessionManager.js";

const PORT = Number(process.env.PORT || 3001);
const API_SECRET = process.env.API_SECRET || "";
const MONGODB_URI = process.env.MONGODB_URI || "";
const MONGODB_DB_NAME = process.env.MONGODB_DB_NAME || "expecto_edu_crm";

if (!MONGODB_URI) {
  console.error("FATAL: MONGODB_URI environment variable is required.");
  process.exit(1);
}

// Prevent transient Baileys WebSocket/network errors from crashing the worker process
process.on("unhandledRejection", (reason) => {
  console.error("[WA-Worker] Unhandled Rejection:", reason);
});
process.on("uncaughtException", (err) => {
  console.error("[WA-Worker] Uncaught Exception:", err);
});

const app = express();
app.use(cors());
app.use(express.json({ limit: "1mb" }));

let sessionManager = null;
let scheduledCollection = null;

// Public health check endpoint (used by Render & cron-job.org to keep server awake)
app.get("/health", (_req, res) => {
  res.json({
    ok: true,
    uptimeSeconds: Math.floor(process.uptime()),
    activeSessions: sessionManager ? sessionManager.getActiveCount() : 0,
  });
});

// Shared-secret authentication for all /wa/* endpoints
function requireAuth(req, res, next) {
  if (!API_SECRET) {
    return res.status(500).json({ error: "API_SECRET is not configured on worker" });
  }
  const headerSecret =
    req.headers["x-api-secret"] ||
    (req.headers.authorization || "").replace(/^Bearer\s+/i, "");

  if (headerSecret !== API_SECRET) {
    return res.status(401).json({ error: "Unauthorized" });
  }
  next();
}

app.use("/wa", requireAuth);

// Start or resume WhatsApp connection for an institute (returns QR if not yet linked)
app.post("/wa/connect", async (req, res) => {
  try {
    const { instituteId } = req.body || {};
    if (!instituteId) {
      return res.status(400).json({ error: "instituteId is required" });
    }
    const status = await sessionManager.connectInstitute(String(instituteId));
    res.json(status);
  } catch (err) {
    console.error("[/wa/connect]", err);
    res.status(500).json({ error: err.message });
  }
});

// Poll connection status & QR code for an institute
app.get("/wa/status/:instituteId", (req, res) => {
  const { instituteId } = req.params;
  res.json(sessionManager.getStatus(String(instituteId)));
});

// Send a WhatsApp message from the institute's linked owner number
app.post("/wa/send", async (req, res) => {
  try {
    const { instituteId, phone, message } = req.body || {};
    if (!instituteId || !phone || !message) {
      return res
        .status(400)
        .json({ error: "instituteId, phone, and message are required" });
    }
    const result = await sessionManager.sendMessage(
      String(instituteId),
      String(phone),
      String(message)
    );
    res.json(result);
  } catch (err) {
    console.error("[/wa/send]", err.message);
    res.status(400).json({ error: err.message });
  }
});

// Send a WhatsApp message immediately OR schedule it after delayMinutes / delayDays
app.post("/wa/schedule", async (req, res) => {
  try {
    const { instituteId, phone, message, delayMinutes = 0, delayDays = 0 } = req.body || {};
    if (!instituteId || !phone || !message) {
      return res
        .status(400)
        .json({ error: "instituteId, phone, and message are required" });
    }

    const mins = Math.max(0, Number(delayMinutes) || 0);
    const days = Math.max(0, Number(delayDays) || 0);
    const totalDelayMs = (days * 1440 + mins) * 60_000;

    if (totalDelayMs <= 0) {
      const result = await sessionManager.sendMessage(
        String(instituteId),
        String(phone),
        String(message)
      );
      return res.json({ ...result, scheduled: false });
    }

    const sendAt = new Date(Date.now() + totalDelayMs);
    const doc = {
      instituteId: String(instituteId),
      phone: String(phone),
      message: String(message),
      status: "pending",
      sendAt,
      createdAt: new Date(),
    };
    const inserted = await scheduledCollection.insertOne(doc);
    return res.json({
      success: true,
      scheduled: true,
      id: String(inserted.insertedId),
      sendAt: sendAt.toISOString(),
    });
  } catch (err) {
    console.error("[/wa/schedule]", err.message);
    res.status(400).json({ error: err.message });
  }
});

// Unlink / logout an institute's WhatsApp session
app.post("/wa/disconnect", async (req, res) => {
  try {
    const { instituteId } = req.body || {};
    if (!instituteId) {
      return res.status(400).json({ error: "instituteId is required" });
    }
    const result = await sessionManager.disconnectInstitute(String(instituteId));
    res.json(result);
  } catch (err) {
    console.error("[/wa/disconnect]", err);
    res.status(500).json({ error: err.message });
  }
});

async function bootstrap() {
  const client = new MongoClient(MONGODB_URI);
  await client.connect();
  console.log("[DB] Connected to MongoDB");

  const db = client.db(MONGODB_DB_NAME);
  const authCollection = db.collection("wa_auth_states");
  await authCollection.createIndex({ instituteId: 1, key: 1 }, { unique: true });

  scheduledCollection = db.collection("wa_scheduled_messages");
  await scheduledCollection.createIndex({ status: 1, sendAt: 1 });

  sessionManager = new SessionManager(authCollection);

  // Process due scheduled WhatsApp messages every 30 seconds
  setInterval(async () => {
    try {
      const now = new Date();
      const due = await scheduledCollection
        .find({ status: "pending", sendAt: { $lte: now } })
        .sort({ sendAt: 1 })
        .limit(20)
        .toArray();

      for (const item of due) {
        try {
          await sessionManager.sendMessage(item.instituteId, item.phone, item.message);
          await scheduledCollection.updateOne(
            { _id: item._id },
            { $set: { status: "sent", sentAt: new Date() } }
          );
        } catch (err) {
          await scheduledCollection.updateOne(
            { _id: item._id },
            { $set: { status: "failed", error: err.message, failedAt: new Date() } }
          );
        }
      }
    } catch (err) {
      console.error("[WA-Scheduler]", err.message);
    }
  }, 30_000);

  app.listen(PORT, () => {
    console.log(`[WA-Worker] Listening on port ${PORT}`);
    // Restore previously linked coaching institutes in the background
    sessionManager.restoreAllSessions().catch((err) => {
      console.error("[WA] Error restoring sessions:", err);
    });
  });
}

bootstrap().catch((err) => {
  console.error("Failed to start WA-Worker:", err);
  process.exit(1);
});
