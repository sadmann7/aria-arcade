"use client";

import {
  announce,
  createController,
  prepareAnnouncements,
  type VirtualAnchor,
} from "@ui-sdk/core";
import * as React from "react";
import { flushSync } from "react-dom";

import type { BulletPopoverView } from "@/components/popover-hell/bullet-popover";
import type { ConstellationArenaController } from "@/components/popover-hell/constellation-arena";

import { registerPopoverHellWebMcp } from "@/lib/popover-hell/agent";
import { type AudioEngine, createAudioEngine } from "@/lib/popover-hell/audio";
import {
  type ArenaSize,
  createBestScore,
  createInitialGame,
  DEFAULT_ARENA_SIZE,
  type Direction,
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
} from "@/lib/popover-hell/engine";

interface UsePopoverHellGameOptions {
  seed?: number;
  initialState?: GameState;
}

export interface UiSnapshot {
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

const VALID_SIDES = new Set<PopoverSide>(["top", "right", "bottom", "left"]);

const EMPTY_ANCHOR_RECT = {
  x: 0,
  y: 0,
  width: 1,
  height: 1,
  left: 0,
  top: 0,
  right: 1,
  bottom: 1,
};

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

export function usePopoverHellGame({
  seed,
  initialState,
}: UsePopoverHellGameOptions) {
  const [arenaController] = React.useState(() =>
    createController<ConstellationArenaController>(),
  );
  const [bestScore] = React.useState(createBestScore);
  const best = React.useSyncExternalStore(
    bestScore.subscribe,
    bestScore.get,
    bestScore.getServer,
  );

  const [initialGame] = React.useState(
    () => initialState ?? createInitialGame(seed ?? 2026),
  );
  const [ui, setUi] = React.useState(() => toUiSnapshot(initialGame));
  const [isSoundOn, setIsSoundOn] = React.useState(true);
  const [activeElementId, setActiveElementId] = React.useState(
    initialGame.shipNodeId,
  );
  const [didBeatBest, setDidBeatBest] = React.useState(false);

  const seedRef = React.useRef(seed ?? 2026);
  const gameRef = React.useRef(initialGame);
  const arenaElRef = React.useRef<HTMLDivElement | null>(null);
  const bulletElsRef = React.useRef(new Map<number, HTMLDivElement>());
  const audioRef = React.useRef<AudioEngine | null>(null);

  const [slotAnchors] = React.useState<VirtualAnchor[]>(() =>
    Array.from({ length: MAX_BULLETS }, (_, slot) => ({
      getBoundingClientRect: () => {
        const arenaEl = arenaElRef.current;
        const bullet = gameRef.current.bullets[slot];
        if (!arenaEl || !bullet?.isActive) return EMPTY_ANCHOR_RECT;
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

  function commitGame(next: GameState) {
    gameRef.current = next;
    setUi(toUiSnapshot(next));
  }

  function getShipElement() {
    return (
      arenaElRef.current?.querySelector<HTMLElement>(
        `[data-node-id="${gameRef.current.shipNodeId}"]`,
      ) ?? null
    );
  }

  function unlockAudio() {
    if (isSoundOn) audioRef.current?.unlock();
  }

  function handleEvents(events: GameEvent[]) {
    const audio = isSoundOn ? audioRef.current : null;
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
          setDidBeatBest(event.score > bestScore.get() && event.score > 0);
          bestScore.record(event.score);
          announce(
            `Shields depleted! Game over. Score ${event.score}, wave ${event.wave}.`,
            { priority: "assertive" },
          );
          break;
        }
      }
    }
  }

  function launch() {
    const current = gameRef.current;
    const startNodeId =
      current.status === "ready" ? current.shipNodeId : START_NODE_ID;
    unlockAudio();
    if (seed === undefined) {
      seedRef.current = Date.now() & 0x7fffffff;
    }
    const next = startRun(
      seedRef.current,
      readArenaSize(arenaElRef.current),
      startNodeId,
    );
    flushSync(() => {
      setDidBeatBest(false);
      setActiveElementId(next.shipNodeId);
      commitGame(next);
    });
    getShipElement()?.focus();
    announce(
      `Wave 1 started. Ship at Node ${next.shipNodeId}. Energy core at Node ${next.coreNodeId}.`,
    );
  }

  function reset() {
    const next = createInitialGame(seedRef.current, START_NODE_ID);
    setDidBeatBest(false);
    setActiveElementId(next.shipNodeId);
    commitGame(next);
  }

  function pause() {
    const current = gameRef.current;
    if (current.status !== "playing") return;
    commitGame({ ...current, status: "paused" });
    announce("Paused. Press Escape or Resume to continue.");
  }

  function resume() {
    const current = gameRef.current;
    if (current.status !== "paused") return;
    unlockAudio();
    flushSync(() => commitGame({ ...current, status: "playing" }));
    getShipElement()?.focus();
    announce(`Resumed at Node ${current.shipNodeId}.`);
  }

  function fireEmp() {
    const current = gameRef.current;
    if (current.status !== "playing" || current.empCharge < 100) return;
    const result = triggerEmpPulse(current, readArenaSize(arenaElRef.current));
    if (result.events.length === 0) return;
    getShipElement()?.focus();
    commitGame(result.state);
    handleEvents(result.events);
  }

  function onNodeFocus(nodeId: string) {
    const current = gameRef.current;
    if (current.status === "paused" || current.status === "over") return;
    setActiveElementId(nodeId);
    if (current.shipNodeId === nodeId) return;
    const result = moveShipToNode(
      current,
      nodeId,
      readArenaSize(arenaElRef.current),
    );
    commitGame(result.state);
    handleEvents(result.events);
  }

  function onLaunchKey() {
    if (gameRef.current.status === "ready") launch();
  }

  function onPadDirection(direction: Direction) {
    const status = gameRef.current.status;
    if (status === "paused" || status === "over") return;
    if (status === "ready") launch();
    arenaController.moveDirection(direction);
  }

  function onSoundChange(pressed: boolean) {
    setIsSoundOn(pressed);
    if (pressed) audioRef.current?.unlock();
    announce(pressed ? "Sound on." : "Sound muted.");
  }

  function onBulletElement(slot: number, el: HTMLDivElement | null) {
    if (el) {
      bulletElsRef.current.set(slot, el);
    } else {
      bulletElsRef.current.delete(slot);
    }
  }

  const onFrameEvents = React.useEffectEvent(handleEvents);

  const onWindowKeyDown = React.useEffectEvent((event: KeyboardEvent) => {
    if (event.key !== "Escape") return;
    const status = gameRef.current.status;
    if (status === "playing") {
      event.preventDefault();
      pause();
    } else if (status === "paused") {
      event.preventDefault();
      resume();
    }
  });

  const onVisibilityChange = React.useEffectEvent(() => {
    if (document.hidden) pause();
  });

  React.useEffect(() => {
    prepareAnnouncements(document);
    const engine = createAudioEngine();
    audioRef.current = engine;
    const unregisterAgent = registerPopoverHellWebMcp();
    function handleKeyDown(event: KeyboardEvent) {
      onWindowKeyDown(event);
    }
    function handleVisibilityChange() {
      onVisibilityChange();
    }
    window.addEventListener("keydown", handleKeyDown);
    document.addEventListener("visibilitychange", handleVisibilityChange);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      unregisterAgent();
      engine.dispose();
      audioRef.current = null;
    };
  }, []);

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
        const prev = current.bullets[idx];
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
        result.state.status !== current.status ||
        current.invulnMs > 0 !== result.state.invulnMs > 0 ||
        current.shakeMs > 0 !== result.state.shakeMs > 0 ||
        now - lastUiSync >= 66;

      if (needsImmediateSync) {
        lastUiSync = now;
        setUi(toUiSnapshot(result.state));
      }

      if (result.events.length > 0) {
        onFrameEvents(result.events);
      }

      if (result.state.status === "playing") {
        rafId = window.requestAnimationFrame(tickFrame);
      }
    }

    rafId = window.requestAnimationFrame(tickFrame);
    return () => {
      window.cancelAnimationFrame(rafId);
    };
  }, [ui.status]);

  return {
    ui,
    best,
    didBeatBest,
    activeElementId,
    isSoundOn,
    arenaController,
    arenaElRef,
    slotAnchors,
    getShipElement,
    launch,
    reset,
    pause,
    resume,
    fireEmp,
    onNodeFocus,
    onLaunchKey,
    onPadDirection,
    onSoundChange,
    onBulletElement,
  };
}
