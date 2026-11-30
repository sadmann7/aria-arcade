import { describe, expect, it } from "vitest";

import { createDemoShell } from "./demo-shell";
import { createTerminalBuffer } from "./terminal-buffer";

describe("createDemoShell", () => {
  it("streams boot lines and executes shell commands", async () => {
    const buffer = createTerminalBuffer();
    let isReady = false;
    const shell = createDemoShell({
      onSerialBytes: (bytes) => {
        for (const byte of bytes) {
          buffer.writeByte(byte);
        }
      },
      onReady: () => {
        isReady = true;
      },
    });

    await Promise.resolve();
    expect(isReady).toBe(true);
    expect(buffer.getRowCount()).toBeGreaterThanOrEqual(100);
    expect(buffer.getSnapshot().hasShellPrompt).toBe(true);

    shell.sendInput("uname -a\n");
    const lastRows = buffer
      .getSnapshot()
      .rows.slice(-4)
      .map((row) => row.chars.trimEnd())
      .join("\n");
    expect(lastRows).toContain("Linux demo-kernel 5.6.15");
    await shell.destroy();
  });
});
