"use client";

import type { VirtualAnchor } from "@ui-sdk/core";
import type { RefObject } from "react";

import type { UiSnapshot } from "@/hooks/popover-hell/use-popover-hell-game";

import {
  type Direction,
  formatSurvivalTime,
  type SparkEffect,
  WAYPOINT_EDGES,
  WAYPOINTS,
} from "@/lib/popover-hell/engine";

import { BulletPopover } from "./bullet-popover";
import {
  ConstellationArena,
  type ConstellationArenaController,
  WaypointButton,
} from "./constellation-arena";
import { PauseOverlay } from "./pause-overlay";

interface ArenaBoardProps {
  ui: UiSnapshot;
  arenaRef: RefObject<HTMLDivElement | null>;
  arenaController: ConstellationArenaController;
  slotAnchors: VirtualAnchor[];
  onNodeFocus: (nodeId: string) => void;
  onLaunchKey: () => void;
  onFireEmp: () => void;
  onResume: () => void;
  onBulletElement: (slot: number, el: HTMLDivElement | null) => void;
}

type NodeTone = "ship" | "core" | "idle";

const HEADING_ROTATION: Record<Direction, string> = {
  up: "rotate-0",
  right: "rotate-90",
  down: "rotate-180",
  left: "-rotate-90",
};

const NODE_TONE_CLASSES: Record<NodeTone, string> = {
  ship: "z-20 scale-110 border-ring bg-(--hell-ship-deep) text-ring shadow-[0_0_0_2px_var(--color-ring),0_0_26px_color-mix(in_srgb,var(--color-ring)_75%,transparent)] focus:ring-2 focus:ring-(--hell-sky) focus:ring-offset-2 focus:ring-offset-(--hell-ring-offset) data-invuln:animate-pulse data-invuln:border-(--hell-sky)",
  core: "z-15 border-(--hell-core) bg-(--hell-core-deep) text-(--hell-core-soft) shadow-[0_0_20px_color-mix(in_srgb,var(--hell-core)_65%,transparent)] hover:scale-105",
  idle: "border-primary/25 bg-card/85 text-muted-foreground hover:border-primary/70 hover:text-foreground focus:border-ring focus:text-ring",
};

const SPARK_TONE_CLASSES: Record<SparkEffect["tone"], string> = {
  core: "text-(--hell-core)",
  emp: "text-(--hell-sky)",
  hit: "text-destructive",
  graze: "text-(--hell-graze)",
};

function getNodeLabel(label: string, isShip: boolean, isCore: boolean) {
  if (isShip && isCore) return `${label}, ship active, energy core`;
  if (isShip) return `${label}, ship active`;
  if (isCore) return `${label}, energy core`;
  return label;
}

