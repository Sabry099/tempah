"use client";

import { useI18n } from "@/components/Lang";
import { ShareCard } from "@/components/ShareCard";
import { useShop } from "@/components/ShopContext";
import { ShopForm } from "@/components/ShopForm";

export default function SettingsPage() {
  const { shop, setShop, userEmail } = useShop();
  const { t } = useI18n();
  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_380px]">
      <section className="card p-5 sm:p-6">
        <h1 className="mb-6 font-display text-2xl font-bold">{t("settings.title")}</h1>
        <ShopForm key={shop.id} shop={shop} onSaved={setShop} />
      </section>
      <aside className="space-y-4">
        <ShareCard shop={shop} />
        {userEmail && (
          <p className="px-1 text-sm text-stone-500">{t("settings.loggedInAs", { email: userEmail })}</p>
        )}
      </aside>
    </div>
  );
}
