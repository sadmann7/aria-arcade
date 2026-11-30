"use client";

import type { ChangeDetails } from "@ui-sdk/core";
import type { AgentComponent } from "@ui-sdk/react/agent";

import { announce, prepareAnnouncements } from "@ui-sdk/core";
import { createAlertDialogController } from "@ui-sdk/react/alert-dialog";
import {
  Meter,
  MeterIndicator,
  MeterLabel,
  MeterTrack,
  MeterValue,
} from "@ui-sdk/react/meter";
import {
  Progress,
  ProgressIndicator,
  ProgressLabel,
  ProgressTrack,
  ProgressValue,
} from "@ui-sdk/react/progress";
import { createSelectController } from "@ui-sdk/react/select";
import { cn } from "cn";
import * as React from "react";

import { useAdversaryLoop } from "@/hooks/containment-breach/use-adversary-loop";
import { useFirewallGate } from "@/hooks/containment-breach/use-firewall-gate";
import { useReactorShortcuts } from "@/hooks/containment-breach/use-reactor-shortcuts";
import {
  getContainmentAgent,
  hasWebMcp,
  registerContainmentWebMcp,
} from "@/lib/containment-breach/agent";
import {
  computeContainmentScore,
  computeReactorRates,
  createInitialState,
  executeScram,
  FIREWALL_BREACH_PENALTY,
  FIREWALL_DENY_STUN_MS,
  formatCountdown,
  generateScramCode,
  getCoolantRoutingLabel,
  type InterlockId,
  INTERLOCKS,
  isCoolantRoutingId,
  type ReactorControl,
  type ReactorState,
  recordMove,
  THERMAL_CRITICAL_MIN,
  THREAT_LEVELS,
  type ThreatLevelId,
  tickSimulation,
} from "@/lib/containment-breach/engine";
import {
  createSoundEngine,
  type SoundEngine,
} from "@/lib/containment-breach/sound";

import { CipherJammerPanel } from "./cipher-jammer-panel";
import { FirewallDialog } from "./firewall-dialog";
import { InterlockPanel } from "./interlock-panel";
import { OutcomeBanner } from "./outcome-banner";
import { ReactorHeader } from "./reactor-header";
import { RoutingAirlockPanel } from "./routing-airlock-panel";
import { ThermalPanel } from "./thermal-panel";
import {
  type InspectorTab,
  type WiretapEntry,
  type WiretapKind,
  WiretapPanel,
} from "./wiretap-panel";

const SIMULATION_TICK_MS = 100;
const MAX_WIRETAP_ENTRIES = 60;
const STANDBY_MESSAGE =
  "HELIO-9 attached to createAgent() bridge. Standing by.";

function subscribeToNothing() {
  return () => {};
}

