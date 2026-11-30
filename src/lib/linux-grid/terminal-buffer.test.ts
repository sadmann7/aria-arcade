import { describe, expect, it } from "vitest";

import {
  createTerminalBuffer,
  TERMINAL_COLS,
  TERMINAL_SCREEN_ROWS,
} from "./terminal-buffer";

describe("createTerminalBuffer", () => {
  it("writes lines, tracks shell prompt, and wraps past 80 columns", () => {
    const buffer = createTerminalBuffer();
    buffer.writeText("Linux version 5.6.15\r\n~% uname -a\r\n");
    const longLine = "A".repeat(85);
    buffer.writeText(longLine);

    expect(buffer.getRowCount()).toBe(4);
    expect(buffer.getRowText(0)).toBe("Linux version 5.6.15");
    expect(buffer.getRowText(1)).toBe("~% uname -a");
    expect(buffer.getRowText(2)).toBe("A".repeat(TERMINAL_COLS));
    expect(buffer.getRowText(3)).toBe("AAAAA");
    expect(buffer.readCell(0, 0)).toBe("L");
    expect(buffer.readCell(0, 6)).toBe("v");

    const snapshot = buffer.getSnapshot();
    expect(snapshot.hasShellPrompt).toBe(true);
    expect(snapshot.dmesg.map((entry) => entry.text)).toContain(
      "Linux version 5.6.15",
    );
  });

  it("handles backspace, carriage return, tabs, and ANSI CSI sequences", () => {
    const buffer = createTerminalBuffer();
    buffer.writeText("abc\b \bd\tX\r\n");
    buffer.writeText("\x1b[32mgreen\x1b[0m plain\x1b[K");

    expect(buffer.getRowText(0)).toBe("abd     X");
    expect(buffer.getRowText(1)).toBe("green plain");

    const snapshot = buffer.getSnapshot();
    expect(snapshot.rows[1]?.tones.slice(0, 5)).toBe("22222");
    expect(snapshot.rows[1]?.tones.slice(6, 11)).toBe("00000");
  });

  it("caps scrollback at maxRows and resets cleanly", () => {
    const buffer = createTerminalBuffer(10);
    for (let i = 0; i < 15; i += 1) {
      buffer.writeText(`line-${i}\n`);
    }
    expect(buffer.getRowCount()).toBe(10);
    expect(buffer.getRowText(0)).toBe("line-6");

    buffer.reset();
    expect(buffer.getRowCount()).toBe(1);
    expect(buffer.getRowText(0)).toBe("");
    expect(buffer.getSnapshot().hasShellPrompt).toBe(false);
  });

  it("clamps CSI H cursor row to the active screen height at maxRows", () => {
    const buffer = createTerminalBuffer(30);
    for (let i = 0; i < 35; i += 1) {
      buffer.writeText(`row-${i}\n`);
    }
    expect(buffer.getRowCount()).toBe(30);

    buffer.writeText("\x1b[999;4HX");
    const snapshot = buffer.getSnapshot();
    expect(snapshot.rowCount).toBe(30);
    expect(snapshot.cursorRow).toBe(29);
    expect(buffer.readCell(29, 3)).toBe("X");
  });

  it("clamps CSI B cursor down so scrollback is never wiped", () => {
    const buffer = createTerminalBuffer(30);
    for (let i = 0; i < 30; i += 1) {
      buffer.writeText(`line-${i}\n`);
    }
    const firstRowBefore = buffer.getRowText(0);

    buffer.writeText("\x1b[1;1H\x1b[999BZ");
    const snapshot = buffer.getSnapshot();
    expect(snapshot.rowCount).toBe(30);
    expect(snapshot.cursorRow).toBe(29);
    expect(buffer.getRowText(0)).toBe(firstRowBefore);
    expect(buffer.readCell(29, 0)).toBe("Z");
  });

  it.each([
    ["BusyBox clear", "\x1b[H\x1b[J"],
    ["a full screen clear", "\x1b[H\x1b[2J"],
  ])("starts a blank screen below the scrollback on %s", (_name, clear) => {
    const buffer = createTerminalBuffer();
    for (let i = 0; i < 40; i += 1) {
      buffer.writeText(`line ${i}\r\n`);
    }
    buffer.writeText("~% clear\r\n");
    const rowsBefore = buffer.getRowCount();

    buffer.writeText(`${clear}~% `);
    const snapshot = buffer.getSnapshot();
    const screen = snapshot.rows
      .slice(snapshot.cursorRow)
      .map((row) => row.chars.trimEnd());

    expect(snapshot.cursorRow).toBeGreaterThanOrEqual(rowsBefore);
    expect(snapshot.rowCount - snapshot.cursorRow).toBe(TERMINAL_SCREEN_ROWS);
    expect(screen[0]).toBe("~%");
    expect(screen.slice(1).every((line) => line === "")).toBe(true);
    for (let i = 0; i < 40; i += 1) {
      expect(buffer.getRowText(i)).toBe(`line ${i}`);
    }
    expect(buffer.getRowText(40)).toBe("~% clear");

    buffer.writeText("ls\r\nbin  etc\r\n~% ");
    expect(buffer.getRowText(snapshot.cursorRow + 1)).toBe("bin  etc");
  });

  it("clears from the cursor to the end of the screen on CSI J away from home", () => {
    const buffer = createTerminalBuffer();
    buffer.writeText("keep\r\nabcdef\r\nbelow\r\n");
    buffer.writeText("\x1b[2;4H\x1b[J");

    expect(buffer.getRowText(0)).toBe("keep");
    expect(buffer.getRowText(1)).toBe("abc");
    expect(buffer.getRowText(2)).toBe("");
    expect(buffer.getRowCount()).toBe(4);
  });

  it("tints and classifies prompts in any working directory", () => {
    const buffer = createTerminalBuffer();
    buffer.writeText("/% ls\r\n% pwd\r\netc% ");
    const snapshot = buffer.getSnapshot();

    expect(snapshot.hasShellPrompt).toBe(true);
    expect(snapshot.rows[0]?.tones.slice(0, 2)).toBe("22");
    expect(snapshot.rows[1]?.tones.slice(0, 1)).toBe("2");
    expect(snapshot.dmesg.map((entry) => entry.kind)).toEqual([
      "shell",
      "shell",
      "shell",
    ]);
  });

  it("clears in place when nothing scrolled since the last clear", () => {
    const buffer = createTerminalBuffer();
    for (let i = 0; i < 30; i += 1) buffer.writeText(`line ${i}\r\n`);
    buffer.writeText("\x1b[H\x1b[J~% top\r\nframe 1");
    const rowsAfterFirstClear = buffer.getRowCount();

    buffer.writeText("\x1b[H\x1b[Jframe 2");
    expect(buffer.getRowCount()).toBe(rowsAfterFirstClear);
    const screen = buffer
      .getSnapshot()
      .rows.slice(-TERMINAL_SCREEN_ROWS)
      .map((row) => row.chars.trimEnd());
    expect(screen[0]).toBe("frame 2");
    expect(screen.slice(1).every((line) => line === "")).toBe(true);
    expect(buffer.getRowText(29)).toBe("line 29");
  });

  it("keeps the screen and scrollback on CSI 3J", () => {
    const buffer = createTerminalBuffer();
    buffer.writeText("one\r\ntwo\r\n");
    buffer.writeText("\x1b[3J");

    expect(buffer.getRowCount()).toBe(3);
    expect(buffer.getRowText(1)).toBe("two");
  });

  it("does not take output with a percentage for a prompt", () => {
    const buffer = createTerminalBuffer();
    buffer.writeText("50% done\r\n");
    const snapshot = buffer.getSnapshot();

    expect(snapshot.dmesg[0]?.kind).toBe("kernel");
    expect(snapshot.rows[0]?.tones.slice(0, 3)).toBe("000");
  });
});
