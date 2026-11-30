"use client";

import { Button } from "@ui-sdk/react/button";
import Link from "next/link";

interface PauseOverlayProps {
  shipNodeId: string;
  onResume: () => void;
}

function focusOnMount(el: HTMLElement | null) {
  el?.focus();
}

export function PauseOverlay({ shipNodeId, onResume }: PauseOverlayProps) {
  return (
    <div className="absolute inset-0 z-25 flex flex-col items-center justify-center gap-3 bg-background/80 p-4 text-center backdrop-blur-[2px]">
      <h2 className="font-display text-2xl tracking-[-0.03em] text-foreground">
        Run paused
      </h2>
      <p className="max-w-sm font-ui text-sm text-secondary-foreground">
        Top-layer bullet popovers are hidden so nothing blocks the page. Press
        Escape or Resume to return to Node {shipNodeId}.
      </p>
      <div className="flex flex-wrap items-center justify-center gap-2.5">
        <Button
          ref={focusOnMount}
          onClick={onResume}
          className="inline-flex h-10 items-center justify-center rounded-control bg-primary px-5 font-ui text-sm font-semibold text-primary-foreground hover:bg-ring"
        >
          Resume
        </Button>
        <Link
          href="/"
          className="silk-glass inline-flex h-10 items-center justify-center rounded-control px-4 font-ui text-sm font-medium text-foreground hover:border-primary/60"
        >
          Back to gallery
        </Link>
      </div>
    </div>
  );
}
