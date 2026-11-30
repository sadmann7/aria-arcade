import * as React from "react";

import type { GbaButton } from "@/lib/agent-advance/buttons";
import type {
  ConsoleRequest,
  ConsoleResponse,
} from "@/lib/agent-advance/console-worker";

import { screenHeight, screenWidth } from "@/lib/agent-advance/gba";

const biosUrl = "/agent-advance/bios.bin";
const romUrl = "/agent-advance/ucity-advance.gba";
const counterEveryMs = 250;

interface PressResult {
  frame: number;
  text: string;
}

interface Pending {
  resolve: (result: PressResult) => void;
  reject: (error: Error) => void;
}

export function useConsole() {
  const workerRef = React.useRef<Worker | null>(null);
  const canvasRef = React.useRef<HTMLCanvasElement | null>(null);
  const pendingRef = React.useRef(new Map<number, Pending>());
  const nextIdRef = React.useRef(1);
  const counterAtRef = React.useRef(0);
  const [frame, setFrame] = React.useState(0);
  const [text, setText] = React.useState("");
  const [isReady, setIsReady] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    const worker = new Worker(
      new URL("../../lib/agent-advance/console-worker.ts", import.meta.url),
      { type: "module" },
    );
    workerRef.current = worker;
    const pending = pendingRef.current;
    const rejectAll = (message: string) => {
      for (const { reject } of pending.values()) reject(new Error(message));
      pending.clear();
    };
    const onMessage = (event: MessageEvent<ConsoleResponse>) => {
      const response = event.data;
      if (response.type === "frame") {
        const context = canvasRef.current?.getContext("2d");
        context?.putImageData(
          new ImageData(
            new Uint8ClampedArray(response.pixels),
            screenWidth,
            screenHeight,
          ),
          0,
          0,
        );
        const now = performance.now();
        if (now - counterAtRef.current > counterEveryMs) {
          counterAtRef.current = now;
          setFrame(response.frame);
        }
        setText(response.text);
        setIsReady(true);
        setError(null);
      } else if (response.type === "done") {
        setFrame(response.frame);
        pending.get(response.id)?.resolve({
          frame: response.frame,
          text: response.text,
        });
        pending.delete(response.id);
      } else if (response.type === "failed") {
        pending.get(response.id)?.reject(new Error(response.message));
        pending.delete(response.id);
      } else {
        setError(response.message);
        rejectAll(response.message);
      }
    };
    const onVisibilityChange = () => {
      worker.postMessage({
        type: "hidden",
        isHidden: document.hidden,
      } satisfies ConsoleRequest);
    };
    worker.addEventListener("message", onMessage);
    document.addEventListener("visibilitychange", onVisibilityChange);
    worker.postMessage({
      type: "start",
      biosUrl: new URL(biosUrl, location.href).href,
      romUrl: new URL(romUrl, location.href).href,
    } satisfies ConsoleRequest);
    return () => {
      document.removeEventListener("visibilitychange", onVisibilityChange);
      worker.terminate();
      workerRef.current = null;
      rejectAll("The console was closed.");
    };
  }, []);

  function send(request: ConsoleRequest, transfer: Transferable[] = []) {
    workerRef.current?.postMessage(request, transfer);
  }

  function request(
    toRequest: (id: number) => ConsoleRequest,
    transfer: Transferable[] = [],
  ) {
    const id = nextIdRef.current;
    nextIdRef.current += 1;
    return new Promise<PressResult>((resolve, reject) => {
      const worker = workerRef.current;
      if (!worker) {
        reject(new Error("The console was closed."));
        return;
      }
      pendingRef.current.set(id, { resolve, reject });
      worker.postMessage(toRequest(id), transfer);
    });
  }

  function press(buttons: GbaButton[], frames: number, settle: number) {
    return request((id) => ({ type: "press", id, buttons, frames, settle }));
  }

  function hold(button: GbaButton, isDown: boolean) {
    send({ type: "hold", button, isDown });
  }

  function setRunning(isRunning: boolean) {
    send({ type: "clock", isRunning });
  }

  function loadRom(rom: ArrayBuffer) {
    return request((id) => ({ type: "load", id, rom }), [rom]);
  }

  return {
    canvasRef,
    frame,
    text,
    isReady,
    error,
    press,
    hold,
    setRunning,
    loadRom,
  };
}
