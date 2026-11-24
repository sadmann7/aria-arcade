import { describe, expect, test } from "vitest";

import type { Signals } from "@/lib/circuit/circuit";

import { readNumber } from "@/lib/builds/adder";
import {
  accumulatorLamp,
  clockIsHigh,
  clockOn,
  counter,
  dataBits,
  execute,
  type Instruction,
  type Machine,
  opcodes,
  pcBits,
  pcLamp,
  programSwitches,
  readProgram,
  ringLength,
  simpleCpu,
} from "@/lib/builds/cpu";
import { settle, step } from "@/lib/circuit/simulate";

const circuit = simpleCpu();

function read(signals: Signals): Machine {
  return {
    pc: readNumber(signals, pcLamp, pcBits),
    a: readNumber(signals, accumulatorLamp, dataBits),
  };
}

function isClock(id: string) {
  return id.startsWith("cpu-");
}

// Runs the clock and reads the machine just before each rising edge after the
// first, so entry n is the state after n instructions.
function runCycles(program: Instruction[], cycles: number) {
  const switches = { ...programSwitches(program), [clockOn]: true };
  let signals = settle(circuit, circuit.signals ?? {}, {
    ...switches,
    [clockOn]: false,
  }).signals;
  const states: Machine[] = [read(signals)];
  let previous = signals;
  let edges = 0;
  for (let tick = 0; edges <= cycles; tick++) {
    signals = step(circuit, signals, switches);
    if (clockIsHigh(signals) && !clockIsHigh(previous)) {
      if (edges > 0) states.push(read(previous));
      edges++;
    }
    previous = signals;
    if (tick > 4 * ringLength * (cycles + 2)) throw new Error("No clock.");
  }
  return states;
}

function expected(program: Instruction[], cycles: number) {
  const states: Machine[] = [{ pc: 0, a: 0 }];
  for (let cycle = 0; cycle < cycles; cycle++) {
    states.push(execute(program, states.at(-1) ?? { pc: 0, a: 0 }));
  }
  return states;
}

describe("simple cpu", () => {
  test("is built from 214 NAND gates", () => {
    const nands = circuit.gates.filter((gate) => gate.kind === "nand");
    const rom = 9 * 6;
    const decode = 7;
    const slice = 2 + 4 + 2 + 9 + 9;
    const counterLogic = 4 + 2 * (3 + 9);
    expect(nands).toHaveLength(
      ringLength + 2 + rom + decode + 4 * slice + counterLogic,
    );
    expect(nands).toHaveLength(214);
  });

  test("powers on settled with the clock off", () => {
    const switches = { ...circuit.switches, [clockOn]: false };
    const result = settle(circuit, circuit.signals ?? {}, switches);
    expect(result.stable).toBe(true);
    expect(read(result.signals)).toEqual({ pc: 0, a: 0 });
  });

  test("runs the counter", () => {
    expect(readProgram(programSwitches(counter))).toEqual(counter);
    expect(runCycles(counter, 12)).toEqual(expected(counter, 12));
  });

  test.each(opcodes.slice(0, 3))(
    "runs %s on every operand and accumulator",
    (op) => {
      for (let a = 0; a < 16; a++) {
        for (let operand = 0; operand < 16; operand++) {
          const program: Instruction[] = [
            { op: "LDA", operand: a },
            { op, operand },
            { op: "JMP", operand: 2 },
            { op: "LDA", operand: 0 },
          ];
          expect(runCycles(program, 3)).toEqual(expected(program, 3));
        }
      }
    },
  );

  test("jumps to every word from every word", () => {
    for (let from = 0; from < 4; from++) {
      for (let to = 0; to < 4; to++) {
        const program: Instruction[] = Array.from({ length: 4 }, (_, word) =>
          word === from
            ? { op: "JMP", operand: to }
            : { op: "ADD", operand: word + 1 },
        );
        expect(runCycles(program, 8)).toEqual(expected(program, 8));
      }
    }
  });

  test("settles each instruction well before the next rising edge", () => {
    const programs: Instruction[][] = [
      counter,
      [
        { op: "LDA", operand: 15 },
        { op: "SUB", operand: 1 },
        { op: "ADD", operand: 9 },
        { op: "JMP", operand: 1 },
      ],
      [
        { op: "SUB", operand: 15 },
        { op: "SUB", operand: 1 },
        { op: "ADD", operand: 15 },
        { op: "JMP", operand: 3 },
      ],
    ];
    for (const program of programs) {
      const switches = { ...programSwitches(program), [clockOn]: true };
      let signals = circuit.signals ?? {};
      let previous = signals;
      let edge = -1;
      let latest = 0;
      for (let tick = 0; tick < 20 * ringLength; tick++) {
        signals = step(circuit, signals, switches);
        if (clockIsHigh(signals) && !clockIsHigh(previous)) edge = tick;
        const changed = Object.keys(signals).some(
          (id) => !isClock(id) && signals[id] !== previous[id],
        );
        if (edge >= 0 && changed) latest = Math.max(latest, tick - edge);
        previous = signals;
      }
      expect(latest).toBeGreaterThan(ringLength);
      expect(latest).toBeLessThan(2 * ringLength - 4);
    }
  });
});
