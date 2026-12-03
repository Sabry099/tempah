import { cookies } from "next/headers";
import { LANG_COOKIE, isLang, makeT, type Lang, type T } from "./i18n";

export async function getI18n(): Promise<{ lang: Lang; t: T }> {
  const value = (await cookies()).get(LANG_COOKIE)?.value;
  const lang: Lang = isLang(value) ? value : "en";
  return { lang, t: makeT(lang) };
}
