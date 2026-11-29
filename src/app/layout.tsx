import "@/styles/globals.css";
import type { Metadata, Viewport } from "next";

import { Big_Shoulders, Geist, Geist_Mono } from "next/font/google";

const bigShoulders = Big_Shoulders({
  subsets: ["latin"],
  variable: "--font-big-shoulders",
});

const geist = Geist({
  subsets: ["latin"],
  variable: "--font-geist",
});

const geistMono = Geist_Mono({
  subsets: ["latin"],
  variable: "--font-geist-mono",
});

const fontVariables = [bigShoulders, geist, geistMono]
  .map((font) => font.variable)
  .join(" ");

export const metadata: Metadata = {
  title: { default: "UI Combo", template: "%s · UI Combo" },
  description:
    "A playground of UI experiments: browser tools, agent demos and toys.",
  openGraph: { siteName: "UI Combo", type: "website" },
  twitter: { card: "summary_large_image" },
};

export const viewport: Viewport = {
  colorScheme: "dark",
  themeColor: "#0d0b0a",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={fontVariables}>
      <body>{children}</body>
    </html>
  );
}
