import { readFileSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, test, vi } from "vitest";

import type { ConsoleRequest, ConsoleResponse } from "./console-worker";

const files: Record<string, string> = {
  "https://test/bios.bin": "public/agent-advance/bios.bin",
  "https://test/rom.gba": "public/agent-advance/ucity-advance.gba",
};

const replies: ConsoleResponse[] = [];
let listener: ((event: { data: ConsoleRequest }) => void) | null = null;

function load(path: string) {
  const file = readFileSync(path);
  return file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength);
}

function send(request: ConsoleRequest) {
  listener?.({ data: request });
}

async function reply<Type extends ConsoleResponse["type"]>(
  type: Type,
  matches: (response: Extract<ConsoleResponse, { type: Type }>) => boolean,
) {
  const find = () =>
    replies.find(
      (response): response is Extract<ConsoleResponse, { type: Type }> =>
        response.type === type &&
        matches(response as Extract<ConsoleResponse, { type: Type }>),
    );
  await vi.waitFor(
    () => {
      if (!find()) throw new Error(`No ${type} reply yet.`);
    },
    { timeout: 10_000, interval: 10 },
  );
  return find();
}

function lastFrame() {
  const frames = replies.filter((response) => response.type === "frame");
  return frames.at(-1)?.frame ?? -1;
}

beforeAll(async () => {
  vi.stubGlobal("self", {
    postMessage: (response: ConsoleResponse) => replies.push(response),
    addEventListener: (
      _type: "message",
      next: (event: { data: ConsoleRequest }) => void,
    ) => {
      listener = next;
    },
  });
  vi.stubGlobal("fetch", async (url: string) => {
    const path = files[url];
    return path
      ? new Response(load(path))
      : new Response(null, { status: 404 });
  });
  await import("./console-worker");
});

afterAll(() => {
  send({ type: "clock", isRunning: false });
  vi.unstubAllGlobals();
});

describe("console worker", () => {
  test("fails a press sent before the game loads", async () => {
    send({ type: "press", id: 1, buttons: ["A"], frames: 6, settle: 0 });

    expect(await reply("failed", ({ id }) => id === 1)).toMatchObject({
      message: "No game is running.",
    });
  });

  test("keeps the running game when a ROM won't boot", async () => {
    send({
      type: "start",
      biosUrl: "https://test/bios.bin",
      romUrl: "https://test/rom.gba",
    });
    await reply("frame", ({ frame }) => frame > 10);

    send({ type: "load", id: 2, rom: new ArrayBuffer(1024) });
    expect(await reply("failed", ({ id }) => id === 2)).toMatchObject({
      message: "That file isn't a GBA game.",
    });

    const frameAfterFailure = lastFrame();
    await reply("frame", ({ frame }) => frame > frameAfterFailure + 10);
    send({ type: "press", id: 3, buttons: ["Start"], frames: 2, settle: 2 });
    await reply("done", ({ id }) => id === 3);
  });

  test("fails the presses a new game drops", async () => {
    send({ type: "press", id: 4, buttons: ["A"], frames: 600, settle: 0 });
    send({
      type: "load",
      id: 5,
      rom: load("public/agent-advance/ucity-advance.gba"),
    });

    expect(await reply("failed", ({ id }) => id === 4)).toMatchObject({
      message: "A new game was loaded before the press finished.",
    });
    expect(await reply("done", ({ id }) => id === 5)).toMatchObject({
      frame: 0,
    });
  });

  test("finishes a waiting press when the clock stops", async () => {
    send({ type: "press", id: 6, buttons: ["A"], frames: 600, settle: 0 });
    send({ type: "clock", isRunning: false });

    await reply("done", ({ id }) => id === 6);
  });

  test("runs a press's frames at once while the clock is stopped", async () => {
    const frameBefore = lastFrame();

    send({ type: "press", id: 7, buttons: ["A"], frames: 3, settle: 5 });

    const done = await reply("done", ({ id }) => id === 7);
    expect(done?.frame).toBe(frameBefore + 8);
  });
});
