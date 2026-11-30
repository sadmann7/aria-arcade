"use client";

import {
  announce,
  prepareAnnouncements,
  type VirtualAnchor,
} from "@ui-sdk/core";
import {
  AlertDialog,
  AlertDialogBackdrop,
  AlertDialogClose,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogTitle,
} from "@ui-sdk/react/alert-dialog";
import { Button } from "@ui-sdk/react/button";
import { Toggle } from "@ui-sdk/react/toggle";
import { Toolbar, ToolbarButton } from "@ui-sdk/react/toolbar";
import Link from "next/link";
import * as React from "react";

import { hasWebMcp, registerPopoverHellWebMcp } from "@/lib/popover-hell/agent";
import { type AudioEngine, createAudioEngine } from "@/lib/popover-hell/audio";
import {
  type ArenaSize,
  CORES_PER_WAVE,
  createBestScore,
  createInitialGame,
  DEFAULT_ARENA_SIZE,
  type Direction,
  formatSurvivalTime,
  type GameEvent,
  type GameState,
  type LiveRect,
  MAX_BULLETS,
  moveShipToNode,
  type PopoverSide,
  START_NODE_ID,
  startRun,
  stepGame,
  triggerEmpPulse,
  WAYPOINT_BY_ID,
  WAYPOINT_EDGES,
  WAYPOINTS,
} from "@/lib/popover-hell/engine";

import { BulletPopover, type BulletPopoverView } from "./bullet-popover";
import {
  ConstellationArena,
  createConstellationArenaController,
  WaypointButton,
} from "./constellation-arena";

interface PopoverHellProps {
  seed?: number;
  initialState?: GameState;
}

interface UiSnapshot {
  status: GameState["status"];
  shipNodeId: string;
  shipHeading: Direction;
  wake: GameState["wake"];
  coreNodeId: string;
  shields: number;
  maxShields: number;
  isInvuln: boolean;
  isShaking: boolean;
  score: number;
  wave: number;
  cores: number;
  grazes: number;
  flips: number;
  empCharge: number;
  elapsedMs: number;
  sparks: GameState["sparks"];
  empRing: GameState["empRing"];
  bullets: BulletPopoverView[];
}

const PAD_DIRECTIONS: {
  direction: Direction;
  label: string;
  glyph: string;
  gridArea: string;
}[] = [
  {
    direction: "up",
    label: "Move up",
    glyph: "↑",
    gridArea: "col-start-2 row-start-1",
  },
  {
    direction: "left",
    label: "Move left",
    glyph: "←",
    gridArea: "col-start-1 row-start-2",
  },
  {
    direction: "down",
    label: "Move down",
    glyph: "↓",
    gridArea: "col-start-2 row-start-2",
  },
  {
    direction: "right",
    label: "Move right",
    glyph: "→",
    gridArea: "col-start-3 row-start-2",
  },
];

const HEADING_ROTATION: Record<Direction, string> = {
  up: "rotate-0",
  right: "rotate-90",
  down: "rotate-180",
  left: "-rotate-90",
};

const VALID_SIDES = new Set<PopoverSide>(["top", "right", "bottom", "left"]);

function subscribeToNothing() {
  return () => {};
}

function toUiSnapshot(state: GameState): UiSnapshot {
  return {
    status: state.status,
    shipNodeId: state.shipNodeId,
    shipHeading: state.shipHeading,
    wake: state.wake,
    coreNodeId: state.coreNodeId,
    shields: state.shields,
    maxShields: state.maxShields,
    isInvuln: state.invulnMs > 0,
    isShaking: state.shakeMs > 0,
    score: state.score,
    wave: state.wave,
    cores: state.cores,
    grazes: state.grazes,
    flips: state.flips,
    empCharge: state.empCharge,
    elapsedMs: state.elapsedMs,
    sparks: state.sparks,
    empRing: state.empRing,
    bullets: state.bullets.map((bullet) => ({
      slot: bullet.slot,
      isActive: bullet.isActive,
      kind: bullet.kind,
      side: bullet.side,
      width: bullet.width,
      height: bullet.height,
      isFlashing: bullet.flipFlashMs > 0,
      bounces: bullet.bounces,
    })),
  };
}

function toArenaLocalRect(box: DOMRect, arenaBox: DOMRect): LiveRect {
  return {
    left: box.left - arenaBox.left,
    top: box.top - arenaBox.top,
    right: box.right - arenaBox.left,
    bottom: box.bottom - arenaBox.top,
    width: box.width,
    height: box.height,
  };
}

function readArenaSize(arenaEl: HTMLElement | null): ArenaSize {
  if (!arenaEl) return DEFAULT_ARENA_SIZE;
  const box = arenaEl.getBoundingClientRect();
  if (box.width > 120 && box.height > 120) {
    return { width: box.width, height: box.height };
  }
  return DEFAULT_ARENA_SIZE;
}

