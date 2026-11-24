/**
 * A program on either CPU with the screen, keys and timer attached, run in
 * slices of wall time. The emulator holds to a set number of instructions a
 * second, so its timer keeps pace with the wall clock; the gates run as fast
 * as they can.
 */
import { createGateMachine } from "@/lib/builds/riscv/machine";
import {
  createDevices,
  type Devices,
  drawScreen,
  pushKey,
  screenHeight,
  screenWidth,
} from "@/lib/riscv/devices";
import { createMachine, stepMachine } from "@/lib/riscv/emulator";

export type Cpu = "emulator" | "gates";

export const memorySize = 0x1_0000;

interface ComputerOptions {
  program: Uint8Array;
  cpu: Cpu;
  rate: number;
  onFrame: (pixels: Uint8ClampedArray, frame: number) => void;
}

export function createComputer({
  program,
  cpu,
  rate,
  onFrame,
}: ComputerOptions) {
  const memory = new Uint8Array(memorySize);
  memory.set(program);
  let frames = 0;
  let wanted = false;
  const devices: Devices = createDevices(() => {
    frames++;
    if (!wanted) return;
    wanted = false;
    const pixels = new Uint8ClampedArray(screenWidth * screenHeight * 4);
    drawScreen(devices, pixels);
    onFrame(pixels, frames);
  });
  const emulator =
    cpu === "emulator" ? createMachine(memory, 0, devices) : undefined;
  const gates =
    cpu === "gates" ? createGateMachine(memory, "cycles", devices) : undefined;
  let halted = false;
  let budget = 0;
  let speed = rate;

  const count = () => emulator?.count ?? gates?.count() ?? 0;

  // Runs for up to `milliseconds` of wall time, or `elapsed` worth of
  // instructions at `rate` on the emulator.
  const run = (milliseconds: number, elapsed: number) => {
    if (halted) return;
    const end = performance.now() + milliseconds;
    if (emulator) {
      budget = Math.min(budget + (speed * elapsed) / 1000, speed / 10);
      while (budget >= 1 && performance.now() < end) {
        for (let step = 0; step < 1000 && budget >= 1; step++, budget--) {
          if (!stepMachine(emulator)) {
            halted = true;
            return;
          }
        }
      }
      return;
    }
    if (!gates) return;
    while (performance.now() < end) {
      if (!gates.stepInstruction()) {
        halted = true;
        return;
      }
    }
  };

  return {
    run,
    count,
    frames: () => frames,
    halted: () => halted,
    // Asks for the next finished frame, drawn as RGBA.
    requestFrame: () => {
      wanted = true;
    },
    pressKey: (key: number, pressed: boolean) => pushKey(devices, key, pressed),
    setRate: (next: number) => {
      speed = next;
    },
  };
}
