// @vitest-environment jsdom
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createAgent } from "@ui-sdk/react/agent";
import { afterEach, beforeAll, expect, it, vi } from "vitest";

import { DesktopCanvasRoot } from "./desktop-canvas-parts";
import { DmesgWindow } from "./dmesg-window";
import { LinuxGrid } from "./linux-grid";

declare global {
  var __UI_SDK_STRICT__: boolean | undefined;
}
globalThis.__UI_SDK_STRICT__ = true;

const said: string[] = [];

vi.mock("@ui-sdk/core", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@ui-sdk/core")>()),
  announce: (text: string) => said.push(text),
}));

let approveConfirm = false;
const testAgent = createAgent({
  allow: (step) => !step.confirm || approveConfirm,
});

beforeAll(() => {
  HTMLElement.prototype.showPopover = function () {};
  HTMLElement.prototype.hidePopover = function () {};
  Element.prototype.getAnimations = () => [];
  Element.prototype.scrollIntoView = function () {};
  Element.prototype.scrollTo = function (
    arg1?: ScrollToOptions | number,
    arg2?: number,
  ) {
    if (typeof arg1 === "object" && arg1 !== null) {
      if (typeof arg1.top === "number") this.scrollTop = arg1.top;
      if (typeof arg1.left === "number") this.scrollLeft = arg1.left;
    } else if (typeof arg1 === "number") {
      this.scrollLeft = arg1;
      if (typeof arg2 === "number") this.scrollTop = arg2;
    }
  };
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

afterEach(() => {
  approveConfirm = false;
  said.length = 0;
  cleanup();
  vi.restoreAllMocks();
});

async function waitForDemoBoot() {
  await waitFor(() => {
    const grid = screen.getByRole("grid", {
      name: "Linux terminal screen grid",
    });
    expect(Number(grid.getAttribute("aria-rowcount"))).toBeGreaterThanOrEqual(
      100,
    );
  });
}

it("names every control in createAgent, gates Reboot Linux with confirm, and cleans up on unmount", async () => {
  const { unmount } = render(<LinuxGrid />);
  await waitForDemoBoot();

  expect("linuxGridAgent" in window).toBe(true);
  expect(
    screen.getByRole("link", { name: "Back to gallery" }).getAttribute("href"),
  ).toBe("/");
  expect(
    screen
      .getByText(
        "The Linux image couldn't load, so a demo shell is running instead.",
      )
      .closest('[role="status"]'),
  ).toBeTruthy();
  expect(screen.queryByText(/pnpm setup:linux/)).toBeNull();
  expect(screen.queryByText(/^Real x86 Linux/)).toBeNull();
  expect(screen.queryByText("Boot")).toBeNull();

  const components = testAgent
    .snapshot()
    .filter((entry) => !entry.offPage && entry.component !== "more");
  for (const entry of components) {
    expect(
      entry.label,
      `${entry.component} ${entry.ref} has no name`,
    ).toBeTruthy();
  }

  const labels = components.map((entry) => entry.label);
  for (const label of [
    "tty0 · Linux Kernel Grid",
    "ttyS0 · Kernel Boot & dmesg",
    "x86 · Grid Inspector & Clipboard",
    "Linux terminal screen grid",
    "Linux Grid workspace canvas",
    "uname -a",
    "ls /",
    "Copy block",
    "Paste to Linux shell",
    "Send to Linux",
    "Tile",
    "Cascade",
    "Reset Canvas",
    "Zoom in",
    "Zoom out",
    "Fit canvas",
    "Reboot Linux",
  ]) {
    expect(labels, `${label} is missing from agent snapshot`).toContain(label);
  }

  const rebootStep = {
    steps: [{ ref: "Reboot Linux", action: "press" }],
  };
  approveConfirm = false;
  const refused = await testAgent.act(rebootStep);
  expect(refused.ok).toBe(false);

  approveConfirm = true;
  const approved = await testAgent.act(rebootStep);
  expect(approved.ok).toBe(true);

  unmount();
  expect("linuxGridAgent" in window).toBe(false);
});

it("virtualizes rows and navigates cells with createGridFocus arrow keys", async () => {
  render(<LinuxGrid />);
  await waitForDemoBoot();

  const grid = screen.getByRole("grid", {
    name: "Linux terminal screen grid",
  });
  const totalRows = Number(grid.getAttribute("aria-rowcount"));
  const renderedRows = grid.querySelectorAll('[role="row"]');
  expect(totalRows).toBeGreaterThanOrEqual(100);
  expect(renderedRows.length).toBeGreaterThan(0);
  expect(renderedRows.length).toBeLessThan(totalRows);

  const firstCell = grid.querySelector<HTMLElement>('[role="gridcell"]');
  if (!firstCell) throw new Error("Expected at least one gridcell.");
  const startRow = Number(firstCell.id.split(":")[0]);
  act(() => firstCell.focus());

  fireEvent.keyDown(firstCell, { key: "ArrowRight", code: "ArrowRight" });
  fireEvent.keyDown(document.activeElement ?? firstCell, {
    key: "ArrowRight",
    code: "ArrowRight",
  });
  fireEvent.keyDown(document.activeElement ?? firstCell, {
    key: "ArrowDown",
    code: "ArrowDown",
  });

  await waitFor(() => {
    expect(screen.getByText(`R${startRow + 2}:C3`)).toBeTruthy();
  });
});

it("selects a rectangular block with createCellRange, copies with cellsToText, and pastes with textToCells", async () => {
  const user = userEvent.setup();
  render(<LinuxGrid />);
  await waitForDemoBoot();

  const grid = screen.getByRole("grid", {
    name: "Linux terminal screen grid",
  });
  const firstCell = grid.querySelector<HTMLElement>('[role="gridcell"]');
  if (!firstCell) throw new Error("Expected gridcell.");
  act(() => firstCell.focus());

  for (let i = 0; i < 6; i += 1) {
    fireEvent.keyDown(firstCell, {
      key: "ArrowRight",
      code: "ArrowRight",
      shiftKey: true,
    });
  }
  fireEvent.keyDown(firstCell, {
    key: "ArrowDown",
    code: "ArrowDown",
    shiftKey: true,
  });

  await waitFor(() => {
    const selected = grid.querySelectorAll(
      '[role="gridcell"][aria-selected="true"]',
    );
    expect(selected.length).toBeGreaterThanOrEqual(14);
  });

  const setData = vi.fn();
  const copyEvent = new Event("copy", { bubbles: true, cancelable: true });
  Object.assign(copyEvent, { clipboardData: { setData } });
  fireEvent(firstCell, copyEvent);
  expect(copyEvent.defaultPrevented).toBe(true);
  expect(setData).toHaveBeenCalledWith("text/plain", expect.any(String));
  const copiedText = String(setData.mock.calls[0]?.[1] ?? "");
  expect(copiedText.trim().length).toBeGreaterThan(0);

  const preview = screen.getByTestId("cells-to-text-preview");
  expect(preview.textContent).toContain(copiedText.split("\n")[0] ?? "");

  const pasteEvent = new Event("paste", { bubbles: true, cancelable: true });
  Object.assign(pasteEvent, {
    clipboardData: {
      getData: () => "u\tn\ta\tm\te\t \t-\ta",
    },
  });
  fireEvent(grid, pasteEvent);
  expect(pasteEvent.defaultPrevented).toBe(true);

  await waitFor(() => {
    expect(
      screen.getByRole("dialog", { name: "ttyS0 · Kernel Boot & dmesg" })
        .textContent,
    ).toContain("Linux demo-kernel 5.6.15");
  });

  const pasteArea = screen.getByLabelText<HTMLTextAreaElement>(
    "Paste to Linux shell",
  );
  await user.clear(pasteArea);
  await user.type(pasteArea, "pwd");
  await user.click(screen.getByRole("button", { name: "Send to Linux" }));

  await waitFor(() => {
    expect(
      screen.getByRole("dialog", { name: "ttyS0 · Kernel Boot & dmesg" })
        .textContent,
    ).toContain("/root");
  });
});

it("enters Shell Input mode, sends keystrokes to Linux, and exits cleanly on Escape", async () => {
  render(<LinuxGrid />);
  await waitForDemoBoot();

  const grid = screen.getByRole("grid", {
    name: "Linux terminal screen grid",
  });
  const firstCell = grid.querySelector<HTMLElement>('[role="gridcell"]');
  if (!firstCell) throw new Error("Expected gridcell.");
  act(() => firstCell.focus());

  expect(grid.getAttribute("data-mode")).toBe("select");
  fireEvent.keyDown(firstCell, { key: "i", code: "KeyI" });
  expect(grid.getAttribute("data-mode")).toBe("shell");

  for (const ch of "whoami") {
    fireEvent.keyDown(firstCell, { key: ch });
  }
  fireEvent.keyDown(firstCell, { key: "Enter", code: "Enter" });

  await waitFor(() => {
    expect(
      screen.getByRole("dialog", { name: "ttyS0 · Kernel Boot & dmesg" })
        .textContent,
    ).toContain("root");
  });

  fireEvent.keyDown(firstCell, { key: "Escape", code: "Escape" });
  expect(grid.getAttribute("data-mode")).toBe("select");
});

it("pans and zooms the viewport, moves and resizes Dialog windows, and applies Tile/Cascade presets", async () => {
  const user = userEvent.setup();
  render(<LinuxGrid />);
  await waitForDemoBoot();

  expect(
    screen.getByRole("dialog", { name: "tty0 · Linux Kernel Grid" }),
  ).toBeTruthy();
  expect(
    screen.getByRole("dialog", { name: "ttyS0 · Kernel Boot & dmesg" }),
  ).toBeTruthy();
  expect(
    screen.getByRole("dialog", { name: "x86 · Grid Inspector & Clipboard" }),
  ).toBeTruthy();

  await user.click(screen.getByRole("button", { name: "Zoom in" }));
  await waitFor(() => {
    expect(screen.getByText("115%")).toBeTruthy();
  });

  await user.click(screen.getByRole("button", { name: "Pan left" }));
  await waitFor(() => {
    expect(screen.getByText(/115% · \(80, 0\)/)).toBeTruthy();
  });

  await user.click(screen.getByRole("button", { name: "Reset Canvas" }));
  await waitFor(() => {
    expect(screen.getByText("100%")).toBeTruthy();
  });

  const terminalWindow = document.querySelector<HTMLElement>(
    '[data-window-id="terminal"]',
  );
  if (!terminalWindow) throw new Error("Missing terminal window.");
  const initialStyle = terminalWindow.getAttribute("style") ?? "";
  expect(initialStyle).toContain("16px");

  const titlebar = screen.getByLabelText("Move tty0 Linux Kernel Grid window");
  act(() => titlebar.focus());
  fireEvent.keyDown(titlebar, {
    key: "ArrowRight",
    code: "ArrowRight",
    altKey: true,
  });
  await waitFor(() => {
    expect(terminalWindow.getAttribute("style")).toContain("24px");
  });

  const rightHandle = screen.getByRole("button", {
    name: "Resize tty0 window right edge",
  });
  act(() => rightHandle.focus());
  fireEvent.keyDown(rightHandle, { key: "ArrowRight", code: "ArrowRight" });
  await waitFor(() => {
    expect(terminalWindow.getAttribute("style")).toContain("824px");
  });

  await user.click(screen.getByRole("button", { name: "Cascade" }));
  await waitFor(() => {
    expect(terminalWindow.getAttribute("style")).toContain("24px");
  });

  await user.click(screen.getByRole("button", { name: "Tile" }));
  await waitFor(() => {
    expect(terminalWindow.getAttribute("style")).toContain("816px");
  });
});

it("keeps a mounted tabindex=0 cell when scrolled up before focus and after Reboot Linux", async () => {
  const user = userEvent.setup();
  render(<LinuxGrid />);
  await waitForDemoBoot();

  const grid = screen.getByRole("grid", {
    name: "Linux terminal screen grid",
  });
  grid.scrollTop = 0;
  fireEvent.scroll(grid);
  expect(grid.querySelector('[role="gridcell"][tabindex="0"]')).toBeTruthy();

  const cell = grid.querySelector<HTMLElement>(
    '[role="gridcell"][tabindex="0"]',
  );
  if (!cell) throw new Error("Expected initial tabbable gridcell.");
  act(() => cell.focus());
  fireEvent.keyDown(cell, { key: "ArrowRight", code: "ArrowRight" });

  await user.click(screen.getByRole("button", { name: "Reboot Linux" }));
  await waitForDemoBoot();

  await waitFor(() => {
    expect(grid.querySelector('[role="gridcell"][tabindex="0"]')).toBeTruthy();
  });
});

it("focuses the terminal grid on Switch to Shell Input so typing and Escape work immediately", async () => {
  const user = userEvent.setup();
  render(<LinuxGrid />);
  await waitForDemoBoot();

  const grid = screen.getByRole("grid", {
    name: "Linux terminal screen grid",
  });
  await user.click(
    screen.getByRole("button", { name: "Switch to Shell Input" }),
  );
  expect(grid.getAttribute("data-mode")).toBe("shell");
  expect(document.activeElement?.getAttribute("role")).toBe("gridcell");

  for (const ch of "pwd") {
    fireEvent.keyDown(document.activeElement ?? grid, { key: ch });
  }
  fireEvent.keyDown(document.activeElement ?? grid, {
    key: "Enter",
    code: "Enter",
  });

  await waitFor(() => {
    expect(
      screen.getByRole("dialog", { name: "ttyS0 · Kernel Boot & dmesg" })
        .textContent,
    ).toContain("/root");
  });

  const switchBack = screen.getByRole("button", {
    name: "Switch to Grid Select",
  });
  act(() => switchBack.focus());
  fireEvent.keyDown(switchBack, { key: "Escape", code: "Escape" });
  expect(grid.getAttribute("data-mode")).toBe("select");
});

it("uses valid ARIA roles, ignores Alt+Arrow on titlebar child buttons, and raises windows on cell click and focus", async () => {
  const user = userEvent.setup();
  render(<LinuxGrid />);
  await waitForDemoBoot();

  expect(
    screen.getByRole("region", { name: "Linux Grid workspace canvas" }),
  ).toBeTruthy();
  const titlebar = screen.getByRole("group", {
    name: "Move tty0 Linux Kernel Grid window",
  });
  expect(titlebar.getAttribute("aria-roledescription")).toBe(
    "movable window titlebar",
  );

  const terminalWindow = document.querySelector<HTMLElement>(
    '[data-window-id="terminal"]',
  );
  const dmesgWindow = document.querySelector<HTMLElement>(
    '[data-window-id="dmesg"]',
  );
  if (!terminalWindow || !dmesgWindow) {
    throw new Error("Expected terminal and dmesg windows.");
  }

  const modeButton = screen.getByRole("button", {
    name: "Switch to Shell Input",
  });
  act(() => modeButton.focus());
  const beforeStyle = terminalWindow.getAttribute("style") ?? "";
  fireEvent.keyDown(modeButton, {
    key: "ArrowRight",
    code: "ArrowRight",
    altKey: true,
  });
  expect(terminalWindow.getAttribute("style")).toBe(beforeStyle);

  await user.click(screen.getByRole("button", { name: "Cascade" }));
  expect(Number(terminalWindow.style.zIndex)).toBeLessThan(3);

  const gridCell = screen
    .getByRole("grid", { name: "Linux terminal screen grid" })
    .querySelector<HTMLElement>('[role="gridcell"]');
  if (!gridCell) throw new Error("Expected gridcell.");
  fireEvent.pointerDown(gridCell, { button: 0 });
  await waitFor(() => {
    expect(terminalWindow.style.zIndex).toBe("3");
  });

  const dmesgHandle = screen.getByRole("button", {
    name: "Resize dmesg window right edge",
  });
  act(() => dmesgHandle.focus());
  await waitFor(() => {
    expect(dmesgWindow.style.zIndex).toBe("3");
  });
});

it("cancels pending auto-scroll animation frames cleanly on unmount and keeps dmesg scrolling past 480 lines", async () => {
  const cancelSpy = vi.spyOn(window, "cancelAnimationFrame");
  const { unmount } = render(<LinuxGrid />);
  await waitForDemoBoot();
  unmount();
  expect(cancelSpy).toHaveBeenCalled();

  const initialLines = Array.from({ length: 480 }, (_, index) => ({
    id: index + 1,
    text: `line-${index + 1}`,
    kind: "kernel" as const,
  }));
  const { rerender, container } = render(
    <DesktopCanvasRoot aria-label="Test canvas">
      <DmesgWindow
        lines={initialLines}
        bootGeneration={0}
        onCopyAll={() => {}}
      />
    </DesktopCanvasRoot>,
  );
  const scroller = container.querySelector<HTMLElement>("[data-scroll-pane]");
  if (!scroller) throw new Error("Expected dmesg scroll pane.");
  let height = 1000;
  Object.defineProperty(scroller, "scrollHeight", {
    configurable: true,
    get: () => height,
  });
  Object.defineProperty(scroller, "clientHeight", {
    configurable: true,
    get: () => 200,
  });
  scroller.scrollTop = 800;

  height = 1200;
  const shiftedLines = [
    ...initialLines.slice(1),
    { id: 481, text: "line-481", kind: "kernel" as const },
  ];
  rerender(
    <DesktopCanvasRoot aria-label="Test canvas">
      <DmesgWindow
        lines={shiftedLines}
        bootGeneration={0}
        onCopyAll={() => {}}
      />
    </DesktopCanvasRoot>,
  );
  expect(scroller.scrollTop).toBe(1000);

  scroller.scrollTop = 0;
  fireEvent.scroll(scroller);
  height = 1400;
  rerender(
    <DesktopCanvasRoot aria-label="Test canvas">
      <DmesgWindow
        lines={[
          ...shiftedLines.slice(1),
          { id: 482, text: "line-482", kind: "kernel" as const },
        ]}
        bootGeneration={1}
        onCopyAll={() => {}}
      />
    </DesktopCanvasRoot>,
  );
  expect(scroller.scrollTop).toBe(1200);
});

it("keeps a mounted tabindex=0 cell when selectRange targets an off-screen row via agent", async () => {
  render(<LinuxGrid />);
  await waitForDemoBoot();

  const grid = screen.getByRole("grid", {
    name: "Linux terminal screen grid",
  });
  const result = await testAgent.act({
    steps: [
      {
        ref: "Linux terminal screen grid",
        action: "selectRange",
        args: [0, 0, 0, 6],
      },
    ],
  });
  expect(result.ok, result.error?.message).toBe(true);

  await waitFor(() => {
    const tabStop = grid.querySelector<HTMLElement>(
      '[role="gridcell"][tabindex="0"]',
    );
    expect(tabStop?.id).toBe("0:0");
    expect(tabStop?.getAttribute("aria-selected")).toBe("true");
  });
});

it("refuses terminal cells outside the grid instead of clamping them", async () => {
  render(<LinuxGrid />);
  await waitForDemoBoot();

  const grid = screen.getByRole("grid", {
    name: "Linux terminal screen grid",
  });
  const rows = Number(grid.getAttribute("aria-rowcount"));
  const columns = Number(grid.getAttribute("aria-colcount"));
  const outside = `The terminal has rows 0 to ${rows - 1} and columns 0 to ${columns - 1}, so it has no cell at row 9999, column 9999.`;

  const range = await testAgent.act({
    steps: [
      {
        ref: "Linux terminal screen grid",
        action: "selectRange",
        args: [0, 0, 9999, 9999],
      },
    ],
  });
  expect(range.ok).toBe(false);
  expect(range.error?.message).toBe(outside);
  expect(grid.querySelector('[aria-selected="true"]')).toBeNull();

  const focus = await testAgent.act({
    steps: [
      {
        ref: "Linux terminal screen grid",
        action: "focusCell",
        args: [{ row: 9999, col: 9999 }],
      },
    ],
  });
  expect(focus.ok).toBe(false);
  expect(focus.error?.message).toBe(outside);

  const select = {
    steps: [
      {
        ref: "Linux terminal screen grid",
        action: "selectRange",
        args: [0, 0, 1, 4],
      },
    ],
  };
  expect((await testAgent.act(select)).ok).toBe(true);
  const again = await testAgent.act(select);
  expect(again.ok, again.error?.message).toBe(true);
  expect(again.steps[0]?.result).toBe(
    "That range is already selected, so nothing changed.",
  );
});

it("resets terminal stick-to-bottom and hides Jump to bottom after Reboot Linux", async () => {
  const user = userEvent.setup();
  render(<LinuxGrid />);
  await waitForDemoBoot();

  const grid = screen.getByRole("grid", {
    name: "Linux terminal screen grid",
  });
  Object.defineProperty(grid, "scrollHeight", {
    configurable: true,
    value: 2000,
  });
  Object.defineProperty(grid, "clientHeight", {
    configurable: true,
    value: 300,
  });
  await new Promise((resolve) => requestAnimationFrame(resolve));
  grid.scrollTop = 0;
  fireEvent.scroll(grid);

  await waitFor(() => {
    expect(screen.getByRole("button", { name: "Jump to bottom" })).toBeTruthy();
  });

  await user.click(screen.getByRole("button", { name: "Reboot Linux" }));
  await waitForDemoBoot();

  expect(screen.queryByRole("button", { name: "Jump to bottom" })).toBeNull();
  expect(grid.scrollTop).toBe(1700);
});

it("announces the output of each command once it settles", async () => {
  const user = userEvent.setup();
  render(<LinuxGrid />);
  await waitForDemoBoot();
  await waitFor(() =>
    expect(said).toContain("Demo Kernel Shell booted and ready."),
  );

  await user.type(
    screen.getByRole("textbox", { name: "Shell command" }),
    "uname -a{Enter}",
  );
  await waitFor(() =>
    expect(said).toContain("Linux demo-kernel 5.6.15 #16 i686 GNU/Linux"),
  );

  const grid = screen.getByRole("grid", {
    name: "Linux terminal screen grid",
  });
  const cell = grid.querySelector<HTMLElement>('[role="gridcell"]');
  if (!cell) throw new Error("Expected gridcell.");
  act(() => cell.focus());
  fireEvent.keyDown(cell, { key: "i", code: "KeyI" });
  for (const ch of "id") {
    fireEvent.keyDown(cell, { key: ch });
  }
  fireEvent.keyDown(cell, { key: "Enter", code: "Enter" });
  await waitFor(() =>
    expect(said).toContain("uid=0(root) gid=0(root) groups=0(root)"),
  );
});

it("boots one shell when Reboot Linux is pressed before the first boot finishes", async () => {
  render(<LinuxGrid />);
  fireEvent.click(screen.getByRole("button", { name: "Reboot Linux" }));
  await waitForDemoBoot();
  await waitFor(() =>
    expect(said).toContain("Demo Kernel Shell rebooted and ready."),
  );

  const dmesg = screen.getByRole("dialog", {
    name: "ttyS0 · Kernel Boot & dmesg",
  }).textContent;
  expect(dmesg?.match(/Demo Kernel Shell active/g)).toHaveLength(1);
  expect(said).not.toContain("Demo Kernel Shell booted and ready.");
});

it("scrolls the prompt to the top of a cleared screen after clear", async () => {
  const user = userEvent.setup();
  render(<LinuxGrid />);
  await waitForDemoBoot();

  const grid = screen.getByRole("grid", {
    name: "Linux terminal screen grid",
  });
  const rowCount = () => Number(grid.getAttribute("aria-rowcount"));
  Object.defineProperty(grid, "scrollHeight", {
    configurable: true,
    get: () =>
      Number.parseFloat(
        (grid.firstElementChild as HTMLElement | null)?.style.height ?? "0",
      ) + 12,
  });
  Object.defineProperty(grid, "clientHeight", {
    configurable: true,
    value: 300,
  });

  await user.type(
    screen.getByRole("textbox", { name: "Shell command" }),
    "clear{Enter}",
  );

  await waitFor(() => {
    expect(grid.scrollTop).toBe((rowCount() - 25) * 18);
  });
});
