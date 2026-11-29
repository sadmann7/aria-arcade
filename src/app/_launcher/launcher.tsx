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
          <p className="flex items-center gap-3 font-display text-[28px] leading-[30px] tracking-[0.01em]">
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
            <a
              href="https://www.npmjs.com/package/@ui-sdk/react"
              className="flex h-9 items-center border border-primary px-4 font-ui text-sm leading-[18px] font-medium text-ring transition-colors hover:bg-primary hover:text-primary-foreground"
            >
              UI SDK
            </a>
          </nav>
        </header>

        <main className="flex flex-col gap-12 sm:gap-14">
          <section
            aria-labelledby="launcher-title"
            className="flex max-w-[1040px] flex-col gap-5"
          >
            <p className="font-mono text-xs leading-4 tracking-[0.14em] text-primary uppercase">
              A playground of experiments
            </p>
            <h1
              id="launcher-title"
              className="font-display text-[52px] leading-[54px] tracking-[0.005em] text-balance sm:text-[80px] sm:leading-[80px]"
            >
              Experiments built with{" "}
              <span className="font-ui font-semibold tracking-[-0.02em] text-primary">
                UI SDK
              </span>
            </h1>
            <p className="max-w-[640px] font-ui text-lg leading-7 text-secondary-foreground sm:text-xl sm:leading-[30px]">
              Deep browser tools, agent-native demos and toys. Each one is a
              single route that stands on its own.
            </p>
          </section>

          <section
            aria-labelledby="launcher-experiments"
            className="flex flex-col gap-6"
          >
            <div className="flex items-center gap-5">
              <h2
                id="launcher-experiments"
                className="font-display text-[34px] leading-9"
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
            A playground of experiments built with UI SDK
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
      className={`group relative flex h-[272px] w-[196px] shrink-0 bg-input outline-none hover:-translate-y-2 hover:bg-primary/60 data-active:-translate-y-4 data-active:bg-primary data-active:focus-visible:bg-ring motion-safe:transition-[translate,background-color] motion-safe:duration-200 ${cartridgeShape}`}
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
            <span className="font-display text-[22px] leading-[22px]">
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
        <h3 className="font-display text-[40px] leading-[42px] sm:text-5xl sm:leading-[48px]">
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

const markBricks = [
  [3, 3, 3, 1],
  [4, 4, 2, 2],
  [4, 6, 2, 2],
  [4, 8, 2, 3],
  [5, 11, 2, 1],
  [9, 3, 3, 1],
  [10, 4, 2, 2],
  [10, 6, 2, 2],
  [10, 8, 2, 3],
  [9, 11, 3, 1],
  [6, 12, 4, 1],
  [11, 12, 2, 1],
];

const markStuds = [
  [3, 3],
  [4, 3],
  [5, 3],
  [9, 3],
  [10, 3],
  [11, 3],
  [6, 11],
  [7, 12],
  [8, 12],
  [12, 12],
];

function Mark({ className }: { className?: string }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 64 64" className={className}>
      <rect width="64" height="64" fill="var(--color-card)" />
      <path
        d="M2 2h60v60H2z"
        fill="none"
        stroke="var(--color-primary)"
        strokeWidth="4"
      />
      <g fill="var(--color-ring)">
        {markBricks.map(([x = 0, y = 0, width = 0, height = 0]) => (
          <rect
            key={`${x}-${y}`}
            x={x * 4 + 0.35}
            y={y * 4 + 0.35}
            width={width * 4 - 0.7}
            height={height * 4 - 0.7}
          />
        ))}
        {markStuds.map(([x = 0, y = 0]) => (
          <rect
            key={`stud-${x}-${y}`}
            x={x * 4 + 0.8}
            y={y * 4 - 1.25}
            width="2.4"
            height="1.6"
          />
        ))}
      </g>
    </svg>
  );
}
