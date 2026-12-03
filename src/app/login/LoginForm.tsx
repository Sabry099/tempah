"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Logo } from "@/components/icons";
import { LangToggle, useI18n } from "@/components/Lang";
import { SetupNotice } from "@/components/SetupNotice";
import { isConfigured, supabase } from "@/lib/supabase";

export function LoginForm({ initialMode }: { initialMode: "login" | "signup" }) {
  const router = useRouter();
  const { t } = useI18n();
  const [mode, setMode] = useState<"login" | "signup">(initialMode);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  useEffect(() => {
    if (!isConfigured) return;
    supabase()
      .auth.getSession()
      .then(({ data }) => {
        if (data.session) router.replace("/dashboard");
      });
  }, [router]);

  if (!isConfigured) return <SetupNotice />;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setInfo(null);
    try {
      if (mode === "signup") {
        const { data, error } = await supabase().auth.signUp({
          email,
          password,
          options: { emailRedirectTo: `${window.location.origin}/dashboard` },
        });
        if (error) throw error;
        if (!data.session) {
          setInfo(t("login.checkEmail"));
          return;
        }
      } else {
        const { error } = await supabase().auth.signInWithPassword({ email, password });
        if (error) throw error;
      }
      router.replace("/dashboard");
    } catch (err) {
      setError(err instanceof Error ? err.message : t("login.error"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="flex flex-1 flex-col items-center px-4 py-10">
      <div className="mb-8 flex w-full max-w-sm items-center justify-between">
        <Link href="/">
          <Logo />
        </Link>
        <LangToggle />
      </div>
      <div className="card w-full max-w-sm p-6">
        <h1 className="font-display text-2xl font-bold">
          {mode === "signup" ? t("login.signupTitle") : t("login.loginTitle")}
        </h1>
        <p className="mt-1 text-sm text-stone-600">
          {mode === "signup" ? t("login.signupSub") : t("login.loginSub")}
        </p>
        <form onSubmit={submit} className="mt-6 space-y-4">
          <div>
            <label className="label" htmlFor="email">
              {t("login.email")}
            </label>
            <input
              id="email"
              type="email"
              required
              autoComplete="email"
              className="input"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>
          <div>
            <label className="label" htmlFor="password">
              {t("login.password")}
            </label>
            <input
              id="password"
              type="password"
              required
              minLength={6}
              autoComplete={mode === "signup" ? "new-password" : "current-password"}
              className="input"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </div>
          {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
          {info && (
            <p className="rounded-lg bg-pandan-50 px-3 py-2 text-sm text-pandan-800">{info}</p>
          )}
          <button type="submit" disabled={busy} className="btn-primary w-full py-3">
            {busy ? t("login.wait") : mode === "signup" ? t("login.create") : t("login.login")}
          </button>
        </form>
        <button
          type="button"
          className="mt-4 w-full text-center text-sm text-pandan-700 hover:underline"
          onClick={() => {
            setMode(mode === "signup" ? "login" : "signup");
            setError(null);
            setInfo(null);
          }}
        >
          {mode === "signup" ? t("login.toLogin") : t("login.toSignup")}
        </button>
      </div>
    </main>
  );
}
