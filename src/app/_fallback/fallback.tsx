import type * as React from "react";

import Link from "next/link";

import { Mark } from "@/app/_brand/mark";

interface FallbackProps {
  code: string;
  title: string;
  description: string;
  children?: React.ReactNode;
}

export function Fallback({
  code,
  title,
  description,
  children,
}: FallbackProps) {
  return (
    <div className="flex min-h-dvh flex-col">
      <div className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-14 px-4 pt-6 pb-10 sm:gap-16 sm:px-8 sm:pt-8">
        <header className="flex items-center border-b border-border pb-5">
          <Link
            href="/"
            className="flex items-center gap-3 font-display text-[22px] leading-[26px] tracking-[-0.03em]"
          >
            <Mark className="size-[30px] shrink-0" />
            UI Combo
          </Link>
        </header>
        <main className="flex max-w-[640px] flex-col gap-5">
          <p className="font-mono text-xs leading-4 tracking-[0.14em] text-primary uppercase">
            {code}
          </p>
          <h1 className="font-display text-[44px] leading-[48px] tracking-[-0.04em] text-balance sm:text-[64px] sm:leading-[68px]">
            {title}
          </h1>
          <p className="font-ui text-lg leading-7 text-pretty text-secondary-foreground">
            {description}
          </p>
          <div className="mt-3 flex flex-wrap items-center gap-3">
            <Link
              href="/"
              className="flex h-11 items-center bg-primary px-[18px] font-ui text-sm leading-[18px] font-semibold text-primary-foreground hover:bg-ring"
            >
              All experiments
            </Link>
            {children}
          </div>
        </main>
      </div>
    </div>
  );
}

export const fallbackButtonClassName =
  "flex h-11 items-center border border-border px-[18px] font-ui text-sm leading-[18px] font-semibold text-foreground hover:border-primary";
