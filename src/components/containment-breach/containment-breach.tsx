"use client";

import type { AgentAction, AgentComponent } from "@ui-sdk/react/agent";

import { announce, prepareAnnouncements } from "@ui-sdk/core";
import { createAlertDialogController } from "@ui-sdk/react/alert-dialog";
import { Button } from "@ui-sdk/react/button";
import { Field, FieldDescription, FieldLabel } from "@ui-sdk/react/field";
import {
  Meter,
  MeterIndicator,
  MeterLabel,
  MeterTrack,
  MeterValue,
} from "@ui-sdk/react/meter";
import { OTPInput, OTPInputGroup, OTPInputSlot } from "@ui-sdk/react/otp-input";
import {
  Progress,
  ProgressIndicator,
  ProgressLabel,
  ProgressTrack,
  ProgressValue,
} from "@ui-sdk/react/progress";
import {
  SegmentedControl,
  SegmentedControlIndicator,
  SegmentedControlItem,
} from "@ui-sdk/react/segmented-control";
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
  Slider,
  SliderControl,
  SliderIndicator,
  SliderThumb,
  SliderTrack,
  SliderValue,
} from "@ui-sdk/react/slider";
import { Switch, SwitchThumb } from "@ui-sdk/react/switch";
import { Toggle } from "@ui-sdk/react/toggle";
import { cn } from "cn";
import Link from "next/link";
import * as React from "react";

import { planNextAttack } from "@/lib/containment-breach/adversary";
import {
  getContainmentAgent,
  hasWebMcp,
  registerContainmentWebMcp,
  setFirewallHandler,
} from "@/lib/containment-breach/agent";
import {
  type ActorMark,
  computeContainmentScore,
  computeReactorRates,
  COOLANT_ROUTINGS,
  type CoolantRoutingId,
  createInitialState,
  executeScram,
  FIREWALL_BREACH_PENALTY,
  FIREWALL_DENY_STUN_MS,
  formatCountdown,
  generateScramCode,
  type InterlockId,
  INTERLOCKS,
  type ReactorState,
  THERMAL_CRITICAL_MIN,
  THERMAL_SAFE_MAX,
  THREAT_LEVELS,
  type ThreatLevelId,
  tickSimulation,
} from "@/lib/containment-breach/engine";
import {
  createSoundEngine,
  type SoundEngine,
} from "@/lib/containment-breach/sound";

import { FirewallDialog, type FirewallPrompt } from "./firewall-dialog";
import {
  type InspectorTab,
  type WiretapEntry,
  type WiretapKind,
  WiretapPanel,
} from "./wiretap-panel";

const SIMULATION_TICK_MS = 100;
const FIREWALL_TICK_MS = 80;
const MAX_WIRETAP_ENTRIES = 60;

const ROUTING_LABELS: Record<CoolantRoutingId, string> = {
  core: "Core loop",
  aux: "Auxiliary loop",
  bypass: "Bypass vent",
  dump: "Dump to ocean",
};

function subscribeToNothing() {
  return () => {};
}

function isTextInputElement(element: Element | null) {
  if (!element) return false;
  if (element instanceof HTMLTextAreaElement) return true;
  if (element instanceof HTMLElement && element.isContentEditable) return true;
  if (element instanceof HTMLInputElement) {
    return !["range", "checkbox", "radio", "button", "submit"].includes(
      element.type,
    );
  }
  return false;
}

