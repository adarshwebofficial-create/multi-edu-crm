import makeWASocket, {
  DisconnectReason,
  fetchLatestBaileysVersion,
} from "@whiskeysockets/baileys";
import pino from "pino";
import QRCode from "qrcode";
import {
  clearMongoAuthState,
  getSavedInstituteIds,
  useMongoAuthState,
} from "./mongoAuth.js";

const logger = pino({ level: "warn" });

/**
 * Normalize Indian / international phone numbers to WhatsApp JID format (digits only).
 * Example: "+91 98765-43210" -> "919876543210"
 *          "9876543210"      -> "919876543210"
 */
export function normalizePhone(rawPhone) {
  const digits = String(rawPhone || "").replace(/\D/g, "");
  if (!digits) return "";
  if (digits.length === 10) return `91${digits}`;
  if (digits.startsWith("0") && digits.length === 11) return `91${digits.slice(1)}`;
  return digits;
}

export class SessionManager {
  constructor(authCollection) {
    this.authCollection = authCollection;
    /** @type {Map<string, { socket: any, status: string, qrCode: string | null, phone: string | null, name: string | null, lastError: string | null, reconnectAttempts: number }>} */
    this.sessions = new Map();
  }

  getStatus(instituteId) {
    const entry = this.sessions.get(instituteId);
    if (!entry) {
      return {
        instituteId,
        status: "disconnected",
        qrCode: null,
        phone: null,
        name: null,
        lastError: null,
      };
    }
    return {
      instituteId,
      status: entry.status,
      qrCode: entry.qrCode,
      phone: entry.phone,
      name: entry.name,
      lastError: entry.lastError,
    };
  }

  async connectInstitute(instituteId) {
    const existing = this.sessions.get(instituteId);
    if (existing && existing.status === "connected" && existing.socket) {
      return this.getStatus(instituteId);
    }

    // If a socket is already connecting/showing QR, return current state
    if (existing && (existing.status === "connecting" || existing.status === "qr")) {
      return this.getStatus(instituteId);
    }

    const entry = {
      socket: null,
      status: "connecting",
      qrCode: null,
      phone: null,
      name: null,
      lastError: null,
      reconnectAttempts: existing ? existing.reconnectAttempts : 0,
    };
    this.sessions.set(instituteId, entry);

    try {
      const { state, saveCreds } = await useMongoAuthState(
        this.authCollection,
        instituteId
      );
      const { version } = await fetchLatestBaileysVersion();

      const sock = makeWASocket({
        version,
        auth: state,
        logger,
        printQRInTerminal: false,
        browser: ["Expecto EduCRM", "Chrome", "120.0.0"],
        syncFullHistory: false,
        markOnlineOnConnect: false,
      });

      entry.socket = sock;

      sock.ev.on("creds.update", saveCreds);

      sock.ev.on("connection.update", async (update) => {
        const { connection, lastDisconnect, qr } = update;

        if (qr) {
          try {
            entry.qrCode = await QRCode.toDataURL(qr);
            entry.status = "qr";
            entry.lastError = null;
          } catch (err) {
            entry.lastError = `QR generation failed: ${err.message}`;
          }
        }

        if (connection === "open") {
          const user = sock.user || {};
          entry.status = "connected";
          entry.qrCode = null;
          entry.lastError = null;
          entry.reconnectAttempts = 0;
          entry.phone = user.id ? user.id.split(":")[0] : null;
          entry.name = user.name || null;
          console.log(`[WA] Connected: institute=${instituteId} phone=${entry.phone}`);
        }

        if (connection === "close") {
          const statusCode = lastDisconnect?.error?.output?.statusCode;
          const isLoggedOut = statusCode === DisconnectReason.loggedOut;

          console.log(
            `[WA] Closed: institute=${instituteId} code=${statusCode} loggedOut=${isLoggedOut}`
          );

          if (isLoggedOut) {
            await clearMongoAuthState(this.authCollection, instituteId);
            this.sessions.set(instituteId, {
              socket: null,
              status: "disconnected",
              qrCode: null,
              phone: null,
              name: null,
              lastError: "WhatsApp logged out from phone. Please scan QR again.",
              reconnectAttempts: 0,
            });
            return;
          }

          // Transient disconnect -> auto-reconnect with backoff
          entry.status = "disconnected";
          entry.socket = null;
          entry.qrCode = null;
          entry.reconnectAttempts += 1;

          if (entry.reconnectAttempts <= 5) {
            const delayMs = Math.min(5000 * entry.reconnectAttempts, 30000);
            setTimeout(() => {
              this.connectInstitute(instituteId).catch((err) => {
                console.error(`[WA] Reconnect error (${instituteId}):`, err.message);
              });
            }, delayMs);
          } else {
            entry.lastError = "Connection lost after multiple retries.";
          }
        }
      });

      return this.getStatus(instituteId);
    } catch (err) {
      entry.status = "disconnected";
      entry.lastError = err.message;
      throw err;
    }
  }

  async sendMessage(instituteId, rawPhone, message) {
    const entry = this.sessions.get(instituteId);
    if (!entry || entry.status !== "connected" || !entry.socket) {
      const status = entry ? entry.status : "disconnected";
      throw new Error(`WhatsApp is not connected for this institute (status: ${status})`);
    }

    const phone = normalizePhone(rawPhone);
    if (!phone || phone.length < 10) {
      throw new Error(`Invalid phone number: ${rawPhone}`);
    }

    const jid = `${phone}@s.whatsapp.net`;
    let targetJid = jid;

    // Best-effort check if number exists on WhatsApp (skip if WhatsApp usync returns bad-request)
    try {
      const checks = await entry.socket.onWhatsApp(jid);
      const check = Array.isArray(checks) ? checks[0] : null;
      if (check && check.exists === false) {
        throw new Error(`Number +${phone} is not registered on WhatsApp`);
      }
      if (check?.jid) {
        targetJid = check.jid;
      }
    } catch (err) {
      if (err?.message?.includes("not registered on WhatsApp")) {
        throw err;
      }
      console.warn(`[WA] onWhatsApp check skipped for ${phone}:`, err?.message || err);
    }

    const sent = await entry.socket.sendMessage(targetJid, { text: message });
    return {
      success: true,
      messageId: sent?.key?.id || null,
      phone,
    };
  }

  async disconnectInstitute(instituteId) {
    const entry = this.sessions.get(instituteId);
    if (entry?.socket) {
      try {
        await entry.socket.logout();
      } catch {
        // Ignore if socket already closed
      }
    }
    await clearMongoAuthState(this.authCollection, instituteId);
    this.sessions.delete(instituteId);
    return { success: true, status: "disconnected" };
  }

  async restoreAllSessions() {
    const ids = await getSavedInstituteIds(this.authCollection);
    console.log(`[WA] Restoring ${ids.length} saved institute session(s)...`);
    for (const id of ids) {
      try {
        await this.connectInstitute(id);
      } catch (err) {
        console.error(`[WA] Failed to restore session ${id}:`, err.message);
      }
    }
  }

  getActiveCount() {
    let count = 0;
    for (const entry of this.sessions.values()) {
      if (entry.status === "connected") count += 1;
    }
    return count;
  }
}
