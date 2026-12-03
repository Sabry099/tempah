"use client";

import { useState } from "react";
import { useI18n } from "@/components/Lang";
import { useOrigin } from "@/lib/hooks";
import { formatClock, type T } from "@/lib/i18n";
import { slugify, waNumber } from "@/lib/format";
import { supabase } from "@/lib/supabase";
import type { Shop } from "@/lib/types";

const CUTOFF_OPTIONS = ["12:00", "14:00", "16:00", "18:00", "20:00", "21:00", "22:00", "23:00"];

type Props = {
  shop?: Shop;
  onSaved: (shop: Shop) => void;
};

function friendlyError(err: { code?: string; message: string }, t: T): string {
  if (err.code === "23505") return t("shop.slugTaken");
  if (err.code === "23514") {
    if (err.message.includes("slug")) return t("shop.slugInvalid");
    if (err.message.includes("whatsapp")) return t("shop.waInvalid");
  }
  return err.message;
}

export function ShopForm({ shop, onSaved }: Props) {
  const { t, lang } = useI18n();
  const origin = useOrigin();
  const creating = !shop;
  const [name, setName] = useState(shop?.name ?? "");
  const [slug, setSlug] = useState(shop?.slug ?? "");
  const [slugTouched, setSlugTouched] = useState(!creating);
  const [whatsapp, setWhatsapp] = useState(shop?.whatsapp ?? "");
  const [tagline, setTagline] = useState(shop?.tagline ?? "");
  const [pickupInfo, setPickupInfo] = useState(shop?.pickup_info ?? "");
  const [paymentInfo, setPaymentInfo] = useState(shop?.payment_info ?? "");
  const [cutoff, setCutoff] = useState(shop?.order_cutoff?.slice(0, 5) ?? "");
  const [accepting, setAccepting] = useState(shop?.accepting_orders ?? true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  const cutoffChoices =
    cutoff && !CUTOFF_OPTIONS.includes(cutoff) ? [...CUTOFF_OPTIONS, cutoff].sort() : CUTOFF_OPTIONS;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setSaved(false);
    const wa = whatsapp.trim() ? waNumber(whatsapp) : null;
    if (whatsapp.trim() && !wa) {
      setError(t("shop.waInvalid"));
      setBusy(false);
      return;
    }
    const row = {
      name: name.trim(),
      slug: slug.trim().toLowerCase(),
      whatsapp: wa,
      tagline: tagline.trim() || null,
      pickup_info: pickupInfo.trim() || null,
      payment_info: paymentInfo.trim() || null,
      order_cutoff: cutoff || null,
      accepting_orders: accepting,
    };
    const sb = supabase();
    const res = creating
      ? await sb.from("shops").insert(row).select().single()
      : await sb.from("shops").update(row).eq("id", shop.id).select().single();
    setBusy(false);
    if (res.error) {
      setError(friendlyError(res.error, t));
      return;
    }
    setSaved(true);
    onSaved(res.data as Shop);
  }

  const optional = <span className="font-normal text-stone-400">{t("common.optional")}</span>;

  return (
    <form onSubmit={submit} className="space-y-5">
      <div>
        <label className="label" htmlFor="name">
          {t("shop.name")}
        </label>
        <input
          id="name"
          required
          maxLength={80}
          className="input"
          placeholder="Kuih Mak Yah"
          value={name}
          onChange={(e) => {
            setName(e.target.value);
            if (!slugTouched) setSlug(slugify(e.target.value));
          }}
        />
      </div>
      <div>
        <label className="label" htmlFor="slug">
          {t("shop.link")}
        </label>
        <div className="flex items-stretch overflow-hidden rounded-xl border border-stone-300 bg-white shadow-sm focus-within:border-pandan-500 focus-within:ring-4 focus-within:ring-pandan-100">
          <span className="hidden items-center bg-stone-50 pl-3.5 pr-1 text-stone-500 sm:flex">
            {origin.replace(/^https?:\/\//, "")}/
          </span>
          <input
            id="slug"
            required
            pattern="[a-z0-9][a-z0-9\-]{1,38}[a-z0-9]"
            title={t("shop.linkTitle")}
            className="min-w-0 flex-1 px-3.5 py-2.5 text-base outline-none sm:pl-0"
            placeholder="kuih-mak-yah"
            value={slug}
            onChange={(e) => {
              setSlugTouched(true);
              setSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ""));
            }}
          />
        </div>
      </div>
      <div>
        <label className="label" htmlFor="wa">
          {t("shop.wa")}
        </label>
        <input
          id="wa"
          inputMode="tel"
          className="input"
          placeholder="012-345 6789"
          value={whatsapp}
          onChange={(e) => setWhatsapp(e.target.value)}
        />
        <p className="mt-1 text-xs text-stone-500">{t("shop.waHelp")}</p>
      </div>
      <div>
        <label className="label" htmlFor="tagline">
          {t("shop.tagline")} {optional}
        </label>
        <input
          id="tagline"
          maxLength={200}
          className="input"
          placeholder={t("shop.taglinePh")}
          value={tagline}
          onChange={(e) => setTagline(e.target.value)}
        />
      </div>
      <div>
        <label className="label" htmlFor="pickup">
          {t("shop.pickup")} {optional}
        </label>
        <textarea
          id="pickup"
          rows={2}
          maxLength={300}
          className="input"
          placeholder={t("shop.pickupPh")}
          value={pickupInfo}
          onChange={(e) => setPickupInfo(e.target.value)}
        />
      </div>
      <div>
        <label className="label" htmlFor="payment">
          {t("shop.payment")} {optional}
        </label>
        <textarea
          id="payment"
          rows={2}
          maxLength={300}
          className="input"
          placeholder={t("shop.paymentPh")}
          value={paymentInfo}
          onChange={(e) => setPaymentInfo(e.target.value)}
        />
      </div>
      <div>
        <label className="label" htmlFor="cutoff">
          {t("shop.cutoff")}
        </label>
        <select id="cutoff" className="input" value={cutoff} onChange={(e) => setCutoff(e.target.value)}>
          <option value="">{t("shop.cutoffNone")}</option>
          {cutoffChoices.map((c) => (
            <option key={c} value={c}>
              {t("shop.cutoffAt", { time: formatClock(c, lang) })}
            </option>
          ))}
        </select>
        <p className="mt-1 text-xs text-stone-500">{t("shop.cutoffHelp")}</p>
      </div>
      {!creating && (
        <label className="flex cursor-pointer items-center justify-between gap-4 rounded-xl border border-stone-200 bg-stone-50 px-4 py-3">
          <span>
            <span className="block font-medium">{t("shop.accepting")}</span>
            <span className="text-sm text-stone-500">{t("shop.acceptingHelp")}</span>
          </span>
          <input
            type="checkbox"
            className="size-5 accent-pandan-600"
            checked={accepting}
            onChange={(e) => setAccepting(e.target.checked)}
          />
        </label>
      )}
      {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
      {saved && !creating && (
        <p className="rounded-lg bg-pandan-50 px-3 py-2 text-sm text-pandan-800">{t("common.saved")}</p>
      )}
      <button type="submit" disabled={busy} className="btn-primary w-full py-3 sm:w-auto">
        {busy ? t("common.saving") : creating ? t("shop.create") : t("common.save")}
      </button>
    </form>
  );
}
