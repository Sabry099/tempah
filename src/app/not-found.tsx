import Link from "next/link";
import { getI18n } from "@/lib/i18n-server";

export default async function NotFound() {
  const { t } = await getI18n();
  return (
    <main className="mx-auto flex max-w-md flex-1 flex-col items-center justify-center px-4 py-20 text-center">
      <p className="text-5xl">🥲</p>
      <h1 className="mt-3 font-display text-2xl font-bold">{t("nf.title")}</h1>
      <p className="mt-2 text-stone-600">{t("nf.sub")}</p>
      <Link href="/" className="btn-secondary mt-6">
        {t("nf.home")}
      </Link>
    </main>
  );
}
