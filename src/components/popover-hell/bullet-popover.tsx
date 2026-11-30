"use client";

import type { VirtualAnchor } from "@ui-sdk/core";

import {
  Popover,
  PopoverArrow,
  PopoverContent,
  PopoverDescription,
  PopoverTitle,
} from "@ui-sdk/react/popover";
import * as React from "react";

import type { BulletKind, PopoverSide } from "@/lib/popover-hell/engine";

export interface BulletPopoverView {
  slot: number;
  isActive: boolean;
  kind: BulletKind;
  side: PopoverSide;
  width: number;
  height: number;
  isFlashing: boolean;
  bounces: number;
}

interface BulletPopoverProps {
  bullet: BulletPopoverView;
  isOpen: boolean;
  anchor: VirtualAnchor;
  onContentElement: (slot: number, el: HTMLDivElement | null) => void;
  onEscapeAttempt: (event?: Event) => void;
}

const KIND_LABELS: Record<BulletKind, string> = {
  plasma: "Plasma Orb",
  ricochet: "Ricochet Shard",
  sweeper: "Sweeper Beam",
};

const SIDE_GLYPHS: Record<PopoverSide, string> = {
  top: "T",
  right: "R",
  bottom: "B",
  left: "L",
};

export const BulletPopover = React.memo(function BulletPopover({
  bullet,
  isOpen,
  anchor,
  onContentElement,
  onEscapeAttempt,
}: BulletPopoverProps) {
  const setRef = React.useCallback(
    (node: HTMLDivElement | null) => {
      onContentElement(bullet.slot, node);
    },
    [bullet.slot, onContentElement],
  );

  const label = `${KIND_LABELS[bullet.kind]} ${bullet.slot + 1}`;
  const isHorizontalSweeper =
    bullet.kind === "sweeper" && bullet.width > bullet.height;

  return (
    <Popover
      open={isOpen}
      modal={false}
      dismissible={false}
      onOpenChange={(next, details) => {
        if (!next && isOpen) {
          details.cancel();
        }
      }}
      onDismissAttempt={(details) => {
        if (details.reason === "escape-key") {
          onEscapeAttempt(details.event);
        }
      }}
    >
      <PopoverContent
        ref={setRef}
        anchor={anchor}
        side={bullet.side}
        align="center"
        sideOffset={4}
        collisionPadding={6}
        arrowPadding={4}
        initialFocus="none"
        finalFocus="none"
        data-bullet-slot={bullet.slot}
        data-bullet-kind={bullet.kind}
        data-flashing={bullet.isFlashing ? "" : undefined}
        style={{
          width: `${bullet.width}px`,
          height: `${bullet.height}px`,
        }}
        className={[
          "pointer-events-none m-0 flex items-center justify-center overflow-visible border bg-transparent p-0 shadow-none outline-none select-none",
          bullet.kind === "plasma"
            ? "rounded-full border-[#ff756b] bg-[radial-gradient(circle_at_35%_35%,#ffd4cc_0%,#e0584e_48%,#6d1414_100%)] text-[#fff3ef] shadow-[0_0_16px_rgba(224,88,78,0.85),inset_0_0_8px_rgba(255,212,204,0.5)] data-flashing:border-white data-flashing:shadow-[0_0_24px_rgba(255,255,255,0.95)]"
            : bullet.kind === "ricochet"
              ? "rounded-[4px] border-[#ffc23d] bg-[linear-gradient(135deg,#fff0b3_0%,#ffc23d_42%,#9d5e0a_100%)] text-[#161006] shadow-[0_0_16px_rgba(255,194,61,0.8)] data-flashing:scale-115 data-flashing:border-white data-flashing:bg-white data-flashing:shadow-[0_0_26px_rgba(255,240,179,1)]"
              : "rounded-[3px] border-[#c4b5fd] bg-[linear-gradient(90deg,#ff5fa2_0%,#a78bfa_50%,#ff5fa2_100%)] text-[#120b1c] shadow-[0_0_18px_rgba(167,139,250,0.85)] data-flashing:border-white data-flashing:shadow-[0_0_26px_rgba(255,95,162,0.95)]",
        ].join(" ")}
      >
        <PopoverArrow
          className={[
            "pointer-events-none absolute size-2.5 rotate-45 border",
            "data-[side=top]:-bottom-1.5 data-[side=top]:border-t-0 data-[side=top]:border-l-0",
            "data-[side=bottom]:-top-1.5 data-[side=bottom]:border-r-0 data-[side=bottom]:border-b-0",
            "data-[side=left]:-right-1.5 data-[side=left]:border-b-0 data-[side=left]:border-l-0",
            "data-[side=right]:-left-1.5 data-[side=right]:border-t-0 data-[side=right]:border-r-0",
            bullet.kind === "plasma"
              ? "border-[#ffd4cc] bg-[#e0584e]"
              : bullet.kind === "ricochet"
                ? "border-[#fff6d6] bg-[#ffc23d]"
                : "border-[#ede9fe] bg-[#a78bfa]",
          ].join(" ")}
        />
        <PopoverTitle className="sr-only">{label}</PopoverTitle>
        <PopoverDescription className="sr-only">
          Active top-layer {KIND_LABELS[bullet.kind]} on side {bullet.side}.
        </PopoverDescription>
        <span
          aria-hidden="true"
          className={[
            "relative z-10 font-mono text-[11px] leading-none font-bold tracking-tight",
            bullet.kind === "sweeper" && !isHorizontalSweeper
              ? "[writing-mode:vertical-rl]"
              : "",
          ].join(" ")}
        >
          {bullet.kind === "plasma"
            ? "●"
            : bullet.kind === "ricochet"
              ? SIDE_GLYPHS[bullet.side]
              : "══"}
        </span>
      </PopoverContent>
    </Popover>
  );
});
