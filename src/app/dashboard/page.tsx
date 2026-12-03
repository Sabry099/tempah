"use client";

import { useCallback, useEffect, useState } from "react";
import { WhatsAppIcon } from "@/components/icons";
import { useI18n } from "@/components/Lang";
import { ShareCard } from "@/components/ShareCard";
import { useShop } from "@/components/ShopContext";
import {
  NEXT_STATUS,
  STATUS_LABEL,
  STATUS_STYLE,
  prettyDate,
  relativeDay,
  rm,
  todayMY,
  waLink,
} from "@/lib/format";
import type { Key, Lang, T } from "@/lib/i18n";
import { supabase } from "@/lib/supabase";
import type { Order, OrderStatus, Shop } from "@/lib/types";

type Range = "today" | "tomorrow" | "upcoming" | "past";
const RANGES: { id: Range; label: Key }[] = [
  { id: "today", label: "range.today" },
  { id: "tomorrow", label: "range.tomorrow" },
  { id: "upcoming", label: "range.upcoming" },
  { id: "past", label: "range.past" },
];

function beep() {
  try {
    const ctx = new AudioContext();
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.connect(g);
    g.connect(ctx.destination);
    o.frequency.value = 880;
    g.gain.setValueAtTime(0.15, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.4);
    o.start();
    o.stop(ctx.currentTime + 0.4);
  } catch {
    /* sound is a nice-to-have */
  }
}

function customerMessage(order: Order, shop: Shop, status: OrderStatus, t: T, lang: Lang): string {
  const vars = { name: order.customer_name.split(" ")[0], no: order.order_no, shop: shop.name };
  if (status === "ready") {
    return order.fulfil_method === "pickup"
      ? `${t("wa.readyPickup", vars)}${shop.pickup_info ? `\n${shop.pickup_info}` : ""}`
      : t("wa.readyDelivery", vars);
  }
  if (status === "completed") return t("wa.thanks", vars);
  const when = `${prettyDate(order.fulfil_date, lang)}${order.fulfil_time ? `, ${order.fulfil_time}` : ""}`;
  const total = rm(order.total_cents);
  const pay =
    !order.paid && shop.payment_info ? `\n\n${t("wa.payment", { total })}\n${shop.payment_info}` : "";
  const link = `${window.location.origin}/o/${order.id}`;
  return `${t("wa.confirmed", { ...vars, when, total })}${order.paid ? t("wa.paidThanks") : ""}${pay}\n\n${t("wa.details")} ${link}`;
}

