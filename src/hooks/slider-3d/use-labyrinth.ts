import type { SliderValueChangeReason } from "@ui-sdk/react/slider";

import { announce, prepareAnnouncements } from "@ui-sdk/core";
import * as React from "react";

import { registerSlider3DWebMcp } from "@/lib/slider-3d/agent";
import {
  castFrame,
  DEFAULT_COLUMNS,
  type ProjectedRelic,
  type RayColumn,
  type ResolutionColumns,
} from "@/lib/slider-3d/raycaster";
import { createSoundEngine, type SoundEngine } from "@/lib/slider-3d/sound";
import {
  applyWallWarp,
  createInitialWorld,
  describeMove,
  movePlayer,
  nearestObjective,
  PORTAL_MATERIAL,
  RELICS,
  resetAllWarps,
  turnPlayer,
  WALL_MATERIALS,
  type WorldState,
} from "@/lib/slider-3d/world";

export type RangeValue = [number, number];
export type PaintColumns = (columns: RayColumn[], skipIndex?: number) => void;

interface HudTelemetry {
  centerLabel: string;
  centerDistance: string;
  centerHeight: number;
  centerHint: string;
}

const HUD_SYNC_MS = 90;

const INITIAL_TELEMETRY: HudTelemetry = {
  centerLabel: "Crimson vault",
  centerDistance: "6.5m",
  centerHeight: 14,
  centerHint: "Drag any wall thumb to bend or crush it open",
};

function centerHint(center: RayColumn, world: WorldState) {
  if (center.isBedrock) return "Bedrock perimeter — uncrushable";
  if (center.material === PORTAL_MATERIAL) {
    return world.collectedRelics.length === RELICS.length
      ? "Exit portal unlocked — step forward to escape"
      : `Collect all ${RELICS.length} relics to unlock exit`;
  }
  return center.isWarped
    ? "Warped wall — squish below 35% height to breach"
    : "Grab top or bottom thumb to bend this wall";
}