export function ArenaBoard({
  ui,
  arenaRef,
  arenaController,
  slotAnchors,
  onNodeFocus,
  onLaunchKey,
  onFireEmp,
  onResume,
  onBulletElement,
}: ArenaBoardProps) {
  const isArenaLocked = ui.status === "paused" || ui.status === "over";
  const activeBulletsCount = ui.bullets.filter(
    (bullet) => bullet.isActive,
  ).length;
  const empRingScale = ui.empRing
    ? Math.max(
        48,
        (1 - ui.empRing.ttlMs / ui.empRing.maxTtlMs) * ui.empRing.radius * 2,
      )
    : 0;

  return (
    <div
      ref={arenaRef}
      data-status={ui.status}
      data-shaking={ui.isShaking ? "" : undefined}
      className="silk-stage relative h-[310px] w-full overflow-hidden rounded-stage bg-[radial-gradient(ellipse_at_50%_42%,#241b2e_0%,#141016_48%,var(--color-background)_100%)] data-shaking:translate-x-1 data-shaking:-translate-y-0.5 data-shaking:border-destructive/80 sm:h-[420px]"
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
            className="stroke-primary"
            strokeOpacity="0.12"
            strokeWidth="1.2"
          />
        ))}

        {ui.wake.slice(1).map((point, idx) => {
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
                className="stroke-(--hell-sky)"
                strokeOpacity={opacity * 0.55}
                strokeWidth={4 + opacity * 4}
                strokeLinecap="round"
              />
              <line
                x1={prev.nx * 1000}
                y1={prev.ny * 600}
                x2={point.nx * 1000}
                y2={point.ny * 600}
                className="stroke-ring"
                strokeOpacity={opacity * 0.92}
                strokeWidth={1.5 + opacity * 1.5}
                strokeLinecap="round"
              />
              <circle
                cx={prev.nx * 1000}
                cy={prev.ny * 600}
                r={7 + opacity * 3}
                fill="none"
                className="stroke-(--hell-sky)"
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
          <strong className="text-(--hell-core)">Node {ui.coreNodeId}</strong>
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
        onNodeFocus={onNodeFocus}
        onLaunchKey={onLaunchKey}
        onEmpKey={onFireEmp}
        className="relative size-full"
      >
        {WAYPOINTS.map((node) => {
          const isShip = node.id === ui.shipNodeId;
          const isCore = node.id === ui.coreNodeId;
          const tone: NodeTone = isShip ? "ship" : isCore ? "core" : "idle";
          return (
            <WaypointButton
              key={node.id}
              value={node.id}
              aria-label={getNodeLabel(node.label, isShip, isCore)}
              data-tone={tone}
              data-invuln={isShip && ui.isInvuln ? "" : undefined}
              style={{
                left: `${node.nx * 100}%`,
                top: `${node.ny * 100}%`,
              }}
              className={`group absolute z-10 flex size-8 -translate-x-1/2 -translate-y-1/2 touch-manipulation items-center justify-center rounded-full border font-mono text-[10px] transition-[transform,border-color,background-color,box-shadow] duration-100 outline-none select-none sm:size-11 sm:text-[11px] ${NODE_TONE_CLASSES[tone]}`}
            >
              {tone === "ship" ? (
                <span className="relative flex items-center justify-center">
                  <svg
                    aria-hidden="true"
                    viewBox="0 0 24 24"
                    className={`size-4 text-ring drop-shadow-[0_0_6px_color-mix(in_srgb,var(--color-ring)_90%,transparent)] transition-transform duration-100 sm:size-5 ${HEADING_ROTATION[ui.shipHeading]}`}
                  >
                    <polygon
                      points="12,2 20,20 12,15.5 4,20"
                      fill="currentColor"
                    />
                  </svg>
                  <span
                    aria-hidden="true"
                    className="absolute -bottom-4 rounded-[2px] bg-background/90 px-1 font-mono text-[9px] leading-3 text-ring sm:-bottom-5"
                  >
                    {node.id}
                  </span>
                </span>
              ) : tone === "core" ? (
                <span className="relative flex flex-col items-center justify-center">
                  <span
                    aria-hidden="true"
                    className="size-3 rotate-45 border border-(--hell-core-pale) bg-(--hell-core) shadow-[0_0_10px_var(--hell-core)] sm:size-3.5"
                  />
                  <span
                    aria-hidden="true"
                    className="absolute -bottom-4 rounded-[2px] bg-background/90 px-1 font-mono text-[9px] leading-3 font-semibold text-(--hell-core-soft) sm:-bottom-5"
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
              width: `${empRingScale}px`,
              height: `${empRingScale}px`,
              opacity: ui.empRing.ttlMs / ui.empRing.maxTtlMs,
            }}
            className="absolute -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-(--hell-sky) bg-(--hell-sky)/12 shadow-[0_0_28px_color-mix(in_srgb,var(--hell-sky)_65%,transparent)]"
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
            className={`absolute -translate-x-1/2 -translate-y-1/2 rounded-[2px] border border-current/40 bg-background/90 px-1.5 py-0.5 font-mono text-[11px] font-bold tracking-wide whitespace-nowrap shadow-[0_2px_8px_rgba(0,0,0,0.9)] ${SPARK_TONE_CLASSES[spark.tone]}`}
          >
            {spark.text}
          </span>
        ))}
      </div>

      {ui.status === "paused" ? (
        <PauseOverlay shipNodeId={ui.shipNodeId} onResume={onResume} />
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
              onContentElement={onBulletElement}
            />
          );
        })}
      </div>
    </div>
  );
}
