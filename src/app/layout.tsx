import type { Metadata, Viewport } from "next";
import { Bricolage_Grotesque, Geist, Geist_Mono } from "next/font/google";
import { LangProvider } from "@/components/Lang";
import { getI18n } from "@/lib/i18n-server";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

const display = Bricolage_Grotesque({
  variable: "--font-display",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Tempah: orders for home food sellers",
  description:
    "Stop losing kuih orders in WhatsApp. One order link for your customers, one tidy list for you.",
  applicationName: "Tempah",
  appleWebApp: { capable: true, title: "Tempah", statusBarStyle: "default" },
};

export const viewport: Viewport = {
  themeColor: "#3a7f30",
  width: "device-width",
  initialScale: 1,
};

export default async function RootLayout({ children }: LayoutProps<"/">) {
  const { lang } = await getI18n();
  return (
    <html
      lang={lang}
      className={`${geistSans.variable} ${geistMono.variable} ${display.variable} h-full antialiased`}
    >
      <body className="flex min-h-full flex-col font-sans">
        <LangProvider initial={lang}>{children}</LangProvider>
      </body>
    </html>
  );
}
