"use client";

import { Toolbar, ToolbarLink } from "@ui-sdk/react/toolbar";
import Link from "next/link";
import * as React from "react";

import type { Experiment } from "@/experiments";

import { fallbackPreview, previews } from "./previews";

interface LauncherProps {
  experiments: Experiment[];
}

export function Launcher({ experiments }: LauncherProps) {
  const [activeSlug, setActiveSlug] = React.useState(experiments[0]?.slug);
  const activeIndex = Math.max(
    0,
    experiments.findIndex((experiment) => experiment.slug === activeSlug),
  );
  const active = experiments[activeIndex];

  return (
    <div className="flex min-h-dvh flex-col overflow-x-clip">
      <div className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-14 px-4 pt-6 pb-10 sm:gap-16 sm:px-8 sm:pt-8">
        <header className="flex items-center justify-between gap-6 border-b border-border pb-5">
          <p className="flex items-center gap-3 font-display text-[22px] leading-[26px] tracking-[-0.03em]">
            <Mark className="size-[30px] shrink-0" />
            UI Combo
          </p>
          <nav aria-label="Links" className="flex items-center gap-6">
            <a
              href="https://github.com/sadmann7/ui-combo"
              className="font-ui text-sm leading-[18px] font-medium text-secondary-foreground hover:text-foreground"
            >
              GitHub
            </a>
          </nav>
        </header>

        <main className="flex flex-col gap-12 sm:gap-14">
          <section
            aria-labelledby="launcher-title"
            className="flex max-w-[1040px] flex-col gap-5"
          >
            <p className="font-mono text-xs leading-4 tracking-[0.14em] text-primary uppercase">
              Browser tools · Agent demos · Toys
            </p>
            <h1
              id="launcher-title"
              className="font-display text-[44px] leading-[48px] tracking-[-0.04em] text-balance sm:text-[72px] sm:leading-[76px]"
            >
              A playground of{" "}
              <span className="text-primary">UI experiments</span>
            </h1>
            <p className="max-w-[640px] font-ui text-lg leading-7 text-secondary-foreground sm:text-xl sm:leading-[30px]">
              Each experiment is a single route that stands on its own. Pick a
              cartridge and press Enter to play.
            </p>
          </section>

          <section
            aria-labelledby="launcher-experiments"
            className="flex flex-col gap-6"
          >
            <div className="flex items-center gap-5">
              <h2
                id="launcher-experiments"
                className="font-display text-[30px] leading-9 tracking-[-0.03em]"
              >
                Experiments
              </h2>
              <span className="font-mono text-[13px] leading-[18px] text-muted-foreground tabular-nums">
                {experiments.length > 0
                  ? `${activeIndex + 1} / ${experiments.length}`
                  : 0}
              </span>
              <span aria-hidden="true" className="h-px flex-1 bg-border" />
              <span
                aria-hidden="true"
                className="font-mono text-xs leading-4 tracking-[0.14em] text-muted-foreground uppercase max-sm:hidden"
              >
                ← → to browse · Enter to play
              </span>
            </div>
            {experiments.length > 0 && active ? (
              <>
                <Toolbar
                  aria-label="Experiments"
                  className="-mx-4 flex scroll-px-4 [scrollbar-width:thin] [scrollbar-color:var(--color-muted)_transparent] items-end gap-6 overflow-x-auto px-4 pt-6 pb-4 sm:-mx-2 sm:scroll-px-2 sm:px-2"
                >
                  {experiments.map((experiment) => (
                    <Cartridge
                      key={experiment.slug}
                      experiment={experiment}
                      isActive={experiment.slug === active.slug}
                      onActivate={() => setActiveSlug(experiment.slug)}
                    />
                  ))}
                </Toolbar>
                <div hidden>
                  {experiments.map((experiment) => (
                    <p key={experiment.slug} id={`launcher-${experiment.slug}`}>
                      {experiment.description}
                    </p>
                  ))}
                </div>
                <Detail experiment={active} />
              </>
            ) : (
              <p className="font-ui text-base text-muted-foreground">
                No experiments yet.
              </p>
            )}
          </section>
        </main>

        <footer className="mt-auto flex flex-wrap items-center justify-between gap-3 border-t border-border pt-6">
          <p className="font-ui text-sm leading-5 text-muted-foreground">
            UI Combo · a playground of UI experiments
          </p>
          <a
            href="https://github.com/sadmann7/ui-combo"
            className="font-ui text-sm leading-5 font-medium text-muted-foreground hover:text-foreground"
          >
            GitHub
          </a>
        </footer>
      </div>
    </div>
  );
}

const cartridgeShape =
  "[clip-path:polygon(0_0,calc(100%-22px)_0,100%_22px,100%_100%,0_100%)]";

