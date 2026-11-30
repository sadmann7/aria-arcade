// @vitest-environment jsdom
import { mount } from "@ui-sdk/core/testing";
import { afterEach, describe, expect, test } from "vitest";

import { fourBitAdder } from "@/lib/computer/builds/adder";
import { createBuilder, defineChip } from "@/lib/computer/builds/builder";
import { fullAdderChip } from "@/lib/computer/builds/chips";
import { clockAndRegister } from "@/lib/computer/builds/register";
import { flat } from "@/lib/computer/circuit/chips";
import {
  facePorts,
  type Layout,
  portKey,
} from "@/lib/computer/circuit/circuit";
import { step } from "@/lib/computer/circuit/simulate";

import { circuitEditor, linksOn } from "./circuit-editor";

type View = ReturnType<typeof mount<typeof circuitEditor>>;

const views: View[] = [];

afterEach(() => {
  for (const view of views.splice(0)) view.unmount();
});

function markup(layout: Layout, buses: boolean) {
  const chips = layout.chips ?? {};
  const gates = layout.gates.map((gate) => `<gate value="${gate.id}"></gate>`);
  const ports = layout.gates.flatMap((gate) => {
    const { inputs, outputs } = facePorts(gate, chips, buses);
    return [...inputs, ...outputs].map(
      (port) => `<port value="${portKey(gate.id, port)}"></port>`,
    );
  });
  const links = linksOn({ ...layout, chips, buses }).flatMap((link) => {
    const props = `value="${link.key}" from="${link.from}" to="${link.to}" width="${link.wires.length}"`;
    return [
      `<wire ${props}></wire>`,
      link.wires.length > 1 ? `<value ${props}></value>` : "",
    ];
  });
  return `<root><world>${[...gates, ...ports, ...links].join("")}</world><readout></readout></root>`;
}

function open(layout: Layout, buses = true) {
  const view = mount(circuitEditor, { layout }, markup(layout, buses));
  view.api.setRunning(false);
  if (!buses) view.api.setBuses(false);
  views.push(view);
  return view;
}

function wireIn(view: View, from: string, to: string) {
  view.api.connect.start(from);
  view.api.connect.target(to);
  view.api.connect.commit({ reason: "connect-key" });
  view.api.connect.cancel();
}

const watched = [
  "data-on",
  "data-connect",
  "data-bus",
  "style",
  "d",
  "x",
  "y",
  "aria-checked",
];

function snapshot(view: View) {
  return [...view.root.querySelectorAll("[data-slot]")]
    .filter((el) =>
      /-(gate|port|wire|value)$/.test(el.getAttribute("data-slot") ?? ""),
    )
    .map((el) => [
      el.getAttribute("data-slot"),
      ...watched.map((name) => el.getAttribute(name)),
    ])
    .map((row) => JSON.stringify(row))
    .sort();
}

// A narrowed part that missed a change would differ from a fresh render of
// the same state.
function expectCurrent(view: View) {
  const { gates, wires, positions, chips, signals, switches, buses } =
    view.state;
  const fresh = open(
    { gates, wires, positions, chips, signals, switches },
    buses,
  );
  expect(snapshot(view)).toEqual(snapshot(fresh));
}

