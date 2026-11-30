// @vitest-environment jsdom
import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";

import type {
  ConsoleRequest,
  ConsoleResponse,
} from "@/lib/agent-advance/console-worker";

import { useConsole } from "./use-console";

class FakeWorker extends EventTarget {
  static last: FakeWorker | null = null;
  requests: ConsoleRequest[] = [];
  isTerminated = false;

  constructor() {
    super();
    FakeWorker.last = this;
  }

  postMessage(request: ConsoleRequest) {
    this.requests.push(request);
  }

  terminate() {
    this.isTerminated = true;
  }

  reply(response: ConsoleResponse) {
    act(() => {
      this.dispatchEvent(new MessageEvent("message", { data: response }));
    });
  }
}

function worker() {
  if (!FakeWorker.last) throw new Error("No worker started.");
  return FakeWorker.last;
}

function lastId() {
  const request = worker().requests.at(-1);
  if (!request || !("id" in request)) throw new Error("No request with an id.");
  return request.id;
}

beforeEach(() => {
  vi.stubGlobal("Worker", FakeWorker);
});

afterEach(() => {
  vi.unstubAllGlobals();
  FakeWorker.last = null;
});

test("settles a press with the frame and text the worker reports", async () => {
  const { result } = renderHook(() => useConsole());

  const pressing = result.current.press(["A"], 6, 30);
  worker().reply({ type: "done", id: lastId(), frame: 90, text: "Menu" });

  await expect(pressing).resolves.toEqual({ frame: 90, text: "Menu" });
});

test("rejects a press the worker dropped", async () => {
  const { result } = renderHook(() => useConsole());

  const pressing = result.current.press(["A"], 6, 30);
  worker().reply({
    type: "failed",
    id: lastId(),
    message: "The game hasn't loaded yet.",
  });

  await expect(pressing).rejects.toThrow("The game hasn't loaded yet.");
});

test("rejects every waiting press when the emulator stops", async () => {
  const { result } = renderHook(() => useConsole());

  const first = result.current.press(["A"], 6, 30);
  const second = result.current.press([], 60, 0);
  worker().reply({ type: "error", message: "The CPU hit a bad opcode." });

  await expect(first).rejects.toThrow("The CPU hit a bad opcode.");
  await expect(second).rejects.toThrow("The CPU hit a bad opcode.");
  expect(result.current.error).toBe("The CPU hit a bad opcode.");
});

test("rejects waiting presses and stops the worker on unmount", async () => {
  const { result, unmount } = renderHook(() => useConsole());
  const started = worker();

  const pressing = result.current.press(["Start"], 6, 30);
  unmount();

  await expect(pressing).rejects.toThrow("The console was closed.");
  expect(started.isTerminated).toBe(true);
});

test("rejects a ROM the worker couldn't boot", async () => {
  const { result } = renderHook(() => useConsole());

  const loading = result.current.loadRom(new ArrayBuffer(1024));
  worker().reply({
    type: "failed",
    id: lastId(),
    message: "That file isn't a GBA game.",
  });

  await expect(loading).rejects.toThrow("That file isn't a GBA game.");
});
