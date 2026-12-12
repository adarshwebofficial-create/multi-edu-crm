import { logger } from "./logger";

export interface WhatsAppStatusResponse {
  configured: boolean;
  instituteId: string;
  status: "connected" | "qr" | "connecting" | "disconnected";
  qrCode: string | null;
  phone: string | null;
  name: string | null;
  lastError: string | null;
}

function getWorkerConfig() {
  const url = (process.env.WA_WORKER_URL || "").replace(/\/+$/, "");
  const secret = process.env.WA_WORKER_SECRET || "";
  return { url, secret, configured: Boolean(url && secret) };
}

async function callWorker<T>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const { url, secret, configured } = getWorkerConfig();
  if (!configured) {
    throw new Error("WA_WORKER_NOT_CONFIGURED");
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15000);

  try {
    const res = await fetch(`${url}${path}`, {
      ...options,
      signal: controller.signal,
      headers: {
        "Content-Type": "application/json",
        "x-api-secret": secret,
        ...(options.headers || {}),
      },
      cache: "no-store",
    });

    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data?.error || `Worker request failed (${res.status})`);
    }
    return data as T;
  } finally {
    clearTimeout(timeout);
  }
}

export async function getInstituteWhatsAppStatus(
  instituteId: string
): Promise<WhatsAppStatusResponse> {
  const { configured } = getWorkerConfig();
  if (!configured) {
    return {
      configured: false,
      instituteId,
      status: "disconnected",
      qrCode: null,
      phone: null,
      name: null,
      lastError: "WhatsApp background worker is not configured on server yet.",
    };
  }

  try {
    const data = await callWorker<Omit<WhatsAppStatusResponse, "configured">>(
      `/wa/status/${encodeURIComponent(instituteId)}`,
      { method: "GET" }
    );
    return { configured: true, ...data };
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Failed to reach worker";
    logger.warn("WhatsApp status check failed", { instituteId, err: msg });
    return {
      configured: true,
      instituteId,
      status: "disconnected",
      qrCode: null,
      phone: null,
      name: null,
      lastError: msg,
    };
  }
}

export async function connectInstituteWhatsApp(
  instituteId: string
): Promise<WhatsAppStatusResponse> {
  const data = await callWorker<Omit<WhatsAppStatusResponse, "configured">>(
    "/wa/connect",
    {
      method: "POST",
      body: JSON.stringify({ instituteId }),
    }
  );
  return { configured: true, ...data };
}

export async function disconnectInstituteWhatsApp(instituteId: string) {
  return callWorker<{ success: boolean; status: string }>("/wa/disconnect", {
    method: "POST",
    body: JSON.stringify({ instituteId }),
  });
}

export async function sendWhatsAppViaWorker(
  instituteId: string,
  phone: string,
  message: string
) {
  return callWorker<{ success: boolean; messageId: string | null; phone: string }>(
    "/wa/send",
    {
      method: "POST",
      body: JSON.stringify({ instituteId, phone, message }),
    }
  );
}

export async function scheduleWhatsAppViaWorker(
  instituteId: string,
  phone: string,
  message: string,
  delayMinutes = 0,
  delayDays = 0
) {
  return callWorker<{
    success: boolean;
    scheduled?: boolean;
    messageId?: string | null;
    sendAt?: string;
  }>("/wa/schedule", {
    method: "POST",
    body: JSON.stringify({ instituteId, phone, message, delayMinutes, delayDays }),
  });
}
