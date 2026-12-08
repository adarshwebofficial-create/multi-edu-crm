/**
 * notification-ui.ts — client-safe helpers for rendering notifications.
 * No server-only imports allowed in this file.
 */

export function timeAgo(iso: string): string {
  const now = Date.now();
  const then = new Date(iso).getTime();
  const diff = now - then; // ms

  if (diff < 60_000) return "just now";
  if (diff < 3_600_000) return `${Math.floor(diff / 60_000)}m ago`;
  if (diff < 86_400_000) return `${Math.floor(diff / 3_600_000)}h ago`;
  if (diff < 7 * 86_400_000) return `${Math.floor(diff / 86_400_000)}d ago`;

  // Fall back to dd-mm-yyyy
  const d = new Date(iso);
  const dd = String(d.getDate()).padStart(2, "0");
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const yyyy = d.getFullYear();
  return `${dd}-${mm}-${yyyy}`;
}

/** Tailwind/CSS-variable colour classes per severity. */
export const SEVERITY_STYLES: Record<string, { bg: string; text: string; iconColor: string }> = {
  info: {
    bg: "rgba(0,122,255,0.10)",
    text: "var(--color-info, #007AFF)",
    iconColor: "var(--color-info, #007AFF)",
  },
  success: {
    bg: "rgba(52,199,89,0.10)",
    text: "var(--color-success, #34C759)",
    iconColor: "var(--color-success, #34C759)",
  },
  warning: {
    bg: "rgba(255,159,10,0.10)",
    text: "var(--color-gold-text, #B6863C)",
    iconColor: "var(--color-gold-text, #B6863C)",
  },
  error: {
    bg: "rgba(255,59,48,0.10)",
    text: "var(--color-danger, #FF3B30)",
    iconColor: "var(--color-danger, #FF3B30)",
  },
  danger: {
    bg: "rgba(255,59,48,0.10)",
    text: "var(--color-danger, #FF3B30)",
    iconColor: "var(--color-danger, #FF3B30)",
  },
};

/** react-icons icon names for each severity (resolved at the component level). */
export const SEVERITY_ICON_NAMES: Record<string, string> = {
  info: "PiInfoCircle",
  success: "PiCheckCircle",
  warning: "PiWarning",
  error: "PiXCircle",
  danger: "PiXCircle",
};
