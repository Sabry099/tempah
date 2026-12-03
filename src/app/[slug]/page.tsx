import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cache } from "react";
import { WhatsAppIcon } from "@/components/icons";
import { LangToggle } from "@/components/Lang";
import { SetupNotice } from "@/components/SetupNotice";
import { waLink } from "@/lib/format";
import { getI18n } from "@/lib/i18n-server";
import { isConfigured, serverSupabase } from "@/lib/supabase";
import type { MenuItem, Shop } from "@/lib/types";
import { OrderForm } from "./OrderForm";

export const dynamic = "force-dynamic";

const getShop = cache(async (slug: string) => {
  const sb = serverSupabase();
  const { data: shop } = await sb
    .from("shops")
    .select("*")
    .eq("slug", decodeURIComponent(slug).toLowerCase())
    .maybeSingle();
  if (!shop) return null;
  const { data: items } = await sb
    .from("menu_items")
    .select("*")
    .eq("shop_id", shop.id)
    .order("sort_order")
    .order("created_at");
  return { shop: shop as Shop, items: (items ?? []) as MenuItem[] };
});

export async function generateMetadata({ params }: PageProps<"/[slug]">): Promise<Metadata> {
  if (!isConfigured) return {};
  const { slug } = await params;
  const data = await getShop(slug);
  if (!data) return { title: "Tempah" };
  const { t } = await getI18n();
  const title = t("public.metaTitle", { shop: data.shop.name });
  const description = data.shop.tagline ?? t("public.metaDesc", { shop: data.shop.name });
  return { title, description, openGraph: { title, description } };
}

export default async function ShopPage({ params }: PageProps<"/[slug]">) {
  if (!isConfigured) return <SetupNotice />;
  const { slug } = await params;
  const data = await getShop(slug);
  if (!data) notFound();
  const { shop, items } = data;
  const { t } = await getI18n();
  const waHello = waLink(shop.whatsapp, t("wa.hello", { shop: shop.name }));

  return (
    <main className="flex-1 pb-32">
      <header className="bg-pandan-700 text-white">
        <div className="mx-auto max-w-2xl px-4 pb-8 pt-6">
          <div className="mb-4 flex justify-end">
            <LangToggle dark />
          </div>
          <h1 className="font-display text-3xl font-bold leading-tight sm:text-4xl">{shop.name}</h1>
          {shop.tagline && <p className="mt-2 text-pandan-100">{shop.tagline}</p>}
          {shop.pickup_info && (
            <p className="mt-4 rounded-xl bg-white/10 px-3 py-2 text-sm text-pandan-50">📍 {shop.pickup_info}</p>
          )}
          {waHello && (
            <a
              href={waHello}
              target="_blank"
              rel="noreferrer"
              className="mt-4 inline-flex items-center gap-2 text-sm font-medium text-white/90 underline-offset-4 hover:underline"
            >
              <WhatsAppIcon /> {t("public.questions")}
            </a>
          )}
        </div>
      </header>

      <div className="mx-auto max-w-2xl px-4">
        {!shop.accepting_orders ? (
          <div className="card mt-6 p-6 text-center">
            <p className="text-4xl">😴</p>
            <p className="mt-2 font-display text-xl font-semibold">{t("public.closedTitle")}</p>
            <p className="mt-1 text-stone-600">{t("public.closedSub")}</p>
          </div>
        ) : items.length === 0 ? (
          <div className="card mt-6 p-6 text-center text-stone-600">{t("public.menuSoon")}</div>
        ) : (
          <OrderForm slug={shop.slug} items={items} cutoff={shop.order_cutoff} />
        )}
      </div>

      <footer className="mt-12 text-center text-xs text-stone-400">
        {t("public.ordersBy")}{" "}
        <Link href="/" className="underline">
          Tempah
        </Link>
      </footer>
    </main>
  );
}