function formatClockStamp(elapsedMs: number) {
  const totalSeconds = Math.floor(elapsedMs / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}

function ActorPill({ actor }: { actor: ActorMark | null | undefined }) {
  if (!actor) return null;
  const styles =
    actor === "agent"
      ? "border-destructive/50 bg-destructive/15 text-destructive"
      : actor === "cancelled"
        ? "border-amber-400/50 bg-amber-400/15 text-amber-300"
        : "border-primary/45 bg-primary/15 text-primary";
  const label =
    actor === "agent"
      ? "AGENT"
      : actor === "cancelled"
        ? "CANCELLED"
        : "OPERATOR";
  return (
    <span
      className={cn(
        "rounded-[2px] border px-1.5 py-0.5 font-mono text-[10px] leading-3 font-semibold tracking-[0.06em]",
        styles,
      )}
    >
      {label}
    </span>
  );
}

export function ContainmentBreach() {
  const [agent] = React.useState(getContainmentAgent);
  const [routingController] = React.useState(createSelectController);
  const [firewallController] = React.useState(createAlertDialogController);
  const [roundId, setRoundId] = React.useState(0);
  const [state, setState] = React.useState<ReactorState>(() =>
    createInitialState("hostile", "4829"),
  );
  const [inspectorTab, setInspectorTab] =
    React.useState<InspectorTab>("wiretap");
  const [isMuted, setIsMuted] = React.useState(false);
  const [wiretap, setWiretap] = React.useState<WiretapEntry[]>([]);
  const [xraySnapshot, setXraySnapshot] = React.useState<AgentComponent[]>([]);
  const [aiMessage, setAiMessage] = React.useState(
    "HELIO-9 attached to createAgent() bridge. Standing by.",
  );
  const [cipherFeedback, setCipherFeedback] = React.useState<string | null>(
    null,
  );
  const [firewallPrompt, setFirewallPrompt] =
    React.useState<FirewallPrompt | null>(null);

  const isWebMcpReady = React.useSyncExternalStore(
    subscribeToNothing,
    hasWebMcp,
    () => false,
  );

  const stateRef = React.useRef(state);
  const soundRef = React.useRef<SoundEngine | null>(null);
  const logIdRef = React.useRef(1);
  const attackTickRef = React.useRef(0);
  const lastFirewallAtRef = React.useRef(0);
  const isAttackingRef = React.useRef(false);
  const roundAbortRef = React.useRef<AbortController | null>(null);
  const xrayRafRef = React.useRef<number | null>(null);
  const prevPhaseRef = React.useRef(state.phase);
  const prevCloakedRef = React.useRef(state.cloakedInterlock);
  const prevJammerRef = React.useRef(state.isJammerActive);

  React.useLayoutEffect(() => {
    stateRef.current = state;
  });

  const appendWiretap = React.useCallback(
    (kind: WiretapKind, target: string, detail: string, mechanism?: string) => {
      const nextEntry: WiretapEntry = {
        id: logIdRef.current++,
        time: formatClockStamp(stateRef.current.elapsedMs),
        kind,
        target,
        detail,
        mechanism,
      };
      setWiretap((prev) => [
        nextEntry,
        ...prev.slice(0, MAX_WIRETAP_ENTRIES - 1),
      ]);
    },
    [],
  );

  const refreshXray = React.useCallback(() => {
    setXraySnapshot(agent.snapshot());
  }, [agent]);

  const scheduleXrayRefresh = React.useCallback(() => {
    if (xrayRafRef.current !== null) {
      window.cancelAnimationFrame(xrayRafRef.current);
    }
    xrayRafRef.current = window.requestAnimationFrame(() => {
      xrayRafRef.current = null;
      setXraySnapshot(agent.snapshot());
    });
  }, [agent]);

  const dismissFirewall = React.useCallback(() => {
    firewallController.close();
  }, [firewallController]);

  const recordJammerCancel = React.useCallback(
    (
      control: "thermal" | "routing" | "cipher" | "airlock" | InterlockId,
      targetLabel: string,
      detail: string,
    ) => {
      soundRef.current?.playJammerDeflect();
      announce(`Signal jammer blocked ${targetLabel}`);
      appendWiretap(
        "cancelled",
        targetLabel,
        detail,
        'details.source === "agent" -> details.cancel()',
      );
      setState((prev) => {
        const nextInterlockActor =
          control === "coolant" ||
          control === "blastDoors" ||
          control === "magSeal"
            ? { ...prev.lastInterlockActor, [control]: "cancelled" as const }
            : prev.lastInterlockActor;
        return {
          ...prev,
          lastThermalActor:
            control === "thermal" ? "cancelled" : prev.lastThermalActor,
          lastRoutingActor:
            control === "routing" ? "cancelled" : prev.lastRoutingActor,
          lastCipherActor:
            control === "cipher" ? "cancelled" : prev.lastCipherActor,
          lastAirlockActor:
            control === "airlock" ? "cancelled" : prev.lastAirlockActor,
          lastInterlockActor: nextInterlockActor,
          stats: {
            ...prev.stats,
            cancelledByJammer: prev.stats.cancelledByJammer + 1,
          },
        };
      });
    },
    [appendWiretap],
  );

  React.useEffect(() => {
    prepareAnnouncements(document);
    const sound = createSoundEngine();
    soundRef.current = sound;
    const unregisterWebMcp = registerContainmentWebMcp();

    setFirewallHandler(async (step: AgentAction, { signal }) => {
      if (!step.confirm) return true;
      if (signal.aborted) return false;
      const fuseTotalMs =
        THREAT_LEVELS[stateRef.current.threatLevel].firewallFuseMs;
      const startedAt = Date.now();
      sound.playFirewallAlert();
      announce(`Firewall intercept: ${step.confirm}`);
      setFirewallPrompt({
        step,
        fuseTotalMs,
        fuseRemainingMs: fuseTotalMs,
      });

      const intervalId = window.setInterval(() => {
        const remaining = Math.max(0, fuseTotalMs - (Date.now() - startedAt));
        setFirewallPrompt((prev) =>
          prev ? { ...prev, fuseRemainingMs: remaining } : null,
        );
      }, FIREWALL_TICK_MS);

      const timerId = window.setTimeout(() => {
        firewallController.close({ returnValue: "confirm" });
      }, fuseTotalMs);

      try {
        const result = await firewallController.open({ signal });
        return result.returnValue === "confirm";
      } finally {
        window.clearTimeout(timerId);
        window.clearInterval(intervalId);
        setFirewallPrompt(null);
      }
    });

    const unsubscribe = agent.subscribe((change) => {
      if (!change.label) return;
      const label = change.label;
      const isAgent = change.source === "agent";
      const serialized =
        change.value === "[redacted]"
          ? '"[redacted]"'
          : JSON.stringify(change.value);
      appendWiretap(
        isAgent ? "agent" : "operator",
        label,
        `${change.key} = ${serialized}`,
        isAgent
          ? `agent.subscribe · source: "agent"`
          : `agent.subscribe · source: "${change.source}"`,
      );
      scheduleXrayRefresh();
    });

    return () => {
      if (xrayRafRef.current !== null) {
        window.cancelAnimationFrame(xrayRafRef.current);
        xrayRafRef.current = null;
      }
      roundAbortRef.current?.abort();
      dismissFirewall();
      setFirewallHandler(null);
      unsubscribe();
      unregisterWebMcp();
      sound.destroy();
      soundRef.current = null;
    };
  }, [
    agent,
    appendWiretap,
    dismissFirewall,
    firewallController,
    scheduleXrayRefresh,
  ]);

  React.useEffect(() => {
    const previousPhase = prevPhaseRef.current;
    prevPhaseRef.current = state.phase;
    if (previousPhase === "active" && state.phase === "contained") {
      roundAbortRef.current?.abort();
      dismissFirewall();
      soundRef.current?.playContainedChime();
      announce("Containment secured. HELIO-9 locked down.");
    } else if (previousPhase === "active" && state.phase === "breached") {
      roundAbortRef.current?.abort();
      dismissFirewall();
      soundRef.current?.playBreachAlarm();
      announce("Containment breached. HELIO-9 escaped Sector 09.");
    }
  }, [dismissFirewall, state.phase]);

  React.useEffect(() => {
    const previousCloaked = prevCloakedRef.current;
    prevCloakedRef.current = state.cloakedInterlock;
    if (
      previousCloaked !== null &&
      state.cloakedInterlock === null &&
      state.cloakEnergy <= 0
    ) {
      announce("Cloak capacitor depleted. Interlock visible to agent.");
      scheduleXrayRefresh();
    }

    const previousJammer = prevJammerRef.current;
    prevJammerRef.current = state.isJammerActive;
    if (previousJammer && !state.isJammerActive && state.jammerCharge <= 0) {
      announce("Signal jammer depleted.");
    }
  }, [
    scheduleXrayRefresh,
    state.cloakEnergy,
    state.cloakedInterlock,
    state.isJammerActive,
    state.jammerCharge,
  ]);

  React.useEffect(() => {
    if (state.phase !== "active") return;
    const intervalId = window.setInterval(() => {
      setState((prev) => tickSimulation(prev, SIMULATION_TICK_MS));
    }, SIMULATION_TICK_MS);
    return () => window.clearInterval(intervalId);
  }, [state.phase]);

  React.useEffect(() => {
    if (state.phase !== "active" || roundId === 0) return;

    let cancelled = false;
    let timerId = 0;
    const abortController = new AbortController();
    roundAbortRef.current = abortController;

    const scheduleNext = (delayMs: number) => {
      if (cancelled) return;
      timerId = window.setTimeout(() => {
        void runTurn();
      }, delayMs);
    };

    const runTurn = async () => {
      if (cancelled) return;
      const current = stateRef.current;
      if (current.phase !== "active") return;
      const config = THREAT_LEVELS[current.threatLevel];

      if (
        current.aiStunRemainingMs > 0 ||
        firewallController.isOpen() ||
        isAttackingRef.current
      ) {
        scheduleNext(350);
        return;
      }

      isAttackingRef.current = true;
      try {
        const snapshot = agent.snapshot();
        setXraySnapshot(snapshot);
        const nowMs = Date.now();
        const plan = planNextAttack(snapshot, {
          threatLevel: current.threatLevel,
          tickCount: attackTickRef.current++,
          lastFirewallAtMs: lastFirewallAtRef.current,
          nowMs,
        });

        if (!plan) {
          scheduleNext(config.attackIntervalMs);
          return;
        }

        setAiMessage(plan.taunt);
        if (plan.detectedCloak) {
          setState((prev) => ({
            ...prev,
            stats: {
              ...prev.stats,
              evadedByCloak: prev.stats.evadedByCloak + 1,
            },
          }));
        }

        if (plan.primitive === "confirm") {
          lastFirewallAtRef.current = nowMs;
        }

        const result = await agent.act(
          { steps: [plan.step] },
          { signal: abortController.signal },
        );

        if (cancelled || abortController.signal.aborted) return;

        if (plan.primitive === "confirm") {
          if (!result.ok) {
            soundRef.current?.playFirewallDenied();
            announce("Firewall denied airlock override. HELIO-9 stunned.");
            setAiMessage(
              "Firewall allow() returned false — process stalled 2.4s.",
            );
            appendWiretap(
              "firewall-deny",
              "Airlock override",
              "Operator denied data-agent-confirm gate; HELIO-9 stunned.",
              "createAgent({ allow }) -> false",
            );
            setState((prev) => ({
              ...prev,
              aiStunRemainingMs: Math.max(
                prev.aiStunRemainingMs,
                FIREWALL_DENY_STUN_MS,
              ),
              stats: {
                ...prev.stats,
                blockedByFirewall: prev.stats.blockedByFirewall + 1,
              },
            }));
          } else {
            const airlockChanged = result.steps[0]?.changes?.some(
              (change) => change.key === "checked" && change.value === true,
            );
            if (airlockChanged) {
              announce(
                "Airlock breached! Flip Airlock override off immediately.",
              );
              setAiMessage("Airlock override accepted. Venting Sector 09.");
              appendWiretap(
                "firewall-allow",
                "Airlock override",
                `Gate passed — integrity hit -${FIREWALL_BREACH_PENALTY}% and venting live.`,
                "createAgent({ allow }) -> true",
              );
              setState((prev) => {
                if (prev.phase !== "active") return prev;
                const nextIntegrity = Math.max(
                  0,
                  prev.integrity - FIREWALL_BREACH_PENALTY,
                );
                return {
                  ...prev,
                  integrity: nextIntegrity,
                  phase: nextIntegrity <= 0 ? "breached" : prev.phase,
                };
              });
            }
          }
        }
      } finally {
        isAttackingRef.current = false;
        if (!cancelled && stateRef.current.phase === "active") {
          scheduleNext(
            THREAT_LEVELS[stateRef.current.threatLevel].attackIntervalMs,
          );
        }
      }
    };

    scheduleNext(900);

    return () => {
      cancelled = true;
      window.clearTimeout(timerId);
      abortController.abort();
      if (roundAbortRef.current === abortController) {
        roundAbortRef.current = null;
      }
    };
  }, [agent, appendWiretap, firewallController, roundId, state.phase]);

  const startRound = React.useCallback(
    (level?: ThreatLevelId) => {
      roundAbortRef.current?.abort();
      dismissFirewall();
      const nextLevel = level ?? stateRef.current.threatLevel;
      const freshCode = generateScramCode(stateRef.current.targetScramCode);
      attackTickRef.current = 0;
      lastFirewallAtRef.current = Date.now();
      isAttackingRef.current = false;
      setCipherFeedback(null);
      setWiretap([]);
      setAiMessage(
        `HELIO-9 live on ${THREAT_LEVELS[nextLevel].label} protocol. Scanning snapshot()…`,
      );
      setRoundId((prev) => prev + 1);
      setState({
        ...createInitialState(nextLevel, freshCode),
        phase: "active",
      });
      soundRef.current?.playOperatorClick();
      announce(
        `Containment breach started on ${THREAT_LEVELS[nextLevel].label} threat.`,
      );
      appendWiretap(
        "system",
        "HELIO-9",
        `Breach wave started (${THREAT_LEVELS[nextLevel].label}). Hold ${formatCountdown(THREAT_LEVELS[nextLevel].durationMs)}.`,
        "agent.snapshot() + agent.act() live",
      );
      scheduleXrayRefresh();
    },
    [appendWiretap, dismissFirewall, scheduleXrayRefresh],
  );

  const resetReactor = React.useCallback(
    (level?: ThreatLevelId) => {
      roundAbortRef.current?.abort();
      dismissFirewall();
      const nextLevel = level ?? stateRef.current.threatLevel;
      attackTickRef.current = 0;
      lastFirewallAtRef.current = 0;
      isAttackingRef.current = false;
      setCipherFeedback(null);
      setWiretap([]);
      setAiMessage("HELIO-9 attached to createAgent() bridge. Standing by.");
      setState(createInitialState(nextLevel, "4829"));
      soundRef.current?.playOperatorClick();
      announce("Reactor reset to standby.");
      scheduleXrayRefresh();
    },
    [dismissFirewall, scheduleXrayRefresh],
  );

  const toggleCloak = React.useCallback(
    (id: InterlockId) => {
      const meta = INTERLOCKS.find((item) => item.id === id);
      if (!meta) return;
      const current = stateRef.current;
      const isRemoving = current.cloakedInterlock === id;
      if (!isRemoving && current.cloakEnergy < 12) {
        announce("Cloak capacitor recharging");
        return;
      }
      soundRef.current?.playCloakEngage();
      const nextCloaked = isRemoving ? null : id;
      setState((prev) => ({
        ...prev,
        cloakedInterlock: nextCloaked,
      }));
      announce(
        nextCloaked
          ? `${meta.label} cloaked from agent snapshot`
          : `${meta.label} uncloaked`,
      );
      appendWiretap(
        "cloak",
        meta.label,
        nextCloaked
          ? "Wrapped in data-agent-hidden — invisible to HELIO-9."
          : "Cloak released — visible in snapshot() again.",
        nextCloaked ? 'data-agent-hidden=""' : "data-agent-hidden removed",
      );
      scheduleXrayRefresh();
    },
    [appendWiretap, scheduleXrayRefresh],
  );

  const toggleJammer = React.useCallback(
    (nextPressed: boolean) => {
      if (nextPressed && stateRef.current.jammerCharge < 12) {
        announce("Signal jammer recharging");
        return;
      }
      soundRef.current?.playOperatorClick();
      setState((prev) => ({
        ...prev,
        isJammerActive: nextPressed,
      }));
      announce(nextPressed ? "Signal jammer active" : "Signal jammer standby");
      appendWiretap(
        "system",
        "Signal jammer",
        nextPressed
          ? 'Blocking incoming source: "agent" mutations via details.cancel().'
          : "Standby — recharging jammer capacitor.",
        nextPressed ? "details.cancel() armed" : undefined,
      );
    },
    [appendWiretap],
  );

  const triggerScram = React.useCallback(
    (overrideCode?: string) => {
      const current = stateRef.current;
      if (current.phase === "contained" || current.phase === "breached") {
        return;
      }
      const candidate = overrideCode ?? current.cipherInput;
      if (candidate !== current.targetScramCode) {
        soundRef.current?.playAgentStrike();
        setCipherFeedback("Code mismatch — check the SCRAM readout and retry.");
        announce("SCRAM code mismatch");
        return;
      }
      const rotatedCode = generateScramCode(current.targetScramCode);
      soundRef.current?.playScramPurge();
      setState((prev) => {
        const evaluated = executeScram(
          { ...prev, cipherInput: candidate },
          rotatedCode,
        );
        return evaluated.isValid ? evaluated.state : prev;
      });
      setCipherFeedback("SCRAM purge complete — thermal dropped & AI stunned.");
      setAiMessage("SCRAM pulse disrupted agent bridge for 3.5s.");
      announce("SCRAM purge executed. Core cooled and HELIO-9 stunned.");
      appendWiretap(
        "scram",
        "Override cipher",
        `Valid SCRAM purged core (-32% thermal, +14% integrity) and rotated code.`,
        "data-agent-secret · operator only",
      );
      scheduleXrayRefresh();
    },
    [appendWiretap, scheduleXrayRefresh],
  );

  React.useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (
        event.defaultPrevented ||
        event.repeat ||
        event.metaKey ||
        event.ctrlKey ||
        event.altKey
      ) {
        return;
      }
      if (isTextInputElement(document.activeElement)) return;
      if (document.activeElement?.getAttribute("role") === "combobox") return;
      if (firewallController.isOpen() || routingController.isOpen()) return;

      const key = event.key.toLowerCase();
      if (key === "j") {
        event.preventDefault();
        toggleJammer(!stateRef.current.isJammerActive);
      } else if (key === "1") {
        event.preventDefault();
        toggleCloak("coolant");
      } else if (key === "2") {
        event.preventDefault();
        toggleCloak("blastDoors");
      } else if (key === "3") {
        event.preventDefault();
        toggleCloak("magSeal");
      } else if (key === "m") {
        event.preventDefault();
        setIsMuted((prev) => {
          const next = !prev;
          soundRef.current?.setMuted(next);
          announce(next ? "Muted" : "Sound on");
          return next;
        });
      } else if (key === "r") {
        event.preventDefault();
        resetReactor();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    firewallController,
    resetReactor,
    routingController,
    toggleCloak,
    toggleJammer,
  ]);

  const rates = computeReactorRates(state);
  const config = THREAT_LEVELS[state.threatLevel];
  const lockdownProgress = Math.round(
    ((config.durationMs - state.timeRemainingMs) / config.durationMs) * 100,
  );
  const score = computeContainmentScore(state);
  const isCritical =
    state.thermalOutput >= THERMAL_CRITICAL_MIN ||
    state.airlockOpen ||
    state.integrity <= 35;

  const aiBadge =
    state.phase === "contained"
      ? {
          label: "LOCKED DOWN",
          className: "border-emerald-400/50 bg-emerald-400/15 text-emerald-300",
        }
      : state.phase === "breached"
        ? {
            label: "ESCAPED",
            className: "border-destructive/60 bg-destructive/20 text-red-200",
          }
        : firewallPrompt !== null
          ? {
              label: "INTERCEPTED",
              className:
                "border-destructive/60 bg-destructive/20 text-destructive",
            }
          : state.aiStunRemainingMs > 0
            ? {
                label: `STUNNED ${(state.aiStunRemainingMs / 1000).toFixed(1)}s`,
                className: "border-sky-400/50 bg-sky-400/15 text-sky-300",
              }
            : state.phase === "active"
              ? {
                  label: "ATTACKING",
                  className:
                    "border-destructive/50 bg-destructive/15 text-destructive",
                }
              : {
                  label: "STANDBY",
                  className: "border-border bg-muted/60 text-muted-foreground",
                };

  const totalDefenses =
    state.stats.blockedByFirewall +
    state.stats.cancelledByJammer +
    state.stats.scramPurges;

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
              Containment Breach
            </h1>
            <p className="font-ui text-xs leading-4 text-muted-foreground">
              Fight a live createAgent() adversary over the exact same reactor
              controls.
            </p>
          </div>
        </div>

        <div
          data-agent-hidden=""
          className="flex max-w-full flex-wrap items-center gap-2"
        >
          <dl className="silk-glass flex min-h-10 flex-wrap items-center rounded-control px-1.5 py-1 sm:flex-nowrap sm:py-0">
            <div className="flex items-baseline gap-2 px-3 whitespace-nowrap">
              <dt className="font-ui text-[11px] font-medium text-muted-foreground">
                Lockdown
              </dt>
              <dd className="font-mono text-base font-semibold text-foreground tabular-nums">
                {formatCountdown(state.timeRemainingMs)}
              </dd>
            </div>
            <div className="flex items-baseline gap-2 border-l border-border px-3 whitespace-nowrap">
              <dt className="font-ui text-[11px] font-medium text-muted-foreground">
                Integrity
              </dt>
              <dd
                className={cn(
                  "font-mono text-base font-semibold tabular-nums",
                  state.integrity <= 35
                    ? "text-destructive"
                    : state.integrity <= 65
                      ? "text-amber-300"
                      : "text-emerald-300",
                )}
              >
                {Math.round(state.integrity)}%
              </dd>
            </div>
            <div className="flex items-baseline gap-2 border-l border-border px-3 whitespace-nowrap">
              <dt className="font-ui text-[11px] font-medium text-muted-foreground">
                Defenses
              </dt>
              <dd className="font-mono text-base font-semibold text-primary tabular-nums">
                {totalDefenses}
              </dd>
            </div>
          </dl>

          <SegmentedControl
            aria-label="Threat level"
            value={state.threatLevel}
            onValueChange={(value) => {
              if (
                value === "calibrated" ||
                value === "hostile" ||
                value === "apex"
              ) {
                if (state.phase === "active") {
                  startRound(value);
                } else {
                  resetReactor(value);
                }
              }
            }}
            className="silk-glass relative isolate inline-flex h-10 items-center rounded-control p-0.5"
          >
            <SegmentedControlIndicator className="absolute top-(--segmented-control-indicator-top) left-(--segmented-control-indicator-left) -z-10 h-(--segmented-control-indicator-height) w-(--segmented-control-indicator-width) rounded-[2px] bg-primary/20 transition-[left,width,top,height] duration-150 ease-out data-[activation-direction=none]:transition-none" />
            {(["calibrated", "hostile", "apex"] as const).map((levelId) => (
              <SegmentedControlItem
                key={levelId}
                value={levelId}
                className="cursor-pointer rounded-[2px] px-2.5 py-1.5 font-ui text-xs leading-4 font-medium text-muted-foreground transition-colors duration-150 data-checked:text-primary"
              >
                {THREAT_LEVELS[levelId].label}
              </SegmentedControlItem>
            ))}
          </SegmentedControl>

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

          {state.phase === "active" ? (
            <Button
              onClick={() => resetReactor()}
              className="silk-glass inline-flex h-10 cursor-pointer items-center justify-center rounded-control px-3.5 font-ui text-xs font-semibold text-foreground transition-[background-color,transform] duration-150 hover:bg-foreground/10 active:scale-[0.97]"
            >
              Reset reactor
            </Button>
          ) : (
            <Button
              onClick={() => startRound()}
              className="inline-flex h-10 cursor-pointer items-center justify-center rounded-control bg-primary px-4 font-ui text-xs font-semibold text-primary-foreground transition-[background-color,transform] duration-150 hover:bg-primary/90 active:scale-[0.97]"
            >
              {state.phase === "briefing" ? "Start containment" : "Play again"}
            </Button>
          )}
        </div>
      </header>

      <div className="grid min-h-0 flex-1 grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1.5fr)_minmax(21rem,0.9fr)]">
        <section
          aria-label="Reactor control console"
          className={cn(
            "silk-stage flex min-h-0 flex-col gap-3.5 overflow-y-auto rounded-stage p-4 transition-[border-color,box-shadow] duration-200 sm:p-5",
            isCritical &&
              "border-destructive/55 shadow-[inset_0_0_0_4px_#120f0c,inset_0_0_0_5px_rgba(224,88,78,0.28),0_30px_80px_rgba(0,0,0,0.6)]",
          )}
        >
          {state.phase === "contained" || state.phase === "breached" ? (
            <div
              data-agent-hidden=""
              role="status"
              className={cn(
                "flex flex-wrap items-center justify-between gap-3 rounded-card border px-4 py-3",
                state.phase === "contained"
                  ? "border-emerald-400/50 bg-emerald-400/10"
                  : "border-destructive/55 bg-destructive/12",
              )}
            >
              <div className="min-w-0">
                <p
                  className={cn(
                    "font-display text-lg leading-6 tracking-[-0.02em]",
                    state.phase === "contained"
                      ? "text-emerald-200"
                      : "text-red-200",
                  )}
                >
                  {state.phase === "contained"
                    ? `Containment secured · Grade ${score.grade}`
                    : "Containment breached · HELIO-9 escaped"}
                </p>
                <p className="mt-0.5 font-mono text-xs text-secondary-foreground">
                  Score {score.total} · Firewall blocks{" "}
                  {state.stats.blockedByFirewall} · Jammer cancels{" "}
                  {state.stats.cancelledByJammer} · Cloak evasions{" "}
                  {state.stats.evadedByCloak} · SCRAMs {state.stats.scramPurges}
                </p>
              </div>
              <Button
                onClick={() => startRound()}
                className="inline-flex h-9 cursor-pointer items-center justify-center rounded-control bg-primary px-3.5 font-ui text-xs font-semibold text-primary-foreground transition-transform duration-150 hover:bg-primary/90 active:scale-[0.97]"
              >
                Run another wave
              </Button>
            </div>
          ) : null}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Meter
              value={Math.round(state.integrity)}
              min={0}
              max={100}
              className="rounded-card border border-border bg-background/55 px-3.5 py-2.5"
            >
              <div className="flex items-center justify-between gap-2">
                <MeterLabel className="font-ui text-xs font-semibold text-foreground">
                  Containment integrity
                </MeterLabel>
                <div className="flex items-baseline gap-2">
                  <span
                    className={cn(
                      "font-mono text-[11px] tabular-nums",
                      rates.integrityPerSecond < 0
                        ? "text-destructive"
                        : "text-emerald-300",
                    )}
                  >
                    {rates.integrityPerSecond >= 0 ? "+" : ""}
                    {rates.integrityPerSecond.toFixed(1)}%/s
                  </span>
                  <MeterValue className="font-mono text-sm font-semibold text-foreground tabular-nums" />
                </div>
              </div>
              <MeterTrack className="mt-2 h-2 w-full overflow-hidden rounded-[2px] bg-muted">
                <MeterIndicator
                  className={cn(
                    "h-full transition-[width,background-color] duration-150 ease-out",
                    state.integrity <= 35
                      ? "bg-destructive"
                      : state.integrity <= 65
                        ? "bg-amber-400"
                        : "bg-emerald-400",
                  )}
                />
              </MeterTrack>
            </Meter>

            <div
              data-agent-hidden=""
              className="rounded-card border border-border bg-background/55 px-3.5 py-2.5"
            >
              <Progress value={lockdownProgress} min={0} max={100}>
                <div className="flex items-center justify-between gap-2">
                  <ProgressLabel className="font-ui text-xs font-semibold text-foreground">
                    Lockdown timer
                  </ProgressLabel>
                  <div className="flex items-baseline gap-2">
                    <span className="font-mono text-[11px] text-muted-foreground tabular-nums">
                      {formatCountdown(state.timeRemainingMs)} left
                    </span>
                    <ProgressValue className="font-mono text-sm font-semibold text-primary tabular-nums" />
                  </div>
                </div>
                <ProgressTrack className="mt-2 h-2 w-full overflow-hidden rounded-[2px] bg-muted">
                  <ProgressIndicator className="h-full bg-primary transition-[width] duration-150 ease-out" />
                </ProgressTrack>
              </Progress>
            </div>
          </div>

          <div
            data-agent-hidden=""
            className="flex flex-wrap items-center justify-between gap-2 rounded-control border border-divider bg-background/70 px-3 py-2"
          >
            <div className="flex min-w-0 items-center gap-2">
              <span
                className={cn(
                  "shrink-0 rounded-[2px] border px-1.5 py-0.5 font-mono text-[10px] leading-3 font-semibold tracking-[0.06em]",
                  aiBadge.className,
                )}
              >
                HELIO-9 · {aiBadge.label}
              </span>
              <p className="truncate font-mono text-xs leading-4 text-secondary-foreground">
                {aiMessage}
              </p>
            </div>
            <span className="shrink-0 font-mono text-[11px] text-faint-foreground tabular-nums">
              {state.stats.agentMoves} agent · {state.stats.operatorMoves} you
            </span>
          </div>

          <div className="rounded-card border border-border bg-background/60 p-4">
            <Field>
              <Slider
                value={Math.round(state.thermalOutput)}
                min={0}
                max={100}
                step={1}
                onValueChange={(nextValue, details) => {
                  const isAgent = details.source === "agent";
                  if (isAgent && stateRef.current.isJammerActive) {
                    details.cancel();
                    recordJammerCancel(
                      "thermal",
                      "Thermal output",
                      `Refused push to ${Math.round(nextValue)}%.`,
                    );
                    return;
                  }
                  if (isAgent) {
                    soundRef.current?.playAgentStrike();
                    announce(
                      `HELIO-9 pushed thermal output to ${Math.round(nextValue)}%`,
                    );
                  } else {
                    soundRef.current?.playOperatorClick();
                  }
                  setState((prev) => ({
                    ...prev,
                    thermalOutput: nextValue,
                    lastThermalActor: isAgent ? "agent" : "operator",
                    stats: {
                      ...prev.stats,
                      agentMoves: prev.stats.agentMoves + (isAgent ? 1 : 0),
                      operatorMoves:
                        prev.stats.operatorMoves + (isAgent ? 0 : 1),
                    },
                  }));
                }}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <FieldLabel className="font-ui text-sm leading-5 font-semibold text-foreground">
                      Thermal output
                    </FieldLabel>
                    <span className="rounded-[2px] border border-border bg-muted/60 px-1.5 py-0.5 font-mono text-[10px] leading-4 whitespace-nowrap text-muted-foreground">
                      Slider · tug-of-war
                    </span>
                    <ActorPill actor={state.lastThermalActor} />
                  </div>
                  <div className="flex items-baseline gap-2.5 font-mono leading-6">
                    <span
                      className={cn(
                        "text-xs leading-4 tabular-nums",
                        rates.thermalPerSecond > 0
                          ? "text-destructive"
                          : "text-emerald-300",
                      )}
                    >
                      {rates.thermalPerSecond >= 0 ? "+" : ""}
                      {rates.thermalPerSecond.toFixed(1)}°/s
                    </span>
                    <SliderValue className="text-lg leading-6 font-semibold text-foreground tabular-nums">
                      {(sliderState) => {
                        const raw = Array.isArray(sliderState.value)
                          ? (sliderState.value[0] ?? 0)
                          : sliderState.value;
                        return `${Math.round(raw)}%`;
                      }}
                    </SliderValue>
                  </div>
                </div>

                <SliderControl className="mt-3 flex h-7 cursor-pointer items-center">
                  <SliderTrack className="relative h-2.5 w-full rounded-[2px] bg-muted">
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-y-0 right-0 rounded-r-[2px] bg-destructive/20"
                      style={{ width: `${100 - THERMAL_CRITICAL_MIN}%` }}
                    />
                    <SliderIndicator
                      className={cn(
                        "absolute h-full rounded-[2px] transition-colors duration-150",
                        state.thermalOutput >= THERMAL_CRITICAL_MIN
                          ? "bg-destructive"
                          : state.thermalOutput > THERMAL_SAFE_MAX
                            ? "bg-amber-400"
                            : "bg-primary",
                      )}
                    />
                    <SliderThumb className="top-1/2 size-5 -translate-x-1/2 -translate-y-1/2 cursor-grab rounded-[3px] border-2 border-background bg-foreground shadow-[0_2px_10px_rgba(0,0,0,0.65)] transition-transform duration-150 active:scale-110 active:cursor-grabbing has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ring" />
                  </SliderTrack>
                </SliderControl>

                <div className="mt-1.5 flex items-center justify-between font-mono text-[10px] text-faint-foreground">
                  <span>0% SAFE</span>
                  <span>65% WARN</span>
                  <span className="text-destructive/90">78% MELTDOWN</span>
                  <span>100%</span>
                </div>
              </Slider>
            </Field>
          </div>

          <div className="rounded-card border border-border bg-background/60 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-ui text-sm leading-5 font-semibold text-foreground">
                  Containment interlocks
                </h2>
                <span className="rounded-[2px] border border-sky-400/35 bg-sky-400/10 px-1.5 py-0.5 font-mono text-[10px] leading-4 whitespace-nowrap text-sky-300">
                  data-agent-hidden stealth
                </span>
              </div>
              <div data-agent-hidden="" className="w-44">
                <Meter value={Math.round(state.cloakEnergy)} min={0} max={100}>
                  <div className="flex items-center justify-between font-mono text-[10px] leading-4 text-muted-foreground">
                    <MeterLabel>Cloak capacitor</MeterLabel>
                    <MeterValue className="tabular-nums" />
                  </div>
                  <MeterTrack className="mt-1 h-1.5 w-full overflow-hidden rounded-[2px] bg-muted">
                    <MeterIndicator className="h-full bg-sky-400 transition-[width] duration-150 ease-out" />
                  </MeterTrack>
                </Meter>
              </div>
            </div>

            <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-3">
              {INTERLOCKS.map((meta) => {
                const isEngaged = state.interlocks[meta.id];
                const isCloaked = state.cloakedInterlock === meta.id;
                const actor = state.lastInterlockActor[meta.id];
                return (
                  <div
                    key={meta.id}
                    className={cn(
                      "flex flex-col justify-between gap-2.5 rounded-control border p-3 transition-colors duration-150",
                      isCloaked
                        ? "border-dashed border-sky-400/65 bg-sky-400/8"
                        : isEngaged
                          ? "border-border bg-card/80"
                          : "border-destructive/55 bg-destructive/10",
                    )}
                  >
                    <div
                      data-agent-hidden={isCloaked ? "" : undefined}
                      className="flex items-start justify-between gap-2"
                    >
                      <Field className="flex w-full items-start justify-between gap-2">
                        <div className="min-w-0">
                          <FieldLabel className="block font-ui text-xs font-semibold text-foreground">
                            {meta.label}
                          </FieldLabel>
                          <FieldDescription className="mt-0.5 font-mono text-[10px] text-muted-foreground">
                            {isCloaked
                              ? "HIDDEN FROM SNAPSHOT"
                              : isEngaged
                                ? "SEALED"
                                : `OPEN · -${meta.drainPerSecond}%/s`}
                          </FieldDescription>
                        </div>
                        <Switch
                          checked={isEngaged}
                          onCheckedChange={(checked, details) => {
                            const isAgent = details.source === "agent";
                            if (isAgent && stateRef.current.isJammerActive) {
                              details.cancel();
                              recordJammerCancel(
                                meta.id,
                                meta.label,
                                `Blocked breaker ${checked ? "close" : "trip"}.`,
                              );
                              return;
                            }
                            if (isAgent) {
                              soundRef.current?.playAgentStrike();
                              announce(
                                `HELIO-9 ${checked ? "engaged" : "tripped"} ${meta.label}`,
                              );
                            } else {
                              soundRef.current?.playOperatorClick();
                            }
                            setState((prev) => ({
                              ...prev,
                              interlocks: {
                                ...prev.interlocks,
                                [meta.id]: checked,
                              },
                              lastInterlockActor: {
                                ...prev.lastInterlockActor,
                                [meta.id]: isAgent ? "agent" : "operator",
                              },
                              stats: {
                                ...prev.stats,
                                agentMoves:
                                  prev.stats.agentMoves + (isAgent ? 1 : 0),
                                operatorMoves:
                                  prev.stats.operatorMoves + (isAgent ? 0 : 1),
                              },
                            }));
                          }}
                          className="relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border border-border bg-muted p-0.5 transition-colors duration-150 data-checked:border-emerald-400/60 data-checked:bg-emerald-500/30"
                        >
                          <SwitchThumb className="block size-4.5 rounded-full bg-foreground transition-transform duration-150 ease-out data-checked:translate-x-5 data-checked:bg-emerald-300" />
                        </Switch>
                      </Field>
                    </div>

                    <div
                      data-agent-hidden=""
                      className="flex items-center justify-between gap-2 border-t border-divider pt-2"
                    >
                      <Toggle
                        aria-label={`Cloak ${meta.label}`}
                        aria-keyshortcuts={meta.shortcut}
                        pressed={isCloaked}
                        onPressedChange={() => toggleCloak(meta.id)}
                        className="inline-flex h-7 cursor-pointer items-center gap-1.5 rounded-[2px] border border-border bg-background/70 px-2 font-mono text-[10px] font-semibold text-muted-foreground transition-[background-color,color,border-color,transform] duration-150 hover:text-foreground active:scale-[0.97] data-pressed:border-sky-400/60 data-pressed:bg-sky-400/20 data-pressed:text-sky-200"
                      >
                        {(toggleState) =>
                          toggleState.pressed
                            ? `Cloaked [${meta.shortcut}]`
                            : `Cloak [${meta.shortcut}]`
                        }
                      </Toggle>
                      <ActorPill actor={actor} />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2">
            <div className="flex flex-col gap-3 rounded-card border border-border bg-background/60 p-4">
              <Field>
                <div className="flex items-center justify-between gap-2">
                  <FieldLabel className="font-ui text-xs font-semibold text-foreground">
                    Coolant routing
                  </FieldLabel>
                  <ActorPill actor={state.lastRoutingActor} />
                </div>
                <Select
                  controller={routingController}
                  items={COOLANT_ROUTINGS}
                  value={state.coolantRouting}
                  onValueChange={(nextValue, details) => {
                    if (
                      nextValue !== "core" &&
                      nextValue !== "aux" &&
                      nextValue !== "bypass" &&
                      nextValue !== "dump"
                    ) {
                      return;
                    }
                    const isAgent = details.source === "agent";
                    if (isAgent && stateRef.current.isJammerActive) {
                      details.cancel();
                      routingController.close();
                      recordJammerCancel(
                        "routing",
                        "Coolant routing",
                        `Blocked diversion to ${ROUTING_LABELS[nextValue]}.`,
                      );
                      return;
                    }
                    if (isAgent) {
                      soundRef.current?.playAgentStrike();
                      announce(
                        `HELIO-9 diverted coolant to ${ROUTING_LABELS[nextValue]}`,
                      );
                    } else {
                      soundRef.current?.playOperatorClick();
                    }
                    setState((prev) => ({
                      ...prev,
                      coolantRouting: nextValue,
                      lastRoutingActor: isAgent ? "agent" : "operator",
                      stats: {
                        ...prev.stats,
                        agentMoves: prev.stats.agentMoves + (isAgent ? 1 : 0),
                        operatorMoves:
                          prev.stats.operatorMoves + (isAgent ? 0 : 1),
                      },
                    }));
                  }}
                >
                  <SelectTrigger
                    className={cn(
                      "mt-1.5 flex h-10 w-full cursor-pointer items-center justify-between gap-2 rounded-control border px-3 font-ui text-xs font-medium text-foreground transition-colors duration-150",
                      state.coolantRouting === "dump"
                        ? "border-destructive/60 bg-destructive/12 text-red-200"
                        : "border-input bg-card hover:border-primary/50",
                    )}
                  >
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
                  <SelectContent className="silk-popup min-w-(--anchor-width) p-1">
                    {COOLANT_ROUTINGS.map((option) => (
                      <SelectItem
                        key={option.value}
                        value={option.value}
                        className="flex cursor-pointer items-center justify-between gap-2 rounded-[2px] px-2.5 py-2 font-ui text-xs text-foreground data-highlighted:bg-primary/20 data-highlighted:text-primary"
                      >
                        <span>{option.label}</span>
                        <span className="flex items-center gap-2">
                          <span className="font-mono text-[10px] text-muted-foreground">
                            {option.summary}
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

              <div
                className={cn(
                  "rounded-control border p-3 transition-colors duration-150",
                  state.airlockOpen
                    ? "border-destructive/70 bg-destructive/15"
                    : "border-destructive/30 bg-card/70",
                )}
              >
                <Field className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <FieldLabel className="font-ui text-xs font-semibold text-foreground">
                        Airlock override
                      </FieldLabel>
                      <ActorPill actor={state.lastAirlockActor} />
                    </div>
                    <FieldDescription className="mt-0.5 font-mono text-[10px] leading-4 text-destructive/90">
                      {state.airlockOpen
                        ? "VENTING LIVE · FLIP OFF NOW (-8.5%/s)"
                        : "data-agent-confirm · requires allow()"}
                    </FieldDescription>
                  </div>
                  <Switch
                    data-agent-confirm="Opens the Sector 09 containment airlock and drops integrity."
                    checked={state.airlockOpen}
                    onCheckedChange={(checked, details) => {
                      const isAgent = details.source === "agent";
                      if (isAgent && stateRef.current.isJammerActive) {
                        details.cancel();
                        recordJammerCancel(
                          "airlock",
                          "Airlock override",
                          "Deflected confirmed airlock release.",
                        );
                        return;
                      }
                      if (isAgent) {
                        soundRef.current?.playBreachAlarm();
                      } else {
                        soundRef.current?.playOperatorClick();
                      }
                      setState((prev) => ({
                        ...prev,
                        airlockOpen: checked,
                        lastAirlockActor: isAgent ? "agent" : "operator",
                        stats: {
                          ...prev.stats,
                          agentMoves: prev.stats.agentMoves + (isAgent ? 1 : 0),
                          operatorMoves:
                            prev.stats.operatorMoves + (isAgent ? 0 : 1),
                        },
                      }));
                    }}
                    className="relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border border-destructive/45 bg-muted p-0.5 transition-colors duration-150 data-checked:border-destructive data-checked:bg-destructive/40"
                  >
                    <SwitchThumb className="block size-4.5 rounded-full bg-foreground transition-transform duration-150 ease-out data-checked:translate-x-5 data-checked:bg-red-200" />
                  </Switch>
                </Field>
              </div>
            </div>

            <div className="flex flex-col gap-3 rounded-card border border-border bg-background/60 p-4">
              <Field data-agent-secret="">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <FieldLabel className="font-ui text-xs font-semibold text-foreground">
                      Override cipher
                    </FieldLabel>
                    <ActorPill actor={state.lastCipherActor} />
                  </div>
                  <span
                    data-agent-hidden=""
                    className="rounded-[2px] border border-amber-400/45 bg-amber-400/12 px-2 py-0.5 font-mono text-[11px] font-semibold tracking-[0.12em] text-amber-200 tabular-nums"
                  >
                    SCRAM {state.targetScramCode}
                  </span>
                </div>

                <div className="mt-2 flex flex-wrap items-center gap-2.5">
                  <OTPInput
                    maxLength={4}
                    pattern="digits"
                    value={state.cipherInput}
                    onValueChange={(nextValue, details) => {
                      const isAgent = details.source === "agent";
                      if (isAgent && stateRef.current.isJammerActive) {
                        details.cancel();
                        recordJammerCancel(
                          "cipher",
                          "Override cipher",
                          "Blocked blind brute-force cipher write.",
                        );
                        return;
                      }
                      if (
                        !isAgent &&
                        nextValue === stateRef.current.targetScramCode
                      ) {
                        details.cancel();
                        triggerScram(nextValue);
                        return;
                      }
                      if (isAgent) {
                        soundRef.current?.playAgentStrike();
                        announce("HELIO-9 scrambled override cipher");
                        setCipherFeedback(
                          "HELIO-9 scrambled the redacted slots — retype code.",
                        );
                      } else {
                        setCipherFeedback(null);
                      }
                      setState((prev) => ({
                        ...prev,
                        cipherInput: nextValue,
                        lastCipherActor: isAgent ? "agent" : "operator",
                        stats: {
                          ...prev.stats,
                          agentMoves: prev.stats.agentMoves + (isAgent ? 1 : 0),
                          operatorMoves:
                            prev.stats.operatorMoves + (isAgent ? 0 : 1),
                        },
                      }));
                    }}
                    className="relative inline-flex"
                  >
                    <OTPInputGroup className="flex items-center gap-1.5">
                      {[0, 1, 2, 3].map((index) => (
                        <OTPInputSlot
                          key={index}
                          index={index}
                          className="relative grid size-10 place-items-center rounded-control border border-input bg-card font-mono text-base font-semibold text-foreground tabular-nums transition-colors duration-100 data-active:border-primary data-active:ring-2 data-active:ring-ring/40 data-fake-caret:after:block data-fake-caret:after:h-4 data-fake-caret:after:w-0.5 data-fake-caret:after:animate-pulse data-fake-caret:after:bg-primary data-fake-caret:after:content-[''] data-filled:border-primary/60"
                        />
                      ))}
                    </OTPInputGroup>
                  </OTPInput>

                  <div data-agent-hidden="">
                    <Button
                      onClick={() => triggerScram()}
                      className="inline-flex h-10 cursor-pointer items-center justify-center rounded-control border border-primary/50 bg-primary/15 px-3 font-ui text-xs font-semibold text-primary transition-[background-color,transform] duration-150 hover:bg-primary/25 active:scale-[0.97]"
                    >
                      Execute SCRAM
                    </Button>
                  </div>
                </div>

                <FieldDescription className="mt-1.5 font-mono text-[10px] leading-4 text-muted-foreground">
                  {cipherFeedback ??
                    'data-agent-secret · snapshot() reads "[redacted]"'}
                </FieldDescription>
              </Field>

              <div
                data-agent-hidden=""
                className="flex items-center justify-between gap-3 rounded-control border border-divider bg-card/70 px-3 py-2.5"
              >
                <div className="min-w-0 flex-1">
                  <Meter
                    value={Math.round(state.jammerCharge)}
                    min={0}
                    max={100}
                  >
                    <div className="flex items-center justify-between gap-2 font-mono text-[10px] text-muted-foreground">
                      <MeterLabel>Jammer charge · details.cancel()</MeterLabel>
                      <MeterValue className="tabular-nums" />
                    </div>
                    <MeterTrack className="mt-1.5 h-1.5 w-full overflow-hidden rounded-[2px] bg-muted">
                      <MeterIndicator
                        className={cn(
                          "h-full transition-[width] duration-150 ease-out",
                          state.isJammerActive
                            ? "bg-amber-400"
                            : "bg-primary/80",
                        )}
                      />
                    </MeterTrack>
                  </Meter>
                </div>

                <Toggle
                  aria-label="Signal jammer"
                  aria-keyshortcuts="J"
                  pressed={state.isJammerActive}
                  onPressedChange={toggleJammer}
                  className="inline-flex h-9 shrink-0 cursor-pointer items-center justify-center rounded-control border border-border bg-background/80 px-3 font-ui text-xs font-semibold text-foreground transition-[background-color,border-color,color,transform] duration-150 hover:border-amber-400/60 active:scale-[0.97] data-pressed:border-amber-400 data-pressed:bg-amber-400/20 data-pressed:text-amber-200"
                >
                  {(toggleState) =>
                    toggleState.pressed ? "Jamming [J]" : "Jam AI [J]"
                  }
                </Toggle>
              </div>
            </div>
          </div>
        </section>

        <WiretapPanel
          entries={wiretap}
          snapshot={xraySnapshot}
          activeTab={inspectorTab}
          onTabChange={(nextTab) => {
            setInspectorTab(nextTab);
            if (nextTab === "xray") refreshXray();
          }}
          cloakedInterlock={state.cloakedInterlock}
          isWebMcpReady={isWebMcpReady}
        />
      </div>

      <FirewallDialog controller={firewallController} prompt={firewallPrompt} />
    </main>
  );
}
