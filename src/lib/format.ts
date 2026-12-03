import { makeT, type Key, type Lang } from "./i18n";
import type { OrderStatus } from "./types";

export const TZ = "Asia/Kuala_Lumpur";

export function rm(cents: number): string {
  return `RM${(cents / 100).toFixed(2)}`;
}

/** Parse "12", "12.5", "RM 12.50" → 1250 cents. Returns null if invalid. */
export function parseRinggit(input: string): number | null {
  const cleaned = input.replace(/rm/i, "").replace(/,/g, "").trim();
  if (!/^\d+(\.\d{1,2})?$/.test(cleaned)) return null;
  return Math.round(parseFloat(cleaned) * 100);
}

/** Today's date in Malaysia as YYYY-MM-DD. */
export function todayMY(offsetDays = 0): string {
  const d = new Date(Date.now() + offsetDays * 86_400_000);
  return new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(d);
}

/** Current time in Malaysia as "HH:MM" (24h). */
export function nowClockMY(): string {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: TZ,
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(new Date());
}

/** "2026-12-05" + 2 → "2026-12-07" */
export function addDays(ymd: string, n: number): string {
  const [y, m, d] = ymd.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
}

/** Earliest date a customer can order for, given the shop's cutoff ("HH:MM[:SS]" or null). */
export function earliestOrderDate(cutoff: string | null): string {
  const today = todayMY();
  if (!cutoff) return today;
  return nowClockMY() < cutoff.slice(0, 5) ? addDays(today, 1) : addDays(today, 2);
}

/** "2026-12-05" → "Sat, 5 Dec" / "Sab, 5 Dis" */
export function prettyDate(ymd: string, lang: Lang = "en", withYear = false): string {
  const [y, m, d] = ymd.split("-").map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  return new Intl.DateTimeFormat(lang === "ms" ? "ms-MY" : "en-MY", {
    weekday: "short",
    day: "numeric",
    month: "short",
    ...(withYear ? { year: "numeric" } : {}),
    timeZone: "UTC",
  }).format(date);
}

export function relativeDay(ymd: string, lang: Lang = "en"): string {
  const t = makeT(lang);
  if (ymd === todayMY()) return t("day.today");
  if (ymd === todayMY(1)) return t("day.tomorrow");
  if (ymd === todayMY(-1)) return t("day.yesterday");
  return prettyDate(ymd, lang);
}

/** Malaysian phone → digits for wa.me (0123456789 → 60123456789). */
export function waNumber(phone: string | null | undefined): string | null {
  if (!phone) return null;
  let digits = phone.replace(/\D/g, "");
  if (digits.startsWith("0")) digits = "6" + digits;
  if (digits.length < 8) return null;
  return digits;
}

export function waLink(phone: string | null | undefined, text: string): string | null {
  const n = waNumber(phone);
  if (!n) return null;
  return `https://wa.me/${n}?text=${encodeURIComponent(text)}`;
}

export function waShareLink(text: string): string {
  return `https://wa.me/?text=${encodeURIComponent(text)}`;
}

export const STATUS_LABEL: Record<OrderStatus, Key> = {
  new: "status.new",
  confirmed: "status.confirmed",
  ready: "status.ready",
  completed: "status.completed",
  cancelled: "status.cancelled",
};

export const STATUS_STYLE: Record<OrderStatus, string> = {
  new: "bg-amber-100 text-amber-900 ring-amber-300",
  confirmed: "bg-sky-100 text-sky-900 ring-sky-300",
  ready: "bg-violet-100 text-violet-900 ring-violet-300",
  completed: "bg-emerald-100 text-emerald-900 ring-emerald-300",
  cancelled: "bg-stone-100 text-stone-500 ring-stone-300",
};

export const NEXT_STATUS: Partial<Record<OrderStatus, { to: OrderStatus; label: Key }>> = {
  new: { to: "confirmed", label: "next.confirmed" },
  confirmed: { to: "ready", label: "next.ready" },
  ready: { to: "completed", label: "next.completed" },
};

export function slugify(name: string): string {
  return name
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40)
    .replace(/-+$/g, "");
}

export function siteOrigin(): string {
  if (typeof window !== "undefined") return window.location.origin;
  return process.env.NEXT_PUBLIC_SITE_URL ?? "";
}
