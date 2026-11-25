import { describe, expect, test } from "vitest";

import { simpleCpu } from "@/lib/builds/cpu";
import { registerFileChip } from "@/lib/builds/riscv/units";
import {
  formatValue,
  linksOf,
  linkValue,
  shownPort,
} from "@/lib/circuit/buses";
import {
  busOf,
  type Chip,
  facePorts,
  type Gate,
  pinLabel,
  portOffset,
  portsOf,
  sizeOf,
} from "@/lib/circuit/circuit";

const cpu = simpleCpu();
const chips = cpu.chips ?? {};
const gateOf = (id: string) => cpu.gates.find((gate) => gate.id === id);

function gate(id: string): Gate {
  const found = gateOf(id);
  if (!found) throw new Error(`No gate ${id}.`);
  return found;
}

describe("buses", () => {
  test("group numbered pins in order, keeping the rest on their own", () => {
    const ram = gate("ram");
    expect(facePorts(ram, chips, true)).toEqual({
      inputs: ["*d0", "*dn0", "*n0", "store", "hold"],
      outputs: ["*m0"],
    });
    expect(busOf(ram, "dn2", chips)).toEqual({
      name: "*dn0",
      label: "A0–3 not",
      pins: ["dn0", "dn1", "dn2", "dn3"],
    });
    expect(facePorts(ram, chips, false)).toEqual(portsOf(ram, chips));
    expect(facePorts(gate("rom0"), chips, true).inputs).toEqual([
      "*i0",
      "*s0",
      "*s0n",
    ]);
  });

  test("leave a lone number or a gap in the numbers alone", () => {
    const inc = gate("inc");
    expect(facePorts(inc, chips, true).inputs).toEqual(["*q0", "q0n"]);
    const alu = gate("alu0");
    expect(facePorts(alu, chips, true)).toEqual(portsOf(alu, chips));
  });

  test("go by the pins' labels, so a made chip's in1 and in2 stay apart", () => {
    const made = (labels: string[]): Record<string, Chip> => ({
      made: {
        name: "made",
        label: "Made",
        inputs: labels.map((_, index) => `in${index + 1}`),
        outputs: [],
        gates: labels.map((label, index) => ({
          id: `in${index + 1}`,
          kind: "input",
          label,
        })),
        wires: [],
        positions: {},
      },
    });
    const block: Gate = { id: "m", kind: "chip", label: "M", chip: "made" };
    expect(facePorts(block, made(["A", "B", "Carry in"]), true).inputs).toEqual(
      ["in1", "in2", "in3"],
    );
    const named = made(["A0", "A1", "Carry in"]);
    expect(facePorts(block, named, true).inputs).toEqual(["*in1", "in3"]);
    expect(pinLabel(block, "*in1", named)).toBe("A0–1");
  });

  test("label a bus with the range of its pins", () => {
    const ram = gate("ram");
    expect(pinLabel(ram, "*d0", chips)).toBe("A0–3");
    expect(pinLabel(ram, "*dn0", chips)).toBe("A0–3 not");
    expect(pinLabel(gate("rom0"), "*i0", chips)).toBe("0–7");
    expect(pinLabel(gate("rom0"), "*s0n", chips)).toBe("S0–2 not");
    expect(pinLabel(ram, "dn1", chips)).toBe("A1 not");
  });

  test("draw a pin where its bus is and shrink the block", () => {
    const ram = gate("ram");
    expect(portOffset(ram, "d3", chips, true)).toEqual(
      portOffset(ram, "*d0", chips, true),
    );
    expect(portOffset(ram, "dn0", chips, true).y).toBeGreaterThan(
      portOffset(ram, "d3", chips, true).y,
    );
    expect(sizeOf(ram, chips, true).height).toBeLessThan(
      sizeOf(ram, chips).height,
    );
  });

  test("turn the register file's 113 pins into 8", () => {
    const { chip, library } = registerFileChip;
    const regs: Gate = { id: "regs", kind: "chip", label: "", chip: chip.name };
    const { inputs, outputs } = portsOf(regs, library);
    expect(inputs.length + outputs.length).toBe(113);
    const face = facePorts(regs, library, true);
    expect([...face.inputs, ...face.outputs]).toEqual([
      "*wd0",
      "*rd0",
      "we",
      "clk",
      "*ra0",
      "*rb0",
      "*a0",
      "*b0",
    ]);
  });

  test("draw each bit's wire into a bus as one link with its value", () => {
    const links = linksOf(cpu.gates, cpu.wires, chips);
    const zero = links.filter((link) => link.to === "zero:*qn0");
    expect(zero.map((link) => link.from)).toEqual([
      "acc0-flop:qn",
      "acc1-flop:qn",
      "acc2-flop:qn",
      "acc3-flop:qn",
    ]);
    const into = links.filter((link) => link.to === "rom0:*i0");
    expect(into).toHaveLength(8);
    expect(links.reduce((sum, link) => sum + link.wires.length, 0)).toBe(
      cpu.wires.length,
    );
    expect(shownPort("ram:m2", gateOf, chips)).toBe("ram:*m0");
  });

  test("read a link's value from its wires", () => {
    const { wires, chips: library } = {
      wires: [
        { from: "a:q0", to: "b:d0" },
        { from: "a:q1", to: "b:d1" },
        { from: "a:q2", to: "b:d2" },
      ],
      chips: {
        r: {
          name: "r",
          label: "R",
          inputs: ["d0", "d1", "d2"],
          outputs: ["q0", "q1", "q2"],
          gates: [],
          wires: [],
          positions: {},
        },
      },
    };
    const gates: Gate[] = [
      { id: "a", kind: "chip", label: "A", chip: "r" },
      { id: "b", kind: "chip", label: "B", chip: "r" },
    ];
    const [link] = linksOf(gates, wires, library);
    expect(link?.from).toBe("a:*q0");
    expect(link?.to).toBe("b:*d0");
    const on = new Set(["a:q0", "a:q2"]);
    expect(link && linkValue(link, (wire) => on.has(wire.from))).toBe(5);
    expect(formatValue(5, 3)).toBe("5");
    expect(formatValue(0x1234, 32)).toBe("0x00001234");
  });
});