function OrderCard({
  order,
  shop,
  onUpdate,
}: {
  order: Order;
  shop: Shop;
  onUpdate: (id: string, patch: Partial<Order>) => Promise<void>;
}) {
  const { t, lang } = useI18n();
  const [busy, setBusy] = useState(false);
  const next = NEXT_STATUS[order.status];
  const cancelled = order.status === "cancelled";
  const msgStatus: OrderStatus = order.status === "new" ? "confirmed" : order.status;
  const wa = waLink(order.customer_phone, customerMessage(order, shop, msgStatus, t, lang));
  const waLabel =
    order.status === "new"
      ? t("orders.sendConfirm")
      : order.status === "ready"
        ? t("orders.tellReady")
        : order.status === "completed"
          ? t("orders.sayThanks")
          : t("orders.whatsapp");

  async function update(patch: Partial<Order>) {
    setBusy(true);
    await onUpdate(order.id, patch);
    setBusy(false);
  }

  return (
    <li className={`card p-4 ${cancelled ? "opacity-60" : ""} ${order.status === "new" ? "ring-2 ring-amber-300" : ""}`}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="font-display text-lg font-semibold leading-tight">
            #{order.order_no} · {order.customer_name}
          </p>
          <p className="mt-0.5 text-sm text-stone-500">
            {relativeDay(order.fulfil_date, lang)}
            {order.fulfil_time ? ` · ${order.fulfil_time}` : ""} ·{" "}
            {order.fulfil_method === "pickup" ? t("common.pickup") : t("common.delivery")} ·{" "}
            <a href={`tel:${order.customer_phone}`} className="underline decoration-stone-300">
              {order.customer_phone}
            </a>
          </p>
        </div>
        <div className="flex items-center gap-1.5">
          <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ${STATUS_STYLE[order.status]}`}>
            {t(STATUS_LABEL[order.status])}
          </span>
          <button
            type="button"
            disabled={busy || cancelled}
            onClick={() => update({ paid: !order.paid })}
            title={t("orders.togglePaid")}
            className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 transition ${
              order.paid
                ? "bg-emerald-600 text-white ring-emerald-600"
                : "bg-white text-red-700 ring-red-300 hover:bg-red-50"
            }`}
          >
            {order.paid ? t("common.paid") : t("common.unpaid")}
          </button>
        </div>
      </div>

      <ul className="mt-3 space-y-1 rounded-xl bg-stone-50 px-3 py-2.5 text-sm">
        {order.order_items.map((it, i) => (
          <li key={it.id ?? i} className="flex justify-between gap-3">
            <span>
              <span className="font-semibold tabular-nums">{it.qty} ×</span> {it.name}
              {it.unit ? <span className="text-stone-500"> ({it.unit})</span> : null}
            </span>
            <span className="tabular-nums text-stone-600">{rm(it.qty * it.unit_price_cents)}</span>
          </li>
        ))}
        <li className="flex justify-between border-t border-stone-200 pt-1.5 font-semibold">
          <span>{t("common.total")}</span>
          <span className="tabular-nums">{rm(order.total_cents)}</span>
        </li>
      </ul>

      {(order.address || order.notes) && (
        <div className="mt-2 space-y-1 text-sm">
          {order.address && (
            <p>
              <span className="text-stone-500">{t("orders.address")}</span> {order.address}
            </p>
          )}
          {order.notes && <p className="rounded-lg bg-amber-50 px-2.5 py-1.5 text-amber-950">📝 {order.notes}</p>}
        </div>
      )}

      <div className="mt-3 flex flex-wrap items-center gap-2">
        {next && (
          <button type="button" disabled={busy} onClick={() => update({ status: next.to })} className="btn-primary">
            {t(next.label)}
          </button>
        )}
        {wa && !cancelled && (
          <a href={wa} target="_blank" rel="noreferrer" className="btn-wa">
            <WhatsAppIcon />
            {waLabel}
          </a>
        )}
        <span className="flex-1" />
        {cancelled ? (
          <button type="button" disabled={busy} onClick={() => update({ status: "new" })} className="btn-ghost text-xs">
            {t("orders.restore")}
          </button>
        ) : (
          order.status !== "completed" && (
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                if (confirm(t("orders.cancelConfirm", { no: order.order_no, name: order.customer_name })))
                  update({ status: "cancelled" });
              }}
              className="btn-ghost text-xs text-stone-500"
            >
              {t("orders.cancel")}
            </button>
          )
        )}
      </div>
    </li>
  );
}

async function fetchOrders(
  shopId: string,
  range: Range,
): Promise<{ orders: Order[]; hasAny: boolean } | { error: string }> {
  const today = todayMY();
  let q = supabase().from("orders").select("*, order_items(*)").eq("shop_id", shopId);
  if (range === "today") q = q.eq("fulfil_date", today);
  if (range === "tomorrow") q = q.eq("fulfil_date", todayMY(1));
  if (range === "upcoming") q = q.gte("fulfil_date", today);
  if (range === "past") q = q.lt("fulfil_date", today).limit(100);
  const asc = range !== "past";
  const { data, error } = await q
    .order("fulfil_date", { ascending: asc })
    .order("order_no", { ascending: asc })
    .order("line_no", { referencedTable: "order_items" });
  if (error) return { error: error.message };
  const orders = data as Order[];
  // cancelled orders sink to the bottom
  orders.sort((a, b) => Number(a.status === "cancelled") - Number(b.status === "cancelled"));
  if (orders.length > 0) return { orders, hasAny: true };
  const { count } = await supabase()
    .from("orders")
    .select("id", { count: "exact", head: true })
    .eq("shop_id", shopId);
  return { orders, hasAny: (count ?? 0) > 0 };
}

