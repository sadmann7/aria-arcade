import type { GbaButton } from "./buttons";

import { createGba, type Gba } from "./gba";
import { readScreenText } from "./screen-text";

export type ConsoleRequest =
  | { type: "start"; biosUrl: string; romUrl: string }
  | { type: "load"; id: number; rom: ArrayBuffer }
  | { type: "clock"; isRunning: boolean }
  | { type: "hold"; button: GbaButton; isDown: boolean }
  | {
      type: "press";
      id: number;
      buttons: GbaButton[];
      frames: number;
      settle: number;
    }
  | { type: "hidden"; isHidden: boolean };

export type ConsoleResponse =
  | { type: "frame"; pixels: ArrayBuffer; frame: number; text: string }
  | { type: "done"; id: number; frame: number; text: string }
  | { type: "failed"; id: number; message: string }
  | { type: "error"; message: string };

interface PressJob {
  id: number;
  buttons: GbaButton[];
  hold: number;
  settle: number;
}

const frameMs = 1000 / 60;
const maxCatchUpFrames = 4;

const scope = self as unknown as {
  postMessage(message: ConsoleResponse, transfer?: Transferable[]): void;
  addEventListener(
    type: "message",
    listener: (event: MessageEvent<ConsoleRequest>) => void,
  ): void;
};

let bios: ArrayBuffer | null = null;
let gba: Gba | null = null;
let isRunning = true;
let isHidden = false;
let timer: ReturnType<typeof setTimeout> | null = null;
let clockStart = 0;
let clockFrames = 0;
const heldByPlayer = new Set<GbaButton>();
const pressedSinceTick = new Set<GbaButton>();
const releaseAfterTick = new Set<GbaButton>();
const jobs: PressJob[] = [];

function post(message: ConsoleResponse, transfer: Transferable[] = []) {
  scope.postMessage(message, transfer);
}

function messageOf(error: unknown) {
  return error instanceof Error ? error.message : String(error);
}

function fail(error: unknown) {
  stopClock();
  gba = null;
  jobs.length = 0;
  post({ type: "error", message: messageOf(error) });
}

function dropJobs(message: string) {
  for (const job of jobs.splice(0))
    post({ type: "failed", id: job.id, message });
}

function postFrame() {
  if (!gba) return;
  const pixels = gba.pixels().slice().buffer;
  post(
    {
      type: "frame",
      pixels,
      frame: gba.frame,
      text: readScreenText(gba.read16, gba.scrollOf),
    },
    [pixels],
  );
}

function tick() {
  if (!gba) return;
  const job = jobs[0];
  const held = new Set(heldByPlayer);
  if (job && job.hold > 0) for (const button of job.buttons) held.add(button);
  gba.setHeld(held);
  gba.advanceFrame();
  pressedSinceTick.clear();
  for (const button of releaseAfterTick) heldByPlayer.delete(button);
  releaseAfterTick.clear();
  if (!job) return;
  if (job.hold > 0) job.hold -= 1;
  else job.settle -= 1;
  if (job.hold > 0 || job.settle > 0) return;
  jobs.shift();
  postFrame();
  post({
    type: "done",
    id: job.id,
    frame: gba.frame,
    text: readScreenText(gba.read16, gba.scrollOf),
  });
}

function stopClock() {
  if (timer) clearTimeout(timer);
  timer = null;
}

function loop() {
  timer = null;
  if (!gba || !isRunning || isHidden) return;
  const due = Math.floor((performance.now() - clockStart) / frameMs);
  const frames = Math.min(due - clockFrames, maxCatchUpFrames);
  try {
    for (let frame = 0; frame < frames; frame += 1) tick();
  } catch (error) {
    fail(error);
    return;
  }
  clockFrames = frames < due - clockFrames ? due : clockFrames + frames;
  if (frames > 0) postFrame();
  timer = setTimeout(loop, frameMs / 2);
}

function startClock() {
  stopClock();
  clockStart = performance.now();
  clockFrames = 0;
  loop();
}

function stepJobs() {
  try {
    while (jobs.length > 0) tick();
  } catch (error) {
    fail(error);
  }
}

function boot(rom: ArrayBuffer) {
  if (!bios) throw new Error("The BIOS hasn't loaded yet.");
  const next = createGba(bios, rom);
  stopClock();
  dropJobs("A new game was loaded before the press finished.");
  heldByPlayer.clear();
  pressedSinceTick.clear();
  releaseAfterTick.clear();
  gba = next;
  postFrame();
  if (isRunning) startClock();
  return next;
}

async function fetchFile(url: string) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Couldn't load ${url}.`);
  return response.arrayBuffer();
}

scope.addEventListener("message", (event) => {
  const request = event.data;
  try {
    switch (request.type) {
      case "start":
        void Promise.all([
          fetchFile(request.biosUrl),
          fetchFile(request.romUrl),
        ])
          .then(([nextBios, rom]) => {
            bios = nextBios;
            boot(rom);
          })
          .catch(fail);
        break;
      case "load":
        try {
          const loaded = boot(request.rom);
          post({
            type: "done",
            id: request.id,
            frame: loaded.frame,
            text: readScreenText(loaded.read16, loaded.scrollOf),
          });
        } catch (error) {
          post({ type: "failed", id: request.id, message: messageOf(error) });
        }
        break;
      case "clock":
        isRunning = request.isRunning;
        if (isRunning) {
          startClock();
        } else {
          stopClock();
          stepJobs();
        }
        break;
      case "hold":
        if (request.isDown) {
          heldByPlayer.add(request.button);
          pressedSinceTick.add(request.button);
          releaseAfterTick.delete(request.button);
        } else if (pressedSinceTick.has(request.button)) {
          // A tap shorter than a frame still reaches the game once.
          releaseAfterTick.add(request.button);
        } else {
          heldByPlayer.delete(request.button);
        }
        break;
      case "press":
        if (!gba) {
          post({
            type: "failed",
            id: request.id,
            message: "No game is running.",
          });
          break;
        }
        jobs.push({
          id: request.id,
          buttons: request.buttons,
          hold: Math.max(1, request.frames),
          settle: Math.max(0, request.settle),
        });
        if (!isRunning) stepJobs();
        break;
      case "hidden":
        isHidden = request.isHidden;
        if (isRunning && !isHidden) startClock();
        else stopClock();
        break;
    }
  } catch (error) {
    fail(error);
  }
});
