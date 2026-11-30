import type { CheckStats } from "@/lib/builds/riscv/check";
import type { SliceJob, SliceResult } from "@/lib/builds/riscv/check.worker";

import { type Cpu, createComputer } from "@/lib/builds/riscv/computer";
import { doomClock, loadDoom } from "@/lib/riscv/doom";

export type Program = "square" | "doom";

export type ToWorker =
  | { type: "start"; run: number; program: Program; cpu: Cpu; rate: number }
  | { type: "cpu"; cpu: Cpu }
  | { type: "check"; port: MessagePort }
  | { type: "key"; key: number; pressed: boolean }
  | { type: "frame" }
  | { type: "rate"; rate: number }
  | { type: "running"; running: boolean };

// Every message carries the run it came from, so the page can drop those a
// restart has overtaken.
export type FromWorker = { run: number } & (
  | { type: "ready" }
  | { type: "failed"; error: string }
  | { type: "frame"; pixels: Uint8ClampedArray; frame: number; cpu: Cpu }
  | {
      type: "stats";
      cpu: Cpu;
      count: number;
      frames: number;
      sinceFrame: number;
      perSecond: number;
      halted: boolean;
      error?: string;
      checks?: CheckStats;
    }
);

const post = (message: FromWorker, transfer: Transferable[] = []) =>
  self.postMessage(message, { transfer });

const wadName = "freedoom1.wad";
const files = new Map<string, Promise<Uint8Array>>();

// Fetches a file once, so a restart doesn't download the WAD again.
function fetchOnce(url: string, missing: string) {
  let file = files.get(url);
  if (!file) {
    file = fetch(url).then(async (response) => {
      if (!response.ok || !response.body) throw new Error(missing);
      const body = url.endsWith(".gz")
        ? response.body.pipeThrough(new DecompressionStream("gzip"))
        : response.body;
      return new Uint8Array(await new Response(body).arrayBuffer());
    });
    file.catch(() => files.delete(url));
    files.set(url, file);
  }
  return file;
}

async function memoryFor(program: Program) {
  const binary = await fetchOnce(
    `/riscv/programs/${program}.bin`,
    `The ${program} program didn't load.`,
  );
  if (program === "square") {
    const memory = new Uint8Array(0x1_0000);
    memory.set(binary);
    return memory;
  }
  const wad = await fetchOnce(`/doom/${wadName}.gz`, "Freedoom didn't load.");
  return loadDoom(binary, wad, wadName);
}

let run = 0;
let failure: string | undefined;

let computer: ReturnType<typeof createComputer> | undefined;
let running = true;
let last = 0;
let timer: ReturnType<typeof setTimeout> | undefined;
let sample = { at: 0, count: 0 };
let perSecond = 0;

// Slices of the emulator's instructions go to the check worker one at a time,
// a second apart.
let checkPort: MessagePort | undefined;
let sliceId = 0;
let pending: number | undefined;
let sliceAt = 0;
let checks: CheckStats = { slices: 0, instructions: 0 };

function sendSlice(now: number) {
  if (!checkPort || !computer || pending !== undefined || checks.mismatch)
    return;
  if (now - sliceAt < 1_000) return;
  const slice = computer.takeSlice();
  if (!slice) return;
  pending = ++sliceId;
  sliceAt = now;
  checkPort.postMessage({ id: pending, slice } satisfies SliceJob, [
    slice.memory.buffer,
    slice.io.buffer,
  ]);
}

function postStats(speed: number) {
  if (!computer) return;
  post({
    run,
    type: "stats",
    cpu: computer.cpu(),
    count: computer.count(),
    frames: computer.frames(),
    sinceFrame: computer.sinceFrame(),
    perSecond: speed,
    halted: computer.halted() || failure !== undefined,
    error: failure,
    checks: checkPort ? checks : undefined,
  });
}

function loop() {
  timer = undefined;
  if (!computer) return;
  const now = performance.now();
  if (running && !failure) {
    try {
      computer.run(12, now - last);
      sendSlice(performance.now());
    } catch (error) {
      failure = error instanceof Error ? error.message : String(error);
    }
  }
  last = now;
  if (now - sample.at >= 500 || failure) {
    perSecond = ((computer.count() - sample.count) * 1000) / (now - sample.at);
    sample = { at: now, count: computer.count() };
    postStats(running ? perSecond : 0);
  }
  if (failure) return;
  timer = setTimeout(loop, running && !computer.halted() ? 0 : 50);
}

type Start = Extract<ToWorker, { type: "start" }>;

let latest: Start | undefined;

// Loads the program and runs it from the start on the CPU asked for.
function begin(asked: Start) {
  // Doom would take the gates hours to boot, so it always starts on the
  // emulator.
  const start: Start =
    asked.program === "doom" ? { ...asked, cpu: "emulator" } : asked;
  latest = start;
  checks = { slices: 0, instructions: 0 };
  pending = undefined;
  if (timer) clearTimeout(timer);
  timer = undefined;
  computer = undefined;
  run = start.run;
  failure = undefined;
  const started = start.run;
  memoryFor(start.program).then(
    (memory) => {
      if (started !== run) return;
      computer = createComputer({
        memory,
        cpu: start.cpu,
        rate:
          start.program === "doom" ? doomClock : (latest?.rate ?? start.rate),
        onFrame: (pixels, frame, cpu) =>
          post({ run, type: "frame", pixels, frame, cpu }, [pixels.buffer]),
      });
      computer.requestFrame();
      post({ run, type: "ready" });
      postStats(0);
      last = performance.now();
      sample = { at: last, count: 0 };
      loop();
    },
    (error: unknown) => {
      if (started !== run) return;
      post({
        run,
        type: "failed",
        error: error instanceof Error ? error.message : String(error),
      });
    },
  );
}

self.addEventListener("message", (event: MessageEvent<ToWorker>) => {
  const message = event.data;
  if (message.type === "start") {
    begin(message);
  } else if (message.type === "check") {
    checkPort = message.port;
    checkPort.addEventListener(
      "message",
      (reply: MessageEvent<SliceResult>) => {
        if (reply.data.id !== pending) return;
        pending = undefined;
        checks = reply.data.mismatch
          ? { ...checks, mismatch: reply.data.mismatch }
          : {
              slices: checks.slices + 1,
              instructions: checks.instructions + reply.data.instructions,
            };
      },
    );
    checkPort.start();
  } else if (message.type === "cpu") {
    if (!computer) return;
    try {
      if (!computer.switchTo(message.cpu) && latest) {
        begin({ ...latest, cpu: message.cpu });
        return;
      }
    } catch (error) {
      failure = error instanceof Error ? error.message : String(error);
    }
    last = performance.now();
    sample = { at: last, count: computer.count() };
    perSecond = 0;
    post({ run, type: "ready" });
    postStats(0);
  } else if (message.type === "key") {
    computer?.pressKey(message.key, message.pressed);
  } else if (message.type === "frame") {
    computer?.requestFrame();
  } else if (message.type === "rate") {
    computer?.setRate(message.rate);
    if (latest) latest = { ...latest, rate: message.rate };
  } else {
    running = message.running;
    last = performance.now();
  }
});
