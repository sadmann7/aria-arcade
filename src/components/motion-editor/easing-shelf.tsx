"use client";

import { Button } from "@ui-sdk/react/button";
import {
  Drawer,
  DrawerBackdrop,
  DrawerClose,
  DrawerContent,
  DrawerDescription,
  DrawerHandle,
  DrawerTitle,
  DrawerTrigger,
} from "@ui-sdk/react/drawer";
import * as React from "react";

import {
  ASSET_TEMPLATES,
  EASING_PRESETS,
  type EasingId,
} from "@/lib/motion-editor/motion";

export type AssetTemplate = (typeof ASSET_TEMPLATES)[number];

interface EasingShelfProps {
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  selectedTrackLabel: string;
  easingConfirm?: string;
  onApplyEasing: (easingId: EasingId) => void;
  onAddLayer: (template: AssetTemplate) => void;
}

export function EasingShelf({
  isOpen,
  onOpenChange,
  selectedTrackLabel,
  easingConfirm,
  onApplyEasing,
  onAddLayer,
}: EasingShelfProps) {
  const firstEasingRef = React.useRef<HTMLButtonElement>(null);

  return (
    <Drawer
      side="bottom"
      snapPoints={[0.48, 0.82]}
      defaultSnapPoint={0.48}
      open={isOpen}
      onOpenChange={onOpenChange}
    >
      <DrawerTrigger className="silk-glass rounded-control px-3.5 py-2 font-ui text-xs font-semibold text-foreground hover:bg-white/10">
        Easing &amp; asset shelf
      </DrawerTrigger>
      <DrawerBackdrop className="fixed inset-0 z-40 bg-black/55 backdrop-blur-xs" />
      <DrawerContent
        keepMounted
        initialFocus={() => firstEasingRef.current}
        className="silk-popup fixed inset-x-0 bottom-0 z-50 mx-auto flex max-h-[82dvh] w-full max-w-4xl flex-col gap-4 rounded-t-stage p-5 text-foreground"
      >
        <DrawerHandle
          aria-label="Resize shelf"
          className="mx-auto h-1.5 w-14 rounded-full bg-white/30 hover:bg-primary"
        />
        <div className="flex items-start justify-between gap-4">
          <div>
            <DrawerTitle className="font-ui text-base font-semibold text-foreground">
              Easing and asset shelf
            </DrawerTitle>
            <DrawerDescription className="font-ui text-xs text-muted-foreground">
              Apply a curve to {selectedTrackLabel} or insert a new animated SVG
              layer.
            </DrawerDescription>
          </div>
          <DrawerClose className="rounded-control border border-border bg-white/5 px-3 py-1.5 font-ui text-xs font-medium text-foreground hover:bg-white/10">
            Close shelf
          </DrawerClose>
        </div>

        <div className="grid min-h-0 flex-1 grid-cols-1 gap-4 overflow-y-auto md:grid-cols-2">
          <div className="flex flex-col gap-2">
            <h3 className="silk-label">Easing curves</h3>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {EASING_PRESETS.map((preset, index) => (
                <Button
                  key={preset.id}
                  ref={index === 0 ? firstEasingRef : undefined}
                  data-agent-confirm={easingConfirm}
                  onClick={() => onApplyEasing(preset.id)}
                  className="flex items-center gap-3 rounded-control border border-border bg-background/70 p-2.5 text-left hover:border-primary/60 hover:bg-white/6"
                >
                  <svg
                    aria-hidden="true"
                    viewBox="0 0 60 40"
                    className="h-9 w-14 shrink-0 rounded-[6px] bg-card p-1"
                  >
                    <path
                      d={preset.previewPath}
                      fill="none"
                      stroke="#ff5fa2"
                      strokeWidth="2.5"
                      strokeLinecap="round"
                    />
                  </svg>
                  <div className="min-w-0">
                    <span className="block font-ui text-xs font-semibold text-foreground">
                      Apply {preset.label}
                    </span>{" "}
                    <span className="block truncate font-mono text-[10px] text-muted-foreground">
                      {preset.formula}
                    </span>
                  </div>
                </Button>
              ))}
            </div>
          </div>

          <div className="flex flex-col gap-2">
            <h3 className="silk-label">SVG shape assets</h3>
            <div className="grid grid-cols-2 gap-2">
              {ASSET_TEMPLATES.map((asset) => (
                <Button
                  key={asset.id}
                  data-agent-confirm={`Adds a ${asset.label} layer to your animation`}
                  onClick={() => onAddLayer(asset)}
                  className="flex items-center gap-2.5 rounded-control border border-border bg-background/70 p-2.5 text-left hover:border-accent/60 hover:bg-white/6"
                >
                  <span
                    aria-hidden="true"
                    className="size-3.5 shrink-0 rounded-full"
                    style={{ backgroundColor: asset.color }}
                  />
                  <span className="font-ui text-xs font-semibold text-foreground">
                    Add {asset.label} layer
                  </span>
                </Button>
              ))}
            </div>
          </div>
        </div>
      </DrawerContent>
    </Drawer>
  );
}
