import {
  createDemoShell,
  type LinuxVmCallbacks,
  type LinuxVmHandle,
} from "./demo-shell";

interface V86Constructor {
  new (options: Record<string, unknown>): V86Instance;
}

export interface V86Instance {
  add_listener: (event: string, listener: (arg: unknown) => void) => void;
  remove_listener: (event: string, listener: (arg: unknown) => void) => void;
  serial0_send: (data: string) => void;
  destroy: () => Promise<void>;
}

interface V86Module {
  default?: V86Constructor;
  V86?: V86Constructor;
}

export interface LinuxVmBootResult {
  handle: LinuxVmHandle;
  isMissingEngine: boolean;
}

export const MISSING_ENGINE_BANNER =
  "Run pnpm setup:linux to fetch v86 + Buildroot Linux. Running Demo Kernel Shell fallback.";

const ENGINE_BASE = "/linux-grid/engine/";
const KERNEL_CMDLINE =
  "tsc=reliable mitigations=off random.trust_cpu=on earlyprintk=serial,ttyS0,115200,keep console=ttyS0 console=tty0";

async function hasEngineManifest(): Promise<boolean> {
  if (typeof fetch !== "function" || typeof window === "undefined") {
    return false;
  }
  if (
    window.location.origin === "null" ||
    !window.location.protocol.startsWith("http")
  ) {
    return false;
  }
  try {
    const response = await fetch(`${ENGINE_BASE}engine.json`, {
      cache: "no-store",
    });
    if (!response.ok) return false;
    const contentType = response.headers.get("content-type") ?? "";
    if (!contentType.includes("json")) return false;
    const manifest = (await response.json()) as {
      v86?: { version?: string };
      kernel?: { image?: string };
    };
    return Boolean(manifest.v86?.version && manifest.kernel?.image);
  } catch {
    return false;
  }
}

export function attachV86Emulator(
  emulator: V86Instance,
  callbacks: LinuxVmCallbacks,
): LinuxVmHandle {
  let isDestroyed = false;
  let isEmulatorLoaded = false;
  let hasDownloadError = false;
  let resolveDestroy: (() => void) | null = null;
  let destroyPromise: Promise<void> | null = null;

  const detachListeners = () => {
    emulator.remove_listener("serial0-output-byte", onSerial);
    emulator.remove_listener("screen-put-char", onPutChar);
    emulator.remove_listener("screen-set-size", onSetSize);
    emulator.remove_listener("emulator-loaded", onLoaded);
    emulator.remove_listener("download-error", onDownloadError);
  };

  const finishDestroy = async () => {
    detachListeners();
    try {
      await emulator.destroy();
    } catch {
      // Ignore teardown errors if the WASM instance was not yet initialized.
    }
    resolveDestroy?.();
    resolveDestroy = null;
  };

  const singleByte = new Uint8Array(1);
  const onSerial = (arg: unknown) => {
    if (isDestroyed || typeof arg !== "number") return;
    singleByte[0] = arg & 0xff;
    callbacks.onSerialBytes(singleByte.slice());
  };
  const onPutChar = (arg: unknown) => {
    if (isDestroyed || !Array.isArray(arg) || arg.length < 3) return;
    const [row, col, chr] = arg as [number, number, number];
    callbacks.onVgaWrite?.(row, col, chr);
  };
  const onSetSize = (arg: unknown) => {
    if (isDestroyed || !Array.isArray(arg) || arg.length < 3) return;
    const [cols, rows, bpp] = arg as [number, number, number];
    if (bpp === 0) {
      callbacks.onVgaResize?.(cols, rows);
    }
  };
  // Wait for emulator-loaded (after autostart) so early destroy never races run().
  const onLoaded = () => {
    isEmulatorLoaded = true;
    if (isDestroyed) {
      void finishDestroy();
      return;
    }
    callbacks.onReady?.();
  };
  const onDownloadError = (arg: unknown) => {
    hasDownloadError = true;
    if (isDestroyed) {
      void finishDestroy();
      return;
    }
    const name =
      typeof arg === "object" && arg !== null && "file_name" in arg
        ? String(arg.file_name)
        : "engine asset";
    callbacks.onError?.(`Failed to load ${name}.`);
  };

  emulator.add_listener("serial0-output-byte", onSerial);
  emulator.add_listener("screen-put-char", onPutChar);
  emulator.add_listener("screen-set-size", onSetSize);
  emulator.add_listener("emulator-loaded", onLoaded);
  emulator.add_listener("download-error", onDownloadError);

  return {
    kind: "v86",
    sendInput: (text: string) => {
      if (!isDestroyed && isEmulatorLoaded) emulator.serial0_send(text);
    },
    destroy: () => {
      if (destroyPromise) return destroyPromise;
      isDestroyed = true;
      if (isEmulatorLoaded || hasDownloadError) {
        destroyPromise = finishDestroy();
        return destroyPromise;
      }
      destroyPromise = new Promise<void>((resolve) => {
        resolveDestroy = resolve;
      });
      return destroyPromise;
    },
  };
}

export async function bootLinuxVm(
  callbacks: LinuxVmCallbacks,
  signal?: AbortSignal,
): Promise<LinuxVmBootResult> {
  const isAvailable = await hasEngineManifest();
  if (signal?.aborted) {
    return {
      handle: {
        kind: "demo",
        sendInput: () => {},
        destroy: async () => {},
      },
      isMissingEngine: !isAvailable,
    };
  }
  if (!isAvailable) {
    return {
      handle: createDemoShell(callbacks),
      isMissingEngine: true,
    };
  }

  try {
    const moduleUrl = `${window.location.origin}${ENGINE_BASE}libv86.mjs`;
    const loaded = (await import(
      /* turbopackIgnore: true */ /* webpackIgnore: true */ moduleUrl
    )) as V86Module;
    if (signal?.aborted) {
      return {
        handle: {
          kind: "v86",
          sendInput: () => {},
          destroy: async () => {},
        },
        isMissingEngine: false,
      };
    }
    const V86 = loaded.V86 ?? loaded.default;
    if (!V86) {
      throw new Error("libv86.mjs did not export V86.");
    }

    const emulator = new V86({
      wasm_path: `${ENGINE_BASE}v86.wasm`,
      memory_size: 64 * 1024 * 1024,
      vga_memory_size: 2 * 1024 * 1024,
      bios: { url: `${ENGINE_BASE}seabios.bin` },
      vga_bios: { url: `${ENGINE_BASE}vgabios.bin` },
      bzimage: { url: `${ENGINE_BASE}buildroot-bzimage.bin` },
      cmdline: KERNEL_CMDLINE,
      autostart: true,
      disable_keyboard: true,
      disable_mouse: true,
      disable_speaker: true,
    });

    return {
      handle: attachV86Emulator(emulator, callbacks),
      isMissingEngine: false,
    };
  } catch (error) {
    callbacks.onError?.(error instanceof Error ? error.message : String(error));
    return {
      handle: createDemoShell(callbacks),
      isMissingEngine: true,
    };
  }
}
