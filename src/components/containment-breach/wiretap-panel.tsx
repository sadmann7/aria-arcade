"use client";

import type { AgentComponent } from "@ui-sdk/react/agent";

import {
  SegmentedControl,
  SegmentedControlIndicator,
  SegmentedControlItem,
} from "@ui-sdk/react/segmented-control";
import { cn } from "cn";

import { type InterlockId, INTERLOCKS } from "@/lib/containment-breach/engine";

export type WiretapKind =
  | "agent"
  | "operator"
  | "cancelled"
  | "firewall-deny"
  | "firewall-allow"
  | "cloak"
  | "scram"
  | "system";

export interface WiretapEntry {
  id: number;
  time: string;
  kind: WiretapKind;
  target: string;
  detail: string;
  mechanism?: string;
}

export type InspectorTab = "wiretap" | "xray";

interface WiretapPanelProps {
  entries: WiretapEntry[];
  snapshot: AgentComponent[];
  activeTab: InspectorTab;
  onTabChange: (tab: InspectorTab) => void;
  cloakedInterlock: InterlockId | null;
  isWebMcpReady: boolean;
}

const BADGE_META: Record<WiretapKind, { label: string; className: string }> = {
  agent: {
    label: "AGENT",
    className: "border-destructive/45 bg-destructive/15 text-destructive",
  },
  operator: {
    label: "OPERATOR",
    className: "border-primary/45 bg-primary/15 text-primary",
  },
  cancelled: {
    label: "CANCELLED",
    className: "border-amber-400/45 bg-amber-400/15 text-amber-300",
  },
  "firewall-deny": {
    label: "DENIED",
    className: "border-emerald-400/45 bg-emerald-400/15 text-emerald-300",
  },
  "firewall-allow": {
    label: "BREACHED",
    className: "border-destructive/60 bg-destructive/25 text-red-200",
  },
  cloak: {
    label: "CLOAKED",
    className: "border-sky-400/45 bg-sky-400/15 text-sky-300",
  },
  scram: {
    label: "SCRAM",
    className: "border-emerald-400/50 bg-emerald-400/18 text-emerald-200",
  },
  system: {
    label: "SYSTEM",
    className: "border-border bg-muted/60 text-muted-foreground",
  },
};

function formatSnapshotValue(entry: AgentComponent) {
  if (typeof entry.checked === "boolean") {
    return entry.checked ? "checked: true" : "checked: false";
  }
  if (entry.value !== undefined) {
    return `value: ${JSON.stringify(entry.value)}`;
  }
  return "state: ready";
}

