// @vitest-environment jsdom
import { mount } from "@ui-sdk/core/testing";
import { afterEach, describe, expect, test } from "vitest";

import { circuitEditor } from "@/components/editor/circuit-editor";
import { fourBitAdder } from "@/lib/builds/adder";
import { createBuilder } from "@/lib/builds/builder";
import { fullAdderChip } from "@/lib/builds/chips";
import { type Layout, portKey, portsOf } from "@/lib/circuit/circuit";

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

  test("show the gates inside an open chip, and refuse edits there", () => {
    const builder = createBuilder();
    for (const id of ["a", "b", "c"]) {
      builder.add(id, "switch", id, { x: 0, y: 0 });
    }
    builder.chip("fa", fullAdderChip, "Adder", { x: 200, y: 0 });
    builder.wire("a", "fa", "a");
    builder.wire("b", "fa", "b");
    builder.wire("c", "fa", "cin");
    builder.add("sum", "lamp", "Sum", { x: 400, y: 0 });
    builder.wire("fa:sum", "sum", "in");
    const view = open(builder.layout());
    view.api.toggle("a");
    view.api.settle();
    expect(view.state.shown.sum).toBe(true);
    expect(view.state.shown["fa:sum"]).toBe(true);
    expect(view.state.shown["fa:a"]).toBe(true);

    view.api.open("fa");
    const { gates, shown, signals } = view.state;
    expect(view.state.path).toEqual([{ id: "fa", label: "Adder" }]);
    expect(gates.map((gate) => gate.id)).toEqual(
      fullAdderChip.chip.gates.map((gate) => gate.id),
    );
    for (const gate of gates.filter((item) => item.kind === "nand")) {
      expect(shown[gate.id]).toBe(Boolean(signals[`fa/${gate.id}`]));
    }
    expect([shown.a, shown.b, shown.cin, shown.sum, shown.cout]).toEqual([
      true,
      false,
      false,
      true,
      false,
    ]);

    view.api.remove("1");
    view.api.undoEdit();
    expect(view.state.gates).toBe(gates);

    view.api.toggle("b");
    view.api.settle();
    expect([
      view.state.shown.b,
      view.state.shown.sum,
      view.state.shown.cout,
    ]).toEqual([true, false, true]);

    view.api.leaveTo(0);
    expect(view.state.path).toEqual([]);
    expect(view.state.gates.map((gate) => gate.id)).toContain("fa");
    expect(view.state.shown.sum).toBe(false);
  });
});
