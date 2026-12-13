import { InstituteModel } from "./models";
import { ensureMongoConnected } from "./db";
import { scheduleWhatsAppViaWorker } from "./whatsapp-worker";
import { logger } from "./logger";

export type WhatsAppAlertRuleKey =
  | "absentAlert"
  | "resultAlert"
  | "feeReceiptAlert"
  | "feeOverdueAlert"
  | "leadWelcomeAlert"
  | "importWelcomeAlert";

export interface WhatsAppAlertRuleConfig {
  enabled: boolean;
  delayMinutes: number;
  delayDays: number;
}

export type WhatsAppAlertsMap = Record<WhatsAppAlertRuleKey, WhatsAppAlertRuleConfig>;

export const DEFAULT_WHATSAPP_ALERTS: WhatsAppAlertsMap = {
  absentAlert: { enabled: true, delayMinutes: 0, delayDays: 0 },
  resultAlert: { enabled: true, delayMinutes: 0, delayDays: 0 },
  feeReceiptAlert: { enabled: true, delayMinutes: 0, delayDays: 0 },
  feeOverdueAlert: { enabled: false, delayMinutes: 0, delayDays: 3 },
  leadWelcomeAlert: { enabled: false, delayMinutes: 0, delayDays: 0 },
  importWelcomeAlert: { enabled: true, delayMinutes: 0, delayDays: 0 },
};

export function normalizeWhatsAppAlerts(raw: any): WhatsAppAlertsMap {
  const keys: WhatsAppAlertRuleKey[] = [
    "absentAlert",
    "resultAlert",
    "feeReceiptAlert",
    "feeOverdueAlert",
    "leadWelcomeAlert",
    "importWelcomeAlert",
  ];
  const result = {} as WhatsAppAlertsMap;
  for (const k of keys) {
    const def = DEFAULT_WHATSAPP_ALERTS[k];
    const item = raw?.[k];
    result[k] = {
      enabled: typeof item?.enabled === "boolean" ? item.enabled : def.enabled,
      delayMinutes:
        typeof item?.delayMinutes === "number" && item.delayMinutes >= 0
          ? Math.min(1440, Math.floor(item.delayMinutes))
          : def.delayMinutes,
      delayDays:
        typeof item?.delayDays === "number" && item.delayDays >= 0
          ? Math.min(30, Math.floor(item.delayDays))
          : def.delayDays,
    };
  }
  return result;
}

export async function getInstituteWhatsAppAlerts(
  instituteId: string
): Promise<{ alerts: WhatsAppAlertsMap; instituteName: string }> {
  await ensureMongoConnected();
  const inst = (await InstituteModel.findById(instituteId)
    .select("name whatsappAlerts")
    .lean()
    .exec()) as any;
  return {
    alerts: normalizeWhatsAppAlerts(inst?.whatsappAlerts),
    instituteName: inst?.name || "Institute",
  };
}

/**
 * Fire-and-forget helper to send or schedule an automatic WhatsApp alert
 * according to the institute's configured rule & timing.
 * Never throws so main CRM operations (attendance, fees, results) never fail.
 */
export async function triggerInstituteWhatsAppAlert(params: {
  instituteId: string;
  ruleKey: WhatsAppAlertRuleKey;
  phone?: string | null;
  message: string;
}): Promise<boolean> {
  try {
    const phone = String(params.phone || "").trim();
    if (!phone) return false;

    const { alerts } = await getInstituteWhatsAppAlerts(params.instituteId);
    const rule = alerts[params.ruleKey];
    if (!rule?.enabled) return false;

    await scheduleWhatsAppViaWorker(
      params.instituteId,
      phone,
      params.message,
      rule.delayMinutes,
      rule.delayDays
    );
    return true;
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    // Expected when institute hasn't scanned QR or worker isn't configured — log quietly
    logger.debug("WhatsApp auto-alert skipped", {
      instituteId: params.instituteId,
      ruleKey: params.ruleKey,
      reason: msg,
    });
    return false;
  }
}