export function WiretapPanel({
  entries,
  snapshot,
  activeTab,
  onTabChange,
  cloakedInterlock,
  isWebMcpReady,
}: WiretapPanelProps) {
  const visibleEntries = snapshot.filter(
    (entry) => !entry.offPage && entry.component !== "more",
  );
  const cloakedMeta = cloakedInterlock
    ? INTERLOCKS.find((item) => item.id === cloakedInterlock)
    : null;

  return (
    <aside
      data-agent-hidden=""
      aria-label="Agent wiretap and snapshot inspector"
      className="silk-stage flex min-h-0 flex-col overflow-hidden rounded-stage"
    >
      <div className="flex items-center justify-between gap-3 border-b border-border px-4 py-3">
        <div className="min-w-0">
          <h2 className="font-ui text-xs leading-4 font-semibold tracking-[0.08em] text-primary uppercase">
            Bridge Telemetry
          </h2>
          <p className="font-mono text-[11px] leading-4 text-muted-foreground">
            {activeTab === "wiretap"
              ? "agent.subscribe() · live mutations"
              : `agent.snapshot() · ${visibleEntries.length} visible`}
          </p>
        </div>
        <SegmentedControl
          aria-label="Inspector view"
          value={activeTab}
          onValueChange={(value) => {
            if (value === "wiretap" || value === "xray") onTabChange(value);
          }}
          className="relative isolate inline-flex rounded-control border border-border bg-background/80 p-0.5"
        >
          <SegmentedControlIndicator className="absolute top-(--segmented-control-indicator-top) left-(--segmented-control-indicator-left) -z-10 h-(--segmented-control-indicator-height) w-(--segmented-control-indicator-width) rounded-[2px] bg-primary/20 transition-[left,width,top,height] duration-150 ease-out data-[activation-direction=none]:transition-none" />
          <SegmentedControlItem
            value="wiretap"
            className="cursor-pointer rounded-[2px] px-2.5 py-1 font-ui text-xs leading-4 font-medium text-muted-foreground transition-colors duration-150 data-checked:text-primary"
          >
            Wiretap
          </SegmentedControlItem>
          <SegmentedControlItem
            value="xray"
            className="cursor-pointer rounded-[2px] px-2.5 py-1 font-ui text-xs leading-4 font-medium text-muted-foreground transition-colors duration-150 data-checked:text-primary"
          >
            Agent X-Ray
          </SegmentedControlItem>
        </SegmentedControl>
      </div>

      {activeTab === "wiretap" ? (
        <div className="flex min-h-0 flex-1 flex-col">
          <ol
            aria-label="Live bridge activity log"
            className="flex min-h-0 flex-1 flex-col gap-1.5 overflow-y-auto p-3 font-mono text-xs leading-4"
          >
            {entries.length === 0 ? (
              <li className="rounded-control border border-dashed border-border p-3 text-muted-foreground">
                Start containment to unleash HELIO-9 on the live createAgent()
                bridge, or drive controls from window.containmentAgent.
              </li>
            ) : (
              entries.map((entry) => {
                const badge = BADGE_META[entry.kind];
                return (
                  <li
                    key={entry.id}
                    className="rounded-control border border-divider bg-background/55 px-2.5 py-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-1.5">
                        <span
                          className={cn(
                            "shrink-0 rounded-[2px] border px-1.5 py-0.5 text-[10px] leading-3 font-semibold tracking-[0.06em]",
                            badge.className,
                          )}
                        >
                          {badge.label}
                        </span>
                        <span className="truncate font-semibold text-foreground">
                          {entry.target}
                        </span>
                      </div>
                      <span className="shrink-0 text-[10px] text-faint-foreground tabular-nums">
                        {entry.time}
                      </span>
                    </div>
                    <p className="mt-1 text-[11px] leading-[15px] text-secondary-foreground">
                      {entry.detail}
                    </p>
                    {entry.mechanism ? (
                      <p className="mt-1 text-[10px] leading-3 text-primary/85">
                        {entry.mechanism}
                      </p>
                    ) : null}
                  </li>
                );
              })
            )}
          </ol>
        </div>
      ) : (
        <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto p-3 font-mono text-[11px] leading-4">
          {cloakedMeta ? (
            <div className="rounded-control border border-sky-400/40 bg-sky-400/10 px-2.5 py-2 text-sky-200">
              <span className="font-semibold">data-agent-hidden active:</span>{" "}
              {cloakedMeta.label} omitted from snapshot() and unreachable by
              act().
            </div>
          ) : null}
          {visibleEntries.map((entry) => {
            const isRedacted = entry.value === "[redacted]";
            const hasConfirm = typeof entry.confirm === "string";
            return (
              <div
                key={entry.ref}
                className={cn(
                  "rounded-control border px-2.5 py-2",
                  hasConfirm
                    ? "border-destructive/40 bg-destructive/8"
                    : isRedacted
                      ? "border-amber-400/40 bg-amber-400/8"
                      : "border-divider bg-background/55",
                )}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate font-semibold text-foreground">
                    {entry.label ?? entry.ref}
                  </span>
                  <span className="shrink-0 text-[10px] text-muted-foreground">
                    {entry.component} · {entry.ref}
                  </span>
                </div>
                <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1">
                  <span
                    className={cn(
                      isRedacted
                        ? "font-semibold text-amber-300"
                        : "text-secondary-foreground",
                    )}
                  >
                    {formatSnapshotValue(entry)}
                  </span>
                  {entry.actions.length > 0 ? (
                    <span className="text-[10px] text-faint-foreground">
                      [{entry.actions.join(", ")}]
                    </span>
                  ) : null}
                </div>
                {hasConfirm ? (
                  <p className="mt-1 text-[10px] text-destructive">
                    confirm: &quot;{entry.confirm}&quot;
                  </p>
                ) : null}
              </div>
            );
          })}
        </div>
      )}

      <div className="border-t border-border bg-background/50 px-3.5 py-2.5">
        <div className="flex items-center justify-between gap-2 font-mono text-[11px] leading-4">
          <span className="truncate text-muted-foreground">
            window.containmentAgent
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
        <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1.5">
          <span className="inline-flex items-center gap-1.5 font-ui text-[11px] text-muted-foreground">
            <kbd className="silk-keycap min-w-6 text-[11px]">J</kbd>
            Jammer
          </span>
          <span className="inline-flex items-center gap-1.5 font-ui text-[11px] text-muted-foreground">
            <kbd className="silk-keycap min-w-6 text-[11px]">1–3</kbd>
            Cloak
          </span>
          <span className="inline-flex items-center gap-1.5 font-ui text-[11px] text-muted-foreground">
            <kbd className="silk-keycap min-w-6 text-[11px]">M</kbd>
            Mute
          </span>
          <span className="inline-flex items-center gap-1.5 font-ui text-[11px] text-muted-foreground">
            <kbd className="silk-keycap min-w-6 text-[11px]">R</kbd>
            Reset after a round
          </span>
        </div>
      </div>
    </aside>
  );
}
