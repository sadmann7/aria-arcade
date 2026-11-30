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

export interface PressResult {
  frame: number;
  text: string;
}

export function useConsole() {
  const workerRef = React.useRef<Worker | null>(null);
  const canvasRef = React.useRef<HTMLCanvasElement | null>(null);
  const pendingRef = React.useRef(
    new Map<number, (result: PressResult) => void>(),
  );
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
      } else if (response.type === "pressed") {
        setFrame(response.frame);
        pending.get(response.id)?.({
          frame: response.frame,
          text: response.text,
        });
        pending.delete(response.id);
      } else {
        setError(response.message);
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
      pending.clear();
    };
  }, []);

  const send = React.useCallback(
    (request: ConsoleRequest, transfer: Transferable[] = []) => {
      workerRef.current?.postMessage(request, transfer);
    },
    [],
  );

  const press = React.useCallback(
    (buttons: GbaButton[], frames: number, settle: number) => {
      const id = nextIdRef.current;
      nextIdRef.current += 1;
      return new Promise<PressResult>((resolve) => {
        pendingRef.current.set(id, resolve);
        send({ type: "press", id, buttons, frames, settle });
      });
    },
    [send],
  );

  const hold = React.useCallback(
    (button: GbaButton, isDown: boolean) =>
      send({ type: "hold", button, isDown }),
    [send],
  );

  const setRunning = React.useCallback(
    (isRunning: boolean) => send({ type: "clock", isRunning }),
    [send],
  );

  const loadRom = React.useCallback(
    (rom: ArrayBuffer) => {
      setIsReady(false);
      send({ type: "load", rom }, [rom]);
    },
    [send],
  );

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
