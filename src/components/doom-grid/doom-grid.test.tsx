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

import type { DoomRequest, DoomResponse } from "@/lib/doom-grid/doom-worker";

import { DoomGrid } from "./doom-grid";

declare global {
  var __UI_SDK_STRICT__: boolean | undefined;
}
globalThis.__UI_SDK_STRICT__ = true;
// Each test mounts the default 64,000-cell grid, which takes over 5 seconds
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

function stubPointer(isFine: boolean) {
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: query === "(any-pointer: fine)" ? isFine : false,
    media: query,
    addEventListener() {},
    removeEventListener() {},
  }));
}

let sent: DoomRequest[] = [];
let reply: (response: DoomResponse) => void = () => {};

beforeEach(() => {
  sent = [];
  stubPointer(true);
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
  render(<DoomGrid />);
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
  for (const label of ["Resolution", "Sound"]) {
    expect(labels, `${label} is missing from the snapshot`).toContain(label);
  }
  const grid = screen.getByRole("grid", {
    name: "Doom screen, 320 × 200 (native)",
  });
  expect(grid.getAttribute("aria-rowcount")).toBe("200");
  const rows = grid.querySelectorAll('[role="row"]');
  expect(rows).toHaveLength(1);
  expect(rows[0]?.getAttribute("aria-rowindex")).toBe("1");
  expect(grid.querySelectorAll('[role="gridcell"]')).toHaveLength(320);
  await vi.waitFor(() =>
    expect(sent).toContainEqual(
      expect.objectContaining({ type: "start", columns: 320 }),
    ),
  );
});

it("plays from the keyboard while the screen has focus, and pauses on P", () => {
  render(<DoomGrid />);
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
    "black, row 1, column 2, #000000",
  );
});

it("lets go of held keys and pauses when focus leaves the screen", () => {
  render(<DoomGrid />);
  const cell = screen.getAllByRole("gridcell")[0];
  if (!cell) throw new Error("No cells.");
  act(() => cell.focus());
  fireEvent.keyDown(cell, { key: "ArrowUp", code: "ArrowUp" });
  act(() => screen.getByRole("button", { name: "Pause" }).focus());
  expect(keys().at(-1)).toEqual({ type: "key", isPressed: false, key: 0xad });
  expect(sent.at(-1)).toEqual({ type: "pause", isPaused: true });
});

it("shows the same paused state on the screen, the button and the hint", () => {
  render(<DoomGrid />);
  act(() =>
    reply({
      type: "frame",
      buffer: new ArrayBuffer(320 * 200 * 4),
      columns: 320,
      rows: 200,
      engineFrame: 1,
    }),
  );
  expect(sent).toContainEqual({ type: "pause", isPaused: true });
  expect(screen.getByRole("button", { name: "Play" })).toBeTruthy();
  expect(
    screen.getByText("Paused. Press Play or select the screen to play."),
  ).toBeTruthy();

  act(() => screen.getByRole("button", { name: "Play" }).click());
  const cell = screen.getAllByRole("gridcell")[0];
  expect(document.activeElement).toBe(cell);
  expect(sent.at(-1)).toEqual({ type: "pause", isPaused: false });
  expect(screen.getByRole("button", { name: "Pause" })).toBeTruthy();

  const pause = screen.getByRole("button", { name: "Pause" });
  expect(fireEvent.mouseDown(pause)).toBe(false);
  act(() => pause.click());
  expect(document.activeElement).toBe(cell);
  expect(sent.at(-1)).toEqual({ type: "pause", isPaused: true });
  expect(screen.getByRole("button", { name: "Play" })).toBeTruthy();
  expect(
    screen.getByText(
      "Paused. Arrows move between pixels, Shift or a drag selects them; P plays again.",
    ),
  ).toBeTruthy();
});

it("says the game needs a keyboard on touch until a key is pressed", () => {
  stubPointer(false);
  render(<DoomGrid />);
  act(() =>
    reply({
      type: "frame",
      buffer: new ArrayBuffer(320 * 200 * 4),
      columns: 320,
      rows: 200,
      engineFrame: 1,
    }),
  );
  expect(
    screen.getByText(
      "Doom needs a keyboard. Without one you can watch and change the resolution.",
    ),
  ).toBeTruthy();
  expect(screen.queryByText(/Press Play/)).toBeNull();

  fireEvent.keyDown(window, { key: "Shift", code: "ShiftLeft" });
  expect(screen.queryByText(/needs a keyboard/)).toBeNull();
  expect(screen.getByText(/Press Play/)).toBeTruthy();
});

