"use client";

import * as React from "react";

import {
  Board,
  BoardControl,
  BoardDraft,
  BoardGate,
  BoardPort,
  BoardWire,
  BoardWorld,
} from "@/components/board/board";
import {
  aSwitch,
  bits,
  bSwitch,
  carryIn,
  fourBitAdder,
  readNumber,
  readSum,
} from "@/lib/adder";
import { type Gate, hasOutput, inputsOf, portKey } from "@/lib/circuit";

const layout = fourBitAdder();

const controls = [
  { value: "run", label: "Run" },
  { value: "back", label: "Back", hint: "One tick back" },
  { value: "step", label: "Step", hint: "One tick forward" },
  { value: "settle", label: "Settle" },
  { value: "reset", label: "Reset" },
  { value: "fit", label: "Fit" },
];

const edits = [
  { value: "undo", label: "Undo", hint: "Undo the last edit" },
  { value: "redo", label: "Redo", hint: "Redo the edit" },
];

const additions = [
  { value: "add-switch", label: "Switch" },
  { value: "add-nand", label: "NAND" },
  { value: "add-lamp", label: "Lamp" },
];

export function CircuitBoard() {
  return (
    <Board
      layout={layout}
      aria-label="Four-bit adder built from NAND gates"
      className="board"
    >
      {(state) => {
        const a = readNumber(state.switches, aSwitch);
        const b = readNumber(state.switches, bSwitch);
        const cin = state.switches[carryIn] ? 1 : 0;
        const sum = readSum(state.signals);
        const expected = a + b + cin;
        return (
          <>
            <BoardWorld>
              <svg className="board-wires" width="1" height="1" aria-hidden>
                {state.wires.map((wire) => (
                  <BoardWire
                    key={`${wire.from}>${wire.to}`}
                    value={`${wire.from}>${wire.to}`}
                    from={wire.from}
                    to={wire.to}
                  />
                ))}
                <BoardDraft />
              </svg>
              {state.gates.map((gate) => (
                <BoardGate key={gate.id} value={gate.id}>
                  <GateFace gate={gate} />
                </BoardGate>
              ))}
              {state.gates.flatMap((gate) =>
                [
                  ...inputsOf(gate.kind),
                  ...(hasOutput(gate.kind) ? ["out"] : []),
                ].map((port) => (
                  <BoardPort
                    key={portKey(gate.id, port)}
                    value={portKey(gate.id, port)}
                  />
                )),
              )}
            </BoardWorld>

            <div className="board-panel board-readout" aria-live="off">
              <Readout label="A" value={a} />
              <span className="board-op">+</span>
              <Readout label="B" value={b} />
              <span className="board-op">+</span>
              <Readout label="Carry" value={cin} digits={1} />
              <span className="board-op">=</span>
              <Readout label="Sum" value={sum} digits={bits + 1} />
              <span
                className="board-status"
                data-state={
                  !state.stable ? "settling" : sum === expected ? "ok" : "off"
                }
              >
                {!state.stable
                  ? "settling"
                  : sum === expected
                    ? "settled"
                    : "edited"}
                <span className="board-tick">tick {state.tick}</span>
              </span>
            </div>

            <div className="board-panel board-toolbar">
              <div className="board-group" role="toolbar" aria-label="Clock">
                {controls.map((control) => (
                  <BoardControl
                    key={control.value}
                    value={control.value}
                    title={control.hint}
                  >
                    {control.value === "run"
                      ? state.running
                        ? "Pause"
                        : "Run"
                      : control.label}
                  </BoardControl>
                ))}
              </div>
              <span className="board-divider" />
              <div className="board-group" role="toolbar" aria-label="Edit">
                {edits.map((control) => (
                  <BoardControl
                    key={control.value}
                    value={control.value}
                    title={control.hint}
                  >
                    {control.label}
                  </BoardControl>
                ))}
                <span className="board-add-label">Add</span>
                {additions.map((control) => (
                  <BoardControl key={control.value} value={control.value}>
                    {control.label}
                  </BoardControl>
                ))}
              </div>
            </div>

            <p className="board-panel board-help">
              Click a switch to flip it. Drag from an output dot to an input dot
              to wire it. Keyboard: arrows move between gates, Alt+arrows move a
              gate, C wires its output, Delete removes it, Ctrl+Z undoes an
              edit.
            </p>
          </>
        );
      }}
    </Board>
  );
}

interface GateFaceProps {
  gate: Gate;
}

function GateFace({ gate }: GateFaceProps) {
  if (gate.kind === "switch") {
    return (
      <>
        <span className="gate-label">{gate.label}</span>
        <span className="gate-lever" />
      </>
    );
  }
  if (gate.kind === "lamp") {
    return (
      <>
        <span className="gate-bulb" />
        <span className="gate-label">{gate.label}</span>
      </>
    );
  }
  return <span className="gate-label">NAND</span>;
}

interface ReadoutProps {
  label: string;
  value: number;
  digits?: number;
}

function Readout({ label, value, digits = bits }: ReadoutProps) {
  return (
    <span className="board-number">
      <span className="board-number-label">{label}</span>
      <span className="board-number-value">{value}</span>
      <span className="board-number-bits">
        {value.toString(2).padStart(digits, "0")}
      </span>
    </span>
  );
}
