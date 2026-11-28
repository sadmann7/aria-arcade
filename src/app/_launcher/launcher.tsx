"use client";

import {
  Popover,
  PopoverContent,
  PopoverTitle,
  PopoverTrigger,
} from "@ui-sdk/react/popover";
import { Toolbar, ToolbarLink } from "@ui-sdk/react/toolbar";
import Link from "next/link";
import * as React from "react";

import type { Experiment } from "@/experiments";

import { type Cover, covers, fallbackCover } from "./covers";

interface LauncherProps {
  experiments: Experiment[];
}

const hints = [
  { key: "Left and right arrows", cap: "← →", hint: "Browse" },
  { key: "Enter", cap: "Enter", hint: "Play" },
];

export function Launcher({ experiments }: LauncherProps) {
  const [featuredIndex, setFeaturedIndex] = React.useState(0);
  const [isHelpOpen, setIsHelpOpen] = React.useState(false);
  const helpRef = React.useRef<HTMLButtonElement>(null);
  const featured = experiments[featuredIndex] ?? experiments[0];
  const total = String(experiments.length).padStart(2, "0");

  React.useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.key !== "?" || event.metaKey || event.ctrlKey) return;
      const target = event.target;
      if (
        target instanceof HTMLElement &&
        (target.isContentEditable ||
          ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName))
      ) {
        return;
      }
      event.preventDefault();
      helpRef.current?.scrollIntoView({ block: "nearest" });
      setIsHelpOpen(true);
    }
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, []);

  return (
    <main className="relative isolate flex min-h-dvh flex-col overflow-x-clip lg:min-h-[max(100dvh,45rem)]">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-[120px] left-[160px] -z-10 h-[520px] w-[620px] max-w-full rounded-full bg-primary/16 blur-[140px]"
      />
      <header className="flex items-center justify-between gap-6 px-4 pt-6 sm:px-14 sm:pt-8">
        <h1 className="flex items-center gap-3.5 font-mono text-xl leading-6 font-semibold tracking-[0.04em] whitespace-nowrap uppercase">
          <span
            aria-hidden="true"
            className="size-3.5 shrink-0 bg-primary shadow-[0_0_16px_var(--color-primary)]"
          />
          Aria Arcade
        </h1>
        <div className="flex items-center gap-8">
          <ul className="flex items-center gap-8 max-lg:hidden">
            <li className="arcade-hint text-foreground">
              All games · {experiments.length}
            </li>
            <li className="arcade-hint">Keyboard</li>
            <li className="arcade-hint">Screen reader</li>
          </ul>
          <Clock />
        </div>
      </header>

      {featured ? (
        <Hero
          experiment={featured}
          cover={covers[featured.slug] ?? fallbackCover}
          position={`${String(featuredIndex + 1).padStart(2, "0")} / ${total}`}
        />
      ) : (
        <p className="px-4 pt-16 text-muted-foreground sm:px-14">
          Nothing to play yet.
        </p>
      )}

      <section
        aria-labelledby="launcher-shelf"
        className="relative z-10 flex flex-col px-4 sm:px-14"
      >
        <h2 id="launcher-shelf" className="sr-only">
          Game shelf
        </h2>
        <div className="-mx-4 overflow-x-auto px-4 pt-3 lg:mx-0 lg:px-0">
          <Toolbar
            aria-label="Game shelf"
            loop={false}
            className="flex h-[206px] w-max items-end gap-5 lg:pl-[84px]"
          >
            {experiments.map((experiment, index) => {
              const cover = covers[experiment.slug] ?? fallbackCover;
              const isFeatured = index === featuredIndex;
              return (
                <ToolbarLink
                  key={experiment.slug}
                  render={<Link href={`/${experiment.slug}`} />}
                  aria-describedby={`launcher-${experiment.slug}`}
                  data-featured={isFeatured ? "" : undefined}
                  onFocus={() => setFeaturedIndex(index)}
                  className="group/box flex shrink-0 flex-col items-center gap-2.5 outline-none data-featured:pb-[18px]"
                >
                  <svg
                    aria-hidden="true"
                    viewBox="0 0 16 10"
                    className="hidden h-2.5 w-4 fill-primary group-data-featured/box:block"
                  >
                    <polygon points="0,0 16,0 8,10" />
                  </svg>
                  <ShelfBox title={experiment.title} cover={cover} />
                  <span className="sr-only">{experiment.title}</span>
                  <span id={`launcher-${experiment.slug}`} hidden>
                    {experiment.description}
                  </span>
                </ToolbarLink>
              );
            })}
            <div
              aria-hidden="true"
              className="grid h-[180px] w-[132px] shrink-0 place-content-center border-[1.5px] border-dashed border-input text-center font-mono text-xs leading-[18px] font-medium tracking-[0.06em] text-faint-foreground uppercase"
            >
              Insert
              <br />
              cart
            </div>
          </Toolbar>
        </div>
        <div
          aria-hidden="true"
          className="h-2.5 shrink-0 border-t border-border bg-card shadow-[0_18px_30px_#00000099]"
        />
      </section>

      <footer className="flex flex-wrap items-center justify-between gap-x-7 gap-y-3 px-4 pt-6 pb-7 sm:px-14">
        <ul
          aria-label="Key hints"
          className="flex flex-wrap items-center gap-x-7 gap-y-3"
        >
          {hints.map(({ key, cap, hint }) => (
            <li key={key} className="flex items-center gap-2">
              <kbd className="arcade-keycap">
                <span aria-hidden="true">{cap}</span>
                <span className="sr-only">{key}</span>
              </kbd>
              <span className="arcade-hint">{hint}</span>
            </li>
          ))}
          <li>
            <Popover open={isHelpOpen} onOpenChange={setIsHelpOpen}>
              <PopoverTrigger
                ref={helpRef}
                className="group flex items-center gap-2"
              >
                <kbd
                  aria-hidden="true"
                  className="arcade-keycap group-hover:border-foreground group-data-open:bg-foreground group-data-open:text-background"
                >
                  ?
                </kbd>
                <span className="arcade-hint group-hover:text-foreground">
                  How it works
                </span>
              </PopoverTrigger>
              <PopoverContent
                side="top"
                align="start"
                sideOffset={10}
                className="arcade-panel m-0 w-96 max-w-[calc(100vw-2rem)] gap-3 p-4 text-foreground"
              >
                <PopoverTitle className="arcade-label text-foreground">
                  How it works
                </PopoverTitle>
                <p className="text-[15px] leading-[22px] text-secondary-foreground">
                  Every game here is built from accessible UI behaviors:
                  keyboard navigation, focus, selection and popups are the
                  mechanics. Arrow along the shelf to pick a game and press
                  Enter to play. Each game lists its own keys at the bottom, and
                  Back to shelf brings you here.
                </p>
              </PopoverContent>
            </Popover>
          </li>
        </ul>
        <p className="arcade-hint">Built with UI SDK · Next.js</p>
      </footer>
    </main>
  );
}