describe("circuit editor parts", () => {
  test("stay current through ticks, switches, moves and undo", () => {
    const view = open(fourBitAdder());
    view.api.advance(3);
    expectCurrent(view);

    view.api.toggle("a0");
    view.api.toggle("b1");
    expectCurrent(view);
    view.api.advance(4);
    expectCurrent(view);
    view.api.settle();
    expectCurrent(view);

    view.api.move.moveBy(["fa0n4"], 48, 24);
    expectCurrent(view);

    view.api.undoEdit();
    expectCurrent(view);
  });

  test("mark the source and candidates while wiring, and clear them after", async () => {
    const view = open(fourBitAdder());
    const roles = () =>
      [...view.root.querySelectorAll("[data-connect]")].map((el) =>
        el.getAttribute("data-connect"),
      );
    view.api.connect.start(portKey("a0", "out"));
    expect(roles().filter((role) => role === "source")).toHaveLength(1);
    expect(
      roles().filter((role) => role === "candidate").length,
    ).toBeGreaterThan(30);

    view.part("gate", "a0")?.focus();
    await view.keys("Escape");
    expect(roles()).toEqual([]);
  });

  test("show the gates inside an open chip, live", () => {
    const view = open(twoAdders());
    view.api.toggle("a");
    view.api.settle();
    expect(view.state.shown.sum).toBe(true);
    expect(view.state.shown["fa0:sum"]).toBe(true);
    expect(view.state.shown["fa0:a"]).toBe(true);

    view.api.open("fa0");
    const { gates, shown, signals } = view.state;
    expect(view.state.path).toEqual([{ id: "fa0", label: "Adder 0" }]);
    expect(gates.map((gate) => gate.id)).toEqual(
      fullAdderChip.chip.gates.map((gate) => gate.id),
    );
    for (const gate of gates.filter((item) => item.kind === "nand")) {
      expect(shown[gate.id]).toBe(Boolean(signals[`fa0/${gate.id}`]));
    }
    expect([shown.a, shown.b, shown.cin, shown.sum, shown.cout]).toEqual([
      true,
      false,
      false,
      true,
      false,
    ]);

    view.api.toggle("b");
    view.api.settle();
    expect([
      view.state.shown.b,
      view.state.shown.sum,
      view.state.shown.cout,
    ]).toEqual([true, false, true]);

    view.api.leaveTo(0);
    expect(view.state.path).toEqual([]);
    expect(view.state.gates.map((gate) => gate.id)).toContain("fa0");
  });

  test("change every copy of a chip when one is edited, and undo it", () => {
    const view = open(twoAdders());
    const nands = () =>
      flat({
        gates: view.state.top.gates,
        wires: view.state.top.wires,
        chips: view.state.chips,
      }).gates.filter((gate) => gate.kind === "nand").length;
    expect(nands()).toBe(18);

    view.api.open("fa1");
    view.api.remove("9");
    expect(nands()).toBe(16);
    expect(
      view.state.chips["full-adder"]?.gates.some((gate) => gate.id === "9"),
    ).toBe(false);

    view.api.remove("cout");
    expect(view.state.chips["full-adder"]?.outputs).toEqual(["sum"]);
    expect(view.state.top.wires).not.toContainEqual({
      from: "fa0:cout",
      to: "fa1:cin",
    });

    view.api.placeChip("full-adder");
    expect(view.state.gates.some((gate) => gate.kind === "chip")).toBe(false);

    view.api.undoEdit();
    view.api.undoEdit();
    expect(nands()).toBe(18);
    expect(view.state.top.wires).toContainEqual({
      from: "fa0:cout",
      to: "fa1:cin",
    });
    expect(view.state.path).toEqual([{ id: "fa1", label: "Adder 1" }]);
  });

  test("make a chip of the selection, keeping every signal", () => {
    const view = open(twoAdders());
    view.api.toggle("a");
    view.api.settle();
    const before = view.state.signals;
    view.api.select(["fa0", "fa1"]);
    view.api.makeChipOfSelection();
    const made = view.state.gates.find((gate) => gate.kind === "chip");
    expect(made?.chip).toBe("chip-1");
    expect(view.state.gates.map((gate) => gate.id).sort()).toEqual(
      ["a", "b", "c", made?.id ?? "", "sum"].sort(),
    );
    expect(view.state.signals[`${made?.id}/fa0/1`]).toBe(before["fa0/1"]);
    view.api.settle();
    expect(view.state.shown.sum).toBe(true);

    view.api.undoEdit();
    expect(view.state.signals["fa0/1"]).toBe(before["fa0/1"]);
    expect(view.state.gates.map((gate) => gate.id)).toContain("fa0");
  });

  test("rename a gate, and a chip on every copy", () => {
    const view = open(twoAdders());
    view.api.rename("fa0", "Low adder");
    view.api.renameChip("full-adder", "Adder");
    expect(view.state.gates.find((gate) => gate.id === "fa0")?.label).toBe(
      "Low adder",
    );
    expect(view.state.chips["full-adder"]?.label).toBe("Adder");
    view.api.open("fa1");
    view.api.rename("cout", "Carry");
    expect(
      view.state.chips["full-adder"]?.gates.find((gate) => gate.id === "cout")
        ?.label,
    ).toBe("Carry");
    view.api.undoEdit();
    view.api.undoEdit();
    expect(view.state.chips["full-adder"]?.label).toBe("Full adder");
  });

  test("break a chip apart, keeping every signal, and undo it", () => {
    const view = open(twoAdders());
    view.api.toggle("a");
    view.api.settle();
    const before = view.state.signals;
    view.api.select(["fa0"]);
    view.api.breakSelected();
    const ids = view.state.gates.map((gate) => gate.id);
    expect(ids).not.toContain("fa0");
    expect(ids).toContain("fa1");
    expect(
      view.state.gates.filter((gate) => gate.kind === "nand"),
    ).toHaveLength(9);
    expect(view.state.selected).toHaveLength(9);
    expect(view.state.signals["1"]).toBe(before["fa0/1"]);
    view.api.settle();
    expect(view.state.shown.sum).toBe(true);

    view.api.undoEdit();
    expect(view.state.gates.map((gate) => gate.id)).toContain("fa0");
    expect(view.state.signals["fa0/1"]).toBe(before["fa0/1"]);
  });

  test("draw numbered pins as buses, with values, and wire them", () => {
    const view = open(twoWords());
    const linkOf = (from: string, to: string) =>
      linksOn(view.state).find((link) => link.from === from && link.to === to);
    expect(linksOn(view.state)).toHaveLength(9);
    expect(linkOf("a:*q0", "b:*d0")?.wires).toHaveLength(4);
    view.api.toggle("s0");
    view.api.toggle("s2");
    view.api.settle();
    expect(view.state.values["a:*q0>b:*d0"]).toBe("10");
    expect(view.state.shown["a:*q0"]).toBe(true);
    expect(view.part("value", "a:*q0>b:*d0")?.getAttribute("data-on")).toBe("");
    expectCurrent(view);

    view.api.move.moveBy(["b"], 48, 24);
    expectCurrent(view);

    const wire = (from: string, to: string) => wireIn(view, from, to);
    const wired = view.state.top.wires.length;
    wire("a:*q0", "b:*d0");
    expect(view.state.top.wires).toHaveLength(wired - 4);
    expect(linkOf("a:*q0", "b:*d0")).toBe(undefined);
    wire("a:*q0", "s0:out");
    expect(view.state.top.wires).toHaveLength(wired - 4);
    wire("a:*q0", "b:*d0");
    expect(view.state.top.wires).toHaveLength(wired);
    view.api.undoEdit();
    expect(view.state.top.wires).toHaveLength(wired - 4);
    view.api.redoEdit();
    expectCurrent(view);

    const height = () => view.part("gate", "a")?.style.height;
    const bused = height();
    view.api.setBuses(false);
    expect(linksOn(view.state)).toHaveLength(12);
    expect(view.state.values).toEqual({});
    expect(height()).not.toBe(bused);
    expect(height()).toBe(
      open(twoWords(), false).part("gate", "a")?.style.height,
    );
  });

  test("wire single pins into and out of a bus", () => {
    const view = open(twoWords());
    const wire = (from: string, to: string) => wireIn(view, from, to);
    const into = () =>
      view.state.top.wires.filter((item) => item.to.startsWith("b:"));
    view.api.remove("a");
    expect(into()).toEqual([]);
    wire("s2:out", "b:*d0");
    wire("s3:out", "b:*d0");
    expect(into()).toEqual([
      { from: "s2:out", to: "b:d0" },
      { from: "s3:out", to: "b:d1" },
    ]);
    wire("s2:out", "b:*d0");
    expect(into()).toEqual([{ from: "s3:out", to: "b:d1" }]);
    for (const id of ["s0", "s1", "s2"]) wire(`${id}:out`, "b:*d0");
    expect(into()).toHaveLength(4);
    wire("s3:out", "b:*d0");
    expect(into()).toHaveLength(3);

    const lamp = { from: "b:q0", to: "l0:in" };
    expect(view.state.top.wires).toContainEqual(lamp);
    wire("b:*q0", "l0:in");
    expect(view.state.top.wires).not.toContainEqual(lamp);
    wire("b:*q0", "l0:in");
    expect(view.state.top.wires).toContainEqual(lamp);
  });

  test("run fast frames that land exactly where step would", () => {
    const layout = clockAndRegister();
    const view = open(layout);
    view.api.toggle("clock-on");
    view.api.toggle("load");
    view.api.toggle("d0");
    view.api.toggle("d2");
    view.api.fastFrame(5);
    view.api.fastFrame(5);
    const { tick, signals, switches } = view.state;
    expect(tick).toBeGreaterThan(100);
    let expected = layout.signals ?? {};
    for (let count = 0; count < tick; count++) {
      expected = step(layout, expected, switches);
    }
    expect(signals).toEqual(expected);
    expect(view.state.stable).toBe(false);
  });
});

