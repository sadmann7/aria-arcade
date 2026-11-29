import Link from "next/link";

import type { Experiment } from "@/experiments";

import { fallbackPreview, previews } from "./previews";

interface LauncherProps {
  experiments: Experiment[];
}

export function Launcher({ experiments }: LauncherProps) {
  return (
    <div className="relative isolate flex min-h-dvh flex-col overflow-x-clip">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-56 -left-40 -z-10 h-[560px] w-[760px] max-w-full rounded-full bg-primary/14 blur-[160px]"
      />
      <div className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-16 px-4 pt-6 pb-10 sm:px-8 sm:pt-8">
        <header className="flex items-center justify-between gap-6">
          <p className="flex items-center gap-2.5 font-ui text-lg leading-6 font-semibold tracking-[-0.02em]">
            <Mark className="size-7 shrink-0" />
            UI Combo
          </p>
          <a
            href="https://www.npmjs.com/package/@ui-sdk/react"
            className="silk-glass flex h-9 items-center rounded-full px-4 font-ui text-sm leading-[18px] font-medium text-secondary-foreground hover:bg-white/10 hover:text-foreground"
          >
            UI SDK
          </a>
        </header>

        <main className="flex flex-col gap-16">
          <section
            aria-labelledby="launcher-title"
            className="flex max-w-3xl flex-col gap-5"
          >
            <h1
              id="launcher-title"
              className="font-ui text-[44px] leading-[46px] font-semibold tracking-[-0.04em] text-balance sm:text-[64px] sm:leading-[64px]"
            >
              Experiments built with UI SDK
            </h1>
            <p className="max-w-xl font-ui text-lg leading-7 text-secondary-foreground">
              Deep browser tools, agent-native demos and toys. Each one is a
              single route that stands on its own.
            </p>
          </section>

          <section
            aria-labelledby="launcher-experiments"
            className="flex flex-col gap-5"
          >
            <div className="flex items-baseline gap-2.5">
              <h2
                id="launcher-experiments"
                className="font-ui text-lg leading-6 font-semibold tracking-[-0.01em]"
              >
                Experiments
              </h2>
              <span className="font-ui text-sm leading-5 text-muted-foreground tabular-nums">
                {experiments.length}
              </span>
            </div>
            {experiments.length > 0 ? (
              <ul className="grid gap-4 md:grid-cols-2">
                {experiments.map((experiment) => (
                  <li key={experiment.slug} className="flex">
                    <ExperimentCard experiment={experiment} />
                  </li>
                ))}
              </ul>
            ) : (
              <p className="font-ui text-base text-muted-foreground">
                No experiments yet.
              </p>
            )}
          </section>
        </main>

        <footer className="mt-auto flex flex-wrap items-center justify-between gap-3 border-t border-divider pt-6 font-ui text-sm leading-5 text-muted-foreground">
          <p>A playground of experiments built with UI SDK</p>
          <a
            href="https://github.com/sadmann7/ui-combo"
            className="hover:text-foreground"
          >
            GitHub
          </a>
        </footer>
      </div>
    </div>
  );
}

function ExperimentCard({ experiment }: { experiment: Experiment }) {
  const preview = previews[experiment.slug] ?? fallbackPreview;
  const descriptionId = `launcher-${experiment.slug}`;

  return (
    <article className="silk-glass group relative flex w-full flex-col overflow-clip rounded-card transition-colors hover:bg-white/8 has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ring">
      <div
        aria-hidden="true"
        className="flex aspect-[2/1] items-center justify-center [&>svg]:h-auto [&>svg]:w-[30%] [&>svg]:transition-transform group-hover:[&>svg]:scale-105 motion-reduce:[&>svg]:transition-none"
        style={{
          backgroundColor: preview.surface,
          boxShadow: preview.isOutlined
            ? "inset 0 0 0 1px #ffffff1f"
            : undefined,
        }}
      >
        {preview.art}
      </div>
      <div className="flex flex-1 flex-col gap-2 p-5">
        <h3 className="font-ui text-[19px] leading-6 font-semibold tracking-[-0.01em]">
          <Link
            href={`/${experiment.slug}`}
            aria-describedby={descriptionId}
            className="outline-none after:absolute after:inset-0"
          >
            {experiment.title}
          </Link>
        </h3>
        <p
          id={descriptionId}
          className="font-ui text-[15px] leading-[22px] text-secondary-foreground"
        >
          {experiment.description}
        </p>
        <p className="mt-auto pt-2 font-ui text-[13px] leading-4 font-medium text-muted-foreground">
          {preview.behavior}
        </p>
      </div>
    </article>
  );
}

function Mark({ className }: { className?: string }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 64 64" className={className}>
      <rect width="64" height="64" rx="16" fill="var(--color-primary)" />
      <path
        d="M21 18v14a11 11 0 0 0 22 0V18"
        fill="none"
        stroke="var(--color-primary-foreground)"
        strokeWidth="8"
        strokeLinecap="round"
      />
    </svg>
  );
}