it("rebuilds the grid at a new resolution", async () => {
  const user = userEvent.setup();
  render(<DoomGrid />);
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
  render(<DoomGrid />);
  const toggle = screen.getByRole("switch", { name: "Sound" });
  expect(toggle.getAttribute("aria-checked")).toBe("true");
  toggle.click();
  await screen.findByRole("switch", { name: "Sound", checked: false });
  expect(sent).toContainEqual({ type: "sound", isMuted: true });
});

it("turns the sound switch off and says why when audio is unavailable", async () => {
  render(<DoomGrid />);
  const toggle = await screen.findByRole("switch", {
    name: "Sound",
    checked: false,
  });
  expect(toggle.hasAttribute("disabled")).toBe(true);
  expect(screen.getByText("Needs HTTPS or localhost")).toBeTruthy();
});

it("hides the full screen button where the browser can't go full screen", () => {
  render(<DoomGrid />);
  expect(screen.queryByRole("button", { name: "Full screen" })).toBeNull();
});

it("fills the screen with the game and plays on from there", async () => {
  const user = userEvent.setup();
  const shown: { element: Element | null } = { element: null };
  const lock = vi.fn(() => Promise.resolve());
  const unlock = vi.fn();
  Object.defineProperty(document, "fullscreenEnabled", {
    configurable: true,
    value: true,
  });
  Object.defineProperty(document, "fullscreenElement", {
    configurable: true,
    get: () => shown.element,
  });
  Object.defineProperty(navigator, "keyboard", {
    configurable: true,
    value: { lock, unlock },
  });
  HTMLElement.prototype.requestFullscreen = async function () {
    shown.element = this;
    document.dispatchEvent(new Event("fullscreenchange"));
  };
  document.exitFullscreen = async () => {
    shown.element = null;
    document.dispatchEvent(new Event("fullscreenchange"));
  };
  try {
    render(<DoomGrid />);
    await user.click(screen.getByRole("button", { name: "Full screen" }));
    const exit = await screen.findByRole("button", {
      name: "Exit full screen",
    });
    expect(shown.element?.contains(exit)).toBe(true);
    expect(
      shown.element?.contains(
        screen.getByRole("grid", { name: /^Doom screen/ }),
      ),
    ).toBe(true);
    expect(lock).toHaveBeenCalledWith(["Escape"]);
    expect(document.activeElement?.getAttribute("role")).toBe("gridcell");
    expect(sent.at(-1)).toEqual({ type: "pause", isPaused: false });

    await user.click(exit);
    expect(shown.element).toBeNull();
    expect(unlock).toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Full screen" })).toBeTruthy();
  } finally {
    delete (document as { fullscreenEnabled?: boolean }).fullscreenEnabled;
    delete (document as { fullscreenElement?: Element }).fullscreenElement;
    delete (navigator as { keyboard?: unknown }).keyboard;
  }
});

it("pauses the game while the tab is hidden", () => {
  render(<DoomGrid />);
  Object.defineProperty(document, "hidden", {
    configurable: true,
    value: true,
  });
  document.dispatchEvent(new Event("visibilitychange"));
  delete (document as { hidden?: boolean }).hidden;
  expect(sent).toContainEqual({ type: "hidden", isHidden: true });
});

it("says how to build the engine when it's missing", () => {
  render(<DoomGrid />);
  const message =
    "The Doom engine isn't built in this checkout. Run pnpm setup:engine, then reload.";
  act(() => reply({ type: "error", message }));
  expect(screen.getByText(message).closest('[role="alert"]')).toBeTruthy();
  expect(screen.queryByRole("grid")).toBeNull();
});

