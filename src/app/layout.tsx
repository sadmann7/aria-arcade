import "@/styles/globals.css";
import type { Metadata, Viewport } from "next";

import { Geist, Geist_Mono } from "next/font/google";

import { AnnouncerReset } from "@/components/announcer-reset";
import { siteUrl } from "@/lib/site";

const geist = Geist({
  subsets: ["latin"],
  variable: "--font-geist",
});

const geistMono = Geist_Mono({
  subsets: ["latin"],
  variable: "--font-geist-mono",
});

const fontVariables = [geist, geistMono].map((font) => font.variable).join(" ");

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: { default: "UI Arcade", template: "%s · UI Arcade" },
  description:
    "Interfaces you can play with: browser tools, agent demos and toys, each on its own page.",
  alternates: { canonical: "./" },
  openGraph: { siteName: "UI Arcade", type: "website" },
  twitter: { card: "summary_large_image" },
};

export const viewport: Viewport = {
  colorScheme: "dark",
  themeColor: "#0d0b0a",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={fontVariables}>
      <body>
        {children}
        <AnnouncerReset />
      </body>
    </html>
  );
}
