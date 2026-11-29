import Link from "next/link";

import type { Experiment } from "@/experiments";

import { fallbackPreview, previews } from "./previews";

interface LauncherProps {
  experiments: Experiment[];
}

export function Launcher({ experiments }: LauncherProps) {
  return (
    <div className="flex min-h-dvh flex-col overflow-x-clip">
      <div className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-14 px-4 pt-6 pb-10 sm:gap-18 sm:px-8 sm:pt-8">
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

        <main className="flex flex-col gap-14 sm:gap-18">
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
            className="flex flex-col gap-7"
          >
            <div className="flex items-center gap-5">
              <h2
                id="launcher-experiments"
                className="font-display text-[34px] leading-9"
              >
                Experiments
              </h2>
              <span className="font-mono text-[13px] leading-[18px] text-muted-foreground tabular-nums">
                {experiments.length}
              </span>
              <span aria-hidden="true" className="h-px flex-1 bg-border" />
              <Lozenge className="size-2.5 shrink-0 text-primary" />
            </div>
            {experiments.length > 0 ? (
              <ul className="grid gap-6 md:grid-cols-2">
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

function ExperimentCard({ experiment }: { experiment: Experiment }) {
  const preview = previews[experiment.slug] ?? fallbackPreview;
  const descriptionId = `launcher-${experiment.slug}`;

  return (
    <article className="group relative flex w-full flex-col border border-border bg-card transition-colors hover:border-primary/60 has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ring">
      <div aria-hidden="true" className="flex p-3">
        <div
          className="flex aspect-[2/1] flex-1 items-center justify-center [filter:grayscale(1)_sepia(0.85)_brightness(0.88)_contrast(1.08)] transition-[filter] duration-300 group-hover:[filter:none] group-has-focus-visible:[filter:none] motion-reduce:transition-none [&>svg]:h-auto [&>svg]:w-[30%]"
          style={{
            backgroundColor: preview.surface,
            boxShadow: preview.isOutlined
              ? "inset 0 0 0 1px #ffffff1f"
              : undefined,
          }}
        >
          {preview.art}
        </div>
      </div>
      <div className="flex flex-1 flex-col gap-2.5 px-6 pt-2 pb-6">
        <h3 className="font-display text-[30px] leading-[34px]">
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
          className="font-ui text-[15px] leading-[23px] text-secondary-foreground"
        >
          {experiment.description}
        </p>
        <p className="mt-auto pt-2.5 font-mono text-xs leading-4 tracking-[0.14em] text-primary uppercase">
          {preview.behavior}
        </p>
      </div>
    </article>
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

function Lozenge({ className }: { className?: string }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 10 10" className={className}>
      <path d="M5 0l5 5-5 5-5-5z" fill="currentColor" />
    </svg>
  );
}
