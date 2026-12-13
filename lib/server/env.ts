import { z } from "zod";

const serverEnvSchema = z.object({
  NODE_ENV: z
    .enum(["development", "test", "production"])
    .default("development"),

  MONGODB_URI: z
    .string({ message: "MONGODB_URI is required" })
    .min(1, "MONGODB_URI cannot be empty")
    .startsWith("mongodb", {
      message: "MONGODB_URI must start with mongodb:// or mongodb+srv://",
    }),

  AUTH_SECRET: z
    .string({ message: "AUTH_SECRET is required" })
    .min(32, "AUTH_SECRET must be at least 32 characters long"),

  AUTH_SESSION_TTL: z.coerce
    .number({
      message: "Session TTL in seconds",
    })
    .int()
    .positive()
    .default(604800),

  NEXT_PUBLIC_APP_URL: z
    .string({ message: "NEXT_PUBLIC_APP_URL is required" })
    .url("NEXT_PUBLIC_APP_URL must be a valid URL"),

  // Cloudinary — optional in env validation (we handle missing gracefully)
  CLOUDINARY_CLOUD_NAME: z.string().optional(),
  CLOUDINARY_API_KEY:    z.string().optional(),
  CLOUDINARY_API_SECRET: z.string().optional(),

  // Google OAuth — optional (feature is disabled when not set)
  GOOGLE_CLIENT_ID:     z.string().optional(),
  GOOGLE_CLIENT_SECRET: z.string().optional(),

  // Gemini AI — optional (used for AI photo import)
  GEMINI_API_KEY: z.string().optional(),
});

type ServerEnv = z.infer<typeof serverEnvSchema>;

let cached: ServerEnv | null = null;
let hasValidated = false;

function loadFromProcess(): Record<string, unknown> {
  if (typeof process !== "undefined" && process.env) {
    return process.env;
  }
  return {};
}

export function getServerEnv(): ServerEnv {
  if (cached) return cached;
  const raw = loadFromProcess();
  const parsed = serverEnvSchema.safeParse(raw);
  if (!parsed.success) {
    const issues = parsed.error.issues.map(
      (iss) => `  - [${iss.path.join(".")}] ${iss.message}`
    );
    const msg =
      "[expecto-env] Missing or invalid server-side environment variables:\n" +
      issues.join("\n") +
      "\n\nCopy `.env.example` → `.env.local` and fill in the required values.";
    hasValidated = false;
    throw new Error(msg);
  }
  cached = parsed.data;
  hasValidated = true;
  return cached;
}

export function isServerEnvValid(): boolean {
  try {
    getServerEnv();
    return true;
  } catch {
    return false;
  }
}

export const SERVER_ENV_KEYS = [
  "NODE_ENV",
  "MONGODB_URI",
  "AUTH_SECRET",
  "AUTH_SESSION_TTL",
  "NEXT_PUBLIC_APP_URL",
] as const;

export function getPublicEnv(): { appUrl: string } {
  const env = getServerEnv();
  return { appUrl: env.NEXT_PUBLIC_APP_URL };
}

export { hasValidated };
