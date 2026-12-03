import Link from "next/link";
import { Logo, WhatsAppIcon } from "@/components/icons";

const steps = [
  {
    title: "Put your menu online",
    body: "Add your kuih, cakes or lauk with prices. Mark things sold out with one tap.",
  },
  {
    title: "Share one link",
    body: "Drop your order link in the family group, WhatsApp status or Instagram bio. Customers pick, pay, done.",
  },
  {
    title: "Wake up to a prep list",
    body: "Every order lands in one list. Tempah adds up how many of each kuih to make for tomorrow.",
  },
];

export default function Home() {
  return (
    <main className="flex flex-1 flex-col">
      <header className="mx-auto flex w-full max-w-5xl items-center justify-between px-4 py-5">
        <Logo />
        <Link href="/login" className="btn-ghost">
          Seller login
        </Link>
      </header>

      <section className="mx-auto grid w-full max-w-5xl items-center gap-10 px-4 pb-16 pt-6 md:grid-cols-2 md:pt-14">
        <div>
          <p className="mb-4 inline-flex items-center gap-2 rounded-full bg-pandan-100 px-3 py-1 text-sm font-medium text-pandan-800">
            For home food sellers in Malaysia
          </p>
          <h1 className="font-display text-4xl font-bold leading-[1.05] tracking-tight text-stone-900 sm:text-5xl">
            Stop losing kuih orders in the WhatsApp group.
          </h1>
          <p className="mt-5 max-w-md text-lg text-stone-600">
            One order link for your customers. One tidy list for you: who ordered what, who has
            paid, and exactly how much to make tomorrow.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link href="/login?mode=signup" className="btn-primary px-6 py-3 text-base">
              Set up my shop, free
            </Link>
            <Link href="/login" className="btn-secondary px-6 py-3 text-base">
              I already have a shop
            </Link>
          </div>
        </div>

        {/* Illustration: a phone showing the prep list */}
        <div className="relative mx-auto w-full max-w-sm" aria-hidden>
          <div className="absolute -inset-6 -z-10 rounded-[2.5rem] bg-gradient-to-br from-pink-200 via-amber-100 to-pandan-100 blur-2xl" />
          <div className="card overflow-hidden p-0">
            <div className="flex items-center justify-between bg-pandan-600 px-5 py-4 text-white">
              <span className="font-display text-lg font-semibold">Tomorrow&apos;s prep</span>
              <span className="rounded-full bg-white/20 px-2.5 py-0.5 text-sm">8 orders</span>
            </div>
            <ul className="divide-y divide-stone-100 px-5 text-stone-800">
              {[
                ["Kuih Lapis", "60 pcs"],
                ["Onde-onde", "45 pcs"],
                ["Seri Muka", "3 trays"],
                ["Karipap Pusing", "80 pcs"],
              ].map(([name, qty]) => (
                <li key={name} className="flex items-center justify-between py-3.5">
                  <span>{name}</span>
                  <span className="font-semibold tabular-nums">{qty}</span>
                </li>
              ))}
            </ul>
            <div className="flex items-center justify-between border-t border-stone-100 bg-stone-50 px-5 py-3 text-sm">
              <span className="text-stone-500">Unpaid</span>
              <span className="font-semibold text-amber-700">2 orders · RM46.00</span>
            </div>
          </div>
          <div className="card absolute -bottom-6 -left-6 flex items-center gap-3 px-4 py-3 text-sm shadow-lg">
            <span className="grid size-8 place-items-center rounded-full bg-[#25D366] text-white">
              <WhatsAppIcon />
            </span>
            <span>
              <span className="font-semibold">New order #23</span>
              <br />
              <span className="text-stone-500">Aunty Rosmah · RM32.00</span>
            </span>
          </div>
        </div>
      </section>

      <section className="border-t border-stone-200 bg-white">
        <div className="mx-auto grid max-w-5xl gap-6 px-4 py-14 md:grid-cols-3">
          {steps.map((s, i) => (
            <div key={s.title}>
              <div className="mb-3 grid size-9 place-items-center rounded-full bg-pandan-100 font-display font-bold text-pandan-800">
                {i + 1}
              </div>
              <h2 className="font-display text-lg font-semibold">{s.title}</h2>
              <p className="mt-1.5 text-stone-600">{s.body}</p>
            </div>
          ))}
        </div>
      </section>

      <footer className="mx-auto w-full max-w-5xl px-4 py-8 text-sm text-stone-500">
        Built for ILMUcode: Jom Bina 2026.
      </footer>
    </main>
  );
}
