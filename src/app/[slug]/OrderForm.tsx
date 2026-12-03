"use client";

import type { PostgrestError } from "@supabase/supabase-js";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { useI18n } from "@/components/Lang";
import { addDays, earliestOrderDate, prettyDate, rm, todayMY } from "@/lib/format";
import { useStoredString } from "@/lib/hooks";
import { formatClock, hasKey, type Lang, type T } from "@/lib/i18n";
import { supabase } from "@/lib/supabase";
import type { MenuItem } from "@/lib/types";

const CUSTOMER_KEY = "tempah:customer";

/** Turn a place_order() error into a message in the customer's language. */
function orderError(err: PostgrestError, t: T, lang: Lang): string {
  const key = `err.${err.hint}`;
  if (!err.hint || !hasKey(key)) return err.message;
  let vars: Record<string, string | number> = {};
  try {
    vars = err.details ? JSON.parse(err.details) : {};
  } catch {
    /* no structured details */
  }
  if (typeof vars.cutoff === "string") vars.cutoff = formatClock(vars.cutoff, lang);
  return t(key, vars);
}

export function OrderForm({ slug, items, cutoff }: { slug: string; items: MenuItem[]; cutoff: string | null }) {
  const router = useRouter();
  const { t, lang } = useI18n();
  const minDate = earliestOrderDate(cutoff);
  const [cart, setCart] = useState<Record<string, number>>({});
  // null = untouched, falls back to details saved on this device from a previous order
  const [nameInput, setName] = useState<string | null>(null);
  const [phoneInput, setPhone] = useState<string | null>(null);
  const [addressInput, setAddress] = useState<string | null>(null);
  const [date, setDate] = useState(() => {
    const tomorrow = addDays(todayMY(), 1);
    return tomorrow < minDate ? minDate : tomorrow;
  });
  const [time, setTime] = useState("");
  const [method, setMethod] = useState<"pickup" | "delivery">("pickup");
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // remaining stock per limited item, for the chosen date
  const [left, setLeft] = useState<{ date: string; byItem: Record<string, number> } | null>(null);
  const hasLimits = items.some((i) => i.daily_limit !== null);

  const savedRaw = useStoredString(CUSTOMER_KEY);
  const saved = useMemo(() => {
    try {
      return JSON.parse(savedRaw ?? "null") as { name?: string; phone?: string; address?: string } | null;
    } catch {
      return null;
    }
  }, [savedRaw]);
  const name = nameInput ?? saved?.name ?? "";
  const phone = phoneInput ?? saved?.phone ?? "";
  const address = addressInput ?? saved?.address ?? "";

  useEffect(() => {
    if (!hasLimits || !date) return;
    let ignore = false;
    supabase()
      .rpc("get_availability", { p_slug: slug, p_date: date })
      .then(({ data }) => {
        if (!ignore && data) setLeft({ date, byItem: data as Record<string, number> });
      });
    return () => {
      ignore = true;
    };
  }, [slug, date, hasLimits]);

  const remaining = (id: string): number | null => (left && left.date === date && id in left.byItem ? left.byItem[id] : null);

  const lines = useMemo(
    () => items.filter((i) => (cart[i.id] ?? 0) > 0).map((i) => ({ item: i, qty: cart[i.id] })),
    [items, cart],
  );
  const total = lines.reduce((s, l) => s + l.qty * l.item.price_cents, 0);
  const count = lines.reduce((s, l) => s + l.qty, 0);

  function setQty(id: string, qty: number) {
    const cap = remaining(id) ?? 999;
    setCart((c) => ({ ...c, [id]: Math.max(0, Math.min(999, cap, qty)) }));
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (lines.length === 0) {
      setError(t("form.empty"));
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }
    setBusy(true);
    setError(null);
    const { data, error } = await supabase().rpc("place_order", {
      p_slug: slug,
      p_customer_name: name,
      p_customer_phone: phone,
      p_fulfil_date: date,
      p_fulfil_time: time,
      p_fulfil_method: method,
      p_address: method === "delivery" ? address : null,
      p_notes: notes,
      p_items: lines.map((l) => ({ id: l.item.id, qty: l.qty })),
    });
    if (error) {
      setBusy(false);
      setError(orderError(error, t, lang));
      return;
    }
    try {
      localStorage.setItem(CUSTOMER_KEY, JSON.stringify({ name, phone, address }));
    } catch {
      /* ignore */
    }
    router.push(`/o/${(data as { id: string }).id}?new=1`);
  }

  const optional = <span className="font-normal text-stone-400">{t("common.optional")}</span>;
  const dateLabel = prettyDate(date, lang);

  return (
    <form onSubmit={submit}>
      <h2 className="mb-3 mt-8 font-display text-xl font-semibold">{t("form.menu")}</h2>
      <ul className="card divide-y divide-stone-100">
        {items.map((item) => {
          const qty = cart[item.id] ?? 0;
          const rem = remaining(item.id);
          const full = rem !== null && rem <= 0;
          const disabled = !item.available || full;
          return (
            <li key={item.id} className={`flex items-center gap-3 p-4 ${disabled ? "opacity-50" : ""}`}>
              <div className="min-w-0 flex-1">
                <p className="font-semibold">{item.name}</p>
                {item.description && <p className="text-sm text-stone-500">{item.description}</p>}
                <p className="mt-0.5 text-sm font-medium text-pandan-700">
                  {rm(item.price_cents)}
                  {item.unit && <span className="font-normal text-stone-500"> / {item.unit}</span>}
                </p>
                {item.available && rem !== null && (
                  <p className={`mt-0.5 text-xs font-medium ${full ? "text-red-700" : "text-amber-700"}`}>
                    {full ? t("form.full", { date: dateLabel }) : t("form.left", { n: rem, date: dateLabel })}
                  </p>
                )}
              </div>
              {!item.available ? (
                <span className="rounded-full bg-stone-100 px-3 py-1 text-xs font-semibold text-stone-600">
                  {t("form.soldOut")}
                </span>
              ) : qty === 0 ? (
                <button type="button" disabled={full} onClick={() => setQty(item.id, 1)} className="btn-secondary px-5">
                  {t("form.add")}
                </button>
              ) : (
                <div className="flex items-center gap-1 rounded-xl bg-pandan-50 p-1 ring-1 ring-pandan-200">
                  <button
                    type="button"
                    aria-label={t("form.less", { name: item.name })}
                    onClick={() => setQty(item.id, qty - 1)}
                    className="grid size-9 place-items-center rounded-lg bg-white text-lg font-bold text-pandan-800 shadow-sm"
                  >
                    −
                  </button>
                  <input
                    aria-label={t("form.qty", { name: item.name })}
                    inputMode="numeric"
                    className="w-10 bg-transparent text-center font-semibold tabular-nums outline-none"
                    value={qty}
                    onChange={(e) => setQty(item.id, parseInt(e.target.value.replace(/\D/g, "") || "0", 10))}
                  />
                  <button
                    type="button"
                    aria-label={t("form.more", { name: item.name })}
                    disabled={rem !== null && qty >= rem}
                    onClick={() => setQty(item.id, qty + 1)}
                    className="grid size-9 place-items-center rounded-lg bg-pandan-600 text-lg font-bold text-white shadow-sm disabled:opacity-40"
                  >
                    +
                  </button>
                </div>
              )}
            </li>
          );
        })}
      </ul>

      <h2 className="mb-3 mt-8 font-display text-xl font-semibold">{t("form.details")}</h2>
      <div className="card space-y-4 p-4 sm:p-5">
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="label" htmlFor="cname">{t("form.name")}</label>
            <input id="cname" required maxLength={80} autoComplete="name" className="input" value={name} onChange={(e) => setName(e.target.value)} />
          </div>
          <div>
            <label className="label" htmlFor="cphone">{t("form.phone")}</label>
            <input id="cphone" required inputMode="tel" autoComplete="tel" placeholder="012-345 6789" className="input" value={phone} onChange={(e) => setPhone(e.target.value)} />
          </div>
        </div>

        <fieldset>
          <legend className="label">{t("form.method")}</legend>
          <div className="grid grid-cols-2 gap-2">
            {(["pickup", "delivery"] as const).map((m) => (
              <label
                key={m}
                className={`flex cursor-pointer items-center justify-center gap-2 rounded-xl px-3 py-2.5 font-semibold ring-1 transition ${
                  method === m ? "bg-pandan-600 text-white ring-pandan-600" : "bg-white text-stone-700 ring-stone-300"
                }`}
              >
                <input type="radio" name="method" value={m} checked={method === m} onChange={() => setMethod(m)} className="sr-only" />
                {m === "pickup" ? t("form.pickup") : t("form.delivery")}
              </label>
            ))}
          </div>
        </fieldset>

        {method === "delivery" && (
          <div>
            <label className="label" htmlFor="caddr">{t("form.address")}</label>
            <textarea id="caddr" required rows={2} maxLength={300} autoComplete="street-address" className="input" value={address} onChange={(e) => setAddress(e.target.value)} />
          </div>
        )}

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="label" htmlFor="cdate">{method === "pickup" ? t("form.pickupDate") : t("form.deliveryDate")}</label>
            <input
              id="cdate"
              type="date"
              required
              min={minDate}
              className="input"
              value={date}
              onChange={(e) => {
                setDate(e.target.value);
                setError(null);
              }}
            />
            {cutoff && (
              <p className="mt-1 text-xs text-stone-500">
                {t("form.cutoffNote", { time: formatClock(cutoff.slice(0, 5), lang) })}
              </p>
            )}
          </div>
          <div>
            <label className="label" htmlFor="ctime">
              {t("form.time")} {optional}
            </label>
            <input id="ctime" maxLength={60} placeholder={t("form.timePh")} className="input" value={time} onChange={(e) => setTime(e.target.value)} />
          </div>
        </div>

        <div>
          <label className="label" htmlFor="cnotes">
            {t("form.notes")} {optional}
          </label>
          <textarea id="cnotes" rows={2} maxLength={500} placeholder={t("form.notesPh")} className="input" value={notes} onChange={(e) => setNotes(e.target.value)} />
        </div>
      </div>

      {error && <p className="mt-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}

      {/* Sticky checkout bar */}
      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-stone-200 bg-white/95 px-4 py-3 backdrop-blur">
        <div className="mx-auto flex max-w-2xl items-center gap-3">
          <div className="min-w-0 flex-1">
            <p className="text-sm text-stone-500">{count === 0 ? t("form.nothing") : t("form.items", { n: count })}</p>
            <p className="font-display text-xl font-bold tabular-nums">{rm(total)}</p>
          </div>
          <button type="submit" disabled={busy || count === 0} className="btn-primary px-6 py-3 text-base">
            {busy ? t("form.placing") : t("form.place")}
          </button>
        </div>
      </div>
    </form>
  );
}
