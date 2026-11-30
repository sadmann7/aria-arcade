import { describe, expect, test } from "vitest";

import type { Signals } from "@/lib/circuit/circuit";

import { readNumber } from "@/lib/builds/adder";
import {
  clockAndRegister,
  clockIsHigh,
  clockOn,
  load,
  qLamp,
  registerBits,
  registerSwitches,
  ringLength,
} from "@/lib/builds/register";
import { settle, step } from "@/lib/circuit/simulate";

const circuit = clockAndRegister();

function readQ(signals: Signals) {
  return readNumber(signals, qLamp, registerBits);
}

function run(signals: Signals, switches: Signals, ticks: number) {
  const trace: Signals[] = [];
  let current = signals;
  for (let tick = 0; tick < ticks; tick++) {
    current = step(circuit, current, switches);
    trace.push(current);
  }
  return trace;
}

function risingEdges(trace: Signals[]) {
  const edges: number[] = [];
  trace.forEach((signals, tick) => {
    const before = tick > 0 && clockIsHigh(trace[tick - 1] ?? {});
    if (clockIsHigh(signals) && !before) edges.push(tick);
  });
  return edges;
}

function last<T>(items: T[]): T {
  const item = items.at(-1);
  if (item === undefined) throw new Error("Empty list.");
  return item;
}

describe("clock and register", () => {
  test("is built from 45 NAND gates", () => {
    const nands = circuit.gates.filter((gate) => gate.kind === "nand");
    expect(nands).toHaveLength(ringLength + 2 + 9 * registerBits);
  });

  test("powers on settled, with the clock low and the register cleared", () => {
    const result = settle(circuit, circuit.signals ?? {}, {});
    expect(result.stable).toBe(true);
    expect(result.ticks).toBe(0);
    expect(clockIsHigh(result.signals)).toBe(false);
    expect(readQ(result.signals)).toBe(0);
  });

  test("ticks with a period of twice the ring's length while it's on", () => {
    const trace = run(circuit.signals ?? {}, { [clockOn]: true }, 120);
    const edges = risingEdges(trace);
    expect(edges.length).toBeGreaterThan(5);
    for (let index = 1; index < edges.length; index++) {
      expect((edges[index] ?? 0) - (edges[index - 1] ?? 0)).toBe(
        2 * ringLength,
      );
    }
  });

  test("stops low when it's turned off", () => {
    const running = run(circuit.signals ?? {}, { [clockOn]: true }, 40);
    const stopped = settle(circuit, last(running), {});
    expect(stopped.stable).toBe(true);
    expect(clockIsHigh(stopped.signals)).toBe(false);
  });

  test("loads every value on a rising edge while Load is on", () => {
    for (let value = 0; value < 1 << registerBits; value++) {
      const switches = registerSwitches(value, {
        [clockOn]: true,
        [load]: true,
      });
      const trace = run(circuit.signals ?? {}, switches, 6 * ringLength);
      const first = risingEdges(trace)[0];
      expect(first).toBeDefined();
      trace
        .slice(0, first)
        .forEach((signals) => expect(readQ(signals)).toBe(0));
      expect(readQ(last(trace))).toBe(value);
    }
  });

  test("holds its value while Load is off, whatever D does", () => {
    const loaded = run(
      circuit.signals ?? {},
      registerSwitches(9, { [clockOn]: true, [load]: true }),
      4 * ringLength,
    );
    let signals = last(loaded);
    expect(readQ(signals)).toBe(9);
    for (const value of [0, 15, 6]) {
      const trace = run(
        signals,
        registerSwitches(value, { [clockOn]: true }),
        6 * ringLength,
      );
      trace.forEach((state) => expect(readQ(state)).toBe(9));
      signals = last(trace);
    }
  });

  test("changes Q only in the six ticks after a rising edge", () => {
    let signals = circuit.signals ?? {};
    const trace: Signals[] = [];
    for (const value of [5, 12, 3, 10]) {
      const part = run(
        signals,
        registerSwitches(value, { [clockOn]: true, [load]: true }),
        3 * ringLength,
      );
      trace.push(...part);
      signals = last(part);
    }
    const edges = risingEdges(trace);
    trace.forEach((state, tick) => {
      if (tick === 0 || readQ(state) === readQ(trace[tick - 1] ?? {})) return;
      const since = tick - Math.max(...edges.filter((edge) => edge <= tick));
      // A bit that clears passes through one more gate than a bit that sets.
      expect(since).toBeLessThanOrEqual(6);
      expect(since).toBeLessThan(ringLength);
    });
  });
});
