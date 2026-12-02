import { ZodError } from "zod";
import { logger } from "./logger";
import { NextResponse } from "next/server";

export class ApiError extends Error {
  readonly statusCode: number;
  readonly code: string;
  readonly details?: unknown;
  readonly isPublic: boolean;

  constructor(
    statusCode: number,
    message: string,
    opts?: {
      code?: string;
      details?: unknown;
      isPublic?: boolean;
    }
  ) {
    super(message);
    this.name = "ApiError";
    this.statusCode = statusCode;
    this.code = opts?.code ?? "E_INTERNAL";
    this.details = opts?.details;
    this.isPublic = opts?.isPublic ?? true;
  }

  static BadRequest(message = "Bad Request", opts?: { code?: string; details?: unknown }) {
    return new ApiError(400, message, { code: opts?.code ?? "E_BAD_REQUEST", details: opts?.details });
  }

  static Unauthorized(message = "Unauthorized", opts?: { code?: string; details?: unknown }) {
    return new ApiError(401, message, { code: opts?.code ?? "E_UNAUTHORIZED", details: opts?.details });
  }

  static Forbidden(message = "Forbidden", opts?: { code?: string; details?: unknown }) {
    return new ApiError(403, message, { code: opts?.code ?? "E_FORBIDDEN", details: opts?.details });
  }

  static NotFound(message = "Not Found", opts?: { code?: string; details?: unknown }) {
    return new ApiError(404, message, { code: opts?.code ?? "E_NOT_FOUND", details: opts?.details });
  }

  static Conflict(message = "Conflict", opts?: { code?: string; details?: unknown }) {
    return new ApiError(409, message, { code: opts?.code ?? "E_CONFLICT", details: opts?.details });
  }

  static Unprocessable(message = "Unprocessable Entity", opts?: { code?: string; details?: unknown }) {
    return new ApiError(422, message, { code: opts?.code ?? "E_UNPROCESSABLE", details: opts?.details });
  }

  static Internal(message = "Unexpected server error.", opts?: { code?: string; details?: unknown }) {
    return new ApiError(500, message, { code: opts?.code ?? "E_INTERNAL", details: opts?.details, isPublic: false });
  }
}

export interface ApiEnvelope<T> {
  success: boolean;
  data?: T;
  error?: {
    code: string;
    message: string;
    details?: unknown;
  };
  meta?: Record<string, unknown>;
}

export function apiSuccess<T>(data?: T, meta?: Record<string, unknown>): ApiEnvelope<T> {
  const envelope: ApiEnvelope<T> = { success: true };
  if (data !== undefined) envelope.data = data;
  if (meta !== undefined) envelope.meta = meta;
  return envelope;
}

export function apiErrorEnvelope(
  code: string,
  message: string,
  details?: unknown
): ApiEnvelope<never> {
  return {
    success: false,
    error: {
      code,
      message,
      details,
    },
  };
}

function formatZodError(err: ZodError) {
  return err.issues.map((iss) => ({
    path: iss.path.join("."),
    message: iss.message,
  }));
}

export async function withApiHandler<T>(
  handlerFn: () => Promise<T>,
  ctx?: Record<string, unknown>
): Promise<NextResponse> {
  const env =
    typeof process !== "undefined" ? process.env.NODE_ENV : "production";
  const isDev = env === "development";
  try {
    const data = await handlerFn();
    return NextResponse.json(apiSuccess(data));
  } catch (err) {
    if (err instanceof ApiError) {
      const safeMessage = err.isPublic
        ? err.message
        : "An unexpected error occurred.";
      if (err.statusCode >= 500) {
        logger.error(`API Error ${err.statusCode}`, {
          code: err.code,
          message: err.message,
          details: isDev ? err.details : undefined,
          ...(ctx ?? {}),
        });
      } else {
        logger.warn(`API Error ${err.statusCode}`, {
          code: err.code,
          message: safeMessage,
          details: isDev ? err.details : undefined,
          ...(ctx ?? {}),
        });
      }
      return NextResponse.json(
        apiErrorEnvelope(
          err.code,
          safeMessage,
          isDev ? err.details : undefined
        ),
        { status: err.statusCode }
      );
    }

    if (err instanceof ZodError) {
      const issues = formatZodError(err);
      logger.warn("Zod validation failed", { issues, ...(ctx ?? {}) });
      return NextResponse.json(
        apiErrorEnvelope("E_VALIDATION", "Validation failed.", issues),
        { status: 422 }
      );
    }

    // Mongo duplicate key (e.g. admissionNumber race) -> friendly 409
    if ((err as any)?.code === 11000) {
      const field = Object.keys((err as any).keyValue || {})[0] || "field";
      const isAdmission = field.includes("admissionNumber");
      logger.warn("Mongo duplicate key", { field, ...(ctx ?? {}) });
      return NextResponse.json(
        apiErrorEnvelope(
          isAdmission ? "E_DUPLICATE_ADMISSION_NUMBER" : "E_DUPLICATE",
          isAdmission ? "Admission number already exists, please retry." : `Duplicate ${field}.`,
          isAdmission ? undefined : (err as any).keyValue
        ),
        { status: 409 }
      );
    }

    logger.error("Unhandled API error", {
      error: (err as Error).message,
      stack: isDev ? (err as Error).stack : undefined,
      ...(ctx ?? {}),
    });

    return NextResponse.json(
      apiErrorEnvelope(
        "E_INTERNAL",
        isDev ? (err as Error).message : "An unexpected error occurred."
      ),
      { status: 500 }
    );
  }
}