interface HeroProps {
  experiment: Experiment;
  cover: Cover;
  position: string;
}

function Hero({ experiment, cover, position }: HeroProps) {
  const words = experiment.title.split(" ");
  const longest = Math.max(...words.map((word) => word.length));
  const titleSize = Math.min(112, Math.floor(680 / longest));

  return (
    <section
      aria-labelledby="launcher-featured"
      className="flex flex-col items-center gap-12 px-4 pt-10 pb-6 [--box-scale:0.6] [--title-max:112px] sm:px-14 lg:flex-1 lg:flex-row lg:gap-[88px] lg:pt-2 lg:pb-0 lg:pl-[140px] lg:[--box-scale:1] lg:[@media(max-height:780px)]:[--box-scale:0.6] lg:[@media(max-height:780px)]:[--title-max:68px] lg:[@media(min-height:781px)_and_(max-height:860px)]:[--box-scale:0.78] lg:[@media(min-height:781px)_and_(max-height:860px)]:[--title-max:88px]"
    >
      <FeaturedBox title={experiment.title} cover={cover} />
      <div className="@container flex w-full max-w-[620px] min-w-0 flex-col gap-7 lg:flex-1">
        <p className="flex items-center gap-3">
          <span className="arcade-label bg-primary px-2 py-1 text-primary-foreground">
            Now showing
          </span>
          <span className="arcade-label">{position}</span>
        </p>
        <h2
          id="launcher-featured"
          style={
            {
              "--title-size": `${titleSize}px`,
              "--longest": longest,
              "--longest-narrow": Math.max(longest, 8),
            } as React.CSSProperties
          }
          className="font-display text-[min(var(--title-size),var(--title-max),calc(100cqw*0.9/var(--fit-longest)))] leading-[0.86] font-black tracking-[-0.04em] text-balance uppercase [font-stretch:125%] [--fit-longest:var(--longest-narrow)] [font-variation-settings:'wdth'_125] max-lg:min-h-[1.72em] lg:[--fit-longest:var(--longest)]"
        >
          {experiment.title}
        </h2>
        <p className="max-w-[580px] text-secondary-foreground max-lg:min-h-[7.5em]">
          {experiment.description}
        </p>
        <div className="flex flex-wrap items-center gap-7 pt-2 max-sm:flex-col max-sm:items-start max-sm:gap-5">
          <Link
            href={`/${experiment.slug}`}
            className="flex items-center gap-3.5 bg-primary py-4 pr-7 pl-[22px] font-ui text-lg leading-[22px] font-semibold text-primary-foreground hover:bg-primary/90"
          >
            <svg
              aria-hidden="true"
              viewBox="0 0 18 20"
              className="h-5 w-[18px]"
            >
              <polygon points="0,0 18,10 0,20" fill="currentColor" />
            </svg>
            Play <span className="sr-only">{experiment.title}</span>
            <kbd
              aria-hidden="true"
              className="arcade-keycap border-primary-foreground px-1.5 text-primary-foreground"
            >
              Enter
            </kbd>
          </Link>
          <dl className="flex flex-col gap-1.5">
            <dt className="arcade-label">Mechanic</dt>
            <dd className="text-[15px] leading-[18px]">{cover.mechanic}</dd>
          </dl>
        </div>
      </div>
    </section>
  );
}

