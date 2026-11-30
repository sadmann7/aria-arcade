import GameBoyAdvanceAudio from "gbajs/js/audio";
import ARMCore from "gbajs/js/core";
import GameBoyAdvanceIO from "gbajs/js/io";
import GameBoyAdvanceInterruptHandler from "gbajs/js/irq";
import GameBoyAdvanceKeypad from "gbajs/js/keypad";
import MemoryCanvas from "gbajs/js/memory-canvas";
import mmuModule from "gbajs/js/mmu";
import GameBoyAdvanceSIO from "gbajs/js/sio";
import GameBoyAdvanceVideo from "gbajs/js/video";

import { type GbaButton, keypadMask } from "./buttons";

export const screenWidth = 240;
export const screenHeight = 160;

const allButtonsUp = 0x3ff;

interface Part {
  [key: string]: unknown;
}

type PartConstructor = new () => Part;

interface Resettable extends Part {
  clear(): void;
}

interface Audio extends Resettable {
  pause(isPaused: boolean): void;
}

interface Keypad extends Part {
  currentDown: number;
}

interface Mmu extends Part {
  mmap(region: number, memory: unknown): void;
  loadBios(bios: ArrayBuffer, real?: boolean): void;
  loadRom(rom: ArrayBuffer, process: boolean): unknown;
  clear(): void;
  load16(address: number): number;
  loadU16(address: number): number;
  saveNeedsFlush(): boolean;
  flushSave(): void;
  REGION_IO: number;
  REGION_PALETTE_RAM: number;
  REGION_VRAM: number;
  REGION_OAM: number;
}

interface Video extends Part {
  clear(): void;
  setBacking(context: unknown): void;
  vblankCallback: () => void;
  renderPath: {
    palette: unknown;
    vram: unknown;
    oam: unknown;
    bg: { x: number; y: number }[];
    drawScanline: (line: number) => void;
  };
}

interface Cpu extends Part {
  resetCPU(start: number): void;
  step(): void;
}

interface PixelCanvas {
  getContext(): PixelCanvas;
  pixelData?: { data: Uint8Array };
}

// gbajs checks Node's Buffer when it wraps memory, and workers don't have one.
function ensureBufferCheck() {
  const scope = globalThis as {
    Buffer?: { isBuffer: (value: unknown) => boolean };
  };
  scope.Buffer ??= { isBuffer: () => false };
}

function create(module: unknown) {
  return new (module as PartConstructor)();
}

export function createGba(bios: ArrayBuffer, rom: ArrayBuffer) {
  ensureBufferCheck();
  const { GameBoyAdvanceMMU } = mmuModule as { GameBoyAdvanceMMU: unknown };
  const cpu = create(ARMCore) as Cpu;
  const mmu = create(GameBoyAdvanceMMU) as Mmu;
  const irq = create(GameBoyAdvanceInterruptHandler);
  const io = create(GameBoyAdvanceIO) as Resettable;
  const video = create(GameBoyAdvanceVideo) as Video;
  const keypad = create(GameBoyAdvanceKeypad) as Keypad;
  const sio = create(GameBoyAdvanceSIO) as Resettable;
  const audio = create(GameBoyAdvanceAudio) as Audio;
  const canvas = new (MemoryCanvas as new () => PixelCanvas)();
  let seenFrame = false;

  const core: Part = {
    cpu,
    mmu,
    irq,
    io,
    audio,
    video,
    keypad,
    sio,
    log() {},
    setLogger() {},
    ERROR() {},
    WARN() {},
    STUB() {},
    INFO() {},
    DEBUG() {},
    ASSERT_UNREACHED(error: unknown) {
      throw new Error(String(error));
    },
    ASSERT(test: unknown, error: unknown) {
      if (!test) throw new Error(String(error));
    },
  };

  Object.assign(cpu, { mmu, irq });
  Object.assign(mmu, { cpu, core });
  Object.assign(irq, { cpu, io, audio, video, core });
  Object.assign(io, { cpu, audio, video, keypad, sio, core });
  Object.assign(audio, { cpu, core });
  Object.assign(video, { cpu, core });
  Object.assign(keypad, { core });
  Object.assign(sio, { core });

  video.setBacking(canvas.getContext());
  video.vblankCallback = () => {
    seenFrame = true;
  };

  mmu.loadBios(bios);
  audio.pause(true);
  mmu.clear();
  io.clear();
  audio.clear();
  video.clear();
  sio.clear();
  mmu.mmap(mmu.REGION_IO, io);
  mmu.mmap(mmu.REGION_PALETTE_RAM, video.renderPath.palette);
  mmu.mmap(mmu.REGION_VRAM, video.renderPath.vram);
  mmu.mmap(mmu.REGION_OAM, video.renderPath.oam);
  cpu.resetCPU(0);
  if (!mmu.loadRom(rom, true)) throw new Error("That file isn't a GBA game.");

  let frame = 0;
  const lineScroll = new Int32Array(screenHeight * 4 * 2);
  const renderPath = video.renderPath;
  const drawScanline = renderPath.drawScanline.bind(renderPath);
  // Games change scroll between lines, such as a status bar under a map.
  renderPath.drawScanline = (line: number) => {
    if (line < screenHeight) {
      for (let layer = 0; layer < 4; layer += 1) {
        const bg = renderPath.bg[layer];
        lineScroll[(line * 4 + layer) * 2] = bg?.x ?? 0;
        lineScroll[(line * 4 + layer) * 2 + 1] = bg?.y ?? 0;
      }
    }
    drawScanline(line);
  };
  const hasSeenFrame = () => seenFrame;

  return {
    get frame() {
      return frame;
    },
    setHeld(held: Iterable<GbaButton>) {
      keypad.currentDown = allButtonsUp & ~keypadMask(held);
    },
    advanceFrame() {
      seenFrame = false;
      do cpu.step();
      while (!hasSeenFrame());
      if (mmu.saveNeedsFlush()) mmu.flushSave();
      frame += 1;
    },
    pixels() {
      return canvas.pixelData?.data ?? new Uint8Array(0);
    },
    read16: (address: number) => mmu.loadU16(address),
    scrollOf: (layer: number, line: number) => {
      const index = (Math.min(line, screenHeight - 1) * 4 + layer) * 2;
      return { x: lineScroll[index] ?? 0, y: lineScroll[index + 1] ?? 0 };
    },
  };
}

export type Gba = ReturnType<typeof createGba>;
