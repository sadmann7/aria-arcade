// @vitest-environment jsdom
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createAgent } from "@ui-sdk/react/agent";
import { afterEach, beforeAll, beforeEach, expect, it, vi } from "vitest";

import type { DoomRequest, DoomResponse } from "./doom-worker";

import { DoomPixels } from "./doom-pixels";

declare global {
  var __UI_SDK_STRICT__: boolean | undefined;
}
globalThis.__UI_SDK_STRICT__ = true;
// Each test mounts the default 16,000-cell grid, which takes over 5 seconds
// on CI runners.
vi.setConfig({ testTimeout: 30_000 });

beforeAll(() => {
  HTMLElement.prototype.showPopover = function () {};
  HTMLElement.prototype.hidePopover = function () {};
  Element.prototype.getAnimations = () => [];
  HTMLCanvasElement.prototype.getContext = () => null;
  Element.prototype.scrollIntoView = function () {};
  Element.prototype.checkVisibility = () => true;
  Element.prototype.getClientRects = () => [] as unknown as DOMRectList;
  document.elementFromPoint = () => null;
  document.elementsFromPoint = () => [];
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
  document.head.append(
    Object.assign(document.createElement("style"), {
      textContent: "[popover] { display: block !important }",
    }),
  );
});

let sent: DoomRequest[] = [];
let reply: (response: DoomResponse) => void = () => {};

