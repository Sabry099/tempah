"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Logo } from "@/components/icons";
import { LangToggle, useI18n } from "@/components/Lang";
import { SetupNotice } from "@/components/SetupNotice";
import { ShopContext } from "@/components/ShopContext";
import { ShopForm } from "@/components/ShopForm";
import type { Key } from "@/lib/i18n";
import { isConfigured, supabase } from "@/lib/supabase";
import type { Shop } from "@/lib/types";

const tabs: { href: string; label: Key }[] = [
  { href: "/dashboard", label: "nav.orders" },
  { href: "/dashboard/prep", label: "nav.prep" },
  { href: "/dashboard/menu", label: "nav.menu" },
  { href: "/dashboard/settings", label: "nav.shop" },
];

export default function DashboardLayout({ children }: LayoutProps<"/dashboard">) {
  const router = useRouter();
  const pathname = usePathname();
  const { t } = useI18n();
  const [state, setState] = useState<"loading" | "ready">("loading");
  const [shop, setShop] = useState<Shop | null>(null);
  const [userEmail, setUserEmail] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    if (!isConfigured) return;
    const sb = supabase();
    let cancelled = false;

    async function load() {
      const { data } = await sb.auth.getSession();
      const user = data.session?.user;
      if (!user) {
        router.replace("/login");
        return;
      }
      const { data: shopRow, error } = await sb
        .from("shops")
        .select("*")
        .eq("owner_id", user.id)
        .maybeSingle();
      if (cancelled) return;
      if (error) setLoadError(error.message);
      setUserEmail(user.email ?? null);
      setShop((shopRow as Shop) ?? null);
      setState("ready");
    }
    load();

    const { data: sub } = sb.auth.onAuthStateChange((event) => {
      if (event === "SIGNED_OUT") router.replace("/login");
    });
    return () => {
      cancelled = true;
      sub.subscription.unsubscribe();
    };
  }, [router]);

  if (!isConfigured) return <SetupNotice />;

  if (state === "loading") {
    return (
      <div className="grid flex-1 place-items-center text-stone-500">
        <span className="animate-pulse">{t("dash.loadingShop")}</span>
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="mx-auto my-16 max-w-md rounded-2xl bg-red-50 p-6 text-red-800">
        {t("dash.loadError", { error: loadError })} (supabase/schema.sql?)
      </div>
    );
  }

  if (!shop) {
    return (
      <main className="mx-auto w-full max-w-xl px-4 py-10">
        <div className="flex items-center justify-between">
          <Logo />
          <LangToggle />
        </div>
        <h1 className="mt-8 font-display text-3xl font-bold">{t("dash.setupTitle")}</h1>
        <p className="mb-8 mt-2 text-stone-600">{t("dash.setupSub")}</p>
        <ShopForm onSaved={setShop} />
      </main>
    );
  }

  async function logout() {
    await supabase().auth.signOut();
    router.replace("/login");
  }

  return (
    <ShopContext.Provider value={{ shop, setShop, userEmail }}>
      <header className="no-print sticky top-0 z-20 border-b border-stone-200 bg-cream/90 backdrop-blur">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-2 px-4 pt-3">
          <Link href="/dashboard" className="flex min-w-0 items-center gap-3">
            <Logo className="shrink-0" />
            <span className="hidden truncate text-stone-500 sm:inline">· {shop.name}</span>
          </Link>
          <div className="flex items-center gap-1">
            <LangToggle className="mr-1" />
            <a href={`/${shop.slug}`} target="_blank" rel="noreferrer" className="btn-ghost hidden px-3 sm:inline-flex">
              {t("dash.myShop")}
            </a>
            <button type="button" onClick={logout} className="btn-ghost px-2.5 sm:px-3">
              {t("dash.logout")}
            </button>
          </div>
        </div>
        <nav className="mx-auto flex max-w-5xl gap-1 overflow-x-auto px-3 pt-2">
          {tabs.map((tab) => {
            const active = pathname === tab.href;
            return (
              <Link
                key={tab.href}
                href={tab.href}
                className={`whitespace-nowrap border-b-2 px-3 pb-2.5 pt-1 text-sm font-semibold transition ${
                  active
                    ? "border-pandan-600 text-pandan-800"
                    : "border-transparent text-stone-500 hover:text-stone-800"
                }`}
              >
                {t(tab.label)}
              </Link>
            );
          })}
        </nav>
      </header>
      {!shop.accepting_orders && (
        <div className="no-print bg-amber-100 px-4 py-2 text-center text-sm text-amber-900">
          {t("dash.closedBanner")}{" "}
          <Link href="/dashboard/settings" className="font-semibold underline">
            {t("dash.openIt")}
          </Link>
        </div>
      )}
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-6">{children}</main>
    </ShopContext.Provider>
  );
}
