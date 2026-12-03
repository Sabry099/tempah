"use client";

import { useCallback, useEffect, useState } from "react";
import { useI18n } from "@/components/Lang";
import { useShop } from "@/components/ShopContext";
import { parseRinggit, rm } from "@/lib/format";
import type { T } from "@/lib/i18n";
import { supabase } from "@/lib/supabase";
import type { MenuItem } from "@/lib/types";

const SAMPLE_MENU = [
  { name: "Kuih Lapis", unit: "10 pcs", price_cents: 1000, description: "Classic 9-layer, pandan & rose" },
  { name: "Onde-onde", unit: "10 pcs", price_cents: 800, description: "Gula Melaka filling, fresh coconut" },
  { name: "Seri Muka", unit: "per tray", price_cents: 4500, description: "Pulut base, pandan custard top", daily_limit: 5 },
  { name: "Karipap Pusing", unit: "10 pcs", price_cents: 1200, description: "Potato curry filling" },
];

type Draft = { name: string; price: string; unit: string; limit: string; description: string };
const emptyDraft: Draft = { name: "", price: "", unit: "", limit: "", description: "" };

function ItemFields({ draft, setDraft }: { draft: Draft; setDraft: (d: Draft) => void }) {
  const { t } = useI18n();
  return (
    <div className="grid gap-3 sm:grid-cols-4">
      <input
        required
        maxLength={80}
        className="input sm:col-span-4"
        placeholder={t("menu.name")}
        aria-label={t("menu.name")}
        value={draft.name}
        onChange={(e) => setDraft({ ...draft, name: e.target.value })}
      />
      <input
        required
        inputMode="decimal"
        className="input"
        placeholder={t("menu.price")}
        aria-label={t("menu.price")}
        value={draft.price}
        onChange={(e) => setDraft({ ...draft, price: e.target.value })}
      />
      <input
        maxLength={40}
        className="input"
        placeholder={t("menu.unit")}
        aria-label={t("menu.unit")}
        value={draft.unit}
        onChange={(e) => setDraft({ ...draft, unit: e.target.value })}
      />
      <input
        inputMode="numeric"
        className="input sm:col-span-2"
        placeholder={t("menu.limit")}
        aria-label={t("menu.limit")}
        value={draft.limit}
        onChange={(e) => setDraft({ ...draft, limit: e.target.value.replace(/\D/g, "") })}
      />
      <input
        maxLength={300}
        className="input sm:col-span-4"
        placeholder={t("menu.desc")}
        aria-label={t("menu.desc")}
        value={draft.description}
        onChange={(e) => setDraft({ ...draft, description: e.target.value })}
      />
    </div>
  );
}

function toRow(d: Draft, t: T) {
  const price_cents = parseRinggit(d.price);
  if (price_cents === null) throw new Error(t("menu.badPrice"));
  const limit = d.limit.trim() ? parseInt(d.limit, 10) : null;
  if (limit !== null && (!Number.isInteger(limit) || limit < 1)) throw new Error(t("menu.badLimit"));
  return {
    name: d.name.trim(),
    price_cents,
    unit: d.unit.trim() || null,
    daily_limit: limit,
    description: d.description.trim() || null,
  };
}

