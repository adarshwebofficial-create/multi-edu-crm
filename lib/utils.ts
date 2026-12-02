import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatCurrency(amount: number): string {
  if (amount >= 100000) {
    return `₹${(amount / 100000).toFixed(1)}L`;
  }
  if (amount >= 1000) {
    return `₹${(amount / 1000).toFixed(1)}K`;
  }
  return `₹${amount.toLocaleString("en-IN")}`;
}

export function formatCurrencyFull(amount: number): string {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(amount);
}

export function formatDate(dateStr: string): string {
  const date = new Date(dateStr);
  return date.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

export function formatDateShort(dateStr: string): string {
  const date = new Date(dateStr);
  return date.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
  });
}

export function getRelativeTime(dateStr: string): string {
  const date = new Date(dateStr);
  const now = new Date();
  const diffMs = now.getTime() - date.getTime();
  const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));
  const diffHours = Math.floor(diffMs / (1000 * 60 * 60));
  const diffMins = Math.floor(diffMs / (1000 * 60));

  if (diffMins < 60) return `${diffMins}m ago`;
  if (diffHours < 24) return `${diffHours}h ago`;
  if (diffDays === 1) return "Yesterday";
  if (diffDays < 7) return `${diffDays}d ago`;
  return formatDateShort(dateStr);
}

export function getInitials(name: string): string {
  return name
    .split(" ")
    .map((n) => n[0])
    .join("")
    .toUpperCase()
    .slice(0, 2);
}

export function getLeadScoreColor(score: "hot" | "warm" | "cold"): string {
  switch (score) {
    case "hot": return "#B3432D";
    case "warm": return "#B6863C";
    case "cold": return "#4C5C77";
  }
}

export function getLeadScoreLabel(score: "hot" | "warm" | "cold"): string {
  switch (score) {
    case "hot": return "Hot";
    case "warm": return "Warm";
    case "cold": return "Cold";
  }
}

export function getFeeStatusColor(status: string): string {
  switch (status) {
    case "paid": return "badge-success";
    case "overdue": return "badge-danger";
    case "partial": return "badge-gold";
    case "pending": return "badge-neutral";
    default: return "badge-neutral";
  }
}

export function getDropoutRiskColor(risk: string): string {
  switch (risk) {
    case "high": return "#B3432D";
    case "medium": return "#B6863C";
    case "low": return "#4C5C77";
    default: return "#1F6F54";
  }
}

export function getAttendanceColor(percent: number): string {
  if (percent >= 85) return "#1F6F54";
  if (percent >= 75) return "#B6863C";
  return "#B3432D";
}

export function getScoreTrendIcon(trend: "up" | "down" | "flat"): string {
  switch (trend) {
    case "up": return "↑";
    case "down": return "↓";
    case "flat": return "→";
  }
}

export function pluralize(count: number, word: string, plural?: string): string {
  return count === 1 ? `${count} ${word}` : `${count} ${plural || word + "s"}`;
}

export function slugify(text: string): string {
  return text.toLowerCase().replace(/\s+/g, "-").replace(/[^a-z0-9-]/g, "");
}

// ── Avatar helpers ─────────────────────────────────────────
// Indian female first names list for gender detection
const FEMALE_NAMES = new Set([
  "riya","ananya","priya","meghna","lakshmi","zara","kavitha","deepa",
  "sunita","divya","sneha","meera","aisha","preethi","aarohi","pooja",
  "neha","ankita","shreya","sonal","nisha","manisha","swati","isha",
  "simi","latha","radha","geeta","uma","sita","gita","asha","usha",
  "rekha","seema","reena","veena","leena","heena","beena","teena",
  "puja","poonam","ranjana","vandana","kalpana","archana","ruchika",
  "tanvi","ishika","aditi","ritika","prachi","komal","payal","simran",
  "gurpreet","harpreet","manpreet","jaspreet","navpreet","kirandeep",
  "anamika","monika","sonika","sonali","anjali","shilpa","shipra",
  "sangita","nandita","namita","amita","smita","mamta","shanta","pushpa",
  "kamla","vimla","sarla","bimla","nirmala","sharmila","sushmita",
  "kiran","tarun","garima","anupama","sudha","vidya","sarita","lalita",
  "savita","sunita","babita","kavita","namrata","supriya","surabhi",
]);

/**
 * Returns gender based on the first name.
 * Uses a known Indian female names set; everything else defaults to male.
 */
export function getGender(name: string): "male" | "female" {
  const firstName = name.replace(/^(dr\.?\s*|mr\.?\s*|mrs\.?\s*|ms\.?\s*)/i, "").split(" ")[0].toLowerCase();
  return FEMALE_NAMES.has(firstName) ? "female" : "male";
}

/**
 * Returns a DiceBear avatar URL.
 * - Female → "avataaars" style with feminine options
 * - Male   → "avataaars" style with masculine options
 * Uses the person's name as seed so each person gets a consistent unique avatar.
 */
export function getAvatarUrl(name: string): string {
  const gender = getGender(name);
  const seed = encodeURIComponent(name);
  if (gender === "female") {
    return `https://api.dicebear.com/7.x/avataaars/svg?seed=${seed}&backgroundColor=b6e3f4,ffd5dc,ffdfbf&clothingColor=262E33,65c9ff,ff488e&style=circle`;
  }
  return `https://api.dicebear.com/7.x/avataaars/svg?seed=${seed}&backgroundColor=c0aede,d1d4f9,b6e3f4&clothingColor=262E33,3c4f5c,65c9ff&style=circle`;
}