interface CartridgeProps {
  experiment: Experiment;
  isActive: boolean;
  onActivate: () => void;
}

function Cartridge({ experiment, isActive, onActivate }: CartridgeProps) {
  const preview = previews[experiment.slug] ?? fallbackPreview;

  return (
    <ToolbarLink
      render={<Link href={`/${experiment.slug}`} />}
      aria-describedby={`launcher-${experiment.slug}`}
      data-active={isActive ? "" : undefined}
      onFocus={onActivate}
      className={`group relative flex h-[272px] w-[196px] shrink-0 bg-input outline-none hover:bg-primary/60 data-active:-translate-y-4 data-active:bg-primary data-active:focus-visible:bg-ring motion-safe:transition-[translate,background-color] motion-safe:duration-200 ${cartridgeShape}`}
    >
      <span
        className={`absolute inset-px flex flex-col gap-3 bg-card px-3.5 py-3 group-focus-visible:inset-[2px] ${cartridgeShape}`}
      >
        <span aria-hidden="true" className="flex w-11 flex-col gap-[3px]">
          <span className="h-px bg-foreground/25" />
          <span className="h-px bg-foreground/25" />
          <span className="h-px bg-foreground/25" />
        </span>
        <span className="flex flex-col border border-primary/50 group-data-active:border-ring">
          <span
            aria-hidden="true"
            className="flex h-28 items-center justify-center [filter:grayscale(1)_sepia(0.85)_brightness(0.88)_contrast(1.08)] group-data-active:[filter:none] motion-safe:transition-[filter] motion-safe:duration-300 [&>svg]:h-auto [&>svg]:w-[40%]"
            style={{ backgroundColor: preview.surface }}
          >
            {preview.art}
          </span>
          <span className="flex flex-col gap-1 bg-background px-2.5 pt-2.5 pb-[11px]">
            <span className="font-display text-lg leading-[22px] tracking-[-0.02em]">
              {experiment.title}
            </span>
            <span
              aria-hidden="true"
              className="truncate font-mono text-[9px] leading-3 tracking-[0.14em] text-primary uppercase"
            >
              {preview.behavior.split(" · ")[0]}
            </span>
          </span>
        </span>
        <span aria-hidden="true" className="mt-auto flex gap-1 px-1.5">
          {Array.from({ length: 8 }, (_, pin) => (
            <span key={pin} className="h-2.5 flex-1 bg-primary/35" />
          ))}
        </span>
      </span>
    </ToolbarLink>
  );
}

function Detail({ experiment }: { experiment: Experiment }) {
  const preview = previews[experiment.slug] ?? fallbackPreview;

  return (
    <div className="flex flex-wrap items-end justify-between gap-x-12 gap-y-6 border-t border-border pt-7">
      <div className="flex max-w-[640px] flex-col gap-3">
        <p className="font-mono text-xs leading-4 tracking-[0.14em] text-primary uppercase">
          {preview.behavior}
        </p>
        <h3 className="font-display text-4xl leading-10 tracking-[-0.04em] sm:text-[40px] sm:leading-[44px]">
          {experiment.title}
        </h3>
        <p className="font-ui text-[17px] leading-[26px] text-secondary-foreground">
          {experiment.description}
        </p>
      </div>
      <Link
        href={`/${experiment.slug}`}
        className="flex h-11 items-center gap-2.5 bg-primary px-[18px] font-ui text-sm leading-[18px] font-semibold text-primary-foreground hover:bg-ring"
      >
        Play <span className="sr-only">{experiment.title}</span>
        <kbd
          aria-hidden="true"
          className="border border-primary-foreground/35 px-1.5 py-0.5 font-mono text-[11px] leading-[14px] font-normal"
        >
          Enter
        </kbd>
      </Link>
    </div>
  );
}

function Mark({ className }: { className?: string }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 64 64" className={className}>
      <path d="M10 4H44L54 14V60H10Z" fill="var(--color-primary)" />
      <path
        d="M16 8h12v2H16zM16 12h12v2H16z"
        fill="var(--color-background)"
        fillOpacity="0.5"
      />
      <rect
        x="16"
        y="18"
        width="32"
        height="26"
        fill="var(--color-background)"
      />
      <path
        d="M27 40V30.5C27 26 29.5 23.5 32 22c2.5 1.5 5 4 5 8.5V40Z"
        fill="var(--color-ring)"
      />
      <path
        d="M16 52h4v8h-4zM23 52h4v8h-4zM30 52h4v8h-4zM37 52h4v8h-4zM44 52h4v8h-4z"
        fill="var(--color-background)"
      />
    </svg>
  );
}
