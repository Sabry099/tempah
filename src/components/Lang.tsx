"use client";

import { useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useMemo, useState } from "react";
import { LANG_COOKIE, makeT, type Lang, type T } from "@/lib/i18n";

type Ctx = { lang: Lang; t: T; setLang: (l: Lang) => void };

const LangContext = createContext<Ctx>({ lang: "en", t: makeT("en"), setLang: () => {} });

export function LangProvider({ initial, children }: { initial: Lang; children: React.ReactNode }) {
  const router = useRouter();
  const [lang, setLangState] = useState<Lang>(initial);
  const setLang = useCallback(
    (l: Lang) => {
      document.cookie = `${LANG_COOKIE}=${l}; path=/; max-age=31536000; samesite=lax`;
      setLangState(l);
      router.refresh(); // re-render server components (shop page, order page) in the new language
    },
    [router],
  );
  const value = useMemo(() => ({ lang, t: makeT(lang), setLang }), [lang, setLang]);
  return <LangContext.Provider value={value}>{children}</LangContext.Provider>;
}

export function useI18n(): Ctx {
  return useContext(LangContext);
}

export function LangToggle({ className = "", dark = false }: { className?: string; dark?: boolean }) {
  const { lang, setLang } = useI18n();
  const base = dark
    ? "bg-white/15 text-white ring-white/25"
    : "bg-white text-stone-600 ring-stone-300";
  const active = dark ? "bg-white text-pandan-800" : "bg-pandan-600 text-white";
  return (
    <div
      role="group"
      aria-label="Language / Bahasa"
      className={`inline-flex shrink-0 overflow-hidden rounded-full text-xs font-bold ring-1 ${base} ${className}`}
    >
      {(["ms", "en"] as const).map((l) => (
        <button
          key={l}
          type="button"
          aria-pressed={lang === l}
          onClick={() => lang !== l && setLang(l)}
          className={`px-2.5 py-1 transition ${lang === l ? active : ""}`}
        >
          {l === "ms" ? "BM" : "EN"}
        </button>
      ))}
    </div>
  );
}
