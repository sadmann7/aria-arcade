import type { ChipBuild } from "@/lib/computer/builds/builder";
import type { Signals } from "@/lib/computer/circuit/circuit";

import { createBuilder } from "@/lib/computer/builds/builder";
import { compile } from "@/lib/computer/circuit/engine";
import { powerOn } from "@/lib/computer/circuit/simulate";

// Wraps a chip in a switch per input pin and a lamp per output pin, so tests
// can set its inputs, let it settle and read its outputs.
export function benchFor({ chip, library }: ChipBuild) {
  const builder = createBuilder();
  builder.chip("dut", { chip, library }, chip.label, { x: 0, y: 0 });
  for (const pin of chip.inputs) {
    builder.add(`in-${pin}`, "switch", pin, { x: -200, y: 0 });
    builder.wire(`in-${pin}`, "dut", pin);
  }
  for (const pin of chip.outputs) {
    builder.add(`out-${pin}`, "lamp", pin, { x: 200, y: 0 });
    builder.wire(`dut:${pin}`, `out-${pin}`, "in");
  }
  const circuit = builder.layout();
  const engine = compile(circuit);
  let state = engine.load(powerOn(circuit, {}));
  let switches: Signals = {};

  const set = (inputs: Record<string, boolean>) => {
    switches = { ...switches };
    for (const [pin, value] of Object.entries(inputs))
      switches[`in-${pin}`] = value;
    const result = engine.run(
      state,
      engine.switchesOf(switches),
      100_000,
      true,
    );
    if (!result.stable) throw new Error(`${chip.label} never settled.`);
    state = result.state;
    return result.ticks;
  };
  const get = (pin: string) => state[engine.slotOf(`out-${pin}`) ?? -1] === 1;
  return { circuit, set, get };
}

export function word(name: string, value: number, width = 32) {
  const pins: Record<string, boolean> = {};
  for (let bit = 0; bit < width; bit++)
    pins[`${name}${bit}`] = ((value >>> bit) & 1) === 1;
  return pins;
}

export function readWord(
  get: (pin: string) => boolean,
  name: string,
  width = 32,
) {
  let value = 0;
  for (let bit = 0; bit < width; bit++)
    if (get(`${name}${bit}`)) value |= 1 << bit;
  return value | 0;
}
