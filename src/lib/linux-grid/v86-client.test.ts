import { afterEach, describe, expect, it, vi } from "vitest";

import { attachV86Emulator, bootLinuxVm, type V86Instance } from "./v86-client";

function createFakeV86() {
  const listeners = new Map<string, Set<(arg: unknown) => void>>();
  const destroy = vi.fn(async () => {});
  const serial0_send = vi.fn();

  const emulator: V86Instance = {
    add_listener: (event, listener) => {
      const set = listeners.get(event) ?? new Set();
      set.add(listener);
      listeners.set(event, set);
    },
    remove_listener: (event, listener) => {
      listeners.get(event)?.delete(listener);
    },
    serial0_send,
    destroy,
  };

  const emit = (event: string, arg?: unknown) => {
    const snapshot = Array.from(listeners.get(event) ?? []);
    for (const listener of snapshot) {
      listener(arg);
    }
  };

  const listenerCount = () =>
    [...listeners.values()].reduce((sum, set) => sum + set.size, 0);

  return { emulator, emit, destroy, serial0_send, listenerCount };
}

describe("attachV86Emulator", () => {
  it("defers destroy until emulator-loaded, detaches listeners, and resolves once torn down", async () => {
    const fake = createFakeV86();
    const onReady = vi.fn();
    const handle = attachV86Emulator(fake.emulator, {
      onSerialBytes: () => {},
      onReady,
    });

    let settled = false;
    const destroying = handle.destroy().then(() => {
      settled = true;
    });
    await Promise.resolve();
    expect(settled).toBe(false);
    expect(fake.destroy).not.toHaveBeenCalled();

    fake.emit("emulator-loaded");
    await destroying;
    expect(settled).toBe(true);
    expect(onReady).not.toHaveBeenCalled();
    expect(fake.destroy).toHaveBeenCalledTimes(1);
    expect(fake.listenerCount()).toBe(0);
  });

  it("cleans up on download-error whether destroy was called before or after", async () => {
    const first = createFakeV86();
    const handleA = attachV86Emulator(first.emulator, {
      onSerialBytes: () => {},
    });
    const pending = handleA.destroy();
    first.emit("download-error", { file_name: "v86.wasm" });
    await pending;
    expect(first.destroy).toHaveBeenCalledTimes(1);
    expect(first.listenerCount()).toBe(0);

    const second = createFakeV86();
    const onError = vi.fn();
    const handleB = attachV86Emulator(second.emulator, {
      onSerialBytes: () => {},
      onError,
    });
    second.emit("download-error", { file_name: "seabios.bin" });
    expect(onError).toHaveBeenCalledWith("Failed to load seabios.bin.");
    await handleB.destroy();
    expect(second.destroy).toHaveBeenCalledTimes(1);
    expect(second.listenerCount()).toBe(0);
  });

  it("forwards screen-set-size only for text mode (bpp === 0)", async () => {
    const fake = createFakeV86();
    const onVgaResize = vi.fn();
    const handle = attachV86Emulator(fake.emulator, {
      onSerialBytes: () => {},
      onVgaResize,
    });

    fake.emit("emulator-loaded");
    fake.emit("screen-set-size", [640, 480, 32]);
    expect(onVgaResize).not.toHaveBeenCalled();

    fake.emit("screen-set-size", [80, 25, 0]);
    expect(onVgaResize).toHaveBeenCalledWith(80, 25);

    await handle.destroy();
  });
});

describe("bootLinuxVm", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  function stubManifest(response: Response | Error) {
    vi.stubGlobal("window", { location: { origin: "http://localhost" } });
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        if (response instanceof Error) throw response;
        return response;
      }),
    );
  }

  it("falls back to the demo shell when the engine manifest is missing", async () => {
    stubManifest(new Response("Not found", { status: 404 }));
    const onError = vi.fn();
    const result = await bootLinuxVm({ onSerialBytes: () => {}, onError });

    expect(result.isMissingEngine).toBe(true);
    expect(result.handle.kind).toBe("demo");
    expect(onError).not.toHaveBeenCalled();
    await result.handle.destroy();
  });

  it("falls back to the demo shell when the manifest is not JSON or the fetch fails", async () => {
    stubManifest(
      new Response("<html></html>", {
        headers: { "content-type": "text/html" },
      }),
    );
    const html = await bootLinuxVm({ onSerialBytes: () => {} });
    expect(html.handle.kind).toBe("demo");
    await html.handle.destroy();

    stubManifest(new TypeError("Failed to fetch"));
    const offline = await bootLinuxVm({ onSerialBytes: () => {} });
    expect(offline.handle.kind).toBe("demo");
    await offline.handle.destroy();
  });

  it("reports the error and falls back when libv86 fails to import", async () => {
    stubManifest(
      Response.json({
        v86: { version: "0.5.494" },
        kernel: { image: "buildroot-bzimage.bin" },
      }),
    );
    const onError = vi.fn();
    const result = await bootLinuxVm({ onSerialBytes: () => {}, onError });

    expect(onError).toHaveBeenCalledTimes(1);
    expect(result.isMissingEngine).toBe(true);
    expect(result.handle.kind).toBe("demo");
    await result.handle.destroy();
  });

  it("returns an inert handle without booting when aborted during the manifest check", async () => {
    stubManifest(new Response("Not found", { status: 404 }));
    const controller = new AbortController();
    controller.abort();
    const onSerialBytes = vi.fn();
    const result = await bootLinuxVm({ onSerialBytes }, controller.signal);
    await Promise.resolve();

    result.handle.sendInput("ls\n");
    expect(onSerialBytes).not.toHaveBeenCalled();
    await result.handle.destroy();
  });
});
