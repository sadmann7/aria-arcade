import { describe, expect, it } from "vitest";

import { createTerminalBuffer, TERMINAL_COLS } from "./terminal-buffer";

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
});
