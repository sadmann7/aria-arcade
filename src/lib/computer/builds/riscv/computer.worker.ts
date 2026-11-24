import { type Cpu, createComputer } from "@/lib/builds/riscv/computer";

export type ToWorker =
  | { type: "start"; run: number; program: Uint8Array; cpu: Cpu; rate: number }
  | { type: "key"; key: number; pressed: boolean }
  | { type: "frame" }
  | { type: "rate"; rate: number }
  | { type: "running"; running: boolean };

// Every message carries the run it came from, so the page can drop those a
// restart has overtaken.
export type FromWorker = { run: number } & (
  | { type: "ready" }
  | { type: "frame"; pixels: Uint8ClampedArray; frame: number }
  | {
      type: "stats";
      count: number;
      frames: number;
      perSecond: number;
      halted: boolean;
      error?: string;
    }
);

const post = (message: FromWorker, transfer: Transferable[] = []) =>
  self.postMessage(message, { transfer });

let run = 0;
let failure: string | undefined;

let computer: ReturnType<typeof createComputer> | undefined;
let running = true;
let last = 0;
let timer: ReturnType<typeof setTimeout> | undefined;
let sample = { at: 0, count: 0 };
let perSecond = 0;

function loop() {
  timer = undefined;
  if (!computer) return;
  const now = performance.now();
  if (running && !failure) {
    try {
      computer.run(12, now - last);
    } catch (error) {
      failure = error instanceof Error ? error.message : String(error);
    }
  }
  last = now;
  if (now - sample.at >= 500 || failure) {
    perSecond = ((computer.count() - sample.count) * 1000) / (now - sample.at);
    sample = { at: now, count: computer.count() };
    post({
      run,
      type: "stats",
      count: computer.count(),
      frames: computer.frames(),
      perSecond: running ? perSecond : 0,
      halted: computer.halted() || failure !== undefined,
      error: failure,
    });
  }
  if (failure) return;
  timer = setTimeout(loop, running && !computer.halted() ? 0 : 50);
}

self.addEventListener("message", (event: MessageEvent<ToWorker>) => {
  const message = event.data;
  if (message.type === "start") {
    if (timer) clearTimeout(timer);
    run = message.run;
    failure = undefined;
    computer = createComputer({
      ...message,
      onFrame: (pixels, frame) =>
        post({ run, type: "frame", pixels, frame }, [pixels.buffer]),
    });
    computer.requestFrame();
    post({ run, type: "ready" });
    last = performance.now();
    sample = { at: last, count: 0 };
    loop();
  } else if (message.type === "key") {
    computer?.pressKey(message.key, message.pressed);
  } else if (message.type === "frame") {
    computer?.requestFrame();
  } else if (message.type === "rate") {
    computer?.setRate(message.rate);
  } else {
    running = message.running;
    last = performance.now();
  }
});
