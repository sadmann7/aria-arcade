"use client";

import { Toolbar, ToolbarLink } from "@ui-sdk/react/toolbar";
import Link from "next/link";
import * as React from "react";

import type { Experiment } from "@/lib/experiments";

import { playShelfSound } from "@/lib/shelf-sounds";

import { Logo } from "./mark";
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
  const shelfRef = React.useRef<HTMLDivElement>(null);
  const [overflow, setOverflow] = React.useState({
    hasBefore: false,
    hasAfter: false,
  });

  React.useEffect(() => {
    const shelf = shelfRef.current;
    if (!shelf) return;
    function onChange() {
      if (!shelf) return;
      const hasBefore = shelf.scrollLeft > 1;
      const hasAfter =
        shelf.scrollLeft + shelf.clientWidth < shelf.scrollWidth - 1;
      setOverflow((prev) =>
        prev.hasBefore === hasBefore && prev.hasAfter === hasAfter
          ? prev
          : { hasBefore, hasAfter },
      );
    }
    onChange();
    shelf.addEventListener("scroll", onChange, { passive: true });
    const observer = new ResizeObserver(onChange);
    observer.observe(shelf);
    return () => {
      shelf.removeEventListener("scroll", onChange);
      observer.disconnect();
    };
  }, []);

  React.useEffect(() => {
    const shelf = shelfRef.current;
    if (!shelf) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    function onSettle() {
      clearTimeout(timer);
      if (!shelf) return;
      const cards = [...shelf.querySelectorAll<HTMLElement>("a[href]")];
      const current = cards.findIndex((card) =>
        card.hasAttribute("data-active"),
      );
      const card = cards[current];
      if (!card || isInView(shelf, card, "center")) return;
      const nearest = (mode: "whole" | "center") =>
        cards
          .flatMap((other, index) =>
            isInView(shelf, other, mode) ? [index] : [],
          )
          .sort((a, b) => Math.abs(a - current) - Math.abs(b - current))[0];
      const next = nearest("whole") ?? nearest("center");
      const slug = next === undefined ? undefined : experiments[next]?.slug;
      if (next === undefined || !slug) return;
      setActiveSlug(slug);
      if (shelf.contains(document.activeElement)) {
        cards[next]?.focus({ preventScroll: true });
      }
    }
    function onScroll() {
      clearTimeout(timer);
      timer = setTimeout(onSettle, 150);
    }
    shelf.addEventListener("scroll", onScroll, { passive: true });
    shelf.addEventListener("scrollend", onSettle);
    return () => {
      clearTimeout(timer);
      shelf.removeEventListener("scroll", onScroll);
      shelf.removeEventListener("scrollend", onSettle);
    };
  }, [experiments]);

  function onActivate(slug: string, card: HTMLElement) {
    const shelf = shelfRef.current;
    if (shelf && card.matches(":focus-visible")) revealInShelf(shelf, card);
    setActiveSlug(slug);
  }

  const placeRef = React.useRef<Place>(undefined);

  React.useLayoutEffect(() => {
    const place = takePlace();
    const index = experiments.findIndex(
      (experiment) => experiment.slug === place?.slug,
    );
    const shelf = shelfRef.current;
    if (!place || index === -1 || !shelf) return;
    playShelfSound("back");
    placeRef.current = place;
    shelf.scrollLeft = place.shelfScroll;
    const card = shelf.querySelectorAll<HTMLElement>("a[href]")[index];
    if (!card) return;
    revealInShelf(shelf, card);
    card.focus({ preventScroll: true });
  }, [experiments]);

  // Next.js scrolls a pushed route to the top in a parent layout effect, after this component's own.
  React.useEffect(() => {
    const place = placeRef.current;
    if (place) window.scrollTo({ top: place.pageScroll, behavior: "instant" });
  }, []);

  React.useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (
        event.defaultPrevented ||
        event.target !== document.body ||
        event.altKey ||
        event.ctrlKey ||
        event.metaKey ||
        event.shiftKey
      )
        return;
      const cards = shelfRef.current?.querySelectorAll<HTMLElement>("a[href]");
      if (!cards?.length) return;
      const step = browseSteps[event.key];
      if (step === undefined) return;
      event.preventDefault();
      const card = cards[(activeIndex + step + cards.length) % cards.length];
      if (step === 0) card?.click();
      else card?.focus();
    }
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [activeIndex]);

  function onOpen(slug: string) {
    playShelfSound("launch");
    const place: Place = {
      slug,
      shelfScroll: shelfRef.current?.scrollLeft ?? 0,
      pageScroll: window.scrollY,
    };
    lastPlace = place;
    window.history.replaceState(
      { ...window.history.state, [placeKey]: place },
      "",
    );
  }

  function onPage(direction: 1 | -1) {
    const shelf = shelfRef.current;
    if (!shelf) return;
    const reduceMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    shelf.scrollBy({
      left: direction * shelf.clientWidth * 0.8,
      behavior: reduceMotion ? "auto" : "smooth",
    });
  }

  return (
    <div className="flex min-h-dvh flex-col overflow-x-clip">
      <div className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-14 px-4 pt-6 pb-10 sm:gap-16 sm:px-8 sm:pt-8">
        <header className="flex items-center justify-between gap-6 border-b border-border pb-5">
          <p className="flex h-[26px] items-center text-[14px] sm:text-[21px]">
            <Logo />
          </p>
          <nav aria-label="Links" className="flex items-center gap-6">
            <a
              href="https://github.com/sadmann7/ui-arcade"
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
              Interfaces you can <span className="text-primary">play with</span>
            </h1>
            <p className="max-w-[640px] font-ui text-lg leading-7 text-pretty text-secondary-foreground sm:text-xl sm:leading-[30px]">
              Each one stands on its own page. Pick a cartridge and press Enter
              to play.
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
              {experiments.length > 0 ? (
                <div className="flex gap-2">
                  <ShelfButton
                    aria-label="Scroll experiments back"
                    disabled={!overflow.hasBefore}
                    onClick={() => onPage(-1)}
                  >
                    <path d="M10 3 5 8l5 5" />
                  </ShelfButton>
                  <ShelfButton
                    aria-label="Scroll experiments forward"
                    disabled={!overflow.hasAfter}
                    onClick={() => onPage(1)}
                  >
                    <path d="m6 3 5 5-5 5" />
                  </ShelfButton>
                </div>
              ) : null}
            </div>
            {experiments.length > 0 && active ? (
              <>
                <Toolbar
                  ref={shelfRef}
                  aria-label="Experiments"
                  onFocus={onShelfFocus}
                  data-has-before={overflow.hasBefore ? "" : undefined}
                  data-has-after={overflow.hasAfter ? "" : undefined}
                  className="-mx-4 flex snap-x snap-proximity scroll-px-4 [scrollbar-width:thin] [scrollbar-color:var(--color-primary)_transparent] items-end gap-6 overflow-x-auto [mask-image:linear-gradient(to_right,transparent,black_var(--fade-before),black_calc(100%-var(--fade-after)),transparent)] px-4 pt-6 pb-4 [--fade-after:0px] [--fade-before:0px] data-has-after:[--fade-after:64px] data-has-before:[--fade-before:64px] sm:-mx-2 sm:scroll-px-2 sm:px-2"
                >
                  {experiments.map((experiment) => (
                    <Cartridge
                      key={experiment.slug}
                      experiment={experiment}
                      isActive={experiment.slug === active.slug}
                      onActivate={(card) => onActivate(experiment.slug, card)}
                      onOpen={() => onOpen(experiment.slug)}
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
                <Detail
                  experiment={active}
                  onOpen={() => onOpen(active.slug)}
                />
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
            UI Arcade · interfaces you can play with
          </p>
          <a
            href="https://github.com/sadmann7/ui-arcade"
            className="font-ui text-sm leading-5 font-medium text-muted-foreground hover:text-foreground"
          >
            GitHub
          </a>
        </footer>
      </div>
    </div>
  );
}

interface Place {
  slug: string;
  shelfScroll: number;
  pageScroll: number;
}

const placeKey = "launcherPlace";

let lastPlace: Place | undefined;

function onShelfFocus(event: React.FocusEvent<HTMLDivElement>) {
  if (!event.target.matches(":focus-visible")) return;
  const from = event.relatedTarget;
  const isMove = from instanceof Node && event.currentTarget.contains(from);
  playShelfSound(isMove ? "move" : "select");
}

function takePlace(): Place | undefined {
  const state: unknown = window.history.state;
  let place = lastPlace;
  lastPlace = undefined;
  if (state && typeof state === "object" && placeKey in state) {
    const { [placeKey]: saved, ...rest } = state;
    place = saved as Place;
    window.history.replaceState(rest, "");
  }
  return place;
}

function isInView(
  shelf: HTMLElement,
  card: HTMLElement,
  mode: "whole" | "center",
) {
  const shelfBox = shelf.getBoundingClientRect();
  const style = getComputedStyle(shelf);
  const left =
    shelfBox.left +
    (Number.parseFloat(style.getPropertyValue("--fade-before")) || 0);
  const right =
    shelfBox.right -
    (Number.parseFloat(style.getPropertyValue("--fade-after")) || 0);
  const cardBox = card.getBoundingClientRect();
  if (mode === "whole") {
    return cardBox.left >= left - 1 && cardBox.right <= right + 1;
  }
  const center = cardBox.left + cardBox.width / 2;
  return center >= left && center <= right;
}

function revealInShelf(shelf: HTMLElement, card: HTMLElement) {
  const shelfBox = shelf.getBoundingClientRect();
  const cardBox = card.getBoundingClientRect();
  const padding =
    Number.parseFloat(getComputedStyle(shelf).scrollPaddingLeft) || 0;
  const snapTo = (box: DOMRect) =>
    shelf.scrollLeft + box.left - shelfBox.left - padding;
  if (cardBox.left < shelfBox.left) {
    shelf.scrollLeft = snapTo(cardBox);
    return;
  }
  if (cardBox.right <= shelfBox.right) return;
  const needed = shelf.scrollLeft + cardBox.right - shelfBox.right;
  for (const other of shelf.querySelectorAll<HTMLElement>("a[href]")) {
    const target = snapTo(other.getBoundingClientRect());
    if (target >= needed - 1) {
      shelf.scrollLeft = target;
      return;
    }
  }
}

const browseSteps: Record<string, number> = {
  ArrowLeft: -1,
  ArrowRight: 1,
  Enter: 0,
};

const cartridgeShape =
  "[clip-path:polygon(0_0,calc(100%-22px)_0,100%_22px,100%_100%,0_100%)]";

interface CartridgeProps {
  experiment: Experiment;
  isActive: boolean;
  onActivate: (card: HTMLElement) => void;
  onOpen: () => void;
}

function Cartridge({
  experiment,
  isActive,
  onActivate,
  onOpen,
}: CartridgeProps) {
  const preview = previews[experiment.slug] ?? fallbackPreview;

  return (
    <ToolbarLink
      render={<Link href={`/${experiment.slug}`} onNavigate={onOpen} />}
      aria-describedby={`launcher-${experiment.slug}`}
      data-active={isActive ? "" : undefined}
      onFocus={(event) => onActivate(event.currentTarget)}
      className="group relative flex h-[272px] w-[196px] shrink-0 snap-start outline-none after:absolute after:inset-x-0 after:-bottom-3 after:h-[3px] after:bg-ring after:opacity-0 focus-visible:after:opacity-100 data-active:-translate-y-4 motion-safe:transition-[translate] motion-safe:duration-200"
    >
      <span
        aria-hidden="true"
        className={`absolute inset-0 bg-input group-hover:bg-primary/60 group-focus-visible:bg-ring group-data-active:bg-primary group-data-active:group-focus-visible:bg-ring motion-safe:transition-[background-color] motion-safe:duration-200 ${cartridgeShape}`}
      />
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

function ShelfButton({ children, ...props }: React.ComponentProps<"button">) {
  return (
    <button
      type="button"
      tabIndex={-1}
      onPointerDown={(event) => event.preventDefault()}
      className="flex size-9 items-center justify-center border border-border text-secondary-foreground hover:border-primary hover:text-foreground disabled:pointer-events-none disabled:opacity-35"
      {...props}
    >
      <svg
        aria-hidden="true"
        viewBox="0 0 16 16"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        className="size-4"
      >
        {children}
      </svg>
    </button>
  );
}

interface DetailProps {
  experiment: Experiment;
  onOpen: () => void;
}

function Detail({ experiment, onOpen }: DetailProps) {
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
        onNavigate={onOpen}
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
