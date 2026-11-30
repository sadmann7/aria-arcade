"use client";

import { announce, prepareAnnouncements } from "@ui-sdk/core";
import { Button } from "@ui-sdk/react/button";
import { Field, FieldLabel } from "@ui-sdk/react/field";
import {
  createSelectController,
  Select,
  SelectContent,
  SelectItem,
  SelectItemIndicator,
  SelectTrigger,
  SelectValue,
} from "@ui-sdk/react/select";
import {
  createSliderController,
  Slider,
  SliderControl,
  SliderIndicator,
  SliderThumb,
  SliderTrack,
} from "@ui-sdk/react/slider";
import { Toggle } from "@ui-sdk/react/toggle";
import { cn } from "cn";
import Link from "next/link";
import * as React from "react";

import {
  getSlider3DAgent,
  hasWebMcp,
  registerSlider3DWebMcp,
} from "@/lib/slider-3d/agent";
import {
  castFrame,
  DEFAULT_COLUMNS,
  type ProjectedRelic,
  type RayColumn,
  RESOLUTION_CHOICES,
  type ResolutionColumns,
} from "@/lib/slider-3d/raycaster";
import { createSoundEngine, type SoundEngine } from "@/lib/slider-3d/sound";
import {
  applyWallWarp,
  createInitialWorld,
  movePlayer,
  nearestObjective,
  RELICS,
  resetAllWarps,
  turnPlayer,
  WALL_MATERIALS,
  type WorldState,
} from "@/lib/slider-3d/world";

import { Minimap } from "./minimap";

type RangeValue = [number, number];
type ColumnController = ReturnType<typeof createSliderController<RangeValue>>;

const RESOLUTION_ITEMS = RESOLUTION_CHOICES.map((count) => ({
  value: String(count),
  label: `${count} sliders`,
  thumbs: `${count * 2} thumbs`,
}));

const MOVE_SPEED = 2.9;
const TURN_SPEED = 2.05;
const STEP_FORWARD = 0.55;
const STEP_TURN = 0.28;

function subscribeToNothing() {
  return () => {};
}

function isSliderThumbFocus(element: Element | null) {
  return element?.closest('[data-slot="slider-thumb"]') != null;
}

function isEditableControl(element: Element | null) {
  if (!element) return false;
  if (
    element.closest('[role="combobox"], [role="listbox"], [role="option"]') !=
    null
  ) {
    return true;
  }
  if (element instanceof HTMLTextAreaElement) return true;
  if (element instanceof HTMLInputElement && element.type !== "range") {
    return true;
  }
  return false;
}

interface SliderViewportProps {
  columns: number;
  showRails: boolean;
  frameColumnsRef: React.RefObject<RayColumn[]>;
  relics: ProjectedRelic[];
  onColumnWarp: (
    columnIndex: number,
    nextRange: RangeValue,
    cancel: () => void,
  ) => void;
  onColumnCommit: () => void;
  onSyncReady: (
    paint: (columnsData: RayColumn[], skipIndex?: number) => void,
  ) => void;
}

