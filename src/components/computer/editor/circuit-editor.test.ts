// @vitest-environment jsdom
import { mount } from "@ui-sdk/core/testing";
import { afterEach, describe, expect, test } from "vitest";

import { circuitEditor } from "@/components/editor/circuit-editor";
import { fourBitAdder } from "@/lib/builds/adder";
import { createBuilder } from "@/lib/builds/builder";
import { fullAdderChip } from "@/lib/builds/chips";
import { clockAndRegister } from "@/lib/builds/register";
import { flat } from "@/lib/circuit/chips";
import { type Layout, portKey, portsOf } from "@/lib/circuit/circuit";
import { step } from "@/lib/circuit/simulate";

type View = ReturnType<typeof mount<typeof circuitEditor>>;

const views: View[] = [];

afterEach(() => {
  for (const view of views.splice(0)) view.unmount();
});

function markup(layout: Layout) {
  const gates = layout.gates.map((gate) => `<gate value="${gate.id}"></gate>`);
  const ports = layout.gates.flatMap((gate) => {
    const { inputs, outputs } = portsOf(gate, layout.chips);
    return [...inputs, ...outputs].map(
      (port) => `<port value="${portKey(gate.id, port)}"></port>`,
    );
  });
  const wires = layout.wires.map(
    (wire) =>
      `<wire value="${wire.from}>${wire.to}" from="${wire.from}" to="${wire.to}"></wire>`,
  );
  return `<root><world>${[...gates, ...ports, ...wires].join("")}</world><readout></readout></root>`;
}

function open(layout: Layout) {
  const view = mount(circuitEditor, { layout }, markup(layout));
  view.api.setRunning(false);
  views.push(view);
  return view;
}

const watched = ["data-on", "data-connect", "style", "d", "aria-checked"];

function snapshot(view: View) {
  return [...view.root.querySelectorAll("[data-slot]")]
    .filter((el) =>
      /-(gate|port|wire)$/.test(el.getAttribute("data-slot") ?? ""),
    )
    .map((el) => [
      el.getAttribute("data-slot"),
      ...watched.map((name) => el.getAttribute(name)),
    ]);
}

// A narrowed part that missed a change would differ from a fresh render of
// the same state.
function expectCurrent(view: View) {
  const { gates, wires, positions, signals, switches } = view.state;
  const fresh = open({ gates, wires, positions, signals, switches });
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
