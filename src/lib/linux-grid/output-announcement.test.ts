import { describe, expect, it } from "vitest";

import { describeCommandOutput, nextOutputMark } from "./output-announcement";
import { createTerminalBuffer } from "./terminal-buffer";

describe("describeCommandOutput", () => {
  it("reads the output after a command, without the echo or the next prompt", () => {
    const buffer = createTerminalBuffer();
    buffer.writeText("boot line\r\n~% ");
    const mark = buffer.getNextLineId();
    buffer.writeText(
      "uname -a\r\nLinux (none) 5.6.15 #16 i686 GNU/Linux\r\n~% ",
    );

    expect(
      describeCommandOutput(
        buffer.getSnapshot().dmesg,
        mark,
        buffer.getNextLineId(),
      ),
    ).toBe("Linux (none) 5.6.15 #16 i686 GNU/Linux");
  });

  it("caps long output to its last lines and says how many there were", () => {
    const buffer = createTerminalBuffer();
    buffer.writeText("~% ");
    const mark = buffer.getNextLineId();
    buffer.writeText("seq 10\r\n");
    for (let i = 1; i <= 10; i += 1) buffer.writeText(`${i}\r\n`);
    buffer.writeText("~% ");

    expect(
      describeCommandOutput(
        buffer.getSnapshot().dmesg,
        mark,
        buffer.getNextLineId(),
      ),
    ).toBe("10 lines of output, ending with:\n7\n8\n9\n10");
  });

  it("returns null when a command prints nothing", () => {
    const buffer = createTerminalBuffer();
    buffer.writeText("~% ");
    const mark = buffer.getNextLineId();
    buffer.writeText("cd /\r\n/% ");

    expect(
      describeCommandOutput(
        buffer.getSnapshot().dmesg,
        mark,
        buffer.getNextLineId(),
      ),
    ).toBeNull();
  });

  it("keeps waiting for output while a command is silent after its echo", () => {
    const buffer = createTerminalBuffer();
    buffer.writeText("~% ");
    const mark = buffer.getNextLineId();
    buffer.writeText("sleep 1; uname\r\n");

    const silent = buffer.getSnapshot().dmesg;
    expect(
      describeCommandOutput(silent, mark, buffer.getNextLineId()),
    ).toBeNull();
    const nextMark = nextOutputMark(silent, buffer.getNextLineId());
    expect(nextMark).toBe(mark);

    buffer.writeText("Linux\r\n~% ");
    const done = buffer.getSnapshot().dmesg;
    expect(
      describeCommandOutput(done, nextMark ?? -1, buffer.getNextLineId()),
    ).toBe("Linux");
    expect(nextOutputMark(done, buffer.getNextLineId())).toBeNull();
  });

  it("reads a line that pauses mid-way once it finishes", () => {
    const buffer = createTerminalBuffer();
    buffer.writeText("~% ");
    const mark = buffer.getNextLineId();
    buffer.writeText("fetch\r\nConnecting... ");

    const partial = buffer.getSnapshot().dmesg;
    expect(
      describeCommandOutput(partial, mark, buffer.getNextLineId()),
    ).toBeNull();
    const nextMark = nextOutputMark(partial, buffer.getNextLineId()) ?? -1;

    buffer.writeText("done\r\n~% ");
    expect(
      describeCommandOutput(
        buffer.getSnapshot().dmesg,
        nextMark,
        buffer.getNextLineId(),
      ),
    ).toBe("Connecting... done");
  });
});