function formatClockStamp(elapsedMs: number) {
  const totalSeconds = Math.floor(elapsedMs / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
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
  const [aiMessage, setAiMessage] = React.useState(STANDBY_MESSAGE);
  const [cipherFeedback, setCipherFeedback] = React.useState<string | null>(
    null,
  );

  const isWebMcpReady = React.useSyncExternalStore(
    subscribeToNothing,
    hasWebMcp,
    () => false,
  );

  const stateRef = React.useRef(state);
  const soundRef = React.useRef<SoundEngine | null>(null);
  const logIdRef = React.useRef(1);
  const xrayRafRef = React.useRef<number | null>(null);

  React.useLayoutEffect(() => {
    stateRef.current = state;
  });

  function appendWiretap(
    kind: WiretapKind,
    target: string,
    detail: string,
    mechanism?: string,
  ) {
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
  }

  function scheduleXrayRefresh() {
    if (xrayRafRef.current !== null) {
      window.cancelAnimationFrame(xrayRafRef.current);
    }
    xrayRafRef.current = window.requestAnimationFrame(() => {
      xrayRafRef.current = null;
      setXraySnapshot(agent.snapshot());
    });
  }

  const firewall = useFirewallGate({
    controller: firewallController,
    getFuseMs: () => THREAT_LEVELS[stateRef.current.threatLevel].firewallFuseMs,
    onIntercept: (step) => {
      soundRef.current?.playFirewallAlert();
      announce(`Firewall intercept: ${step.confirm}`);
    },
  });

  const onAgentChange = React.useEffectEvent(
    (change: Parameters<Parameters<typeof agent.subscribe>[0]>[0]) => {
      if (!change.label) return;
      const isAgent = change.source === "agent";
      const serialized =
        change.value === "[redacted]"
          ? '"[redacted]"'
          : JSON.stringify(change.value);
      appendWiretap(
        isAgent ? "agent" : "operator",
        change.label,
        `${change.key} = ${serialized}`,
        `agent.subscribe · source: "${change.source}"`,
      );
      scheduleXrayRefresh();
    },
  );

  React.useEffect(() => {
    prepareAnnouncements(document);
    const sound = createSoundEngine();
    soundRef.current = sound;
    const unregisterWebMcp = registerContainmentWebMcp();
    const unsubscribe = agent.subscribe(onAgentChange);

    return () => {
      if (xrayRafRef.current !== null) {
        window.cancelAnimationFrame(xrayRafRef.current);
        xrayRafRef.current = null;
      }
      unsubscribe();
      unregisterWebMcp();
      sound.destroy();
      soundRef.current = null;
    };
  }, [agent]);

  React.useEffect(() => {
    if (state.phase === "contained") {
      firewallController.close();
      soundRef.current?.playContainedChime();
      announce("Containment secured. HELIO-9 locked down.");
    } else if (state.phase === "breached") {
      firewallController.close();
      soundRef.current?.playBreachAlarm();
      announce("Containment breached. HELIO-9 escaped Sector 09.");
    }
  }, [firewallController, state.phase]);

  const onTick = React.useEffectEvent(() => {
    const before = stateRef.current;
    const after = tickSimulation(before, SIMULATION_TICK_MS);
    setState((prev) => tickSimulation(prev, SIMULATION_TICK_MS));
    if (before.cloakedInterlock !== null && after.cloakedInterlock === null) {
      announce("Cloak capacitor depleted. Interlock visible to agent.");
      scheduleXrayRefresh();
    }
    if (before.isJammerActive && !after.isJammerActive) {
      announce("Signal jammer depleted.");
    }
  });

  React.useEffect(() => {
    if (state.phase !== "active") return;
    const intervalId = window.setInterval(onTick, SIMULATION_TICK_MS);
    return () => window.clearInterval(intervalId);
  }, [state.phase]);

  const { resetAdversary } = useAdversaryLoop({
    agent,
    firewallController,
    firewallAnswerRef: firewall.answerRef,
    stateRef,
    roundId,
    isActive: state.phase === "active",
    onSnapshot: setXraySnapshot,
    onPlan: (plan) => {
      setAiMessage(plan.taunt);
      if (plan.detectedCloak) {
        setState((prev) => ({
          ...prev,
          stats: { ...prev.stats, evadedByCloak: prev.stats.evadedByCloak + 1 },
        }));
      }
    },
    onFirewallDenied: () => {
      soundRef.current?.playFirewallDenied();
      announce("Firewall denied airlock override. HELIO-9 stunned.");
      setAiMessage("Firewall allow() returned false — process stalled 2.4s.");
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
    },
    onAirlockBreached: () => {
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
    },
  });

  function startRound(level?: ThreatLevelId) {
    resetAdversary(Date.now());
    firewallController.close();
    const nextLevel = level ?? stateRef.current.threatLevel;
    const freshCode = generateScramCode(stateRef.current.targetScramCode);
    setCipherFeedback(null);
    setWiretap([]);
    setAiMessage(
      `HELIO-9 live on ${THREAT_LEVELS[nextLevel].label} protocol. Scanning snapshot()…`,
    );
    setRoundId((prev) => prev + 1);
    setState({ ...createInitialState(nextLevel, freshCode), phase: "active" });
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
  }

  function resetReactor(level?: ThreatLevelId) {
    resetAdversary(0);
    firewallController.close();
    const nextLevel = level ?? stateRef.current.threatLevel;
    setCipherFeedback(null);
    setWiretap([]);
    setAiMessage(STANDBY_MESSAGE);
    setState(createInitialState(nextLevel, "4829"));
    soundRef.current?.playOperatorClick();
    announce("Reactor reset to standby.");
    scheduleXrayRefresh();
  }

  function toggleCloak(id: InterlockId) {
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
    setState((prev) => ({ ...prev, cloakedInterlock: nextCloaked }));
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
  }

  function toggleJammer(nextPressed: boolean) {
    if (nextPressed && stateRef.current.jammerCharge < 12) {
      announce("Signal jammer recharging");
      return;
    }
    soundRef.current?.playOperatorClick();
    setState((prev) => ({ ...prev, isJammerActive: nextPressed }));
    announce(nextPressed ? "Signal jammer active" : "Signal jammer standby");
    appendWiretap(
      "system",
      "Signal jammer",
      nextPressed
        ? 'Blocking incoming source: "agent" mutations via details.cancel().'
        : "Standby — recharging jammer capacitor.",
      nextPressed ? "details.cancel() armed" : undefined,
    );
  }

  function setMuted(nextMuted: boolean) {
    setIsMuted(nextMuted);
    soundRef.current?.setMuted(nextMuted);
    announce(nextMuted ? "Muted" : "Sound on");
  }

  function triggerScram(overrideCode?: string) {
    const current = stateRef.current;
    if (current.phase === "contained" || current.phase === "breached") return;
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
  }

  function blockJammedMove(
    details: ChangeDetails,
    control: ReactorControl,
    label: string,
    detail: string,
  ) {
    if (details.source !== "agent" || !stateRef.current.isJammerActive) {
      return false;
    }
    details.cancel();
    soundRef.current?.playJammerDeflect();
    announce(`Signal jammer blocked ${label}`);
    appendWiretap(
      "cancelled",
      label,
      detail,
      'details.source === "agent" -> details.cancel()',
    );
    setState((prev) => recordMove(prev, control, "cancelled"));
    return true;
  }

  function commitMove(
    control: ReactorControl,
    isAgent: boolean,
    update: (prev: ReactorState) => ReactorState,
    agentAnnouncement?: string,
  ) {
    if (isAgent && agentAnnouncement) announce(agentAnnouncement);
    setState((prev) =>
      recordMove(update(prev), control, isAgent ? "agent" : "operator"),
    );
  }

  function playMoveSound(isAgent: boolean) {
    if (isAgent) soundRef.current?.playAgentStrike();
    else soundRef.current?.playOperatorClick();
  }

  const isRoundOver = state.phase === "contained" || state.phase === "breached";

  useReactorShortcuts({
    isBlocked: () => firewallController.isOpen() || routingController.isOpen(),
    shortcuts: {
      j: () => toggleJammer(!stateRef.current.isJammerActive),
      "1": () => toggleCloak("coolant"),
      "2": () => toggleCloak("blastDoors"),
      "3": () => toggleCloak("magSeal"),
      m: () => setMuted(!isMuted),
      r: isRoundOver ? () => resetReactor() : undefined,
    },
  });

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
        : firewall.prompt !== null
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
      <ReactorHeader
        phase={state.phase}
        threatLevel={state.threatLevel}
        timeRemainingMs={state.timeRemainingMs}
        integrity={state.integrity}
        totalDefenses={totalDefenses}
        isMuted={isMuted}
        onMutedChange={setMuted}
        onThreatLevelChange={(level) => {
          if (state.phase === "active") startRound(level);
          else resetReactor(level);
        }}
        onStart={() => startRound()}
        onReset={() => resetReactor()}
      />

      <div className="grid min-h-0 flex-1 grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1.5fr)_minmax(21rem,0.9fr)]">
        <section
          aria-label="Reactor control console"
          className={cn(
            "silk-stage flex min-h-0 flex-col gap-3.5 overflow-y-auto rounded-stage p-4 transition-[border-color,box-shadow] duration-200 sm:p-5",
            isCritical &&
              "border-destructive/55 shadow-[inset_0_0_0_4px_#120f0c,inset_0_0_0_5px_rgba(224,88,78,0.28),0_30px_80px_rgba(0,0,0,0.6)]",
          )}
        >
          {isRoundOver ? (
            <OutcomeBanner
              phase={state.phase === "contained" ? "contained" : "breached"}
              stats={state.stats}
              score={score}
              onRunAgain={() => startRound()}
            />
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

          <ThermalPanel
            thermalOutput={state.thermalOutput}
            thermalPerSecond={rates.thermalPerSecond}
            actor={state.lastThermalActor}
            onValueChange={(nextValue, details) => {
              if (
                blockJammedMove(
                  details,
                  "thermal",
                  "Thermal output",
                  `Refused push to ${Math.round(nextValue)}%.`,
                )
              ) {
                return;
              }
              const isAgent = details.source === "agent";
              playMoveSound(isAgent);
              commitMove(
                "thermal",
                isAgent,
                (prev) => ({ ...prev, thermalOutput: nextValue }),
                `HELIO-9 pushed thermal output to ${Math.round(nextValue)}%`,
              );
            }}
          />

          <InterlockPanel
            interlocks={state.interlocks}
            cloakedInterlock={state.cloakedInterlock}
            cloakEnergy={state.cloakEnergy}
            lastInterlockActor={state.lastInterlockActor}
            onCheckedChange={(id, checked, details) => {
              const meta = INTERLOCKS.find((item) => item.id === id);
              if (!meta) return;
              if (
                blockJammedMove(
                  details,
                  id,
                  meta.label,
                  `Blocked breaker ${checked ? "close" : "trip"}.`,
                )
              ) {
                return;
              }
              const isAgent = details.source === "agent";
              playMoveSound(isAgent);
              commitMove(
                id,
                isAgent,
                (prev) => ({
                  ...prev,
                  interlocks: { ...prev.interlocks, [id]: checked },
                }),
                `HELIO-9 ${checked ? "engaged" : "tripped"} ${meta.label}`,
              );
            }}
            onCloakToggle={toggleCloak}
          />

          <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2">
            <RoutingAirlockPanel
              routingController={routingController}
              coolantRouting={state.coolantRouting}
              routingActor={state.lastRoutingActor}
              airlockOpen={state.airlockOpen}
              airlockActor={state.lastAirlockActor}
              onRoutingChange={(nextValue, details) => {
                if (nextValue === null || !isCoolantRoutingId(nextValue))
                  return;
                const label = getCoolantRoutingLabel(nextValue);
                if (
                  blockJammedMove(
                    details,
                    "routing",
                    "Coolant routing",
                    `Blocked diversion to ${label}.`,
                  )
                ) {
                  routingController.close();
                  return;
                }
                const isAgent = details.source === "agent";
                playMoveSound(isAgent);
                commitMove(
                  "routing",
                  isAgent,
                  (prev) => ({ ...prev, coolantRouting: nextValue }),
                  `HELIO-9 diverted coolant to ${label}`,
                );
              }}
              onAirlockChange={(checked, details) => {
                if (
                  blockJammedMove(
                    details,
                    "airlock",
                    "Airlock override",
                    "Deflected confirmed airlock release.",
                  )
                ) {
                  return;
                }
                const isAgent = details.source === "agent";
                if (isAgent) soundRef.current?.playBreachAlarm();
                else soundRef.current?.playOperatorClick();
                commitMove(
                  "airlock",
                  isAgent,
                  (prev) => ({ ...prev, airlockOpen: checked }),
                  checked
                    ? "Airlock breached! Flip Airlock override off immediately."
                    : undefined,
                );
              }}
            />

            <CipherJammerPanel
              targetScramCode={state.targetScramCode}
              cipherInput={state.cipherInput}
              cipherActor={state.lastCipherActor}
              cipherFeedback={cipherFeedback}
              jammerCharge={state.jammerCharge}
              isJammerActive={state.isJammerActive}
              onCipherChange={(nextValue, details) => {
                if (
                  blockJammedMove(
                    details,
                    "cipher",
                    "Override cipher",
                    "Blocked blind brute-force cipher write.",
                  )
                ) {
                  return;
                }
                const isAgent = details.source === "agent";
                if (
                  !isAgent &&
                  nextValue === stateRef.current.targetScramCode
                ) {
                  details.cancel();
                  triggerScram(nextValue);
                  return;
                }
                if (isAgent) soundRef.current?.playAgentStrike();
                setCipherFeedback(
                  isAgent
                    ? "HELIO-9 scrambled the redacted slots — retype code."
                    : null,
                );
                commitMove(
                  "cipher",
                  isAgent,
                  (prev) => ({ ...prev, cipherInput: nextValue }),
                  "HELIO-9 scrambled override cipher",
                );
              }}
              onScram={() => triggerScram()}
              onJammerToggle={toggleJammer}
            />
          </div>
        </section>

        <WiretapPanel
          entries={wiretap}
          snapshot={xraySnapshot}
          activeTab={inspectorTab}
          onTabChange={(nextTab) => {
            setInspectorTab(nextTab);
            if (nextTab === "xray") setXraySnapshot(agent.snapshot());
          }}
          cloakedInterlock={state.cloakedInterlock}
          isWebMcpReady={isWebMcpReady}
        />
      </div>

      <FirewallDialog
        controller={firewallController}
        prompt={firewall.prompt}
      />
    </main>
  );
}
