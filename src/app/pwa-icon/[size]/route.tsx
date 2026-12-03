import { ImageResponse } from "next/og";
import { AppIconArt } from "@/components/AppIconArt";

// /pwa-icon/192, /pwa-icon/512 and /pwa-icon/maskable-512 for the web app manifest
export async function GET(_req: Request, ctx: RouteContext<"/pwa-icon/[size]">) {
  const { size: raw } = await ctx.params;
  const maskable = raw.startsWith("maskable-");
  const size = Number(maskable ? raw.slice("maskable-".length) : raw);
  if (![192, 512].includes(size)) return new Response("Not found", { status: 404 });
  return new ImageResponse(<AppIconArt size={size} padded={maskable} />, {
    width: size,
    height: size,
    headers: { "Cache-Control": "public, max-age=86400" },
  });
}
