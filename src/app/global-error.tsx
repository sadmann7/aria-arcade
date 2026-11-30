"use client";

import "@/styles/globals.css";
import { Geist, Geist_Mono } from "next/font/google";

import { Fallback, fallbackButtonClassName } from "@/components/fallback";

const geist = Geist({
  subsets: ["latin"],
  variable: "--font-geist",
});

const geistMono = Geist_Mono({
  subsets: ["latin"],
  variable: "--font-geist-mono",
});

interface GlobalErrorProps {
  error: unknown;
  retry: () => void;
}

export default function GlobalError({ retry }: GlobalErrorProps) {
  return (
    <html lang="en" className={`${geist.variable} ${geistMono.variable}`}>
      <body>
        <title>Something broke · UI Arcade</title>
        <Fallback
          code="Error · The cartridge crashed"
          title="Something broke"
          description="UI Arcade hit an error it couldn't recover from. Try again, or go back to the gallery."
        >
          <button
            type="button"
            onClick={retry}
            className={fallbackButtonClassName}
          >
            Try again
          </button>
        </Fallback>
      </body>
    </html>
  );
}