const inverters = defineChip("inverters", "Inverters", (chip) => {
  for (let bit = 0; bit < 4; bit++) {
    chip.add(`d${bit}`, "input", `D${bit}`, { x: 0, y: bit * 72 });
    chip.add(`n${bit}`, "nand", `NAND ${bit}`, { x: 128, y: bit * 72 });
    chip.wire(`d${bit}`, `n${bit}`, "a");
    chip.wire(`d${bit}`, `n${bit}`, "b");
    chip.add(`q${bit}`, "output", `Q${bit}`, { x: 256, y: bit * 72 });
    chip.wire(`n${bit}`, `q${bit}`, "in");
  }
});

function twoWords() {
  const builder = createBuilder();
  builder.chip("a", inverters, "A", { x: 200, y: 0 });
  builder.chip("b", inverters, "B", { x: 500, y: 0 });
  for (let bit = 0; bit < 4; bit++) {
    builder.add(`s${bit}`, "switch", `S${bit}`, { x: 0, y: bit * 72 });
    builder.wire(`s${bit}`, "a", `d${bit}`);
    builder.wire(`a:q${bit}`, "b", `d${bit}`);
    builder.add(`l${bit}`, "lamp", `L${bit}`, { x: 800, y: bit * 72 });
    builder.wire(`b:q${bit}`, `l${bit}`, "in");
  }
  return builder.layout();
}

function twoAdders() {
  const builder = createBuilder();
  for (const id of ["a", "b", "c"]) {
    builder.add(id, "switch", id, { x: 0, y: 0 });
  }
  builder.chip("fa0", fullAdderChip, "Adder 0", { x: 200, y: 0 });
  builder.chip("fa1", fullAdderChip, "Adder 1", { x: 200, y: 300 });
  builder.wire("a", "fa0", "a");
  builder.wire("b", "fa0", "b");
  builder.wire("c", "fa0", "cin");
  builder.wire("a", "fa1", "a");
  builder.wire("b", "fa1", "b");
  builder.wire("fa0:cout", "fa1", "cin");
  builder.add("sum", "lamp", "Sum", { x: 400, y: 0 });
  builder.wire("fa0:sum", "sum", "in");
  return builder.layout();
}