async function sendFrame(color: number, frame: number) {
  const colors = new Int32Array(64_000).fill(color);
  act(() =>
    reply({
      type: "frame",
      buffer: colors.buffer,
      columns: 320,
      rows: 200,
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

it("paints each row of matching cells with one fillRect without WebGL 2", async () => {
  const { fills, nextFrame } = stubCanvas();
  render(<DoomGrid />);
  const canvas = document.querySelector("canvas");
  expect(canvas?.width).toBe(320);
  expect(canvas?.height).toBe(200);
  expect(canvas?.getAttribute("aria-hidden")).toBe("true");
  nextFrame();
  await sendFrame(0x102030, 1);
  expect(fills[0]).toHaveLength(200);
  expect(fills[0]?.[0]).toEqual({
    x: 0,
    y: 0,
    width: 320,
    height: 1,
    style: "rgb(16 32 48)",
  });
  expect(fills[0]?.at(-1)).toMatchObject({ x: 0, y: 199, width: 320 });

  nextFrame();
  await sendFrame(0x102030, 2);
  expect(fills[1]).toHaveLength(0);
  vi.restoreAllMocks();
});

it("repaints only the cells that changed, a run of one color at a time", async () => {
  const { fills, nextFrame } = stubCanvas();
  render(<DoomGrid />);
  nextFrame();
  await sendFrame(0x080808, 1);
  const colors = new Int32Array(64_000).fill(0x080808);
  colors[320 * 40 + 7] = 0xf8f8f8;
  colors[320 * 40 + 8] = 0xf8f8f8;
  colors[320 * 40 + 9] = 0x101010;
  colors[320 * 40 + 11] = 0x101010;
  colors[320 * 41 + 9] = 0xf8f8f8;
  nextFrame();
  act(() =>
    reply({
      type: "frame",
      buffer: colors.buffer,
      columns: 320,
      rows: 200,
      engineFrame: 2,
    }),
  );
  await vi.waitFor(() => expect(fills[1]).toHaveLength(4));
  expect(fills[1]).toEqual([
    { x: 7, y: 40, width: 2, height: 1, style: "rgb(248 248 248)" },
    { x: 9, y: 40, width: 1, height: 1, style: "rgb(16 16 16)" },
    { x: 11, y: 40, width: 1, height: 1, style: "rgb(16 16 16)" },
    { x: 9, y: 41, width: 1, height: 1, style: "rgb(248 248 248)" },
  ]);
  vi.restoreAllMocks();
});

it("ends a run at the last cell that changed this frame", async () => {
  const { fills, nextFrame } = stubCanvas();
  render(<DoomGrid />);
  nextFrame();
  await sendFrame(0x080808, 1);
  const colors = new Int32Array(64_000).fill(0x080808);
  colors[320 * 40 + 7] = 0xf8f8f8;
  colors[320 * 40 + 8] = 0x101010;
  nextFrame();
  act(() =>
    reply({
      type: "frame",
      buffer: colors.slice().buffer,
      columns: 320,
      rows: 200,
      engineFrame: 2,
    }),
  );
  await vi.waitFor(() => expect(fills[1]).toHaveLength(2));
  colors[320 * 40 + 7] = 0x101010;
  nextFrame();
  act(() =>
    reply({
      type: "frame",
      buffer: colors.buffer,
      columns: 320,
      rows: 200,
      engineFrame: 3,
    }),
  );
  await vi.waitFor(() => expect(fills[2]).toHaveLength(1));
  expect(fills[2]).toEqual([
    { x: 7, y: 40, width: 1, height: 1, style: "rgb(16 16 16)" },
  ]);
  vi.restoreAllMocks();
});

it("reads out the color of the pixel under a paused cell", async () => {
  render(<DoomGrid />);
  await sendFrame(0x102030, 1);
  const cell = screen.getAllByRole("gridcell")[0];
  if (!cell) throw new Error("No cells.");
  act(() => cell.focus());
  fireEvent.keyDown(cell, { key: "p", code: "KeyP" });
  fireEvent.keyDown(cell, { key: "ArrowRight", code: "ArrowRight" });
  expect(document.activeElement?.getAttribute("aria-label")).toBe(
    "dark blue, row 1, column 2, #102030",
  );
});

it("names the screen's cell for playing and announces only a chosen pause", async () => {
  render(<DoomGrid />);
  await sendFrame(0, 1);
  const cell = screen.getAllByRole("gridcell")[0];
  if (!cell) throw new Error("No cells.");
  expect(cell.getAttribute("aria-label")).toBe(
    "Playing. Arrow keys move, F fires, E uses, P pauses, Tab leaves the screen.",
  );
  const spoken = () =>
    [...document.querySelectorAll("[aria-live]")]
      .map((region) => region.textContent)
      .join(" ");
  await new Promise((resolve) => setTimeout(resolve, 200));
  for (const region of document.querySelectorAll("[aria-live]")) {
    region.textContent = "";
  }
  act(() => cell.focus());
  act(() => screen.getByRole("button", { name: "Pause" }).focus());
  expect(screen.getByText(/Press Play or select the screen/)).toBeTruthy();
  await new Promise((resolve) => setTimeout(resolve, 200));
  expect(spoken()).not.toContain("Paused");

  act(() => cell.focus());
  fireEvent.keyDown(cell, { key: "p", code: "KeyP" });
  expect(cell.getAttribute("aria-label")).toBe(
    "black, row 1, column 1, #000000",
  );
  await vi.waitFor(() =>
    expect(spoken()).toContain(
      "Paused. Arrows move between pixels, Shift or a drag selects them; P plays again.",
    ),
  );
});

function rowIndexes() {
  return screen
    .getAllByRole("row")
    .map((row) => row.getAttribute("aria-rowindex"));
}

it("mounts a row as arrows reach it and keeps the one focus left", async () => {
  render(<DoomGrid />);
  const cell = screen.getAllByRole("gridcell")[0];
  if (!cell) throw new Error("No cells.");
  act(() => cell.focus());
  fireEvent.keyDown(cell, { key: "p", code: "KeyP" });
  fireEvent.keyDown(cell, { key: "ArrowDown", code: "ArrowDown" });
  await vi.waitFor(() =>
    expect(document.activeElement?.getAttribute("aria-label")).toBe(
      "black, row 2, column 1, #000000",
    ),
  );
  expect(rowIndexes()).toEqual(["1", "2"]);
  const next = document.activeElement;
  if (!(next instanceof HTMLElement)) throw new Error("No focus.");
  fireEvent.keyDown(next, { key: "PageDown", code: "PageDown" });
  await vi.waitFor(() =>
    expect(document.activeElement?.getAttribute("aria-label")).toBe(
      "black, row 10, column 1, #000000",
    ),
  );
  expect(rowIndexes()).toEqual(["2", "10"]);
});

it("focuses the pixel under a press on a row that isn't mounted", async () => {
  render(<DoomGrid />);
  const grid = screen.getByRole("grid");
  grid.getBoundingClientRect = () =>
    ({ top: 0, left: 0, width: 1600, height: 1000 }) as DOMRect;
  fireEvent.pointerDown(grid, { clientX: 805, clientY: 455 });
  await vi.waitFor(() => expect(document.activeElement?.id).toBe("91:161"));
});

function rangeBox() {
  const box = document.querySelector<HTMLElement>(
    '[data-slot="pixel-grid-range"]',
  );
  if (!box) throw new Error("No range.");
  return box;
}

function pauseOnFirstCell() {
  const cell = screen.getAllByRole("gridcell")[0];
  if (!cell) throw new Error("No cells.");
  act(() => cell.focus());
  fireEvent.keyDown(cell, { key: "p", code: "KeyP" });
  return cell;
}

it("selects a block of pixels with Shift and the arrows and copies their colors", async () => {
  render(<DoomGrid />);
  await sendFrame(0x102030, 1);
  const cell = pauseOnFirstCell();
  expect(screen.getByRole("grid").getAttribute("aria-multiselectable")).toBe(
    "true",
  );
  expect(rangeBox().style.display).toBe("none");
  fireEvent.keyDown(cell, {
    key: "ArrowRight",
    code: "ArrowRight",
    shiftKey: true,
  });
  fireEvent.keyDown(cell, {
    key: "ArrowRight",
    code: "ArrowRight",
    shiftKey: true,
  });
  fireEvent.keyDown(cell, {
    key: "ArrowDown",
    code: "ArrowDown",
    shiftKey: true,
  });
  expect(document.activeElement).toBe(cell);
  const selected = screen
    .getAllByRole("gridcell")
    .filter((each) => each.getAttribute("aria-selected") === "true");
  expect(selected).toHaveLength(3);
  const { style } = rangeBox();
  expect(style.display).toBe("");
  expect(style.top).toBe("0%");
  expect(style.left).toBe("0%");
  expect(style.height).toBe("1%");
  expect(style.width).toBe(`${(3 * 100) / 320}%`);
  const setData = vi.fn();
  const copy = new Event("copy", { bubbles: true, cancelable: true });
  Object.assign(copy, { clipboardData: { setData } });
  fireEvent(cell, copy);
  expect(copy.defaultPrevented).toBe(true);
  expect(setData).toHaveBeenCalledWith(
    "text/plain",
    "#102030\t#102030\t#102030\n#102030\t#102030\t#102030",
  );
});

it("selects every pixel with Control+A and clears with Escape", () => {
  render(<DoomGrid />);
  const cell = pauseOnFirstCell();
  fireEvent.keyDown(cell, { key: "a", code: "KeyA", ctrlKey: true });
  expect(rangeBox().style.width).toBe("100%");
  expect(rangeBox().style.height).toBe("100%");
  fireEvent.keyDown(cell, { key: "Escape", code: "Escape" });
  expect(rangeBox().style.display).toBe("none");
  expect(sent.some((message) => message.type === "key")).toBe(false);
});

it("drags a range across rows that aren't mounted", async () => {
  render(<DoomGrid />);
  pauseOnFirstCell();
  const grid = screen.getByRole("grid");
  grid.getBoundingClientRect = () =>
    ({ top: 0, left: 0, width: 1600, height: 1000 }) as DOMRect;
  fireEvent.pointerDown(grid, { clientX: 805, clientY: 455, button: 0 });
  await vi.waitFor(() =>
    expect(document.activeElement?.getAttribute("aria-label")).toBe(
      "black, row 92, column 162, #000000",
    ),
  );
  fireEvent.pointerMove(window, { clientX: 905, clientY: 655, buttons: 1 });
  fireEvent.pointerUp(window, { clientX: 905, clientY: 655 });
  fireEvent.pointerMove(window, { clientX: 1505, clientY: 955, buttons: 1 });
  const { style } = rangeBox();
  expect(style.top).toBe("45.5%");
  expect(style.left).toBe(`${(161 * 100) / 320}%`);
  expect(style.height).toBe("20.5%");
  expect(style.width).toBe(`${(21 * 100) / 320}%`);
  expect(document.activeElement?.getAttribute("aria-label")).toBe(
    "black, row 92, column 162, #000000",
  );
});

function pressScreen(at: { clientX: number; clientY: number }) {
  const grid = screen.getByRole("grid");
  grid.getBoundingClientRect = () =>
    ({ top: 0, left: 0, width: 1600, height: 1000 }) as DOMRect;
  fireEvent.pointerDown(grid, { ...at, button: 0 });
}

it("leaves no range after a press that stays on one pixel", () => {
  render(<DoomGrid />);
  pauseOnFirstCell();
  pressScreen({ clientX: 805, clientY: 455 });
  fireEvent.pointerMove(window, { clientX: 806, clientY: 456, buttons: 1 });
  fireEvent.pointerUp(window, { clientX: 806, clientY: 456 });
  expect(rangeBox().style.display).toBe("none");
});

it("doesn't select while playing, and drops the range on play", async () => {
  render(<DoomGrid />);
  const cell = pauseOnFirstCell();
  fireEvent.keyDown(cell, { key: "a", code: "KeyA", ctrlKey: true });
  expect(rangeBox().style.width).toBe("100%");
  fireEvent.keyDown(cell, { key: "p", code: "KeyP" });
  await vi.waitFor(() => expect(rangeBox().style.display).toBe("none"));
  pressScreen({ clientX: 805, clientY: 455 });
  fireEvent.pointerMove(window, { clientX: 1205, clientY: 855, buttons: 1 });
  expect(rangeBox().style.display).toBe("none");
});

it("stops dragging once no button is held", () => {
  render(<DoomGrid />);
  pauseOnFirstCell();
  pressScreen({ clientX: 805, clientY: 455 });
  fireEvent.pointerMove(window, { clientX: 905, clientY: 655, buttons: 0 });
  fireEvent.pointerMove(window, { clientX: 1005, clientY: 755, buttons: 1 });
  expect(rangeBox().style.display).toBe("none");
});

it("drops the range when a drag comes back to the pixel it started on", () => {
  render(<DoomGrid />);
  pauseOnFirstCell();
  pressScreen({ clientX: 805, clientY: 455 });
  fireEvent.pointerMove(window, { clientX: 905, clientY: 655, buttons: 1 });
  expect(rangeBox().style.display).toBe("");
  fireEvent.pointerMove(window, { clientX: 805, clientY: 455, buttons: 1 });
  expect(rangeBox().style.display).toBe("none");
});

it("doesn't grow a range from Shift and End while playing", () => {
  render(<DoomGrid />);
  const cell = screen.getAllByRole("gridcell")[0];
  if (!cell) throw new Error("No cells.");
  act(() => cell.focus());
  fireEvent.keyDown(cell, { key: "End", code: "End", shiftKey: true });
  expect(rangeBox().style.display).toBe("none");
});
