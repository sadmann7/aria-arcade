import "@/styles/globals.css";
import type { Metadata, Viewport } from "next";

import { Geist, Geist_Mono, Inter } from "next/font/google";

const geist = Geist({
  subsets: ["latin"],
  variable: "--font-geist",
});

const geistMono = Geist_Mono({
  subsets: ["latin"],
  variable: "--font-geist-mono",
});

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
});

const fontVariables = [geist, geistMono, inter]
  .map((font) => font.variable)
  .join(" ");

export const metadata: Metadata = {
  title: { default: "UI Combo", template: "%s · UI Combo" },
  description: "A playground of experiments built with UI SDK.",
  openGraph: { siteName: "UI Combo", type: "website" },
  twitter: { card: "summary_large_image" },
};

export const viewport: Viewport = {
  colorScheme: "dark",
  themeColor: "#0b0a0d",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={fontVariables}>
      <body>{children}</body>
    </html>
  );
}