export function useLabyrinth() {
  const [initialFrame] = React.useState(() =>
    castFrame(createInitialWorld(), DEFAULT_COLUMNS),
  );
  const [columns, setColumns] =
    React.useState<ResolutionColumns>(DEFAULT_COLUMNS);
  const [isMuted, setIsMuted] = React.useState(false);
  const [world, setWorld] = React.useState<WorldState>(createInitialWorld);
  const [relics, setRelics] = React.useState<ProjectedRelic[]>(
    initialFrame.relics,
  );
  const [telemetry, setTelemetry] =
    React.useState<HudTelemetry>(INITIAL_TELEMETRY);
  const [frameMs, setFrameMs] = React.useState<number | null>(null);
  const [statusBanner, setStatusBanner] = React.useState(
    "W/S or ↑/↓ walk, A/D strafe, Q/E or ←/→ turn. Drag a wall thumb to crush crimson vaults.",
  );

  const worldRef = React.useRef(world);
  const columnsRef = React.useRef(columns);
  const frameColumnsRef = React.useRef<RayColumn[]>(initialFrame.columns);
  const paintRef = React.useRef<PaintColumns | null>(null);
  const soundRef = React.useRef<SoundEngine | null>(null);
  const lastHudSyncRef = React.useRef(0);
  const frameMsRef = React.useRef<number | null>(null);
  const spentColumnRef = React.useRef<number | null>(null);

  const renderFrame = React.useCallback(
    (
      nextWorld: WorldState,
      options?: {
        skipIndex?: number;
        isSkippedHeld?: boolean;
        syncHudNow?: boolean;
        columnCount?: number;
      },
    ) => {
      const frame = castFrame(
        nextWorld,
        options?.columnCount ?? columnsRef.current,
      );
      const skipIndex = options?.skipIndex;
      const held =
        skipIndex !== undefined && options?.isSkippedHeld
          ? frameColumnsRef.current[skipIndex]
          : undefined;
      if (held && skipIndex !== undefined) frame.columns[skipIndex] = held;
      frameColumnsRef.current = frame.columns;
      paintRef.current?.(frame.columns, skipIndex);

      const now = performance.now();
      if (!options?.syncHudNow && now - lastHudSyncRef.current < HUD_SYNC_MS) {
        return;
      }
      lastHudSyncRef.current = now;
      setRelics(frame.relics);
      setWorld(nextWorld);
      setFrameMs(frameMsRef.current);
      const center = frame.centerHit;
      if (center) {
        setTelemetry({
          centerLabel: center.materialName,
          centerDistance: `${center.perpDist.toFixed(1)}m`,
          centerHeight: center.top - center.bottom,
          centerHint: centerHint(center, nextWorld),
        });
      }
    },
    [],
  );

  const onColumnWarp = React.useCallback(
    (
      columnIndex: number,
      nextRange: RangeValue,
      reason: SliderValueChangeReason,
    ) => {
      if (columnIndex === spentColumnRef.current) return false;
      const hit = frameColumnsRef.current[columnIndex];
      if (!hit) return false;

      const result = applyWallWarp(
        worldRef.current,
        hit.mapX,
        hit.mapY,
        hit.perpDist,
        nextRange,
      );

      if (result.outcome === "bedrock" || result.outcome === "portal") {
        soundRef.current?.playBump();
        if (result.outcome === "bedrock") {
          setStatusBanner(
            "Perimeter wall is bedrock — try bending an interior crimson or brass wall.",
          );
          announce("Perimeter wall is bedrock");
        } else {
          setStatusBanner("Exit portal cannot be crushed.");
          announce("Exit portal cannot be crushed");
        }
        return false;
      }
      if (result.outcome === "unchanged") return false;

      worldRef.current = result.world;
      const name = WALL_MATERIALS[hit.material].name.toLowerCase();

      if (result.outcome === "collapsed") {
        soundRef.current?.playCollapse();
        const message = `Collapsed ${name} wall — passage opened!`;
        setStatusBanner(message);
        announce(message);
        if (reason !== "imperative") spentColumnRef.current = columnIndex;
      } else if (result.outcome === "restored") {
        soundRef.current?.playReset();
        const message = `Restored ${name} wall.`;
        setStatusBanner(message);
        announce(message);
      } else {
        const height = nextRange[1] - nextRange[0];
        soundRef.current?.playWarp(height / 100);
        setStatusBanner(
          `Bending ${name} (${height}% height) — squish further to collapse.`,
        );
      }
      renderFrame(result.world, {
        skipIndex: columnIndex,
        isSkippedHeld: result.outcome === "collapsed",
        syncHudNow: true,
      });
      return true;
    },
    [renderFrame],
  );

  const onColumnCommit = React.useCallback(() => {
    spentColumnRef.current = null;
    renderFrame(worldRef.current, { syncHudNow: true });
  }, [renderFrame]);

  function move(
    forward: number,
    strafe: number,
    turn: number,
    options: { isStep?: boolean; frameMs?: number } = {},
  ) {
    if (options.frameMs !== undefined) {
      const last = frameMsRef.current ?? options.frameMs;
      frameMsRef.current = last + (options.frameMs - last) * 0.2;
    }
    let next =
      turn !== 0 ? turnPlayer(worldRef.current, turn) : worldRef.current;
    let message: string | null = null;
    if (forward !== 0 || strafe !== 0) {
      const result = movePlayer(next, forward, strafe);
      next = result.world;
      if (result.moved) {
        soundRef.current?.playStep();
      } else if (options.isStep && result.bumped) {
        soundRef.current?.playBump();
      }
      if (result.escapedNow) {
        soundRef.current?.playVictory();
      } else if (result.pickedRelic) {
        soundRef.current?.playRelic();
      }
      message = describeMove(result);
      if (message) {
        setStatusBanner(message);
        announce(message);
      }
    }
    worldRef.current = next;
    renderFrame(next, { syncHudNow: options.isStep || message !== null });
  }

  function onSettle() {
    frameMsRef.current = null;
    renderFrame(worldRef.current, { syncHudNow: true });
  }

  function onResetWalls() {
    const restored = resetAllWarps(worldRef.current);
    worldRef.current = restored;
    soundRef.current?.playReset();
    setStatusBanner("All bent and collapsed walls snapped back to solid.");
    announce("All walls reset to solid");
    renderFrame(restored, { syncHudNow: true });
  }

  function onPlayAgain() {
    const fresh = createInitialWorld();
    worldRef.current = fresh;
    setStatusBanner("Fresh labyrinth loaded.");
    announce("Fresh labyrinth loaded.");
    renderFrame(fresh, { syncHudNow: true });
  }

  function onAnnounceView() {
    const frameColumns = frameColumnsRef.current;
    const center = frameColumns[Math.floor(frameColumns.length / 2)];
    const objective = nearestObjective(worldRef.current);
    const ahead = center
      ? `Facing ${center.materialName} at ${center.perpDist.toFixed(1)} meters, ${center.top - center.bottom} percent height${center.isWarped ? ", warped" : ""}.`
      : "Open corridor ahead.";
    const summary = `${ahead} Nearest target: ${objective.label}, ${objective.distance.toFixed(1)} meters ${objective.relativeDirection}.`;
    setStatusBanner(summary);
    announce(summary);
  }

  function onColumnsChange(next: ResolutionColumns) {
    setColumns(next);
    columnsRef.current = next;
    spentColumnRef.current = null;
    renderFrame(worldRef.current, { syncHudNow: true, columnCount: next });
    announce(`Resolution set to ${next} vertical sliders`);
  }

  function onMutedChange(next: boolean) {
    setIsMuted(next);
    soundRef.current?.setMuted(next);
    announce(next ? "Muted" : "Sound on");
  }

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

  return {
    columns,
    isMuted,
    world,
    relics,
    telemetry,
    frameMs,
    statusBanner,
    paintRef,
    frameColumnsRef,
    onColumnWarp,
    onColumnCommit,
    move,
    onSettle,
    onResetWalls,
    onPlayAgain,
    onAnnounceView,
    onColumnsChange,
    onMutedChange,
  };
}
