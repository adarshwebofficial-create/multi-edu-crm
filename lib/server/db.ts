import mongoose from "mongoose";
import { getServerEnv } from "./env";
import { logger } from "./logger";

declare global {
  var __mongooseConnectionPromise: Promise<typeof mongoose> | undefined;
}

let clientReady = false;
let dbNameFromUri: string | null = null;

function extractDbName(uri: string): string | null {
  try {
    const withoutScheme = uri.replace(/^mongodb(\+srv)?:\/\//, "");
    const slashParts = withoutScheme.split("/");
    if (slashParts.length < 2) return null;
    const afterSlash = slashParts[1];
    const qIndex = afterSlash.indexOf("?");
    const pathPart = qIndex > -1 ? afterSlash.slice(0, qIndex) : afterSlash;
    return pathPart || null;
  } catch {
    return null;
  }
}

export async function connectMongoDb(): Promise<typeof mongoose> {
  const env = getServerEnv();
  const uri = env.MONGODB_URI;
  dbNameFromUri = extractDbName(uri);

  const isDev = env.NODE_ENV === "development";

  if (mongoose.connection.readyState === 1) {
    logger.debug("MongoDB already connected", {
      host: mongoose.connection.host,
      dbName: mongoose.connection.name,
    });
    clientReady = true;
    return mongoose;
  }

  if (isDev && global.__mongooseConnectionPromise) {
    logger.debug("Reusing in-flight MongoDB connection (dev hot-reload)");
    return global.__mongooseConnectionPromise;
  }

  logger.info("Connecting to MongoDB…", {
    isDev,
    dbName: dbNameFromUri ?? "(default)",
  });

  const promise = mongoose
    .connect(uri, {
      maxPoolSize: isDev ? 5 : 50,
      minPoolSize: isDev ? 0 : 5,
      serverSelectionTimeoutMS: 10000,
      socketTimeoutMS: 45000,
      heartbeatFrequencyMS: 10000,
      autoIndex: isDev ? true : false,
      bufferCommands: false,
    })
    .then((m) => {
      clientReady = true;
      logger.info("MongoDB connected", {
        host: m.connection.host,
        port: m.connection.port,
        dbName: m.connection.name,
      });
      return m;
    })
    .catch((err) => {
      logger.fatal("MongoDB connection failed", {
        error: (err as Error).message,
      });
      global.__mongooseConnectionPromise = undefined;
      throw new Error(
        "MongoDB connection failed. Check MONGODB_URI in environment. " +
          (err as Error).message
      );
    });

  if (isDev) {
    global.__mongooseConnectionPromise = promise;
  }

  mongoose.connection.on("disconnected", () => {
    clientReady = false;
    logger.warn("MongoDB disconnected");
  });

  mongoose.connection.on("reconnected", () => {
    clientReady = true;
    logger.info("MongoDB reconnected");
  });

  mongoose.connection.on("error", (err) => {
    logger.error("MongoDB connection error", { error: err.message });
  });

  return promise;
}

export function isMongoConnected(): boolean {
  return (
    clientReady &&
    (mongoose.connection.readyState === 1 || mongoose.connection.readyState === 2)
  );
}

export async function ensureMongoConnected(): Promise<typeof mongoose> {
  const state = mongoose.connection.readyState as number;
  if (state === 1) return mongoose;

  // If currently connecting, wait briefly
  if (state === 2) {
    await new Promise((r) => setTimeout(r, 600));
    if ((mongoose.connection.readyState as number) === 1) return mongoose;
  }

  // If disconnected/disconnecting or no promise, retry with backoff
  let lastErr: unknown = null;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const s = mongoose.connection.readyState as number;
      if (s === 0 || s === 3) {
        global.__mongooseConnectionPromise = undefined;
      }
      return await connectMongoDb();
    } catch (e) {
      lastErr = e;
      logger.warn(`Mongo connect attempt ${attempt + 1} failed, retrying...`, { error: (e as Error).message });
      await new Promise((r) => setTimeout(r, 800 * (attempt + 1)));
    }
  }
  throw lastErr instanceof Error ? lastErr : new Error(String(lastErr));
}

export function getMongoDbName(): string | null {
  return dbNameFromUri ?? (mongoose.connection?.name || null);
}
