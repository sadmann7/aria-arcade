import { describe, expect, it } from "vitest";

import { describeCommandOutput } from "./output-announcement";
import { createTerminalBuffer } from "./terminal-buffer";

describe("describeCommandOutput", () => {
  it("reads the output after a command, without the echo or the next prompt", () => {
    const buffer = createTerminalBuffer();
    buffer.writeText("boot line\r\n~% ");
    const mark = buffer.getNextLineId();
    buffer.writeText(
      "uname -a\r\nLinux (none) 5.6.15 #16 i686 GNU/Linux\r\n~% ",
    );

    expect(describeCommandOutput(buffer.getSnapshot().dmesg, mark)).toBe(
      "Linux (none) 5.6.15 #16 i686 GNU/Linux",
    );
  });

  it("caps long output to its last lines and says how many there were", () => {
    const buffer = createTerminalBuffer();
    buffer.writeText("~% ");
    const mark = buffer.getNextLineId();
    buffer.writeText("seq 10\r\n");
    for (let i = 1; i <= 10; i += 1) buffer.writeText(`${i}\r\n`);
    buffer.writeText("~% ");

    expect(describeCommandOutput(buffer.getSnapshot().dmesg, mark)).toBe(
      "10 lines of output, ending with:\n7\n8\n9\n10",
    );
  });

  it("returns null when a command prints nothing", () => {
    const buffer = createTerminalBuffer();
    buffer.writeText("~% ");
    const mark = buffer.getNextLineId();
    buffer.writeText("cd /\r\n/% ");

    expect(describeCommandOutput(buffer.getSnapshot().dmesg, mark)).toBeNull();
  });
});