function FeaturedBox({ title, cover }: { title: string; cover: Cover }) {
  const longest = Math.max(...title.split(" ").map((word) => word.length));
  return (
    <div
      aria-hidden="true"
      className="relative h-[calc(520px*var(--box-scale))] w-[calc(400px*var(--box-scale))] shrink-0 max-sm:hidden"
    >
      <div className="absolute top-1/2 left-1/2 flex h-[520px] w-[400px] -translate-1/2 scale-(--box-scale) -rotate-8 shadow-[24px_32px_0_#0000008c,0_0_80px_color-mix(in_srgb,var(--color-primary)_25%,transparent)]">
        <div
          className="flex w-7 shrink-0 items-center justify-center"
          style={{ backgroundColor: cover.spine }}
        >
          <span className="-rotate-90 font-mono text-xs leading-4 font-medium tracking-[0.06em] whitespace-nowrap text-background uppercase">
            {title}
          </span>
        </div>
        <div
          className="relative flex w-[372px] shrink-0 flex-col overflow-clip"
          style={{
            backgroundColor: cover.surface,
            boxShadow: cover.isOutlined
              ? "inset 0 0 0 1px #ffffff24"
              : undefined,
          }}
        >
          <div
            className="flex items-center justify-between px-4 py-3 font-mono text-xs leading-4 font-medium tracking-[0.06em] uppercase"
            style={{ backgroundColor: cover.banner.surface }}
          >
            <span style={{ color: cover.banner.ink }}>Aria Arcade</span>
            <span className="text-foreground">1P · Keyboard</span>
          </div>
          <div className="flex h-[310px] shrink-0 items-center justify-center [&>svg]:h-auto [&>svg]:w-full">
            {cover.featuredArt ?? (
              <div className="w-[260px] [&>svg]:block [&>svg]:h-auto [&>svg]:w-full">
                {cover.art}
              </div>
            )}
          </div>
          <div className="flex flex-1 flex-col gap-1.5 bg-background px-5 pt-5">
            <p
              className="font-heavy tracking-[-0.03em] uppercase"
              style={{
                color: cover.accent,
                fontSize: longest >= 8 ? 44 : 52,
                lineHeight: longest >= 8 ? "42px" : "48px",
              }}
            >
              {title.split(" ").map((word) => (
                <span key={word} className="block">
                  {word}
                </span>
              ))}
            </p>
            <p className="arcade-label">{cover.tags}</p>
          </div>
          <div
            style={{ top: longest >= 8 ? 268 : 372 }}
            className="absolute right-[22px] flex size-[84px] rotate-12 flex-col items-center justify-center rounded-full bg-accent text-center text-background shadow-[3px_4px_0_var(--color-background)]"
          >
            <span className="font-mono text-xs leading-4 font-medium tracking-[0.06em] uppercase">
              {cover.sticker[0]}
            </span>
            <span className="font-heavy text-xl leading-[22px] uppercase">
              {cover.sticker[1]}
            </span>
            <span className="font-mono text-[10px] leading-4 font-medium tracking-[0.06em] uppercase">
              {cover.sticker[2]}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}

function ShelfBox({ title, cover }: { title: string; cover: Cover }) {
  const longest = Math.max(...title.split(" ").map((word) => word.length));
  return (
    <span
      aria-hidden="true"
      className="flex h-[180px] w-[132px] flex-col overflow-clip transition-transform group-hover/box:-translate-y-1 group-focus-visible/box:outline-3 group-focus-visible/box:outline-offset-[5px] group-focus-visible/box:outline-foreground group-data-featured/box:shadow-[0_0_40px_color-mix(in_srgb,var(--color-primary)_50%,transparent)] motion-reduce:transition-none"
      style={{
        backgroundColor: cover.surface,
        boxShadow: cover.isOutlined ? "inset 0 0 0 1px #ffffff24" : undefined,
      }}
    >
      <span
        className="px-2 py-[5px] font-mono text-[8px] leading-[10px] font-medium tracking-[0.06em] uppercase"
        style={{
          backgroundColor: cover.banner.surface,
          color: cover.banner.ink,
        }}
      >
        Aria Arcade
      </span>
      <span className="flex h-24 shrink-0 items-center justify-center [&>svg]:h-20 [&>svg]:w-[104px]">
        {cover.art}
      </span>
      <span
        className="flex-1 px-2.5 pt-1.5 font-heavy tracking-[-0.02em] uppercase"
        style={{
          backgroundColor: cover.title.surface,
          color: cover.title.ink,
          fontSize: longest >= 8 ? 16 : 18,
          lineHeight: longest >= 8 ? "16px" : "17px",
        }}
      >
        {title.split(" ").map((word) => (
          <span key={word} className="block">
            {word}
          </span>
        ))}
      </span>
    </span>
  );
}

const timeFormat = new Intl.DateTimeFormat("en-US", {
  hour: "numeric",
  minute: "2-digit",
});

function subscribeToClock(onChange: () => void) {
  const timer = setInterval(onChange, 1000);
  return () => clearInterval(timer);
}

function Clock() {
  const time = React.useSyncExternalStore(
    subscribeToClock,
    () => timeFormat.format(Date.now()),
    () => "",
  );
  return (
    <time className="min-w-[77px] text-right font-mono text-lg leading-[30px] font-medium text-accent tabular-nums">
      {time}
    </time>
  );
}
