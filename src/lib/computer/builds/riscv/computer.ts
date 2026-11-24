/**
 * A program on either CPU with the screen, keys and timer attached, run in
 * slices of wall time. The emulator holds to a set number of instructions a
 * second, so its timer keeps pace with the wall clock; the gates run as fast
 * as they can. Switching CPU hands the running program over between
 * instructions.
 */
import { handToEmulator, handToGates } from "@/lib/builds/riscv/handoff";
import { createGateMachine } from "@/lib/builds/riscv/machine";
import {
  createDevices,
  type Devices,
  drawScreen,
  pushKey,
  screenHeight,
  screenWidth,
} from "@/lib/riscv/devices";
import { createMachine } from "@/lib/riscv/emulator";
import { createFastRunner } from "@/lib/riscv/fast";

export type Cpu = "emulator" | "gates";

interface ComputerOptions {
  memory: Uint8Array;
  cpu: Cpu;
  rate: number;
  onFrame: (pixels: Uint8ClampedArray, frame: number) => void;
}

export function createComputer({
  memory,
  cpu,
  rate,
  onFrame,
}: ComputerOptions) {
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
  const emulator = createMachine(memory, 0, devices);
  let runner = createFastRunner(emulator);
  let gates: ReturnType<typeof createGateMachine> | undefined;
  let current = cpu;
  let halted = false;
  let budget = 0;
  let speed = rate;

  // The gate core shares the emulator's memory and devices, so handing over
  // copies only the PC, the registers and the count.
  const gateCore = () => {
    gates ??= createGateMachine(memory, "cycles", devices);
    return gates;
  };
  if (cpu === "gates") gateCore();

  const count = () =>
    current === "gates" ? (gates?.count() ?? 0) : emulator.count;

  // Runs for up to `milliseconds` of wall time, or `elapsed` worth of
  // instructions at `rate` on the emulator.
  const run = (milliseconds: number, elapsed: number) => {
    if (halted) return;
    const end = performance.now() + milliseconds;
    if (current === "emulator") {
      budget = Math.min(budget + (speed * elapsed) / 1000, speed / 10);
      while (budget >= 1 && performance.now() < end) {
        const ran = runner(Math.min(Math.floor(budget), 100_000));
        budget -= ran;
        if (emulator.halted) {
          halted = true;
          return;
        }
      }
      return;
    }
    const core = gateCore();
    while (performance.now() < end) {
      if (!core.stepInstruction()) {
        halted = true;
        return;
      }
    }
  };

  // Moves the running program to the other CPU between instructions, or
  // returns false when it has already halted.
  const switchTo = (next: Cpu) => {
    if (halted) return false;
    if (next === current) return true;
    if (next === "gates") {
      handToGates(emulator, gateCore());
    } else if (gates) {
      handToEmulator(gates, emulator);
      runner = createFastRunner(emulator);
    }
    current = next;
    budget = 0;
    return true;
  };

  return {
    run,
    count,
    switchTo,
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
