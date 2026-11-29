"use client";

import {
  Collapsible,
  CollapsiblePanel,
  CollapsibleTrigger,
  createCollapsibleController,
} from "@ui-sdk/react/collapsible";
import Link from "next/link";
import * as React from "react";

export interface ShellHint {
  key: string;
  caps: string[];
  hint: string;
}

export interface ShellStat {
  label: string;
  value: React.ReactNode;
  isAccent?: boolean;
}

export interface ShellDrawer {
  label: string;
  title: string;
  swatches: string[];
  isOpenAtFirst?: boolean;
  content: React.ReactNode;
}

interface ShellProps {
  title: string;
  subtitle: string;
  stats: ShellStat[];
  actions?: React.ReactNode;
  hints: ShellHint[];
  drawer: ShellDrawer;
  footerEnd?: React.ReactNode;
  stageClassName?: string;
  children: React.ReactNode;
}

export function Shell({
  title,
  subtitle,
  stats,
  actions,
  hints,
  drawer,
  footerEnd,
  stageClassName,
  children,
}: ShellProps) {
  const [controller] = React.useState(createCollapsibleController);
  const [isDrawerOpen, setIsDrawerOpen] = React.useState(
    drawer.isOpenAtFirst ?? false,
  );
  const closeRef = React.useRef<HTMLButtonElement>(null);
  const panelRef = React.useRef<HTMLDivElement>(null);
  const triggerRef = React.useRef<HTMLButtonElement>(null);

  React.useEffect(() => {
    if (!isDrawerOpen) return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.key !== "Escape" || event.defaultPrevented) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      const hadFocus = panelRef.current?.contains(document.activeElement);
      controller.close();
      if (hadFocus) triggerRef.current?.focus();
    }
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [controller, isDrawerOpen]);

  return (
    <main className="relative isolate flex min-h-dvh flex-col gap-[18px] overflow-x-clip px-4 pt-5 pb-6 sm:px-7 lg:h-dvh lg:min-h-[44rem]">
      <header className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <div className="flex min-w-0 items-center gap-3.5">
          <Link
            href="/"
            aria-label="All experiments"
            className="silk-glass grid size-11 shrink-0 place-items-center text-foreground hover:border-primary/60 hover:bg-foreground/10"
          >
            <svg aria-hidden="true" viewBox="0 0 24 24" className="size-[18px]">
              <path
                d="M15 6l-6 6 6 6"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="square"
              />
            </svg>
          </Link>
          <div className="flex min-w-0 flex-col gap-0.5">
            <h1 className="font-display text-[22px] leading-7 tracking-[-0.03em]">
              {title}
            </h1>
            <p className="font-ui text-[13px] leading-4 text-muted-foreground">
              {subtitle}
            </p>
          </div>
        </div>
        <div className="flex max-w-full min-w-0 flex-wrap items-center gap-2.5">
          <dl className="silk-glass flex min-h-11 max-w-full flex-wrap items-center gap-y-1 rounded-control px-1.5 py-2 sm:flex-nowrap sm:py-0">
            {stats.map(({ label, value, isAccent }) => (
              <div
                key={label}
                data-accent={isAccent ? "" : undefined}
                className="group flex shrink-0 items-baseline gap-2 px-3 whitespace-nowrap not-first:border-l not-first:border-border sm:px-4"
              >
                <dt className="font-ui text-xs leading-4 font-medium text-muted-foreground group-data-accent:text-primary">
                  {label}
                </dt>
                <dd className="font-mono text-lg leading-[22px] font-semibold tracking-[-0.02em] text-foreground tabular-nums group-data-accent:text-accent">
                  {value}
                </dd>
              </div>
            ))}
          </dl>
          {actions}
          <span
            aria-hidden="true"
            className="mx-1.5 h-5 w-px bg-border max-sm:hidden"
          />
          <Clock />
        </div>
      </header>
      <Collapsible
        controller={controller}
        defaultOpen={drawer.isOpenAtFirst}
        onOpenChange={(open, details) => {
          setIsDrawerOpen(open);
          if (open && details.reason === "trigger-press") {
            requestAnimationFrame(() => closeRef.current?.focus());
          }
        }}
        className="contents"
      >
        <div className="silk-stage flex flex-1 flex-col gap-6 rounded-stage p-4 sm:p-6 lg:min-h-0 lg:flex-row">
          <div className={`flex min-w-0 flex-1 ${stageClassName ?? ""}`}>
            {children}
          </div>
          <CollapsiblePanel
            ref={panelRef}
            className="silk-glass flex w-full shrink-0 flex-col gap-3.5 rounded-sheet p-[18px] lg:w-80 lg:overflow-y-auto"
          >
            <div className="flex items-center justify-between gap-3">
              <h2 className="font-display text-lg leading-6 tracking-[-0.02em]">
                {drawer.title}
              </h2>
              <button
                ref={closeRef}
                type="button"
                aria-label={`Close ${drawer.title.toLowerCase()}`}
                onClick={() => controller.close()}
                className="grid size-[30px] shrink-0 place-items-center rounded-control bg-foreground/7 text-foreground hover:bg-foreground/14"
              >
                <svg aria-hidden="true" viewBox="0 0 24 24" className="size-3">
                  <path
                    d="M6 6l12 12M18 6L6 18"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.6"
                    strokeLinecap="round"
                  />
                </svg>
              </button>
            </div>
            {drawer.content}
          </CollapsiblePanel>
        </div>
        <footer className="flex flex-wrap items-center justify-between gap-3">
          <ul
            aria-label="Key hints"
            className="silk-glass flex min-h-13 flex-wrap items-center gap-x-[22px] gap-y-2 rounded-sheet py-3 pr-4.5 pl-3 shadow-[inset_0_1px_0_#ffffff12,0_12px_32px_#00000066]"
          >
            {hints.map(({ key, caps, hint }) => (
              <li key={key} className="flex items-center gap-2.5">
                <kbd className="flex gap-[3px]">
                  {caps.map((cap) => (
                    <span key={cap} aria-hidden="true" className="silk-keycap">
                      {cap}
                    </span>
                  ))}
                  <span className="sr-only">{key}</span>
                </kbd>
                <span className="font-ui text-[13px] leading-4 whitespace-nowrap text-secondary-foreground">
                  {hint}
                </span>
              </li>
            ))}
          </ul>
          <div className="flex items-center gap-2.5">
            {footerEnd}
            <CollapsibleTrigger
              ref={triggerRef}
              className="silk-glass group flex h-13 items-center gap-2.5 rounded-control pr-5 pl-2.5 font-ui text-sm leading-[18px] font-medium whitespace-nowrap text-foreground hover:bg-foreground/10 data-open:bg-foreground data-open:font-semibold data-open:text-background"
            >
              <span
                aria-hidden="true"
                className="flex gap-[3px] rounded-key bg-foreground/5 p-2 group-data-open:bg-background/8"
              >
                {drawer.swatches.map((swatch) => (
                  <span
                    key={swatch}
                    className="size-[9px] rounded-[3px] shadow-[inset_0_0_0_1px_#0000001f]"
                    style={{ backgroundColor: swatch }}
                  />
                ))}
              </span>
              {drawer.label}
            </CollapsibleTrigger>
          </div>
        </footer>
      </Collapsible>
    </main>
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
    <time className="min-w-[66px] text-right font-ui text-[15px] leading-5 font-medium text-foreground tabular-nums">
      {time}
    </time>
  );
}
