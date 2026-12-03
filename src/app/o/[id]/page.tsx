import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { WhatsAppIcon } from "@/components/icons";
import { LangToggle } from "@/components/Lang";
import { SetupNotice } from "@/components/SetupNotice";
import { prettyDate, relativeDay, rm, waLink } from "@/lib/format";
import type { Key } from "@/lib/i18n";
import { getI18n } from "@/lib/i18n-server";
import { isConfigured, serverSupabase } from "@/lib/supabase";
import type { OrderStatus, PublicOrder } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t("track.title"), robots: { index: false } };
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const STEPS: { status: OrderStatus; label: Key }[] = [
  { status: "new", label: "track.step.new" },
  { status: "confirmed", label: "track.step.confirmed" },
  { status: "ready", label: "track.step.ready" },
  { status: "completed", label: "track.step.completed" },
];

export default async function OrderPage({ params, searchParams }: PageProps<"/o/[id]">) {
  if (!isConfigured) return <SetupNotice />;
  const { id } = await params;
  const { new: isNew } = await searchParams;
  if (!UUID.test(id)) notFound();

  const { data } = await serverSupabase().rpc("get_order_public", { p_id: id });
  const order = data as PublicOrder | null;
  if (!order) notFound();

  const { t, lang } = await getI18n();
  const shopName = order.shop.name;
  const when = `${relativeDay(order.fulfil_date, lang)}, ${prettyDate(order.fulfil_date, lang)}${order.fulfil_time ? ` · ${order.fulfil_time}` : ""}`;
  const itemsText = order.items.map((i) => `• ${i.qty}× ${i.name}${i.unit ? ` (${i.unit})` : ""}`).join("\n");
  const method = order.fulfil_method === "pickup" ? t("common.pickup") : t("common.delivery");
  const waToSeller = waLink(
    order.shop.whatsapp,
    `${t("wa.toSeller", { shop: shopName, no: order.order_no })}\n${itemsText}\n${t("common.total")}: ${rm(order.total_cents)}\n${method}: ${prettyDate(order.fulfil_date, lang)}${order.fulfil_time ? `, ${order.fulfil_time}` : ""}\n${t("wa.name", { name: order.customer_name })}`,
  );
  const cancelled = order.status === "cancelled";
  const stepIndex = STEPS.findIndex((s) => s.status === order.status);

  return (
    <main className="mx-auto w-full max-w-xl flex-1 px-4 py-8">
      <div className="mb-4 flex justify-end">
        <LangToggle />
      </div>

      {isNew && !cancelled && (
        <div className="mb-6 text-center">
          <p className="text-5xl">🎉</p>
          <h1 className="mt-2 font-display text-3xl font-bold">{t("track.received")}</h1>
          <p className="mt-1 text-stone-600">{t("track.willConfirm", { shop: shopName })}</p>
        </div>
      )}

      {waToSeller && isNew && !cancelled && (
        <a href={waToSeller} target="_blank" rel="noreferrer" className="btn-wa mb-6 w-full py-3.5 text-base">
          <WhatsAppIcon className="size-5" /> {t("track.sendWa", { shop: shopName })}
        </a>
      )}

      <section className="card overflow-hidden">
        <div className="flex items-start justify-between gap-3 border-b border-stone-100 px-5 py-4">
          <div>
            <p className="text-sm text-stone-500">{shopName}</p>
            <h2 className="font-display text-2xl font-bold">{t("track.order", { no: order.order_no })}</h2>
          </div>
          <span
            className={`mt-1 rounded-full px-3 py-1 text-xs font-semibold ring-1 ${
              order.paid ? "bg-emerald-600 text-white ring-emerald-600" : "bg-amber-50 text-amber-800 ring-amber-300"
            }`}
          >
            {order.paid ? t("common.paid") : t("track.paymentPending")}
          </span>
        </div>

        <div className="px-5 py-4">
          {cancelled ? (
            <p className="rounded-xl bg-stone-100 px-3 py-2 text-center font-semibold text-stone-600">
              {t("track.cancelled")}
            </p>
          ) : (
            <ol className="grid grid-cols-4 gap-1 text-center text-xs">
              {STEPS.map((s, i) => (
                <li key={s.status}>
                  <div className={`mx-auto mb-1.5 h-1.5 rounded-full ${i <= stepIndex ? "bg-pandan-600" : "bg-stone-200"}`} />
                  <span className={i <= stepIndex ? "font-semibold text-pandan-800" : "text-stone-400"}>{t(s.label)}</span>
                </li>
              ))}
            </ol>
          )}
        </div>

        <ul className="space-y-1.5 border-t border-stone-100 px-5 py-4">
          {order.items.map((it, i) => (
            <li key={i} className="flex justify-between gap-3">
              <span>
                <span className="font-semibold">{it.qty}×</span> {it.name}
                {it.unit && <span className="text-stone-500"> ({it.unit})</span>}
              </span>
              <span className="tabular-nums text-stone-600">{rm(it.qty * it.unit_price_cents)}</span>
            </li>
          ))}
          <li className="flex justify-between border-t border-stone-100 pt-2 text-lg font-bold">
            <span>{t("common.total")}</span>
            <span className="tabular-nums">{rm(order.total_cents)}</span>
          </li>
        </ul>

        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 border-t border-stone-100 px-5 py-4 text-sm">
          <dt className="text-stone-500">{method}</dt>
          <dd className="font-medium">{when}</dd>
          {order.address && (
            <>
              <dt className="text-stone-500">{t("track.address")}</dt>
              <dd>{order.address}</dd>
            </>
          )}
          {order.fulfil_method === "pickup" && order.shop.pickup_info && (
            <>
              <dt className="text-stone-500">{t("track.where")}</dt>
              <dd>{order.shop.pickup_info}</dd>
            </>
          )}
          {order.notes && (
            <>
              <dt className="text-stone-500">{t("track.notes")}</dt>
              <dd>{order.notes}</dd>
            </>
          )}
        </dl>
      </section>

      {!order.paid && !cancelled && order.shop.payment_info && (
        <section className="mt-4 rounded-2xl border border-amber-300 bg-amber-50 px-5 py-4">
          <h3 className="font-semibold text-amber-950">{t("track.howToPay", { total: rm(order.total_cents) })}</h3>
          <p className="mt-1 whitespace-pre-line text-amber-950">{order.shop.payment_info}</p>
        </section>
      )}

      <p className="mt-6 text-center text-sm text-stone-500">
        {t("track.bookmark")}{" "}
        <Link href={`/o/${order.id}`} className="font-medium text-pandan-700 underline">
          {t("track.refresh")}
        </Link>
      </p>
      <p className="mt-2 text-center text-sm">
        <Link href={`/${order.shop.slug}`} className="text-stone-500 underline">
          {t("track.back", { shop: shopName })}
        </Link>
      </p>
    </main>
  );
}