export function PopoverHell({ seed, initialState }: PopoverHellProps) {
  const [arenaController] = React.useState(createConstellationArenaController);
  const [bestScore] = React.useState(createBestScore);
  const best = React.useSyncExternalStore(
    bestScore.subscribe,
    bestScore.get,
    bestScore.getServer,
  );
  const isWebMcpReady = React.useSyncExternalStore(
    subscribeToNothing,
    hasWebMcp,
    () => false,
  );

  const [isSoundOn, setIsSoundOn] = React.useState(true);
  const isSoundOnRef = React.useRef(true);
  const [activeElementId, setActiveElementId] = React.useState<string>(
    initialState?.shipNodeId ?? START_NODE_ID,
  );
  const [didBeatBest, setDidBeatBest] = React.useState(false);

  const initialSeed = seed ?? 2026;
  const seedRef = React.useRef(initialSeed);
  const gameRef = React.useRef<GameState>(
    initialState ?? createInitialGame(initialSeed),
  );
  const [ui, setUi] = React.useState<UiSnapshot>(() =>
    toUiSnapshot(initialState ?? createInitialGame(initialSeed)),
  );

  const arenaElRef = React.useRef<HTMLDivElement | null>(null);
  const bulletElsRef = React.useRef<Map<number, HTMLDivElement>>(new Map());
  const resumeButtonRef = React.useRef<HTMLButtonElement | null>(null);
  const audioRef = React.useRef<AudioEngine | null>(null);
  const handledEscapeRef = React.useRef<Event | null>(null);
  const handledFocusIdRef = React.useRef(0);
  const [focusRequest, setFocusRequest] = React.useState<{
    id: number;
    target: { kind: "resume" } | { kind: "node"; nodeId: string };
  } | null>(null);

  const [slotAnchors] = React.useState<VirtualAnchor[]>(() =>
    Array.from({ length: MAX_BULLETS }, (_, slot) => ({
      getBoundingClientRect: () => {
        const arenaEl = arenaElRef.current;
        const bullet = gameRef.current.bullets[slot];
        if (!arenaEl || !bullet || !bullet.isActive) {
          return {
            x: 0,
            y: 0,
            width: 1,
            height: 1,
            left: 0,
            top: 0,
            right: 1,
            bottom: 1,
          };
        }
        const arenaBox = arenaEl.getBoundingClientRect();
        const cx = arenaBox.left + bullet.x;
        const cy = arenaBox.top + bullet.y;
        return {
          x: cx - 1,
          y: cy - 1,
          width: 2,
          height: 2,
          left: cx - 1,
          top: cy - 1,
          right: cx + 1,
          bottom: cy + 1,
        };
      },
    })),
  );

  const commitGame = React.useCallback((next: GameState) => {
    gameRef.current = next;
    setUi(toUiSnapshot(next));
  }, []);

  const flushPendingFocus = React.useCallback(
    (
      status: GameState["status"],
      request: {
        id: number;
        target: { kind: "resume" } | { kind: "node"; nodeId: string };
      } | null,
    ) => {
      if (!request || handledFocusIdRef.current === request.id) return;
      if (request.target.kind === "resume") {
        if (status !== "paused") return;
        const button = resumeButtonRef.current;
        if (!button) return;
        button.focus();
        if (document.activeElement === button) {
          handledFocusIdRef.current = request.id;
        }
        return;
      }
      if (status === "paused" || status === "over") return;
      arenaController.focusNode(request.target.nodeId);
      const focusedId =
        document.activeElement instanceof HTMLElement
          ? document.activeElement.dataset.nodeId
          : undefined;
      if (focusedId === request.target.nodeId) {
        handledFocusIdRef.current = request.id;
      }
    },
    [arenaController],
  );

  const requestFocus = React.useCallback(
    (target: { kind: "resume" } | { kind: "node"; nodeId: string }) => {
      setFocusRequest((prev) => ({ id: (prev?.id ?? 0) + 1, target }));
    },
    [],
  );

  React.useEffect(() => {
    flushPendingFocus(ui.status, focusRequest);
  }, [ui.status, focusRequest, flushPendingFocus]);

  const handleEvents = React.useCallback(
    (events: GameEvent[]) => {
      const audio = audioRef.current;
      const hasCoreWaveAnnouncement = events.some(
        (event) => event.type === "core" && event.didWaveAdvance,
      );
      for (const event of events) {
        switch (event.type) {
          case "teleport":
            audio?.playTeleport();
            break;
          case "core": {
            audio?.playCorePickup();
            const parts = [`Core collected! Score ${event.score}.`];
            if (event.didWaveAdvance) {
              parts.push(`Wave ${event.wave} engaged.`);
            }
            if (event.empReady) {
              parts.push("EMP ready, press Space.");
            }
            parts.push(`Next core at Node ${event.nextCoreNodeId}.`);
            announce(parts.join(" "));
            break;
          }
          case "wave":
            audio?.playWaveUp();
            if (!hasCoreWaveAnnouncement) {
              announce(`Wave ${event.wave} engaged.`);
            }
            break;
          case "ricochet":
            audio?.playRicochet();
            break;
          case "graze":
            audio?.playGraze();
            break;
          case "hit":
            audio?.playHit();
            if (event.shields > 0) {
              announce(
                `Shield hit! ${event.shields} ${event.shields === 1 ? "shield" : "shields"} remaining.`,
                { priority: "assertive" },
              );
            }
            break;
          case "emp":
            audio?.playEmp();
            announce(
              `EMP blast! ${event.cleared} ${event.cleared === 1 ? "hazard" : "hazards"} cleared for ${event.bonus} bonus points.`,
            );
            break;
          case "gameover": {
            audio?.playGameOver();
            const prevBest = bestScore.get();
            setDidBeatBest(event.score > prevBest && event.score > 0);
            bestScore.record(event.score);
            announce(
              `Shields depleted! Game over. Score ${event.score}, wave ${event.wave}.`,
              { priority: "assertive" },
            );
            break;
          }
        }
      }
    },
    [bestScore],
  );

  const startFreshRun = React.useCallback(
    (startNodeId: string) => {
      audioRef.current?.unlock();
      if (seed === undefined) {
        seedRef.current = Date.now() & 0x7fffffff;
      }
      const arena = readArenaSize(arenaElRef.current);
      const next = startRun(seedRef.current, arena, startNodeId);
      setDidBeatBest(false);
      commitGame(next);
      setActiveElementId(next.shipNodeId);
      requestFocus({ kind: "node", nodeId: next.shipNodeId });
      announce(
        `Wave 1 started. Ship at Node ${next.shipNodeId}. Energy core at Node ${next.coreNodeId}.`,
      );
    },
    [commitGame, requestFocus, seed],
  );

  const launchFromReady = React.useCallback(() => {
    const startNodeId =
      gameRef.current.status === "ready"
        ? gameRef.current.shipNodeId
        : START_NODE_ID;
    startFreshRun(startNodeId);
  }, [startFreshRun]);

  const restartFromCenter = React.useCallback(() => {
    startFreshRun(START_NODE_ID);
  }, [startFreshRun]);

  const pauseGame = React.useCallback(() => {
    const current = gameRef.current;
    if (current.status !== "playing") return;
    const next: GameState = { ...current, status: "paused" };
    commitGame(next);
    announce("Paused. Press Escape or Resume to continue.");
    requestFocus({ kind: "resume" });
  }, [commitGame, requestFocus]);

  const resumeGame = React.useCallback(() => {
    const current = gameRef.current;
    if (current.status !== "paused") return;
    audioRef.current?.unlock();
    const next: GameState = { ...current, status: "playing" };
    commitGame(next);
    announce(`Resumed at Node ${next.shipNodeId}.`);
    requestFocus({ kind: "node", nodeId: next.shipNodeId });
  }, [commitGame, requestFocus]);

  const fireEmp = React.useCallback(() => {
    const current = gameRef.current;
    if (current.status !== "playing" || current.empCharge < 100) return;
    const arena = readArenaSize(arenaElRef.current);
    const result = triggerEmpPulse(current, arena);
    if (result.events.length === 0) return;
    // Restore ship focus before the Fire EMP button disables and drops focus to body.
    arenaController.focusNode(current.shipNodeId);
    commitGame(result.state);
    handleEvents(result.events);
  }, [arenaController, commitGame, handleEvents]);

  const handleNodeFocus = React.useCallback(
    (nodeId: string) => {
      const current = gameRef.current;
      if (current.status === "paused" || current.status === "over") return;
      setActiveElementId(nodeId);
      if (current.shipNodeId === nodeId) return;
      const arena = readArenaSize(arenaElRef.current);
      const result = moveShipToNode(current, nodeId, arena);
      commitGame(result.state);
      handleEvents(result.events);
    },
    [commitGame, handleEvents],
  );

  const handleLaunchKey = React.useCallback(
    (_direction: Direction) => {
      if (gameRef.current.status === "ready") {
        audioRef.current?.unlock();
        if (seed === undefined) {
          seedRef.current = Date.now() & 0x7fffffff;
        }
        const arena = readArenaSize(arenaElRef.current);
        const next = startRun(
          seedRef.current,
          arena,
          gameRef.current.shipNodeId,
        );
        commitGame(next);
        announce(
          `Wave 1 started. Ship at Node ${next.shipNodeId}. Energy core at Node ${next.coreNodeId}.`,
        );
      }
    },
    [commitGame, seed],
  );

  const handlePadDirection = React.useCallback(
    (direction: Direction) => {
      const current = gameRef.current;
      if (current.status === "paused" || current.status === "over") return;
      audioRef.current?.unlock();
      if (current.status === "ready") {
        if (seed === undefined) {
          seedRef.current = Date.now() & 0x7fffffff;
        }
        const arena = readArenaSize(arenaElRef.current);
        const next = startRun(seedRef.current, arena, current.shipNodeId);
        commitGame(next);
        announce(
          `Wave 1 started. Ship at Node ${next.shipNodeId}. Energy core at Node ${next.coreNodeId}.`,
        );
      }
      arenaController.moveDirection(direction);
    },
    [arenaController, commitGame, seed],
  );

  const handleContentElement = React.useCallback(
    (slot: number, el: HTMLDivElement | null) => {
      if (el) {
        bulletElsRef.current.set(slot, el);
      } else {
        bulletElsRef.current.delete(slot);
      }
    },
    [],
  );

  const handleSoundChange = React.useCallback((pressed: boolean) => {
    isSoundOnRef.current = pressed;
    setIsSoundOn(pressed);
    if (pressed) {
      audioRef.current?.unlock();
    }
    announce(pressed ? "Sound on." : "Sound muted.");
  }, []);

  React.useEffect(() => {
    prepareAnnouncements(document);
    const engine = createAudioEngine(() => isSoundOnRef.current);
    audioRef.current = engine;
    const unregisterAgent = registerPopoverHellWebMcp();
    return () => {
      unregisterAgent();
      engine.dispose();
      audioRef.current = null;
    };
  }, []);

  const handleEscapeEvent = React.useCallback(
    (event?: Event) => {
      if (event && handledEscapeRef.current === event) return;
      if (event) handledEscapeRef.current = event;
      const status = gameRef.current.status;
      if (status === "playing") {
        pauseGame();
      } else if (status === "paused") {
        resumeGame();
      }
    },
    [pauseGame, resumeGame],
  );

  React.useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      const status = gameRef.current.status;
      if (status === "playing" || status === "paused") {
        event.preventDefault();
        handleEscapeEvent(event);
      }
    }
    function onVisibilityChange() {
      if (document.hidden && gameRef.current.status === "playing") {
        pauseGame();
      }
    }
    window.addEventListener("keydown", onKeyDown);
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [handleEscapeEvent, pauseGame]);

  React.useEffect(() => {
    if (ui.status !== "playing") return;
    let rafId = 0;
    let lastTime = performance.now();
    let lastUiSync = lastTime;

    function tickFrame(now: number) {
      const dt = now - lastTime;
      lastTime = now;
      const current = gameRef.current;
      if (current.status !== "playing") return;

      const arenaEl = arenaElRef.current;
      const arenaBox = arenaEl?.getBoundingClientRect() ?? null;
      const hasMeasuredArena =
        arenaBox !== null && arenaBox.width > 120 && arenaBox.height > 120;
      const arena: ArenaSize = hasMeasuredArena
        ? { width: arenaBox.width, height: arenaBox.height }
        : DEFAULT_ARENA_SIZE;
      const activeEl = document.activeElement;
      let shipRectOverride: LiveRect | null = null;
      if (
        hasMeasuredArena &&
        activeEl instanceof HTMLElement &&
        activeEl.dataset.nodeId &&
        arenaEl?.contains(activeEl)
      ) {
        const box = activeEl.getBoundingClientRect();
        if (box.width > 0 && box.height > 0) {
          shipRectOverride = toArenaLocalRect(box, arenaBox);
        }
      }

      const bulletRects = new Map<number, LiveRect>();
      const observedSides = new Map<number, PopoverSide>();
      for (const [slot, el] of bulletElsRef.current.entries()) {
        if (hasMeasuredArena) {
          const box = el.getBoundingClientRect();
          if (box.width > 0 && box.height > 0) {
            bulletRects.set(slot, toArenaLocalRect(box, arenaBox));
          }
        }
        const domSide = el.getAttribute("data-side") as PopoverSide | null;
        if (domSide && VALID_SIDES.has(domSide)) {
          observedSides.set(slot, domSide);
        }
      }

      const prevState = current;
      const result = stepGame(
        current,
        dt,
        arena,
        shipRectOverride,
        bulletRects.size > 0 ? bulletRects : undefined,
        observedSides.size > 0 ? observedSides : undefined,
      );
      gameRef.current = result.state;

      const hasFlashTransition = result.state.bullets.some((bullet, idx) => {
        const prev = prevState.bullets[idx];
        return (
          prev &&
          (prev.isActive !== bullet.isActive ||
            prev.side !== bullet.side ||
            prev.flipFlashMs > 0 !== bullet.flipFlashMs > 0)
        );
      });

      const needsImmediateSync =
        result.events.length > 0 ||
        hasFlashTransition ||
        result.state.status !== prevState.status ||
        prevState.invulnMs > 0 !== result.state.invulnMs > 0 ||
        prevState.shakeMs > 0 !== result.state.shakeMs > 0 ||
        now - lastUiSync >= 66;

      if (needsImmediateSync) {
        lastUiSync = now;
        setUi(toUiSnapshot(result.state));
      }

      if (result.events.length > 0) {
        handleEvents(result.events);
      }

      if (result.state.status === "playing") {
        rafId = window.requestAnimationFrame(tickFrame);
      }
    }

    rafId = window.requestAnimationFrame(tickFrame);
    return () => {
      window.cancelAnimationFrame(rafId);
    };
  }, [ui.status, handleEvents]);

  const activeBulletsCount = ui.bullets.filter(
    (bullet) => bullet.isActive,
  ).length;
  const coresIntoWave = ui.cores % CORES_PER_WAVE;
  const isRunActive = ui.status === "playing" || ui.status === "paused";
  const isArenaLocked = ui.status === "paused" || ui.status === "over";
  const isEmpReady = ui.status === "playing" && ui.empCharge >= 100;
  const activeNode = WAYPOINT_BY_ID.get(ui.shipNodeId);

  return (
    <div className="min-h-dvh overflow-x-clip">
      <a
        href="#arena-controls"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-control focus:bg-primary focus:px-3 focus:py-2 focus:font-ui focus:text-sm focus:font-semibold focus:text-primary-foreground"
      >
        Skip arena to controls
      </a>

      <main className="mx-auto flex w-full max-w-5xl flex-col gap-3.5 px-4 py-4 sm:gap-4 sm:px-6 sm:py-5">
        <header className="flex flex-col gap-1.5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <Link
              href="/"
              className="w-fit font-ui text-sm leading-5 text-muted-foreground hover:text-foreground"
            >
              <span aria-hidden="true">←</span> Back to gallery
            </Link>
            <p className="font-mono text-xs leading-4 tracking-[0.12em] text-primary uppercase">
              spatialMove() · Top-Layer Popovers · Modal AlertDialog
            </p>
          </div>
          <h1 className="font-display text-3xl leading-tight tracking-[-0.04em] sm:text-4xl">
            Popover Bullet Hell
          </h1>
          <p className="max-w-[74ch] font-ui text-sm leading-5 text-pretty text-secondary-foreground">
            Your ship is real browser focus (
            <code className="font-mono text-xs text-ring">
              document.activeElement
            </code>
            ), teleporting across 30 constellation nodes via{" "}
            <code className="font-mono text-xs text-ring">spatialMove()</code>.
            Every projectile is a live top-layer{" "}
            <code className="font-mono text-xs text-ring">{"<Popover>"}</code>{" "}
            riding a moving anchor. Zero shields opens a modal{" "}
            <code className="font-mono text-xs text-ring">
              {"<AlertDialog>"}
            </code>{" "}
            that traps focus.
          </p>
        </header>

        <section
          aria-label="Flight telemetry"
          className="silk-glass grid grid-cols-3 gap-2.5 rounded-card p-2.5 sm:grid-cols-6 sm:gap-4 sm:px-4 sm:py-3"
        >
          <div className="flex flex-col gap-0.5">
            <span className="font-mono text-[10px] tracking-[0.08em] whitespace-nowrap text-muted-foreground uppercase sm:text-[11px] sm:tracking-[0.1em]">
              activeElement
            </span>
            <span
              data-testid="telemetry-active-node"
              className="font-mono text-sm font-semibold text-ring tabular-nums sm:text-base"
            >
              Node {activeElementId}
            </span>
          </div>

          <div className="flex flex-col gap-1">
            <span className="font-mono text-[10px] tracking-[0.08em] whitespace-nowrap text-muted-foreground uppercase sm:text-[11px] sm:tracking-[0.1em]">
              Shields
            </span>
            <div
              role="meter"
              aria-label="Shields"
              aria-valuemin={0}
              aria-valuemax={ui.maxShields}
              aria-valuenow={ui.shields}
              aria-valuetext={`${ui.shields} of ${ui.maxShields} shields remaining`}
              data-testid="telemetry-shields"
              className="flex items-center gap-1.5 pt-0.5"
            >
              {Array.from({ length: ui.maxShields }, (_, index) => {
                const isIntact = index < ui.shields;
                return (
                  <span
                    key={index}
                    aria-hidden="true"
                    data-intact={isIntact ? "" : undefined}
                    className="h-3.5 w-6 rounded-[2px] border border-primary/40 bg-muted transition-colors data-intact:border-ring data-intact:bg-primary data-intact:shadow-[0_0_10px_rgba(201,169,106,0.65)]"
                  />
                );
              })}
            </div>
          </div>

          <div className="flex flex-col gap-0.5">
            <span className="font-mono text-[10px] tracking-[0.08em] whitespace-nowrap text-muted-foreground uppercase sm:text-[11px] sm:tracking-[0.1em]">
              Score · Best
            </span>
            <span
              data-testid="telemetry-score"
              className="font-mono text-sm font-semibold text-foreground tabular-nums sm:text-base"
            >
              {ui.score}{" "}
              <span className="text-xs font-normal text-muted-foreground">
                / {Math.max(best, ui.score)}
              </span>
            </span>
          </div>

          <div className="flex flex-col gap-0.5">
            <span className="font-mono text-[10px] tracking-[0.08em] whitespace-nowrap text-muted-foreground uppercase sm:text-[11px] sm:tracking-[0.1em]">
              Wave · Cores
            </span>
            <span
              data-testid="telemetry-wave"
              className="font-mono text-sm font-semibold text-foreground tabular-nums sm:text-base"
            >
              W{ui.wave}{" "}
              <span className="text-xs font-normal text-muted-foreground">
                ({coresIntoWave}/{CORES_PER_WAVE})
              </span>
            </span>
          </div>

          <div className="flex flex-col gap-0.5">
            <span className="font-mono text-[10px] tracking-[0.08em] whitespace-nowrap text-muted-foreground uppercase sm:text-[11px] sm:tracking-[0.1em]">
              Grazes · Flips
            </span>
            <span
              data-testid="telemetry-grazes"
              className="font-mono text-sm font-semibold text-foreground tabular-nums sm:text-base"
            >
              {ui.grazes}{" "}
              <span className="text-xs font-normal text-muted-foreground">
                · {ui.flips}
              </span>
            </span>
          </div>

          <div className="flex flex-col gap-1">
            <div className="flex items-center justify-between font-mono text-[10px] tracking-[0.08em] whitespace-nowrap uppercase sm:text-[11px] sm:tracking-[0.1em]">
              <span
                className={
                  isEmpReady
                    ? "font-semibold text-[#38bdf8]"
                    : "text-muted-foreground"
                }
              >
                {isEmpReady ? "EMP READY" : "EMP"}
              </span>
              <span className="text-foreground tabular-nums">
                {Math.round(ui.empCharge)}%
              </span>
            </div>
            <div className="h-2.5 w-full overflow-hidden rounded-[2px] border border-border bg-muted">
              <div
                style={{ width: `${Math.min(100, Math.round(ui.empCharge))}%` }}
                className={[
                  "h-full transition-[width] duration-150",
                  isEmpReady
                    ? "bg-[#38bdf8] shadow-[0_0_12px_rgba(56,189,248,0.85)]"
                    : "bg-primary",
                ].join(" ")}
              />
            </div>
          </div>
        </section>

        <div
          ref={arenaElRef}
          data-status={ui.status}
          data-shaking={ui.isShaking ? "" : undefined}
          className={[
            "silk-stage relative h-[310px] w-full overflow-hidden rounded-stage sm:h-[420px]",
            "bg-[radial-gradient(ellipse_at_50%_42%,#241b2e_0%,#141016_48%,#0d0b0a_100%)]",
            ui.isShaking
              ? "translate-x-1 -translate-y-0.5 border-destructive/80"
              : "",
          ].join(" ")}
        >
          <svg
            aria-hidden="true"
            viewBox="0 0 1000 600"
            preserveAspectRatio="none"
            className="pointer-events-none absolute inset-0 size-full"
          >
            {WAYPOINT_EDGES.map((edge) => (
              <line
                key={edge.id}
                x1={edge.from.nx * 1000}
                y1={edge.from.ny * 600}
                x2={edge.to.nx * 1000}
                y2={edge.to.ny * 600}
                stroke="#c9a96a"
                strokeOpacity="0.12"
                strokeWidth="1.2"
              />
            ))}

            {ui.wake.length >= 2 &&
              ui.wake.slice(1).map((point, idx) => {
                const prev = ui.wake[idx];
                if (!prev) return null;
                const opacity = (idx + 1) / ui.wake.length;
                return (
                  <g key={`${prev.nodeId}-${point.nodeId}-${idx}`}>
                    <line
                      x1={prev.nx * 1000}
                      y1={prev.ny * 600}
                      x2={point.nx * 1000}
                      y2={point.ny * 600}
                      stroke="#38bdf8"
                      strokeOpacity={opacity * 0.55}
                      strokeWidth={4 + opacity * 4}
                      strokeLinecap="round"
                    />
                    <line
                      x1={prev.nx * 1000}
                      y1={prev.ny * 600}
                      x2={point.nx * 1000}
                      y2={point.ny * 600}
                      stroke="#e6cf9a"
                      strokeOpacity={opacity * 0.92}
                      strokeWidth={1.5 + opacity * 1.5}
                      strokeLinecap="round"
                    />
                    <circle
                      cx={prev.nx * 1000}
                      cy={prev.ny * 600}
                      r={7 + opacity * 3}
                      fill="none"
                      stroke="#38bdf8"
                      strokeOpacity={opacity * 0.65}
                      strokeWidth="1.8"
                    />
                  </g>
                );
              })}
          </svg>

          <div
            aria-hidden="true"
            className="pointer-events-none absolute top-2.5 right-3 left-3 z-10 flex items-center justify-between font-mono text-[11px] tracking-[0.08em] text-muted-foreground"
          >
            <span>
              TOP-LAYER POPOVERS:{" "}
              <strong className="text-foreground tabular-nums">
                {ui.status === "playing" ? activeBulletsCount : 0}
              </strong>
            </span>
            <span>
              TARGET CORE:{" "}
              <strong className="text-[#34d399]">Node {ui.coreNodeId}</strong>
            </span>
            <span className="hidden tabular-nums sm:inline">
              TIME {formatSurvivalTime(ui.elapsedMs)}
            </span>
          </div>

          <ConstellationArena
            aria-label="Constellation arena"
            activeNodeId={ui.shipNodeId}
            isDisabled={isArenaLocked}
            inert={isArenaLocked}
            controller={arenaController}
            onNodeFocus={handleNodeFocus}
            onLaunchKey={handleLaunchKey}
            onEmpKey={fireEmp}
            className="relative size-full"
          >
            {WAYPOINTS.map((node) => {
              const isShip = node.id === ui.shipNodeId;
              const isCore = node.id === ui.coreNodeId;
              return (
                <WaypointButton
                  key={node.id}
                  value={node.id}
                  aria-label={
                    isShip && isCore
                      ? `${node.label}, ship active, energy core`
                      : isShip
                        ? `${node.label}, ship active`
                        : isCore
                          ? `${node.label}, energy core`
                          : node.label
                  }
                  data-ship={isShip ? "true" : undefined}
                  data-core={isCore ? "true" : undefined}
                  data-invuln={isShip && ui.isInvuln ? "true" : undefined}
                  style={{
                    left: `${node.nx * 100}%`,
                    top: `${node.ny * 100}%`,
                  }}
                  className={[
                    "group absolute z-10 flex size-8 -translate-x-1/2 -translate-y-1/2 touch-manipulation items-center justify-center rounded-full border font-mono text-[10px] transition-[transform,border-color,background-color,box-shadow] duration-100 outline-none select-none sm:size-11 sm:text-[11px]",
                    isShip
                      ? "z-20 scale-110 border-ring bg-[#1e1a12] text-ring shadow-[0_0_0_2px_var(--color-ring),0_0_26px_rgba(230,207,154,0.75)] focus:ring-2 focus:ring-[#38bdf8] focus:ring-offset-2 focus:ring-offset-[#120f0c] data-[invuln=true]:animate-pulse data-[invuln=true]:border-[#38bdf8]"
                      : isCore
                        ? "z-15 border-[#34d399] bg-[#0e261f] text-[#6ee7b7] shadow-[0_0_20px_rgba(52,211,153,0.65)] hover:scale-105"
                        : "border-primary/25 bg-[#17130f]/85 text-muted-foreground hover:border-primary/70 hover:text-foreground focus:border-ring focus:text-ring",
                  ].join(" ")}
                >
                  {isShip ? (
                    <span className="relative flex items-center justify-center">
                      <svg
                        aria-hidden="true"
                        viewBox="0 0 24 24"
                        className={`size-4 text-ring drop-shadow-[0_0_6px_rgba(230,207,154,0.9)] transition-transform duration-100 sm:size-5 ${HEADING_ROTATION[ui.shipHeading]}`}
                      >
                        <polygon
                          points="12,2 20,20 12,15.5 4,20"
                          fill="currentColor"
                        />
                      </svg>
                      <span
                        aria-hidden="true"
                        className="absolute -bottom-4 rounded-[2px] bg-[#0d0b0a]/90 px-1 font-mono text-[9px] leading-3 text-ring sm:-bottom-5"
                      >
                        {node.id}
                      </span>
                    </span>
                  ) : isCore ? (
                    <span className="relative flex flex-col items-center justify-center">
                      <span
                        aria-hidden="true"
                        className="size-3 rotate-45 border border-[#a7f3d0] bg-[#34d399] shadow-[0_0_10px_#34d399] sm:size-3.5"
                      />
                      <span
                        aria-hidden="true"
                        className="absolute -bottom-4 rounded-[2px] bg-[#0d0b0a]/90 px-1 font-mono text-[9px] leading-3 font-semibold text-[#6ee7b7] sm:-bottom-5"
                      >
                        CORE
                      </span>
                    </span>
                  ) : (
                    <span aria-hidden="true">{node.id}</span>
                  )}
                </WaypointButton>
              );
            })}
          </ConstellationArena>

          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 z-30 overflow-hidden"
          >
            {ui.empRing ? (
              <span
                style={{
                  left: `${ui.empRing.x}px`,
                  top: `${ui.empRing.y}px`,
                  width: `${Math.max(48, (1 - ui.empRing.ttlMs / ui.empRing.maxTtlMs) * ui.empRing.radius * 2)}px`,
                  height: `${Math.max(48, (1 - ui.empRing.ttlMs / ui.empRing.maxTtlMs) * ui.empRing.radius * 2)}px`,
                  opacity: ui.empRing.ttlMs / ui.empRing.maxTtlMs,
                }}
                className="absolute -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-[#38bdf8] bg-[#38bdf8]/12 shadow-[0_0_28px_rgba(56,189,248,0.65)]"
              />
            ) : null}
            {ui.sparks.map((spark) => (
              <span
                key={spark.id}
                style={{
                  left: `${spark.x}px`,
                  top: `${Math.max(24, spark.y - 26)}px`,
                  opacity: Math.max(0.2, spark.ttlMs / spark.maxTtlMs),
                }}
                className={[
                  "absolute -translate-x-1/2 -translate-y-1/2 rounded-[2px] border border-current/40 bg-[#0d0b0a]/90 px-1.5 py-0.5 font-mono text-[11px] font-bold tracking-wide whitespace-nowrap shadow-[0_2px_8px_rgba(0,0,0,0.9)]",
                  spark.tone === "core"
                    ? "text-[#34d399]"
                    : spark.tone === "emp"
                      ? "text-[#38bdf8]"
                      : spark.tone === "hit"
                        ? "text-destructive"
                        : "text-[#ffc23d]",
                ].join(" ")}
              >
                {spark.text}
              </span>
            ))}
          </div>

          {ui.status === "ready" ? (
            <div className="pointer-events-none absolute inset-x-0 bottom-3 z-25 flex justify-center px-3">
              <div className="silk-popup pointer-events-auto flex flex-wrap items-center justify-center gap-3 px-4 py-2.5 text-center">
                <p className="font-ui text-xs text-secondary-foreground sm:text-sm">
                  Ship locked on{" "}
                  <strong className="font-mono text-ring">
                    Node {activeNode?.id ?? START_NODE_ID}
                  </strong>
                  . Dodge top-layer{" "}
                  <strong className="text-foreground">{"<Popover>"}</strong>{" "}
                  projectiles &amp; grab green Energy Cores.
                </p>
                <Button
                  onClick={launchFromReady}
                  className="inline-flex h-9 items-center justify-center rounded-control bg-primary px-4 font-ui text-sm font-semibold text-primary-foreground hover:bg-ring"
                >
                  Launch run
                </Button>
              </div>
            </div>
          ) : null}

          {ui.status === "paused" ? (
            <div className="absolute inset-0 z-25 flex flex-col items-center justify-center gap-3 bg-background/80 p-4 text-center backdrop-blur-[2px]">
              <p className="font-display text-2xl tracking-[-0.03em] text-foreground">
                Run paused
              </p>
              <p className="max-w-sm font-ui text-sm text-secondary-foreground">
                Top-layer bullet popovers are hidden so nothing blocks the page.
                Press Escape or Resume to return to Node {ui.shipNodeId}.
              </p>
              <div className="flex flex-wrap items-center justify-center gap-2.5">
                <Button
                  ref={resumeButtonRef}
                  onClick={resumeGame}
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
          ) : null}

          <div data-agent-hidden="">
            {ui.bullets.map((bullet) => {
              const anchor = slotAnchors[bullet.slot];
              if (!anchor) return null;
              return (
                <BulletPopover
                  key={bullet.slot}
                  bullet={bullet}
                  isOpen={ui.status === "playing" && bullet.isActive}
                  anchor={anchor}
                  onContentElement={handleContentElement}
                  onEscapeAttempt={handleEscapeEvent}
                />
              );
            })}
          </div>
        </div>

        <section
          id="arena-controls"
          aria-label="Arena controls"
          className="flex items-start justify-between gap-3 sm:items-center sm:gap-4"
        >
          <div className="flex flex-wrap items-center gap-2 sm:gap-2.5">
            {ui.status === "ready" || ui.status === "over" ? (
              <Button
                onClick={launchFromReady}
                className="inline-flex h-9 items-center justify-center rounded-control bg-primary px-3.5 font-ui text-xs font-semibold text-primary-foreground hover:bg-ring sm:h-10 sm:px-4 sm:text-sm"
              >
                Start run
              </Button>
            ) : ui.status === "playing" ? (
              <Button
                onClick={pauseGame}
                className="silk-glass inline-flex h-9 items-center justify-center rounded-control px-3.5 font-ui text-xs font-medium text-foreground hover:border-primary/60 sm:h-10 sm:px-4 sm:text-sm"
              >
                Pause
              </Button>
            ) : null}

            <Button
              disabled={!isEmpReady}
              onMouseDown={(event) => event.preventDefault()}
              onClick={fireEmp}
              className="inline-flex h-9 items-center justify-center gap-1.5 rounded-control border border-[#38bdf8]/45 bg-[#0f2330] px-3 font-ui text-xs font-semibold text-[#7dd3fc] hover:border-[#38bdf8] disabled:cursor-not-allowed disabled:border-border disabled:bg-muted disabled:text-muted-foreground sm:h-10 sm:gap-2 sm:px-4 sm:text-sm"
            >
              Fire EMP
              <span
                aria-hidden="true"
                className="font-mono text-xs tabular-nums"
              >
                {Math.round(ui.empCharge)}%
              </span>
            </Button>

            <Button
              disabled={!isRunActive}
              data-agent-confirm={
                isRunActive
                  ? "Resets the active run, score, and wave."
                  : undefined
              }
              onClick={restartFromCenter}
              className="silk-glass inline-flex h-9 items-center justify-center rounded-control px-3 font-ui text-xs font-medium text-secondary-foreground hover:border-destructive/60 hover:text-foreground disabled:opacity-45 sm:h-10 sm:px-4 sm:text-sm"
            >
              Restart run
            </Button>

            <Toggle
              pressed={isSoundOn}
              onPressedChange={handleSoundChange}
              aria-label="Sound effects"
              className="silk-glass inline-flex h-9 items-center justify-center gap-1.5 rounded-control px-3 font-ui text-xs font-medium text-muted-foreground hover:text-foreground data-pressed:border-primary/50 data-pressed:text-foreground sm:h-10 sm:px-3.5 sm:text-sm"
            >
              Sound: {isSoundOn ? "On" : "Off"}
            </Toggle>
          </div>

          <Toolbar
            aria-label="Directional pad"
            className="grid shrink-0 touch-manipulation grid-cols-3 grid-rows-2 gap-1.5"
          >
            {PAD_DIRECTIONS.map((pad) => (
              <ToolbarButton
                key={pad.direction}
                aria-label={pad.label}
                disabled={isArenaLocked}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => handlePadDirection(pad.direction)}
                className={`${pad.gridArea} grid size-10 place-items-center rounded-control border border-border bg-muted font-mono text-base text-foreground select-none hover:border-primary/60 active:bg-primary active:text-primary-foreground data-disabled:cursor-not-allowed data-disabled:opacity-40 sm:size-11`}
              >
                <span aria-hidden="true">{pad.glyph}</span>
              </ToolbarButton>
            ))}
          </Toolbar>
        </section>

        <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-3 font-ui text-xs text-muted-foreground">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <span className="inline-flex items-center gap-1.5">
              <kbd className="silk-keycap">↑↓←→</kbd>
              <kbd className="silk-keycap">WASD</kbd>
              <span>spatialMove() jump</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <kbd className="silk-keycap">Space</kbd>
              <span>EMP blast</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <kbd className="silk-keycap">Esc</kbd>
              <span>Pause / Resume</span>
            </span>
          </div>
          <p className="font-mono text-[11px] text-faint-foreground">
            {isWebMcpReady
              ? "WebMCP & window.popoverHellAgent ready"
              : "window.popoverHellAgent ready"}
          </p>
        </footer>
      </main>

      <AlertDialog
        open={ui.status === "over"}
        onOpenChange={(next, details) => {
          if (next) return;
          if (details.returnValue === "play-again") {
            restartFromCenter();
          } else {
            const reset = createInitialGame(seedRef.current, START_NODE_ID);
            setDidBeatBest(false);
            commitGame(reset);
            setActiveElementId(reset.shipNodeId);
            requestFocus({ kind: "node", nodeId: reset.shipNodeId });
          }
        }}
        onOpenChangeComplete={(open) => {
          if (!open) flushPendingFocus(gameRef.current.status, focusRequest);
        }}
      >
        <AlertDialogBackdrop className="fixed inset-0 bg-black/75 backdrop-blur-xs" />
        <AlertDialogContent
          keepMounted
          initialFocus="[data-autofocus]"
          finalFocus="none"
          className="silk-popup fixed top-1/2 left-1/2 m-0 w-[min(92vw,440px)] -translate-x-1/2 -translate-y-1/2 rounded-sheet border-destructive/60 p-6 text-foreground"
        >
          <div className="flex flex-col gap-4">
            <div className="flex flex-col gap-1.5">
              <p className="font-mono text-xs tracking-[0.14em] text-destructive uppercase">
                Modal AlertDialog · Focus trapped
              </p>
              <AlertDialogTitle className="font-display text-3xl tracking-[-0.03em]">
                Shields depleted
              </AlertDialogTitle>
              <AlertDialogDescription className="font-ui text-sm leading-5 text-secondary-foreground">
                Your focus ship took three hits from top-layer Popover hazards.
                Keyboard focus is trapped inside this AlertDialog until you
                relaunch or leave.
              </AlertDialogDescription>
            </div>

            <dl className="grid grid-cols-2 gap-3 rounded-card border border-border bg-background/70 p-3.5 font-mono text-sm tabular-nums">
              <div className="flex flex-col gap-0.5">
                <dt className="text-[11px] text-muted-foreground uppercase">
                  Final score
                </dt>
                <dd className="text-lg font-semibold text-ring">
                  {ui.score}
                  {didBeatBest ? (
                    <span className="ml-2 rounded-[2px] bg-primary/20 px-1.5 py-0.5 text-[10px] text-ring">
                      NEW BEST
                    </span>
                  ) : null}
                </dd>
              </div>
              <div className="flex flex-col gap-0.5">
                <dt className="text-[11px] text-muted-foreground uppercase">
                  Survival time
                </dt>
                <dd className="text-lg font-semibold text-foreground">
                  {formatSurvivalTime(ui.elapsedMs)}
                </dd>
              </div>
              <div className="flex flex-col gap-0.5">
                <dt className="text-[11px] text-muted-foreground uppercase">
                  Wave reached
                </dt>
                <dd className="text-base font-semibold text-foreground">
                  Wave {ui.wave}
                </dd>
              </div>
              <div className="flex flex-col gap-0.5">
                <dt className="text-[11px] text-muted-foreground uppercase">
                  Cores · Grazes
                </dt>
                <dd className="text-base font-semibold text-foreground">
                  {ui.cores} · {ui.grazes}
                </dd>
              </div>
            </dl>

            <div className="flex flex-wrap items-center justify-end gap-2.5 pt-1">
              <AlertDialogClose
                render={<Link href="/" />}
                className="silk-glass inline-flex h-10 items-center justify-center rounded-control px-4 font-ui text-sm font-medium text-secondary-foreground hover:border-primary/60 hover:text-foreground"
              >
                Back to gallery
              </AlertDialogClose>
              <AlertDialogClose
                data-autofocus=""
                value="play-again"
                className="inline-flex h-10 items-center justify-center rounded-control bg-primary px-5 font-ui text-sm font-semibold text-primary-foreground hover:bg-ring"
              >
                Play again
              </AlertDialogClose>
            </div>
          </div>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
