"use client";

import * as React from "react";

import { ChapterGuide } from "@/components/chapter-guide";
import { type BuildName, builds } from "@/components/editor/builds";
import { ChipPalette } from "@/components/editor/chip-palette";
import {
  CircuitCrumb,
  CircuitDraft,
  CircuitEditor,
  CircuitGate,
  CircuitInspector,
  CircuitLasso,
  CircuitPort,
  CircuitReadout,
  CircuitWire,
  CircuitWireValue,
  CircuitWorld,
  createCircuitController,
  linksOn,
} from "@/components/editor/circuit-editor";
import { ClockToolbar } from "@/components/editor/clock-toolbar";
import { GateFace, gateVariants } from "@/components/editor/gate-face";
import { Inspector } from "@/components/editor/inspector";
import { facePorts, portKey } from "@/lib/circuit/circuit";

const card =
  "pointer-events-auto rounded-xl border border-border bg-popover backdrop-blur-sm";

const panel = `absolute ${card}`;

const controls =
  "Click a switch to flip it. Drag from an output dot to an input dot to wire it. Shift-click gates, or Shift-drag a box, and press G to make them a chip. Double-click a chip, or press Enter on it, to open it. Keyboard: arrows move between gates, Alt+arrows move a gate, C wires its output, Delete removes it, Ctrl+Z undoes an edit.";

interface EditorScreenProps {
  build: BuildName;
}

export function EditorScreen({ build }: EditorScreenProps) {
  const { label, tickMs, fitTop, summary, Readout } = builds[build];
  const [layout] = React.useState(builds[build].layout);
  const [controller] = React.useState(createCircuitController);
  return (
    <>
      <ChapterGuide
        name={build}
        defaultOpen={false}
        className="hidden border-b border-border max-[720px]:grid"
      >
        {controls}
      </ChapterGuide>
      <CircuitEditor
        layout={layout}
        controller={controller}
        tickMs={tickMs}
        fitTop={fitTop}
        summary={summary}
        aria-label={label}
        className="relative min-h-0 flex-1 cursor-grab bg-background bg-[radial-gradient(var(--color-grid)_1px,transparent_1px)] bg-size-[16px_16px] outline-none focus-visible:shadow-[inset_0_0_0_2px_var(--color-ring)]"
      >
        {(state) => {
          const links = linksOn(state);
          return (
            <>
              <CircuitWorld>
                <svg
                  className="pointer-events-none absolute overflow-visible"
                  width="1"
                  height="1"
                  aria-hidden
                >
                  {links.map((link) => (
                    <CircuitWire
                      key={link.key}
                      value={link.key}
                      from={link.from}
                      to={link.to}
                      width={link.wires.length}
                      className="fill-none stroke-wire stroke-2 transition-[stroke] duration-80 ease-linear data-bus:stroke-[5px] data-on:stroke-signal"
                    />
                  ))}
                  {links
                    .filter((link) => link.wires.length > 1)
                    .map((link) => (
                      <CircuitWireValue
                        key={link.key}
                        value={link.key}
                        from={link.from}
                        to={link.to}
                        width={link.wires.length}
                        textAnchor="middle"
                        dominantBaseline="central"
                        className="fill-muted-foreground stroke-background [stroke-width:4px] font-mono text-[11px] [paint-order:stroke] data-on:fill-foreground"
                      >
                        {(value) => value.text}
                      </CircuitWireValue>
                    ))}
                  <CircuitDraft className="fill-none stroke-ring stroke-2 [stroke-dasharray:6_4]" />
                </svg>
                {state.gates.map((gate) => (
                  <CircuitGate
                    key={gate.id}
                    value={gate.id}
                    className={gateVariants(gate.kind)}
                  >
                    <GateFace
                      gate={gate}
                      chips={state.chips}
                      hasBuses={state.buses}
                    />
                  </CircuitGate>
                ))}
                {state.gates.flatMap((gate) => {
                  const { inputs, outputs } = facePorts(
                    gate,
                    state.chips,
                    state.buses,
                  );
                  return [...inputs, ...outputs].map((port) => (
                    <CircuitPort
                      key={portKey(gate.id, port)}
                      value={portKey(gate.id, port)}
                      className="-mt-1.5 -ml-1.5 size-3 cursor-crosshair rounded-full border-2 border-wire bg-background p-0 data-[connect=candidate]:border-ring data-[connect=source]:border-ring data-[connect=source]:bg-ring data-[connect=target]:border-ring data-[connect=target]:bg-ring data-[direction=out]:data-on:border-signal data-[direction=out]:data-on:bg-signal"
                    />
                  ));
                })}
              </CircuitWorld>

              <CircuitLasso className="pointer-events-none absolute rounded-sm border border-ring bg-ring/10" />

              <CircuitReadout className="contents">
                {(readout) => (
                  <Readout
                    className={`${panel} top-4 right-4 max-[720px]:left-4 max-[720px]:justify-between max-[720px]:gap-2`}
                    switches={readout.switches}
                    signals={readout.signals}
                    stable={readout.stable}
                    tick={readout.tick}
                    rate={readout.fast ? readout.rate : undefined}
                  />
                )}
              </CircuitReadout>

              <ClockToolbar
                className={`${panel} bottom-4 left-1/2 max-w-[calc(100%-32px)] -translate-x-1/2 overflow-x-auto max-[720px]:right-4 max-[720px]:left-4 max-[720px]:max-w-none max-[720px]:translate-x-0 max-[720px]:flex-wrap max-[720px]:justify-center max-[720px]:overflow-visible`}
                running={state.running}
                isInsideChip={state.path.length > 0}
              />

              <div className="pointer-events-none absolute top-4 left-4 flex max-h-[calc(100%-120px)] w-[320px] flex-col gap-2 max-[720px]:right-4 max-[720px]:w-auto">
                {state.path.length > 0 ? (
                  <div
                    className={`${card} grid gap-1.5 px-3.5 py-2.5 text-xs/normal`}
                  >
                    <nav
                      aria-label="Open chips"
                      className="flex flex-wrap gap-1"
                    >
                      {[{ id: "", label: "Board" }, ...state.path].map(
                        (crumb, depth) => (
                          <CircuitCrumb
                            key={`${depth}-${crumb.id}`}
                            value={`${depth}-${crumb.id}`}
                            depth={depth}
                            className="cursor-pointer rounded-md px-1.5 py-0.5 text-muted-foreground after:ml-1.5 after:text-muted-foreground after:content-['›'] last:after:content-none hover:text-foreground aria-[current=page]:text-foreground"
                          >
                            {crumb.label}
                          </CircuitCrumb>
                        ),
                      )}
                    </nav>
                    <p className="text-muted-foreground">
                      Edits here change every copy of this chip. Press Escape or
                      pick a level above to go back.
                    </p>
                  </div>
                ) : null}
                <ChapterGuide
                  name={build}
                  className={`${card} max-[720px]:hidden ${state.path.length > 0 ? "hidden" : ""}`}
                >
                  {controls}
                </ChapterGuide>
                <CircuitInspector className="contents">
                  {(inspected) => (
                    <Inspector
                      selected={inspected.selected}
                      gates={inspected.gates}
                      chips={inspected.chips}
                      onRename={controller.rename}
                      onRenameChip={controller.renameChip}
                    />
                  )}
                </CircuitInspector>
                <ChipPalette chips={state.chips} />
              </div>
            </>
          );
        }}
      </CircuitEditor>
    </>
  );
}
