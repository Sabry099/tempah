"use client";

import QRCode from "qrcode";
import { useEffect, useState } from "react";
import { WhatsAppIcon } from "@/components/icons";
import { useI18n } from "@/components/Lang";
import { waShareLink } from "@/lib/format";
import { useOrigin } from "@/lib/hooks";
import type { Shop } from "@/lib/types";

export function ShareCard({ shop, compact = false }: { shop: Shop; compact?: boolean }) {
  const { t } = useI18n();
  const origin = useOrigin();
  const url = origin ? `${origin}/${shop.slug}` : "";
  const [qr, setQr] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (compact || !url) return;
    let ignore = false;
    QRCode.toDataURL(url, { width: 480, margin: 1, color: { dark: "#1d3b1b" } })
      .then((data) => !ignore && setQr(data))
      .catch(() => !ignore && setQr(null));
    return () => {
      ignore = true;
    };
  }, [url, compact]);

  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      window.prompt(t("share.copyPrompt"), url);
    }
  }

  const shareText = `${t("wa.share", { shop: shop.name })}\n${url}`;

  return (
    <div className="card p-5">
      <h2 className="font-display text-lg font-semibold">{t("share.title")}</h2>
      <p className="mt-1 text-sm text-stone-600">{t("share.sub")}</p>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <code className="min-w-0 flex-1 truncate rounded-lg bg-stone-100 px-3 py-2.5 text-sm">
          {url || "…"}
        </code>
        <button type="button" onClick={copy} className="btn-secondary">
          {copied ? t("share.copied") : t("share.copy")}
        </button>
        <a href={waShareLink(shareText)} target="_blank" rel="noreferrer" className="btn-wa">
          <WhatsAppIcon /> {t("share.share")}
        </a>
        <a href={`/${shop.slug}`} target="_blank" rel="noreferrer" className="btn-ghost">
          {t("share.open")}
        </a>
      </div>
      {!compact && qr && (
        <div className="mt-5 flex flex-wrap items-center gap-4">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={qr} alt={t("share.qrAlt")} className="size-36 rounded-lg border" />
          <div className="text-sm text-stone-600">
            <p>{t("share.qrHelp")}</p>
            <a href={qr} download={`${shop.slug}-qr.png`} className="btn-secondary mt-3">
              {t("share.qrDownload")}
            </a>
          </div>
        </div>
      )}
    </div>
  );
}