export default function OrdersPage() {
  const { shop } = useShop();
  const { t } = useI18n();
  const [range, setRange] = useState<Range>("upcoming");
  const [orders, setOrders] = useState<Order[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [hasAnyOrders, setHasAnyOrders] = useState<boolean | null>(null);
  const [version, setVersion] = useState(0);
  const reload = useCallback(() => setVersion((v) => v + 1), []);

  useEffect(() => {
    let ignore = false;
    fetchOrders(shop.id, range).then((res) => {
      if (ignore) return;
      if ("error" in res) {
        setError(res.error);
        return;
      }
      setError(null);
      setOrders(res.orders);
      setHasAnyOrders(res.hasAny);
    });
    return () => {
      ignore = true;
    };
  }, [shop.id, range, version]);

  // Live updates: new orders appear without refreshing
  useEffect(() => {
    const sb = supabase();
    const channel = sb
      .channel(`orders-${shop.id}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "orders", filter: `shop_id=eq.${shop.id}` },
        (payload) => {
          if (payload.eventType === "INSERT") {
            const o = payload.new as Order;
            beep();
            setToast(t("orders.newToast", { no: o.order_no, name: o.customer_name }));
            setTimeout(() => setToast(null), 6000);
          }
          reload();
        },
      )
      .subscribe();
    const poll = setInterval(reload, 60_000);
    return () => {
      clearInterval(poll);
      sb.removeChannel(channel);
    };
  }, [shop.id, reload, t]);

  async function updateOrder(id: string, patch: Partial<Order>) {
    setOrders((prev) => prev?.map((o) => (o.id === id ? { ...o, ...patch } : o)) ?? prev);
    const { error } = await supabase().from("orders").update(patch).eq("id", id);
    if (error) {
      setError(error.message);
      reload();
    }
  }

  const active = orders?.filter((o) => o.status !== "cancelled") ?? [];
  const total = active.reduce((s, o) => s + o.total_cents, 0);
  const unpaid = active.filter((o) => !o.paid);
  const unpaidTotal = unpaid.reduce((s, o) => s + o.total_cents, 0);
  const newCount = active.filter((o) => o.status === "new").length;

  return (
    <div className="space-y-5">
      {toast && (
        <div className="fixed inset-x-4 top-4 z-50 mx-auto max-w-sm rounded-2xl bg-pandan-700 px-4 py-3 text-center font-semibold text-white shadow-lg">
          🔔 {toast}
        </div>
      )}

      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold">{t("orders.title")}</h1>
          {newCount > 0 && (
            <p className="text-sm font-medium text-amber-700">{t("orders.newWaiting", { n: newCount })}</p>
          )}
        </div>
        <a href={`/${shop.slug}`} target="_blank" rel="noreferrer" className="btn-secondary">
          {t("orders.addFromWa")}
        </a>
      </div>

      <div className="flex gap-1 overflow-x-auto rounded-xl bg-stone-200/60 p-1">
        {RANGES.map((r) => (
          <button
            key={r.id}
            type="button"
            onClick={() => {
              if (r.id !== range) setOrders(null);
              setRange(r.id);
            }}
            className={`flex-1 whitespace-nowrap rounded-lg px-3 py-2 text-sm font-semibold transition ${
              range === r.id ? "bg-white text-stone-900 shadow-sm" : "text-stone-600 hover:text-stone-900"
            }`}
          >
            {t(r.label)}
          </button>
        ))}
      </div>

      {orders && active.length > 0 && (
        <div className="grid grid-cols-3 gap-2 sm:gap-3">
          <div className="card px-3 py-3 sm:px-4">
            <p className="text-xs text-stone-500 sm:text-sm">{t("orders.statOrders")}</p>
            <p className="font-display text-xl font-bold tabular-nums sm:text-2xl">{active.length}</p>
          </div>
          <div className="card px-3 py-3 sm:px-4">
            <p className="text-xs text-stone-500 sm:text-sm">{t("orders.statSales")}</p>
            <p className="font-display text-xl font-bold tabular-nums sm:text-2xl">{rm(total)}</p>
          </div>
          <div className="card px-3 py-3 sm:px-4">
            <p className="text-xs text-stone-500 sm:text-sm">{t("orders.statUnpaid", { n: unpaid.length })}</p>
            <p className={`font-display text-xl font-bold tabular-nums sm:text-2xl ${unpaidTotal ? "text-red-700" : ""}`}>
              {rm(unpaidTotal)}
            </p>
          </div>
        </div>
      )}

      {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}

      {orders === null ? (
        <p className="animate-pulse text-stone-500">{t("orders.loading")}</p>
      ) : orders.length === 0 ? (
        hasAnyOrders === false ? (
          <div className="space-y-4">
            <div className="card p-6 text-center">
              <p className="text-4xl">🧁</p>
              <p className="mt-2 font-semibold">{t("orders.noneYet")}</p>
              <p className="text-sm text-stone-600">{t("orders.noneYetSub")}</p>
            </div>
            <ShareCard shop={shop} />
          </div>
        ) : (
          <p className="card p-6 text-center text-stone-500">{t("orders.noneHere")}</p>
        )
      ) : (
        <ul className="grid gap-3 md:grid-cols-2">
          {orders.map((o) => (
            <OrderCard key={o.id} order={o} shop={shop} onUpdate={updateOrder} />
          ))}
        </ul>
      )}
    </div>
  );
}
