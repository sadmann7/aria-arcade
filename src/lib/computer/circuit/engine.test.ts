import { describe, expect, test } from "vitest";

import { fourBitAdder, switchesFor } from "@/lib/computer/builds/adder";
import { createBuilder } from "@/lib/computer/builds/builder";
import { fullAdderChip } from "@/lib/computer/builds/chips";
import {
  clockOn,
  type Instruction,
  opcodes,
  programSwitches,
  simpleCpu,
} from "@/lib/computer/builds/cpu";
import {
  clockAndRegister,
  registerSwitches,
} from "@/lib/computer/builds/register";

import type { Circuit, Signals } from "./circuit";

import { compile } from "./engine";
import { settle, step } from "./simulate";

// Replays the same switches through `step` and the engine, a tick at a time,
// and returns the first tick where they differ, or -1.
function firstDifference(circuit: Circuit, start: Signals, inputs: Signals[]) {
  const engine = compile(circuit);
  let signals = start;
  let state = engine.load(start);
  for (const [tick, switches] of inputs.entries()) {
    signals = step(circuit, signals, switches);
    state = engine.run(state, engine.switchesOf(switches), 1).state;
    const read = engine.read(state);
    const ids = new Set([...Object.keys(read), ...Object.keys(signals)]);
    if ([...ids].some((id) => read[id] !== Boolean(signals[id]))) return tick;
  }
  return -1;
}

function random(seed: number) {
  let value = seed;
  return () => {
    value = (value * 1103515245 + 12345) % 2147483648;
    return value / 2147483648;
  };
}

describe("compiled engine", () => {
  test("ticks exactly like step on the adder as its inputs change", () => {
    const next = random(1);
    const inputs = Array.from({ length: 400 }, (_, tick) =>
      switchesFor(
        Math.floor(tick / 20) % 16,
        Math.floor(next() * 16),
        next() < 0.5,
      ),
    );
    expect(firstDifference(fourBitAdder(), {}, inputs)).toBe(-1);
  });

  test("ticks exactly like step on the clock and register", () => {
    const circuit = clockAndRegister();
    const inputs = Array.from({ length: 600 }, (_, tick) =>
      registerSwitches(Math.floor(tick / 37) % 16, {
        "clock-on": tick > 5 && tick % 300 < 250,
        load: tick % 90 < 60,
      }),
    );
    expect(firstDifference(circuit, circuit.signals ?? {}, inputs)).toBe(-1);
  });

  test("ticks exactly like step on the CPU running programs", () => {
    const cpu = simpleCpu();
    const next = random(7);
    const programs: Instruction[][] = [
      [],
      Array.from({ length: 8 }, () => ({
        op: opcodes[Math.floor(next() * 8)] ?? "LDA",
        operand: Math.floor(next() * 16),
      })),
    ];
    for (const program of programs) {
      const switches = program.length
        ? { ...programSwitches(program), [clockOn]: true }
        : (cpu.switches ?? {});
      const inputs = Array.from({ length: 1500 }, () => switches);
      expect(firstDifference(cpu, cpu.signals ?? {}, inputs)).toBe(-1);
    }
  });

  test("ticks exactly like step through chips, loops and unwired inputs", () => {
    const builder = createBuilder();
    builder.add("s", "switch", "S", { x: 0, y: 0 });
    builder.chip("fa", fullAdderChip, "Adder", { x: 100, y: 0 });
    builder.wire("s", "fa", "a");
    builder.wire("fa:cout", "fa", "b");
    builder.add("ring", "nand", "Ring", { x: 200, y: 0 });
    builder.wire("ring", "ring", "a");
    builder.wire("s", "ring", "b");
    builder.add("half", "nand", "Half", { x: 200, y: 100 });
    builder.wire("s", "half", "a");
    builder.add("dark", "lamp", "Dark", { x: 300, y: 0 });
    builder.add("sum", "lamp", "Sum", { x: 300, y: 100 });
    builder.wire("fa:sum", "sum", "in");
    const inputs = Array.from({ length: 200 }, (_, tick) => ({
      s: tick % 23 < 11,
    }));
    expect(firstDifference(builder.layout(), {}, inputs)).toBe(-1);
  });

  test("runs many ticks at once and settles like step", () => {
    const cpu = simpleCpu();
    const engine = compile(cpu);
    const switches = cpu.switches ?? {};
    let signals = cpu.signals ?? {};
    for (let tick = 0; tick < 700; tick++) {
      signals = step(cpu, signals, switches);
    }
    const ran = engine.run(
      engine.load(cpu.signals ?? {}),
      engine.switchesOf(switches),
      700,
    );
    expect(engine.read(ran.state)).toEqual(signals);

    const adder = fourBitAdder();
    const settled = settle(adder, {}, switchesFor(9, 7, true));
    const fast = compile(adder);
    const result = fast.run(
      fast.load({}),
      fast.switchesOf(switchesFor(9, 7, true)),
      1000,
      true,
    );
    expect(result.stable).toBe(true);
    expect(result.ticks).toBe(settled.ticks);
    expect(fast.read(result.state)).toEqual(settled.signals);
  });
});