export default function MenuPage() {
  const { shop } = useShop();
  const { t } = useI18n();
  const [items, setItems] = useState<MenuItem[] | null>(null);
  const [draft, setDraft] = useState<Draft>(emptyDraft);
  const [editing, setEditing] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState<Draft>(emptyDraft);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [version, setVersion] = useState(0);
  const reload = useCallback(() => setVersion((v) => v + 1), []);

  useEffect(() => {
    let ignore = false;
    supabase()
      .from("menu_items")
      .select("*")
      .eq("shop_id", shop.id)
      .order("sort_order")
      .order("created_at")
      .then(({ data, error }) => {
        if (ignore) return;
        if (error) setError(error.message);
        else setItems(data as MenuItem[]);
      });
    return () => {
      ignore = true;
    };
  }, [shop.id, version]);

  async function run(fn: () => Promise<{ error: { message: string } | null }>) {
    setBusy(true);
    setError(null);
    try {
      const { error } = await fn();
      if (error) throw new Error(error.message);
      reload();
      return true;
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      reload();
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function add(e: React.FormEvent) {
    e.preventDefault();
    const nextOrder = (items?.reduce((m, i) => Math.max(m, i.sort_order), 0) ?? 0) + 1;
    const ok = await run(async () =>
      supabase().from("menu_items").insert({ ...toRow(draft, t), shop_id: shop.id, sort_order: nextOrder }),
    );
    if (ok) setDraft(emptyDraft);
  }

  async function saveEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!editing) return;
    const ok = await run(async () => supabase().from("menu_items").update(toRow(editDraft, t)).eq("id", editing));
    if (ok) setEditing(null);
  }

  async function addSamples() {
    await run(async () =>
      supabase()
        .from("menu_items")
        .insert(SAMPLE_MENU.map((m, i) => ({ ...m, shop_id: shop.id, sort_order: i + 1 }))),
    );
  }

  async function move(index: number, dir: -1 | 1) {
    if (!items) return;
    const other = items[index + dir];
    const me = items[index];
    if (!other) return;
    const reordered = [...items];
    reordered[index] = other;
    reordered[index + dir] = me;
    setItems(reordered);
    await run(async () => {
      const results = await Promise.all(
        reordered.map((it, i) => supabase().from("menu_items").update({ sort_order: i + 1 }).eq("id", it.id)),
      );
      return { error: results.find((r) => r.error)?.error ?? null };
    });
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold">{t("menu.title")}</h1>
        <p className="text-stone-600">{t("menu.sub")}</p>
      </div>

      {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}

      <form onSubmit={add} className="card space-y-3 p-4 sm:p-5">
        <h2 className="font-semibold">{t("menu.add")}</h2>
        <ItemFields draft={draft} setDraft={setDraft} />
        <button type="submit" disabled={busy} className="btn-primary">
          {t("menu.addBtn")}
        </button>
      </form>

      {items === null ? (
        <p className="animate-pulse text-stone-500">{t("menu.loading")}</p>
      ) : items.length === 0 ? (
        <div className="card p-6 text-center">
          <p className="text-stone-600">{t("menu.empty")}</p>
          <button type="button" onClick={addSamples} disabled={busy} className="btn-secondary mt-3">
            {t("menu.samples")}
          </button>
        </div>
      ) : (
        <ul className="card divide-y divide-stone-100">
          {items.map((item, index) => (
            <li key={item.id} className="p-4">
              {editing === item.id ? (
                <form onSubmit={saveEdit} className="space-y-3">
                  <ItemFields draft={editDraft} setDraft={setEditDraft} />
                  <div className="flex gap-2">
                    <button type="submit" disabled={busy} className="btn-primary">
                      {t("common.save")}
                    </button>
                    <button type="button" className="btn-ghost" onClick={() => setEditing(null)}>
                      {t("common.cancel")}
                    </button>
                  </div>
                </form>
              ) : (
                <div className="flex items-start gap-3">
                  <div className="flex flex-col">
                    <button
                      type="button"
                      aria-label={t("menu.moveUp")}
                      disabled={index === 0 || busy}
                      onClick={() => move(index, -1)}
                      className="rounded px-1.5 text-stone-400 hover:bg-stone-100 hover:text-stone-700 disabled:opacity-30"
                    >
                      ▲
                    </button>
                    <button
                      type="button"
                      aria-label={t("menu.moveDown")}
                      disabled={index === items.length - 1 || busy}
                      onClick={() => move(index, 1)}
                      className="rounded px-1.5 text-stone-400 hover:bg-stone-100 hover:text-stone-700 disabled:opacity-30"
                    >
                      ▼
                    </button>
                  </div>
                  <div className={`min-w-0 flex-1 ${item.available ? "" : "opacity-50"}`}>
                    <p className="font-semibold">
                      {item.name}{" "}
                      <span className="font-normal text-stone-500">
                        · {rm(item.price_cents)}
                        {item.unit ? ` / ${item.unit}` : ""}
                      </span>
                    </p>
                    {item.description && <p className="text-sm text-stone-500">{item.description}</p>}
                    {item.daily_limit && (
                      <span className="mt-1 inline-block rounded-full bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-800 ring-1 ring-amber-200">
                        {t("menu.limitBadge", { n: item.daily_limit })}
                      </span>
                    )}
                  </div>
                  <div className="flex shrink-0 flex-wrap items-center justify-end gap-1">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        run(async () =>
                          supabase().from("menu_items").update({ available: !item.available }).eq("id", item.id),
                        )
                      }
                      className={`rounded-full px-3 py-1 text-xs font-semibold ring-1 ${
                        item.available
                          ? "bg-pandan-50 text-pandan-800 ring-pandan-200"
                          : "bg-stone-100 text-stone-600 ring-stone-300"
                      }`}
                    >
                      {item.available ? t("menu.available") : t("menu.soldOut")}
                    </button>
                    <button
                      type="button"
                      className="btn-ghost px-2.5 py-1.5"
                      onClick={() => {
                        setEditing(item.id);
                        setEditDraft({
                          name: item.name,
                          price: (item.price_cents / 100).toFixed(2),
                          unit: item.unit ?? "",
                          limit: item.daily_limit ? String(item.daily_limit) : "",
                          description: item.description ?? "",
                        });
                      }}
                    >
                      {t("common.edit")}
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      className="btn-ghost px-2.5 py-1.5 text-red-600 hover:bg-red-50"
                      onClick={() => {
                        if (confirm(t("menu.removeConfirm", { name: item.name }))) {
                          run(async () => supabase().from("menu_items").delete().eq("id", item.id));
                        }
                      }}
                    >
                      {t("common.delete")}
                    </button>
                  </div>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
