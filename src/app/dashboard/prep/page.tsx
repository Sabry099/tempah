"use client";

import { useEffect, useMemo, useState } from "react";
import { useI18n } from "@/components/Lang";
import { useShop } from "@/components/ShopContext";
import { prettyDate, relativeDay, rm, todayMY } from "@/lib/format";
import { supabase } from "@/lib/supabase";
import type { Order } from "@/lib/types";

function readChecked(key: string): Record<string, boolean> {
  if (typeof window === "undefined") return {};
  try {
    return JSON.parse(localStorage.getItem(key) ?? "{}");
  } catch {
    return {};
  }
}

export default function PrepPage() {
  const { shop } = useShop();
  const { t, lang } = useI18n();
  const [date, setDate] = useState(todayMY(1));
  const [orders, setOrders] = useState<Order[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const storageKey = `tempah:prep:${shop.id}:${date}`;
  const [ticks, setTicks] = useState<Record<string, Record<string, boolean>>>({});
  const checked = ticks[storageKey] ?? readChecked(storageKey);

  useEffect(() => {
    let ignore = false;
    supabase()
      .from("orders")
      .select("*, order_items(*)")
      .eq("shop_id", shop.id)
      .eq("fulfil_date", date)
      .neq("status", "cancelled")
      .order("order_no")
      .order("line_no", { referencedTable: "order_items" })
      .then(({ data, error }) => {
        if (ignore) return;
        if (error) setError(error.message);
        else {
          setError(null);
          setOrders(data as Order[]);
        }
      });
    return () => {
      ignore = true;
    };
  }, [shop.id, date]);

  function toggle(k: string) {
    const next = { ...checked, [k]: !checked[k] };
    setTicks((t) => ({ ...t, [storageKey]: next }));
    try {
      localStorage.setItem(storageKey, JSON.stringify(next));
    } catch {
      /* private mode: ticks just won't persist */
    }
  }

  const totals = useMemo(() => {
    const map = new Map<string, { name: string; unit: string | null; qty: number; orders: number }>();
    for (const o of orders ?? []) {
      for (const it of o.order_items) {
        const key = `${it.name}__${it.unit ?? ""}`;
        const cur = map.get(key) ?? { name: it.name, unit: it.unit, qty: 0, orders: 0 };
        cur.qty += it.qty;
        cur.orders += 1;
        map.set(key, cur);
      }
    }
    return [...map.entries()].sort((a, b) => b[1].qty - a[1].qty);
  }, [orders]);

  const schedule = useMemo(
    () =>
      [...(orders ?? [])].sort((a, b) =>
        (a.fulfil_time ?? "~").localeCompare(b.fulfil_time ?? "~", undefined, { numeric: true }),
      ),
    [orders],
  );

  const quick = [
    { label: t("day.today"), value: todayMY() },
    { label: t("day.tomorrow"), value: todayMY(1) },
  ];

  return (
    <div className="space-y-5">
      <div className="no-print flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold">{t("prep.title")}</h1>
          <p className="text-stone-600">{t("prep.sub")}</p>
        </div>
        <button type="button" onClick={() => window.print()} className="btn-secondary">
          {t("common.print")}
        </button>
      </div>

      <div className="no-print flex flex-wrap items-center gap-2">
        {quick.map((q) => (
          <button
            key={q.label}
            type="button"
            onClick={() => {
              if (q.value !== date) setOrders(null);
              setDate(q.value);
            }}
            className={`rounded-full px-4 py-2 text-sm font-semibold ring-1 transition ${
              date === q.value
                ? "bg-pandan-600 text-white ring-pandan-600"
                : "bg-white text-stone-700 ring-stone-300 hover:bg-stone-50"
            }`}
          >
            {q.label}
          </button>
        ))}
        <input
          type="date"
          className="input w-auto py-2"
          value={date}
          onChange={(e) => {
            if (!e.target.value) return;
            setOrders(null);
            setDate(e.target.value);
          }}
        />
      </div>

      <h2 className="font-display text-xl font-semibold">
        {relativeDay(date, lang)} <span className="font-normal text-stone-500">· {prettyDate(date, lang, true)}</span>
      </h2>

      {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}

      {orders === null ? (
        <p className="animate-pulse text-stone-500">{t("prep.loading")}</p>
      ) : orders.length === 0 ? (
        <p className="card p-6 text-center text-stone-500">{t("prep.none")}</p>
      ) : (
        <div className="grid gap-5 lg:grid-cols-2">
          <section className="card overflow-hidden">
            <div className="flex items-center justify-between bg-pandan-600 px-5 py-3 text-white">
              <span className="font-display text-lg font-semibold">{t("prep.toMake")}</span>
              <span className="text-sm">{t("prep.orders", { n: orders.length })}</span>
            </div>
            <ul className="divide-y divide-stone-100">
              {totals.map(([key, t]) => (
                <li key={key}>
                  <label className="flex cursor-pointer items-center gap-3 px-5 py-3.5">
                    <input
                      type="checkbox"
                      className="size-5 accent-pandan-600"
                      checked={!!checked[key]}
                      onChange={() => toggle(key)}
                    />
                    <span className={`flex-1 ${checked[key] ? "text-stone-400 line-through" : ""}`}>
                      {t.name}
                      {t.unit && <span className="text-stone-500"> ({t.unit})</span>}
                    </span>
                    <span className={`font-display text-2xl font-bold tabular-nums ${checked[key] ? "text-stone-400" : ""}`}>
                      × {t.qty}
                    </span>
                  </label>
                </li>
              ))}
            </ul>
          </section>

          <section className="card overflow-hidden">
            <div className="bg-stone-100 px-5 py-3 font-display text-lg font-semibold">
              {t("prep.schedule")}
            </div>
            <ul className="divide-y divide-stone-100">
              {schedule.map((o) => (
                <li key={o.id} className="px-5 py-3">
                  <div className="flex items-baseline justify-between gap-2">
                    <p className="font-semibold">
                      #{o.order_no} {o.customer_name}
                    </p>
                    <p className="shrink-0 text-sm">
                      {o.fulfil_time && <span className="font-semibold">{o.fulfil_time} · </span>}
                      {o.fulfil_method === "pickup" ? t("common.pickup") : t("common.delivery")}
                    </p>
                  </div>
                  <p className="text-sm text-stone-600">
                    {o.order_items.map((it) => `${it.qty}× ${it.name}`).join(", ")}
                  </p>
                  {o.address && <p className="text-sm text-stone-500">📍 {o.address}</p>}
                  {o.notes && <p className="text-sm text-amber-800">📝 {o.notes}</p>}
                  <p className={`text-sm font-semibold ${o.paid ? "text-emerald-700" : "text-red-700"}`}>
                    {rm(o.total_cents)} · {o.paid ? t("prep.paid") : t("prep.collect")}
                  </p>
                </li>
              ))}
            </ul>
          </section>
        </div>
      )}
    </div>
  );
}
