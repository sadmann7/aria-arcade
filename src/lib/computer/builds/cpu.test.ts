import { describe, expect, test } from "vitest";

import type { Signals } from "@/lib/computer/circuit/circuit";

import { flat } from "@/lib/computer/circuit/chips";
import { compile } from "@/lib/computer/circuit/engine";
import { settle, step } from "@/lib/computer/circuit/simulate";

import { readNumber } from "./adder";
import {
  accumulatorLamp,
  clockIsHigh,
  clockLamp,
  clockOn,
  clockTap,
  dataBits,
  execute,
  type Instruction,
  type Machine,
  pcBits,
  pcLamp,
  programSwitches,
  ramLamp,
  ramWords,
  readProgram,
  ringLength,
  simpleCpu,
  sumDown,
} from "./cpu";

const circuit = simpleCpu();

const start: Machine = { pc: 0, a: 0, ram: [0, 0, 0, 0] };

function read(signals: Signals): Machine {
  return {
    pc: readNumber(signals, pcLamp, pcBits),
    a: readNumber(signals, accumulatorLamp, dataBits),
    ram: Array.from({ length: ramWords }, (_, word) =>
      readNumber(signals, (bit) => ramLamp(word, bit), dataBits),
    ),
  };
}

function isClock(id: string) {
  return id.startsWith("clock/") || id === clockOn || id === clockLamp;
}

function fill(program: Instruction[]) {
  const words = [...program];
  while (words.length < 8) words.push({ op: "JMP", operand: words.length });
  return words;
}

// Runs the clock and reads the machine on each falling edge, when the
// registers have settled and RAM isn't being written, so entry n is the state
// after n instructions.
const engine = compile(circuit);

const watched = [
  ...Array.from({ length: pcBits }, (_, bit) => pcLamp(bit)),
  ...Array.from({ length: dataBits }, (_, bit) => accumulatorLamp(bit)),
  ...Array.from({ length: ramWords * dataBits }, (_, index) =>
    ramLamp(Math.floor(index / dataBits), index % dataBits),
  ),
];

function readState(state: Uint8Array) {
  const signals: Signals = {};
  for (const id of watched) signals[id] = state[engine.slotOf(id) ?? -1] === 1;
  return read(signals);
}

// The compiled engine ticks exactly like `step` (its own tests prove it), so
// these long runs use it.
function runCycles(program: Instruction[], cycles: number) {
  const switches = { ...programSwitches(program), [clockOn]: true };
  const clock = engine.slotOf(clockTap) ?? -1;
  let state = engine.run(
    engine.load(circuit.signals ?? {}),
    engine.switchesOf({ ...switches, [clockOn]: false }),
    1000,
    true,
  ).state;
  const states: Machine[] = [readState(state)];
  const running = engine.switchesOf(switches);
  for (let tick = 0; states.length <= cycles; tick++) {
    const next = engine.run(state, running, 1).state;
    if (next[clock] === 0 && state[clock] === 1) states.push(readState(next));
    state = next;
    if (tick > 4 * ringLength * (cycles + 2)) throw new Error("No clock.");
  }
  return states;
}

function expected(program: Instruction[], cycles: number) {
  const states: Machine[] = [start];
  for (let cycle = 0; cycle < cycles; cycle++) {
    states.push(execute(program, states.at(-1) ?? start));
  }
  return states;
}

function check(program: Instruction[], cycles: number) {
  const words = fill(program);
  expect(runCycles(words, cycles)).toEqual(expected(words, cycles));
}

describe("simple cpu", { timeout: 60_000 }, () => {
  test("is built from 477 NAND gates", () => {
    const nands = flat(circuit).gates.filter((gate) => gate.kind === "nand");
    const clock = ringLength + 2;
    const rom = 7 * 21;
    const control = 18 + 6 + 9 + 3 * (3 + 9);
    const ram = 2 + 4 + 4 * 4 + 16 * 4 + 4 * 9;
    const slice = 3 + 2 + 4 + 2 + 9 + 9;
    expect(nands).toHaveLength(clock + rom + control + ram + 4 * slice);
    expect(nands).toHaveLength(477);
  });

  test("powers on settled with the clock off", () => {
    const switches = { ...circuit.switches, [clockOn]: false };
    const result = settle(circuit, circuit.signals ?? {}, switches);
    expect(result.stable).toBe(true);
    expect(read(result.signals)).toEqual(start);
  });

  test("sums 4 + 3 + 2 + 1 into RAM and halts", () => {
    expect(readProgram(programSwitches(sumDown))).toEqual(sumDown);
    const states = runCycles(sumDown, 30);
    expect(states).toEqual(expected(sumDown, 30));
    expect(states.at(-1)).toEqual({ pc: 7, a: 0, ram: [10, 1, 0, 0] });
  });

  test.each(["ADD", "SUB"] as const)(
    "runs %s on every operand and accumulator",
    (op) => {
      for (let a = 0; a < 16; a++) {
        for (let operand = 0; operand < 16; operand++) {
          check(
            [
              { op: "LDA", operand: a },
              { op, operand },
            ],
            2,
          );
        }
      }
    },
  );

  test("stores, loads and adds every value at every address", () => {
    for (let address = 0; address < ramWords; address++) {
      for (let a = 0; a < 16; a++) {
        const other = (address + 1) % ramWords;
        check(
          [
            { op: "LDA", operand: a },
            { op: "STA", operand: address },
            { op: "LDA", operand: 15 - a },
            { op: "STA", operand: other },
            { op: "ADM", operand: address },
            { op: "LDM", operand: address },
          ],
          6,
        );
      }
    }
  });

  test("adds every pair of values from RAM", () => {
    for (let a = 0; a < 16; a++) {
      for (let b = 0; b < 16; b++) {
        check(
          [
            { op: "LDA", operand: b },
            { op: "STA", operand: 2 },
            { op: "LDA", operand: a },
            { op: "ADM", operand: 2 },
          ],
          4,
        );
      }
    }
  });

  test("jumps to every word, and on JNZ only while A isn't zero", () => {
    for (let to = 0; to < 8; to++) {
      for (const a of [0, 1, 8]) {
        for (const op of ["JMP", "JNZ"] as const) {
          check(
            [
              { op: "LDA", operand: a },
              { op, operand: to },
            ],
            5,
          );
        }
      }
    }
  });

  test("settles each instruction well before the next rising edge", () => {
    const programs = [
      sumDown,
      fill([
        { op: "LDA", operand: 15 },
        { op: "STA", operand: 3 },
        { op: "ADM", operand: 3 },
        { op: "SUB", operand: 1 },
        { op: "JNZ", operand: 2 },
      ]),
    ];
    for (const program of programs) {
      const switches = { ...programSwitches(program), [clockOn]: true };
      let signals = circuit.signals ?? {};
      let previous = signals;
      let edge = -1;
      let latest = 0;
      for (let tick = 0; tick < 40 * ringLength; tick++) {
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