function SliderViewport({
  columns,
  showRails,
  frameColumnsRef,
  relics,
  onColumnWarp,
  onColumnCommit,
  onSyncReady,
}: SliderViewportProps) {
  const [controllers] = React.useState<ColumnController[]>(() =>
    Array.from({ length: columns }, () => createSliderController<RangeValue>()),
  );
  const lastRangesRef = React.useRef<RangeValue[]>([]);
  const isPaintingRef = React.useRef(false);
  const indicatorRefs = React.useRef<(HTMLDivElement | null)[]>([]);
  const rootRefs = React.useRef<(HTMLDivElement | null)[]>([]);

  const paint = React.useCallback(
    (columnsData: RayColumn[], skipIndex?: number) => {
      isPaintingRef.current = true;
      try {
        for (let i = 0; i < columnsData.length; i++) {
          const col = columnsData[i];
          if (!col) continue;

          const indicator = indicatorRefs.current[i];
          if (indicator) {
            indicator.style.backgroundImage = col.colorCss;
            indicator.style.borderTopColor = col.isWarped
              ? "#7dd3fc"
              : col.stripeCss;
            indicator.style.borderBottomColor = col.isWarped
              ? "#38bdf8"
              : "rgba(13, 11, 10, 0.7)";
          }

          const root = rootRefs.current[i];
          if (root) {
            root.dataset.warped = col.isWarped ? "true" : "false";
            root.dataset.bedrock = col.isBedrock ? "true" : "false";
            root.dataset.material = String(col.material);
          }

          if (i === skipIndex) continue;

          const prev = lastRangesRef.current[i];
          if (!prev || prev[0] !== col.bottom || prev[1] !== col.top) {
            lastRangesRef.current[i] = [col.bottom, col.top];
            controllers[i]?.setValue([col.bottom, col.top]);
          }
        }
      } finally {
        isPaintingRef.current = false;
      }
    },
    [controllers],
  );

  React.useLayoutEffect(() => {
    onSyncReady(paint);
    if (frameColumnsRef.current.length === columns) {
      paint(frameColumnsRef.current);
    }
  }, [columns, frameColumnsRef, onSyncReady, paint]);

  return (
    <div
      data-rails={showRails ? "" : undefined}
      className="group/stage relative h-full w-full overflow-hidden rounded-control bg-background select-none"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-1/2"
        style={{
          background:
            "linear-gradient(180deg, #090807 0%, #15110e 68%, #211a14 100%)",
        }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-1/2"
        style={{
          background:
            "linear-gradient(180deg, #211a14 0%, #17120e 42%, #0c0907 100%)",
        }}
      />

      <div
        role="group"
        aria-label={`3D raycaster viewport of ${columns} vertical sliders`}
        className="relative z-10 flex h-full w-full items-stretch"
      >
        {controllers.map((controller, index) => {
          const colNumber = index + 1;
          return (
            <div
              key={colNumber}
              ref={(el) => {
                rootRefs.current[index] = el;
              }}
              className="group/col relative h-full min-w-0 flex-1"
            >
              <Slider<RangeValue>
                orientation="vertical"
                controller={controller}
                aria-label={`Column ${colNumber}`}
                defaultValue={[25, 75]}
                min={0}
                max={100}
                step={1}
                minStepsBetweenThumbs={4}
                onValueChange={(nextValue, details) => {
                  if (
                    isPaintingRef.current ||
                    details.source === "programmatic"
                  ) {
                    return;
                  }
                  const prevRange = lastRangesRef.current[index];
                  lastRangesRef.current[index] = nextValue;
                  let wasCancelled = false;
                  onColumnWarp(index, nextValue, () => {
                    wasCancelled = true;
                    details.cancel();
                  });
                  if (wasCancelled && prevRange) {
                    lastRangesRef.current[index] = prevRange;
                  }
                }}
                onValueCommit={(_value, details) => {
                  if (
                    isPaintingRef.current ||
                    details.source === "programmatic"
                  ) {
                    return;
                  }
                  onColumnCommit();
                }}
                className="h-full w-full"
              >
                <SliderControl className="relative flex h-full w-full cursor-ns-resize touch-none items-stretch justify-center">
                  <SliderTrack
                    className={cn(
                      "relative h-full w-full",
                      showRails
                        ? "before:pointer-events-none before:absolute before:inset-y-0 before:left-1/2 before:w-px before:-translate-x-1/2 before:bg-foreground/22"
                        : "before:pointer-events-none before:absolute before:inset-y-0 before:left-1/2 before:w-px before:-translate-x-1/2 before:bg-foreground/[0.04]",
                    )}
                  >
                    <SliderIndicator
                      ref={(el) => {
                        indicatorRefs.current[index] = el;
                      }}
                      className={cn(
                        "pointer-events-none border-y transition-none",
                        showRails ? "inset-x-[1px] rounded-[1px]" : "inset-x-0",
                      )}
                    />
                    <SliderThumb
                      index={0}
                      aria-label={`Column ${colNumber} floor`}
                      className={cn(
                        "left-1/2 z-10 -translate-x-1/2 translate-y-1/2 cursor-ns-resize transition-[transform,background-color,height] duration-100 ease-out has-focus-visible:z-30 has-focus-visible:bg-primary has-focus-visible:outline-2 has-focus-visible:outline-offset-1 has-focus-visible:outline-ring data-dragging:z-30 data-dragging:bg-sky-300",
                        showRails
                          ? "size-3 rounded-full border border-background bg-foreground shadow-sm hover:scale-125 hover:bg-primary data-dragging:scale-135"
                          : "h-1.5 w-full rounded-[1px] bg-foreground/45 hover:h-3 hover:bg-primary data-dragging:h-3.5",
                      )}
                    />
                    <SliderThumb
                      index={1}
                      aria-label={`Column ${colNumber} ceiling`}
                      className={cn(
                        "left-1/2 z-10 -translate-x-1/2 translate-y-1/2 cursor-ns-resize transition-[transform,background-color,height] duration-100 ease-out has-focus-visible:z-30 has-focus-visible:bg-primary has-focus-visible:outline-2 has-focus-visible:outline-offset-1 has-focus-visible:outline-ring data-dragging:z-30 data-dragging:bg-sky-300",
                        showRails
                          ? "size-3 rounded-full border border-background bg-primary shadow-sm hover:scale-125 hover:bg-amber-200 data-dragging:scale-135"
                          : "h-1.5 w-full rounded-[1px] bg-primary/70 hover:h-3 hover:bg-amber-200 data-dragging:h-3.5",
                      )}
                    />
                  </SliderTrack>
                </SliderControl>
              </Slider>
            </div>
          );
        })}
      </div>

      {relics.map((relic) =>
        relic.isVisible ? (
          <div
            key={relic.id}
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 z-20 -translate-x-1/2 -translate-y-1/2"
            style={{
              left: `${relic.screenXPercent}%`,
              width: `${relic.sizePercent * 0.65}%`,
              height: `${relic.sizePercent}%`,
            }}
          >
            <div className="grid h-full w-full place-items-center">
              <div className="aspect-square h-3/5 rotate-45 rounded-[2px] border border-amber-100 bg-amber-300/90 shadow-[0_0_24px_rgba(250,204,21,0.85)]" />
            </div>
          </div>
        ) : null,
      )}

      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-1/2 left-1/2 z-20 -translate-x-1/2 -translate-y-1/2"
      >
        <div className="relative size-4">
          <span className="absolute top-1/2 left-0 h-px w-1.5 -translate-y-1/2 bg-foreground/65" />
          <span className="absolute top-1/2 right-0 h-px w-1.5 -translate-y-1/2 bg-foreground/65" />
          <span className="absolute top-0 left-1/2 h-1.5 w-px -translate-x-1/2 bg-foreground/65" />
          <span className="absolute bottom-0 left-1/2 h-1.5 w-px -translate-x-1/2 bg-foreground/65" />
        </div>
      </div>
    </div>
  );
}

interface HudTelemetry {
  centerLabel: string;
  centerDistance: string;
  centerHeight: number;
  centerHint: string;
  frameMs: number;
  fps: number;
}

const INITIAL_TELEMETRY: HudTelemetry = {
  centerLabel: "Crimson vault",
  centerDistance: "6.5m",
  centerHeight: 14,
  centerHint: "Drag any wall thumb to bend or crush it open",
  frameMs: 0.2,
  fps: 60,
};

export function Slider3D() {
  React.useState(getSlider3DAgent);
  const [resolutionController] = React.useState(createSelectController);
  const [columns, setColumns] =
    React.useState<ResolutionColumns>(DEFAULT_COLUMNS);
  const [showRails, setShowRails] = React.useState(false);
  const [isMuted, setIsMuted] = React.useState(false);
  const [world, setWorld] = React.useState<WorldState>(createInitialWorld);
  const [relics, setRelics] = React.useState<ProjectedRelic[]>(
    () => castFrame(createInitialWorld(), DEFAULT_COLUMNS).relics,
  );
  const [telemetry, setTelemetry] =
    React.useState<HudTelemetry>(INITIAL_TELEMETRY);
  const [statusBanner, setStatusBanner] = React.useState(
    "Walk with WASD or arrows. Grab any wall slider thumb to crush crimson vaults.",
  );

  const isWebMcpReady = React.useSyncExternalStore(
    subscribeToNothing,
    hasWebMcp,
    () => false,
  );

  const worldRef = React.useRef(world);
  const columnsRef = React.useRef(columns);
  const frameColumnsRef = React.useRef<RayColumn[]>(
    castFrame(world, columns).columns,
  );
  const paintRef = React.useRef<
    ((columnsData: RayColumn[], skipIndex?: number) => void) | null
  >(null);
  const soundRef = React.useRef<SoundEngine | null>(null);
  const keysRef = React.useRef<Set<string>>(new Set());
  const stageContainerRef = React.useRef<HTMLDivElement>(null);
  const lastHudSyncRef = React.useRef(0);
  const fpsCounterRef = React.useRef({ frames: 0, since: 0, fps: 60 });

  React.useLayoutEffect(() => {
    columnsRef.current = columns;
  }, [columns]);

  const renderFrame = React.useCallback(
    (
      nextWorld: WorldState,
      options?: {
        skipIndex?: number;
        syncHudNow?: boolean;
        columnCount?: number;
      },
    ) => {
      const colCount = options?.columnCount ?? columnsRef.current;
      const t0 = performance.now();
      const frame = castFrame(nextWorld, colCount);
      frameColumnsRef.current = frame.columns;
      paintRef.current?.(frame.columns, options?.skipIndex);
      const frameMs = performance.now() - t0;

      const now = performance.now();
      const counter = fpsCounterRef.current;
      counter.frames++;
      if (counter.since === 0) counter.since = now;
      if (now - counter.since >= 500) {
        counter.fps = Math.round(
          (counter.frames * 1000) / Math.max(now - counter.since, 1),
        );
        counter.frames = 0;
        counter.since = now;
      }

      if (options?.syncHudNow || now - lastHudSyncRef.current >= 90) {
        lastHudSyncRef.current = now;
        const center = frame.centerHit;
        setRelics(frame.relics);
        setWorld(nextWorld);
        if (center) {
          const height = center.top - center.bottom;
          setTelemetry({
            centerLabel: center.materialName,
            centerDistance: `${center.perpDist.toFixed(1)}m`,
            centerHeight: height,
            centerHint: center.isBedrock
              ? "Bedrock perimeter — uncrushable"
              : center.material === 5
                ? nextWorld.collectedRelics.length === RELICS.length
                  ? "Exit portal unlocked — step forward to escape"
                  : `Collect all ${RELICS.length} relics to unlock exit`
                : center.isWarped
                  ? "Warped wall — squish below 35% height to breach"
                  : "Grab top or bottom thumb to bend this wall",
            frameMs: Number(frameMs.toFixed(2)),
            fps: counter.fps,
          });
        }
      }
    },
    [],
  );

  const onSyncReady = React.useCallback(
    (paint: (columnsData: RayColumn[], skipIndex?: number) => void) => {
      paintRef.current = paint;
    },
    [],
  );

  const onColumnWarp = React.useCallback(
    (columnIndex: number, nextRange: RangeValue, cancel: () => void) => {
      const hit = frameColumnsRef.current[columnIndex];
      if (!hit) return;

      const result = applyWallWarp(
        worldRef.current,
        hit.mapX,
        hit.mapY,
        hit.perpDist,
        nextRange,
      );

      if (result.outcome === "bedrock") {
        cancel();
        soundRef.current?.playBump();
        setStatusBanner(
          "Perimeter wall is bedrock — try bending an interior crimson or brass wall.",
        );
        announce("Perimeter wall is bedrock");
        return;
      }

      if (result.outcome === "portal") {
        cancel();
        soundRef.current?.playBump();
        setStatusBanner("Exit portal cannot be crushed.");
        announce("Exit portal cannot be crushed");
        return;
      }

      worldRef.current = result.world;
      const matName = WALL_MATERIALS[hit.material].name;

      if (result.outcome === "collapsed") {
        soundRef.current?.playCollapse();
        const message = `Collapsed ${matName.toLowerCase()} wall — passage opened!`;
        setStatusBanner(message);
        announce(message);
        renderFrame(result.world, { syncHudNow: true });
      } else if (result.outcome === "restored") {
        soundRef.current?.playReset();
        const message = `Restored ${matName.toLowerCase()} wall.`;
        setStatusBanner(message);
        announce(message);
        renderFrame(result.world, { syncHudNow: true });
      } else {
        const ratio = (nextRange[1] - nextRange[0]) / 100;
        soundRef.current?.playWarp(ratio);
        setStatusBanner(
          `Bending ${matName.toLowerCase()} (${nextRange[1] - nextRange[0]}% height) — squish further to collapse.`,
        );
        renderFrame(result.world, { skipIndex: columnIndex, syncHudNow: true });
      }
    },
    [renderFrame],
  );

  const onColumnCommit = React.useCallback(() => {
    renderFrame(worldRef.current, { syncHudNow: true });
  }, [renderFrame]);

  const stepMove = React.useCallback(
    (forward: number, strafe: number, turn: number) => {
      let next = worldRef.current;
      if (turn !== 0) {
        next = turnPlayer(next, turn);
      }
      if (forward !== 0 || strafe !== 0) {
        const res = movePlayer(next, forward, strafe);
        next = res.world;
        if (res.moved) {
          soundRef.current?.playStep();
        } else if (res.bumped) {
          soundRef.current?.playBump();
        }
        if (res.pickedRelic) {
          soundRef.current?.playRelic();
          const count = next.collectedRelics.length;
          const message =
            count === RELICS.length
              ? `Collected ${res.pickedRelic.name} (${count}/${RELICS.length}) — Exit portal unlocked!`
              : `Collected ${res.pickedRelic.name} (${count}/${RELICS.length}).`;
          setStatusBanner(message);
          announce(message);
        }
        if (res.escapedNow) {
          soundRef.current?.playVictory();
          const message = "Labyrinth escaped! All 4 relics recovered.";
          setStatusBanner(message);
          announce(message);
        }
      }
      worldRef.current = next;
      renderFrame(next, { syncHudNow: true });
    },
    [renderFrame],
  );

  const onResetWalls = React.useCallback(() => {
    const restored = resetAllWarps(worldRef.current);
    worldRef.current = restored;
    soundRef.current?.playReset();
    setStatusBanner("All bent and collapsed walls snapped back to solid.");
    announce("All walls reset to solid");
    renderFrame(restored, { syncHudNow: true });
  }, [renderFrame]);

  const onAnnounceView = React.useCallback(() => {
    const center =
      frameColumnsRef.current[Math.floor(frameColumnsRef.current.length / 2)];
    const objective = nearestObjective(worldRef.current);
    const ahead = center
      ? `Facing ${center.materialName} at ${center.perpDist.toFixed(1)} meters, ${center.top - center.bottom} percent height${center.isWarped ? ", warped" : ""}.`
      : "Open corridor ahead.";
    const summary = `${ahead} Nearest target: ${objective.label}, ${objective.distance.toFixed(1)} meters ${objective.relativeDirection}.`;
    setStatusBanner(summary);
    announce(summary);
  }, []);

  React.useEffect(() => {
    prepareAnnouncements(document);
    const sound = createSoundEngine();
    soundRef.current = sound;
    const unregister = registerSlider3DWebMcp();
    renderFrame(worldRef.current, { syncHudNow: true });

    return () => {
      unregister();
      sound.destroy();
      soundRef.current = null;
    };
  }, [renderFrame]);

  React.useEffect(() => {
    let rafId = 0;
    let lastTime = performance.now();

    const loop = (now: number) => {
      const dt = Math.min((now - lastTime) / 1000, 0.05);
      lastTime = now;
      const held = keysRef.current;

      if (held.size > 0) {
        let forward = 0;
        let strafe = 0;
        let turn = 0;

        if (held.has("w") || held.has("arrowup")) forward += MOVE_SPEED * dt;
        if (held.has("s") || held.has("arrowdown")) forward -= MOVE_SPEED * dt;
        if (held.has("a")) strafe -= MOVE_SPEED * 0.85 * dt;
        if (held.has("d")) strafe += MOVE_SPEED * 0.85 * dt;
        if (held.has("q") || held.has("arrowleft")) turn -= TURN_SPEED * dt;
        if (held.has("e") || held.has("arrowright")) turn += TURN_SPEED * dt;

        if (forward !== 0 || strafe !== 0 || turn !== 0) {
          let next =
            turn !== 0 ? turnPlayer(worldRef.current, turn) : worldRef.current;
          let shouldSyncHud = false;
          if (forward !== 0 || strafe !== 0) {
            const moved = movePlayer(next, forward, strafe);
            next = moved.world;
            if (moved.moved) soundRef.current?.playStep();
            if (moved.pickedRelic) {
              shouldSyncHud = true;
              soundRef.current?.playRelic();
              const count = next.collectedRelics.length;
              const message =
                count === RELICS.length
                  ? `Collected ${moved.pickedRelic.name} (${count}/${RELICS.length}) — Exit portal unlocked!`
                  : `Collected ${moved.pickedRelic.name} (${count}/${RELICS.length}).`;
              setStatusBanner(message);
              announce(message);
            }
            if (moved.escapedNow) {
              shouldSyncHud = true;
              soundRef.current?.playVictory();
              const message = "Labyrinth escaped! All 4 relics recovered.";
              setStatusBanner(message);
              announce(message);
            }
          }
          worldRef.current = next;
          renderFrame(next, { syncHudNow: shouldSyncHud });
        }
      }

      rafId = window.requestAnimationFrame(loop);
    };

    rafId = window.requestAnimationFrame(loop);
    return () => window.cancelAnimationFrame(rafId);
  }, [renderFrame]);

  React.useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (
        event.defaultPrevented ||
        event.metaKey ||
        event.ctrlKey ||
        event.altKey
      ) {
        return;
      }
      if (resolutionController.isOpen()) return;
      if (isEditableControl(document.activeElement)) return;

      const key = event.key.toLowerCase();
      const thumbFocused = isSliderThumbFocus(document.activeElement);

      if (key === "escape" && thumbFocused) {
        event.preventDefault();
        stageContainerRef.current?.focus();
        announce("Returned focus to viewport");
        return;
      }

      if (
        thumbFocused &&
        (key === "arrowup" ||
          key === "arrowdown" ||
          key === "arrowleft" ||
          key === "arrowright")
      ) {
        return;
      }

      if (
        key === "w" ||
        key === "a" ||
        key === "s" ||
        key === "d" ||
        key === "q" ||
        key === "e" ||
        key === "arrowup" ||
        key === "arrowdown" ||
        key === "arrowleft" ||
        key === "arrowright"
      ) {
        event.preventDefault();
        keysRef.current.add(key);
        return;
      }

      if (event.repeat) return;

      if (key === "t") {
        event.preventDefault();
        setShowRails((prev) => {
          const next = !prev;
          announce(next ? "Slider rails shown" : "3D wall view");
          return next;
        });
      } else if (key === "r") {
        event.preventDefault();
        onResetWalls();
      } else if (key === "v") {
        event.preventDefault();
        onAnnounceView();
      } else if (key === "m") {
        event.preventDefault();
        setIsMuted((prev) => {
          const next = !prev;
          soundRef.current?.setMuted(next);
          announce(next ? "Muted" : "Sound on");
          return next;
        });
      }
    };

    const onKeyUp = (event: KeyboardEvent) => {
      const key = event.key.toLowerCase();
      if (keysRef.current.delete(key) && keysRef.current.size === 0) {
        renderFrame(worldRef.current, { syncHudNow: true });
      }
    };

    const onBlur = () => {
      if (keysRef.current.size > 0) {
        keysRef.current.clear();
        renderFrame(worldRef.current, { syncHudNow: true });
      }
    };

    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("blur", onBlur);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("blur", onBlur);
    };
  }, [onAnnounceView, onResetWalls, renderFrame, resolutionController]);

  const objective = nearestObjective(world);

  return (
    <main className="relative isolate flex min-h-dvh flex-col gap-4 overflow-x-clip px-4 pt-4 pb-6 sm:px-6 lg:h-dvh lg:min-h-[45rem]">
      <header className="flex flex-wrap items-center justify-between gap-x-5 gap-y-3">
        <div className="flex min-w-0 items-center gap-3.5">
          <Link
            href="/"
            aria-label="All experiments"
            className="silk-glass grid size-10 shrink-0 place-items-center rounded-control text-foreground transition-colors duration-150 hover:border-primary/60 hover:bg-foreground/10"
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
            <h1 className="font-display text-[21px] leading-6 tracking-[-0.03em]">
              Slider 3D
            </h1>
            <p className="font-ui text-xs leading-4 text-muted-foreground">
              3D raycaster rendered purely in vertical range Sliders — grab any
              thumb to bend walls.
            </p>
          </div>
        </div>

        <div className="flex max-w-full flex-wrap items-center gap-2">
          <dl className="silk-glass flex min-h-10 flex-wrap items-center rounded-control px-1.5 py-1 sm:flex-nowrap sm:py-0">
            <div className="flex items-baseline gap-2 px-3 whitespace-nowrap">
              <dt className="font-ui text-[11px] leading-4 font-medium text-muted-foreground">
                Relics
              </dt>
              <dd className="font-mono text-base leading-5 font-semibold text-primary tabular-nums">
                {world.collectedRelics.length}/{RELICS.length}
              </dd>
            </div>
            <div className="flex items-baseline gap-2 border-l border-border px-3 whitespace-nowrap">
              <dt className="font-ui text-[11px] leading-4 font-medium text-muted-foreground">
                Crushed
              </dt>
              <dd className="font-mono text-base leading-5 font-semibold text-sky-300 tabular-nums">
                {world.collapsedCount}
              </dd>
            </div>
            <div className="flex items-baseline gap-2 border-l border-border px-3 whitespace-nowrap">
              <dt className="font-ui text-[11px] leading-4 font-medium text-muted-foreground">
                Frame
              </dt>
              <dd className="font-mono text-base leading-5 font-semibold text-foreground tabular-nums">
                {telemetry.frameMs.toFixed(1)}ms
              </dd>
            </div>
          </dl>

          <Field className="flex items-center gap-1.5">
            <FieldLabel className="sr-only">Slider columns</FieldLabel>
            <Select
              controller={resolutionController}
              items={RESOLUTION_ITEMS}
              value={String(columns)}
              onValueChange={(nextValue) => {
                const parsed = Number(nextValue) as ResolutionColumns;
                if (RESOLUTION_CHOICES.includes(parsed)) {
                  setColumns(parsed);
                  columnsRef.current = parsed;
                  renderFrame(worldRef.current, {
                    syncHudNow: true,
                    columnCount: parsed,
                  });
                  announce(`Resolution set to ${parsed} vertical sliders`);
                }
              }}
            >
              <SelectTrigger className="silk-glass flex h-10 cursor-pointer items-center justify-between gap-2 rounded-control px-3 font-mono text-xs font-semibold text-foreground transition-colors duration-150 hover:border-primary/50">
                <SelectValue />
                <svg
                  aria-hidden="true"
                  viewBox="0 0 16 16"
                  className="size-3.5 shrink-0 text-muted-foreground"
                >
                  <path
                    d="M4 6l4 4 4-4"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.6"
                    strokeLinecap="square"
                  />
                </svg>
              </SelectTrigger>
              <SelectContent className="silk-popup min-w-44 p-1">
                {RESOLUTION_ITEMS.map((item) => (
                  <SelectItem
                    key={item.value}
                    value={item.value}
                    className="flex cursor-pointer items-center justify-between gap-3 rounded-[2px] px-2.5 py-2 font-mono text-xs text-foreground data-highlighted:bg-primary/20 data-highlighted:text-primary"
                  >
                    <span>{item.label}</span>
                    <span className="flex items-center gap-2">
                      <span className="text-[10px] text-muted-foreground">
                        {item.thumbs}
                      </span>
                      <SelectItemIndicator className="text-primary">
                        ✓
                      </SelectItemIndicator>
                    </span>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>

          <Toggle
            aria-label="Slider rails"
            aria-keyshortcuts="T"
            pressed={showRails}
            onPressedChange={(pressed) => {
              setShowRails(pressed);
              announce(pressed ? "Slider rails shown" : "3D wall view");
            }}
            className="silk-glass inline-flex h-10 cursor-pointer items-center justify-center rounded-control px-3 font-ui text-xs font-semibold text-foreground transition-[background-color,border-color,color,transform] duration-150 hover:bg-foreground/10 active:scale-[0.97] data-pressed:border-primary/60 data-pressed:bg-primary/15 data-pressed:text-primary"
          >
            {(toggleState) => (toggleState.pressed ? "Rails on" : "Rails")}
          </Toggle>

          <Toggle
            aria-label="Mute sound"
            aria-keyshortcuts="M"
            pressed={isMuted}
            onPressedChange={(pressed) => {
              setIsMuted(pressed);
              soundRef.current?.setMuted(pressed);
              announce(pressed ? "Muted" : "Sound on");
            }}
            className="silk-glass inline-flex h-10 cursor-pointer items-center justify-center rounded-control px-3 font-ui text-xs font-semibold text-foreground transition-[background-color,transform] duration-150 hover:bg-foreground/10 active:scale-[0.97] data-pressed:border-primary/50 data-pressed:text-primary"
          >
            {(toggleState) => (toggleState.pressed ? "Muted" : "Sound")}
          </Toggle>

          <Button
            onClick={onResetWalls}
            data-agent-confirm={
              world.bentCount > 0
                ? "Restores all bent and collapsed walls back to solid."
                : undefined
            }
            className="silk-glass inline-flex h-10 cursor-pointer items-center justify-center rounded-control px-3.5 font-ui text-xs font-semibold text-foreground transition-[background-color,transform] duration-150 hover:border-primary/50 hover:bg-foreground/10 active:scale-[0.97]"
          >
            Reset walls
          </Button>
        </div>
      </header>

      <div className="grid min-h-0 flex-1 grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_18.5rem]">
        <section
          ref={stageContainerRef}
          tabIndex={-1}
          aria-label="3D slider viewport stage"
          className="silk-stage flex min-h-[22rem] flex-col overflow-hidden rounded-stage p-2.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring sm:min-h-[28rem] sm:p-3"
        >
          <a
            href="#slider-3d-controls"
            className="sr-only focus:not-sr-only focus:mb-2 focus:inline-flex focus:h-8 focus:w-fit focus:items-center focus:rounded-control focus:bg-primary focus:px-3 focus:font-ui focus:text-xs focus:font-semibold focus:text-primary-foreground"
          >
            Skip wall sliders
          </a>
          {world.hasEscaped ? (
            <div
              role="status"
              className="mb-2.5 flex flex-wrap items-center justify-between gap-2 rounded-control border border-emerald-400/50 bg-emerald-400/12 px-3.5 py-2.5"
            >
              <p className="font-display text-base leading-5 text-emerald-200">
                Labyrinth escaped — all {RELICS.length} relics recovered using{" "}
                {columns} vertical Sliders.
              </p>
              <Button
                onClick={() => {
                  const fresh = createInitialWorld();
                  worldRef.current = fresh;
                  setStatusBanner("Fresh labyrinth loaded.");
                  announce("Fresh labyrinth loaded.");
                  renderFrame(fresh, { syncHudNow: true });
                  stageContainerRef.current?.focus();
                }}
                className="inline-flex h-8 cursor-pointer items-center justify-center rounded-control bg-primary px-3 font-ui text-xs font-semibold text-primary-foreground transition-transform duration-150 hover:bg-primary/90 active:scale-[0.97]"
              >
                Play again
              </Button>
            </div>
          ) : null}

          <div className="relative min-h-0 flex-1">
            <SliderViewport
              key={columns}
              columns={columns}
              showRails={showRails}
              frameColumnsRef={frameColumnsRef}
              relics={relics}
              onColumnWarp={onColumnWarp}
              onColumnCommit={onColumnCommit}
              onSyncReady={onSyncReady}
            />
          </div>

          <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-control border border-divider bg-background/75 px-3 py-2 font-mono text-xs leading-4">
            <div className="flex min-w-0 flex-wrap items-center gap-2">
              <span className="rounded-[2px] border border-primary/40 bg-primary/15 px-1.5 py-0.5 text-[10px] leading-4 font-semibold whitespace-nowrap text-primary uppercase">
                {columns} sliders · {columns * 2} thumbs
              </span>
              <span className="font-semibold text-foreground">
                {telemetry.centerLabel} · {telemetry.centerDistance} ·{" "}
                {telemetry.centerHeight}%
              </span>
            </div>
            <span className="truncate text-[11px] text-muted-foreground">
              {statusBanner}
            </span>
          </div>
        </section>

        <aside
          id="slider-3d-controls"
          tabIndex={-1}
          aria-label="Labyrinth HUD and controls"
          className="silk-stage flex min-h-0 flex-col justify-between gap-3.5 overflow-y-auto rounded-stage p-4"
        >
          <div className="flex flex-col gap-3.5">
            <div className="flex flex-col items-center gap-2">
              <div className="flex w-full items-center justify-between">
                <h2 className="font-ui text-xs leading-4 font-semibold tracking-[0.08em] text-primary uppercase">
                  Tactical Radar
                </h2>
                <span className="font-mono text-[10px] leading-4 text-muted-foreground tabular-nums">
                  ({world.player.x.toFixed(1)}, {world.player.y.toFixed(1)})
                </span>
              </div>
              <Minimap world={world} />
              <div className="flex w-full flex-wrap items-center justify-center gap-x-3 gap-y-1 font-mono text-[10px] leading-4 text-muted-foreground">
                <span className="inline-flex items-center gap-1">
                  <span className="size-2 rounded-[1px] bg-[#d9564a]" />
                  Vault
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="size-2 rounded-[1px] bg-sky-400" />
                  Bent
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="size-2 rounded-full bg-amber-300" />
                  Relic
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="size-2 rounded-[1px] bg-emerald-400" />
                  Bay
                </span>
              </div>
            </div>

            <div className="rounded-control border border-divider bg-background/60 p-3">
              <p className="font-ui text-[11px] leading-4 font-semibold text-primary uppercase">
                Compass
              </p>
              <p className="mt-1 font-ui text-xs leading-4 font-semibold text-foreground">
                {objective.label}
              </p>
              <p className="mt-0.5 font-mono text-[11px] leading-4 text-muted-foreground">
                {objective.distance.toFixed(1)}m {objective.relativeDirection}
              </p>
              <p className="mt-1.5 font-mono text-[10px] leading-4 text-faint-foreground">
                {telemetry.centerHint}
              </p>
            </div>

            <div className="rounded-control border border-divider bg-background/60 p-3">
              <div className="flex items-center justify-between gap-2">
                <p className="font-ui text-[11px] leading-4 font-semibold text-primary uppercase">
                  Navigate
                </p>
                <Button
                  onClick={onAnnounceView}
                  className="inline-flex h-7 cursor-pointer items-center justify-center rounded-[2px] border border-border bg-card px-2 font-mono text-[10px] font-semibold text-foreground transition-transform duration-150 hover:border-primary/50 active:scale-[0.97]"
                >
                  Announce view
                </Button>
              </div>
              <div className="mt-2.5 grid grid-cols-3 gap-1.5">
                <Button
                  aria-label="Turn left"
                  onClick={() => stepMove(0, 0, -STEP_TURN)}
                  className="silk-glass inline-flex h-9 cursor-pointer items-center justify-center rounded-control font-mono text-xs font-semibold text-foreground transition-transform duration-150 hover:bg-foreground/10 active:scale-[0.96]"
                >
                  ↺ Q
                </Button>
                <Button
                  aria-label="Move forward"
                  onClick={() => stepMove(STEP_FORWARD, 0, 0)}
                  className="silk-glass inline-flex h-9 cursor-pointer items-center justify-center rounded-control font-mono text-xs font-semibold text-foreground transition-transform duration-150 hover:bg-foreground/10 active:scale-[0.96]"
                >
                  ↑ W
                </Button>
                <Button
                  aria-label="Turn right"
                  onClick={() => stepMove(0, 0, STEP_TURN)}
                  className="silk-glass inline-flex h-9 cursor-pointer items-center justify-center rounded-control font-mono text-xs font-semibold text-foreground transition-transform duration-150 hover:bg-foreground/10 active:scale-[0.96]"
                >
                  E ↻
                </Button>
                <Button
                  aria-label="Strafe left"
                  onClick={() => stepMove(0, -STEP_FORWARD * 0.85, 0)}
                  className="silk-glass inline-flex h-9 cursor-pointer items-center justify-center rounded-control font-mono text-xs font-semibold text-foreground transition-transform duration-150 hover:bg-foreground/10 active:scale-[0.96]"
                >
                  ← A
                </Button>
                <Button
                  aria-label="Move backward"
                  onClick={() => stepMove(-STEP_FORWARD, 0, 0)}
                  className="silk-glass inline-flex h-9 cursor-pointer items-center justify-center rounded-control font-mono text-xs font-semibold text-foreground transition-transform duration-150 hover:bg-foreground/10 active:scale-[0.96]"
                >
                  ↓ S
                </Button>
                <Button
                  aria-label="Strafe right"
                  onClick={() => stepMove(0, STEP_FORWARD * 0.85, 0)}
                  className="silk-glass inline-flex h-9 cursor-pointer items-center justify-center rounded-control font-mono text-xs font-semibold text-foreground transition-transform duration-150 hover:bg-foreground/10 active:scale-[0.96]"
                >
                  D →
                </Button>
              </div>
            </div>
          </div>

          <div className="border-t border-border pt-3">
            <div className="flex items-center justify-between gap-2 font-mono text-[11px] leading-4">
              <span className="truncate text-muted-foreground">
                window.slider3dAgent
              </span>
              <span
                className={cn(
                  "shrink-0 rounded-[2px] border px-1.5 py-0.5 text-[10px] leading-3 font-semibold",
                  isWebMcpReady
                    ? "border-emerald-400/45 bg-emerald-400/15 text-emerald-300"
                    : "border-border bg-muted/60 text-muted-foreground",
                )}
              >
                {isWebMcpReady ? "WebMCP live" : "Local bridge"}
              </span>
            </div>
            <div className="mt-2 flex flex-wrap items-center gap-x-2.5 gap-y-1.5">
              <span className="inline-flex items-center gap-1 font-ui text-[11px] leading-4 text-muted-foreground">
                <kbd className="silk-keycap min-w-6 text-[11px]">WASD</kbd>
                Walk
              </span>
              <span className="inline-flex items-center gap-1 font-ui text-[11px] leading-4 text-muted-foreground">
                <kbd className="silk-keycap min-w-6 text-[11px]">T</kbd>
                Rails
              </span>
              <span className="inline-flex items-center gap-1 font-ui text-[11px] leading-4 text-muted-foreground">
                <kbd className="silk-keycap min-w-6 text-[11px]">R</kbd>
                Reset
              </span>
              <span className="inline-flex items-center gap-1 font-ui text-[11px] leading-4 text-muted-foreground">
                <kbd className="silk-keycap min-w-6 text-[11px]">V</kbd>
                Read
              </span>
            </div>
          </div>
        </aside>
      </div>
    </main>
  );
}