beforeEach(() => {
  sent = [];
  globalThis.Worker = class {
    postMessage(message: DoomRequest) {
      sent.push(message);
    }
    addEventListener(
      _type: string,
      listener: (event: MessageEvent<DoomResponse>) => void,
    ) {
      reply = (data) => listener({ data } as MessageEvent<DoomResponse>);
    }
    terminate() {}
  } as unknown as typeof Worker;
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function stubAudio() {
  vi.stubGlobal(
    "AudioContext",
    class {
      sampleRate = 48_000;
      state = "running";
      destination = {};
      audioWorklet = { addModule: () => Promise.resolve() };
      close() {
        return Promise.resolve();
      }
    },
  );
  vi.stubGlobal(
    "AudioWorkletNode",
    class {
      port = { postMessage() {} };
      connect() {}
    },
  );
  vi.stubGlobal(
    "URL",
    Object.assign(URL, {
      createObjectURL: () => "blob:",
      revokeObjectURL() {},
    }),
  );
}

function keys() {
  return sent.filter((message) => message.type === "key");
}

it("names every control and mounts only the first row of cells", async () => {
  const agent = createAgent();
  render(<DoomPixels />);
  const components = agent
    .snapshot()
    .filter((entry) => !entry.offPage && entry.component !== "more");
  for (const entry of components) {
    expect(
      entry.label,
      `${entry.component} ${entry.ref} has no name`,
    ).toBeTruthy();
  }
  const labels = components.map((entry) => entry.label);
  for (const label of ["Resolution", "Show grid", "Sound"]) {
    expect(labels, `${label} is missing from the snapshot`).toContain(label);
  }
  const grid = screen.getByRole("grid", { name: "Doom screen, 160 × 100" });
  expect(grid.getAttribute("aria-rowcount")).toBe("100");
  const rows = grid.querySelectorAll('[role="row"]');
  expect(rows).toHaveLength(1);
  expect(rows[0]?.getAttribute("aria-rowindex")).toBe("1");
  expect(grid.querySelectorAll('[role="gridcell"]')).toHaveLength(160);
  await vi.waitFor(() =>
    expect(sent).toContainEqual(
      expect.objectContaining({ type: "start", columns: 160 }),
    ),
  );
});

it("plays from the keyboard while the screen has focus, and pauses on P", () => {
  render(<DoomPixels />);
  const cell = screen.getAllByRole("gridcell")[0];
  if (!cell) throw new Error("No cells.");
  act(() => cell.focus());
  expect(sent).toContainEqual({ type: "pause", isPaused: false });
  fireEvent.keyDown(cell, { key: "ArrowRight", code: "ArrowRight" });
  fireEvent.keyDown(cell, { key: "f", code: "KeyF" });
  fireEvent.keyUp(cell, { key: "ArrowRight", code: "ArrowRight" });
  expect(keys()).toEqual([
    { type: "key", isPressed: true, key: 0xae },
    { type: "key", isPressed: true, key: 0x8d },
    { type: "key", isPressed: false, key: 0xae },
  ]);
  expect(document.activeElement).toBe(cell);

  fireEvent.keyDown(cell, { key: "p", code: "KeyP" });
  expect(sent.at(-1)).toEqual({ type: "pause", isPaused: true });
  expect(keys().at(-1)).toEqual({ type: "key", isPressed: false, key: 0x8d });
  const before = keys().length;
  fireEvent.keyDown(cell, { key: "ArrowRight", code: "ArrowRight" });
  expect(keys()).toHaveLength(before);
  expect(document.activeElement?.getAttribute("aria-label")).toBe(
    "#000000, row 1, column 2",
  );
});

it("lets go of held keys and pauses when focus leaves the screen", () => {
  render(<DoomPixels />);
  const cell = screen.getAllByRole("gridcell")[0];
  if (!cell) throw new Error("No cells.");
  act(() => cell.focus());
  fireEvent.keyDown(cell, { key: "ArrowUp", code: "ArrowUp" });
  act(() => screen.getByRole("button", { name: "Pause" }).focus());
  expect(keys().at(-1)).toEqual({ type: "key", isPressed: false, key: 0xad });
  expect(sent.at(-1)).toEqual({ type: "pause", isPaused: true });
});

it("rebuilds the grid at a new resolution", async () => {
  const user = userEvent.setup();
  render(<DoomPixels />);
  await user.click(screen.getByRole("combobox", { name: "Resolution" }));
  await user.click(await screen.findByRole("option", { name: /^40 × 25/ }));
  const grid = await screen.findByRole("grid", {
    name: "Doom screen, 40 × 25",
  });
  expect(grid.querySelectorAll('[role="gridcell"]')).toHaveLength(40);
  expect(sent).toContainEqual({ type: "resolution", columns: 40 });
});

it("mutes the game from the sound switch", async () => {
  stubAudio();
  render(<DoomPixels />);
  const toggle = screen.getByRole("switch", { name: "Sound" });
  expect(toggle.getAttribute("aria-checked")).toBe("true");
  toggle.click();
  await screen.findByRole("switch", { name: "Sound", checked: false });
  expect(sent).toContainEqual({ type: "sound", isMuted: true });
});

it("turns the sound switch off and says why when audio is unavailable", async () => {
  render(<DoomPixels />);
  const toggle = await screen.findByRole("switch", {
    name: "Sound",
    checked: false,
  });
  expect(toggle.hasAttribute("disabled")).toBe(true);
  expect(screen.getByText("Needs HTTPS or localhost")).toBeTruthy();
});

it("pauses the game while the tab is hidden", () => {
  render(<DoomPixels />);
  Object.defineProperty(document, "hidden", {
    configurable: true,
    value: true,
  });
  document.dispatchEvent(new Event("visibilitychange"));
  delete (document as { hidden?: boolean }).hidden;
  expect(sent).toContainEqual({ type: "hidden", isHidden: true });
});

it("says how to build the engine when it's missing", () => {
  render(<DoomPixels />);
  const message =
    "The Doom engine isn't built in this checkout. Run pnpm setup:engine, then reload.";
  act(() => reply({ type: "error", message }));
  expect(screen.getByText(message).closest('[role="alert"]')).toBeTruthy();
  expect(screen.queryByRole("grid")).toBeNull();
});

async function sendFrame(color: number, frame: number) {
  const colors = new Int32Array(16_000).fill(color);
  act(() =>
    reply({
      type: "frame",
      buffer: colors.buffer,
      columns: 160,
      rows: 100,
      engineFrame: frame,
    }),
  );
  await vi.waitFor(() =>
    expect(sent.filter((message) => message.type === "drawn")).toHaveLength(
      frame,
    ),
  );
}

function stubCanvas() {
  const fills: {
    x: number;
    y: number;
    width: number;
    height: number;
    style: string;
  }[][] = [];
  let style = "";
  const drawing = {
    set fillStyle(next: string) {
      style = next;
    },
    fillRect: (x: number, y: number, width: number, height: number) => {
      fills.at(-1)?.push({ x, y, width, height, style });
    },
  } as unknown as CanvasRenderingContext2D;
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation(
    (type: string) => (type === "2d" ? drawing : null),
  );
  return {
    fills,
    nextFrame: () => fills.push([]),
  };
}

it("paints each cell with fillRect without WebGL 2", async () => {
  const { fills, nextFrame } = stubCanvas();
  render(<DoomPixels />);
  const canvas = document.querySelector("canvas");
  expect(canvas?.width).toBe(160);
  expect(canvas?.height).toBe(100);
  expect(canvas?.getAttribute("aria-hidden")).toBe("true");
  nextFrame();
  await sendFrame(0x102030, 1);
  expect(fills[0]).toHaveLength(16_000);
  expect(fills[0]?.[0]).toEqual({
    x: 0,
    y: 0,
    width: 1,
    height: 1,
    style: "rgb(16 32 48)",
  });
  expect(fills[0]?.at(-1)).toMatchObject({ x: 159, y: 99 });

  nextFrame();
  await sendFrame(0x102030, 2);
  expect(fills[1]).toHaveLength(0);
  vi.restoreAllMocks();
});

it("repaints only the cells that changed", async () => {
  const { fills, nextFrame } = stubCanvas();
  render(<DoomPixels />);
  nextFrame();
  await sendFrame(0x080808, 1);
  const colors = new Int32Array(16_000).fill(0x080808);
  colors[160 * 40 + 7] = 0xf8f8f8;
  colors[160 * 41 + 9] = 0xf8f8f8;
  nextFrame();
  act(() =>
    reply({
      type: "frame",
      buffer: colors.buffer,
      columns: 160,
      rows: 100,
      engineFrame: 2,
    }),
  );
  await vi.waitFor(() => expect(fills[1]).toHaveLength(2));
  expect(fills[1]).toEqual([
    { x: 7, y: 40, width: 1, height: 1, style: "rgb(248 248 248)" },
    { x: 9, y: 41, width: 1, height: 1, style: "rgb(248 248 248)" },
  ]);
  vi.restoreAllMocks();
});

it("reads out the color of the pixel under a paused cell", async () => {
  render(<DoomPixels />);
  await sendFrame(0x102030, 1);
  const cell = screen.getAllByRole("gridcell")[0];
  if (!cell) throw new Error("No cells.");
  act(() => cell.focus());
  fireEvent.keyDown(cell, { key: "p", code: "KeyP" });
  fireEvent.keyDown(cell, { key: "ArrowRight", code: "ArrowRight" });
  expect(document.activeElement?.getAttribute("aria-label")).toBe(
    "#102030, row 1, column 2",
  );
});

function rowIndexes() {
  return screen
    .getAllByRole("row")
    .map((row) => row.getAttribute("aria-rowindex"));
}

it("mounts a row as arrows reach it and keeps the one focus left", async () => {
  render(<DoomPixels />);
  const cell = screen.getAllByRole("gridcell")[0];
  if (!cell) throw new Error("No cells.");
  act(() => cell.focus());
  fireEvent.keyDown(cell, { key: "p", code: "KeyP" });
  fireEvent.keyDown(cell, { key: "ArrowDown", code: "ArrowDown" });
  await vi.waitFor(() =>
    expect(document.activeElement?.getAttribute("aria-label")).toBe(
      "#000000, row 2, column 1",
    ),
  );
  expect(rowIndexes()).toEqual(["1", "2"]);
  const next = document.activeElement;
  if (!(next instanceof HTMLElement)) throw new Error("No focus.");
  fireEvent.keyDown(next, { key: "PageDown", code: "PageDown" });
  await vi.waitFor(() =>
    expect(document.activeElement?.getAttribute("aria-label")).toBe(
      "#000000, row 10, column 1",
    ),
  );
  expect(rowIndexes()).toEqual(["2", "10"]);
});

it("focuses the pixel under a press on a row that isn't mounted", async () => {
  render(<DoomPixels />);
  const grid = screen.getByRole("grid");
  grid.getBoundingClientRect = () =>
    ({ top: 0, left: 0, width: 1600, height: 1000 }) as DOMRect;
  fireEvent.pointerDown(grid, { clientX: 805, clientY: 455 });
  await vi.waitFor(() =>
    expect(document.activeElement?.getAttribute("aria-label")).toBe(
      "#000000, row 46, column 81",
    ),
  );
});
