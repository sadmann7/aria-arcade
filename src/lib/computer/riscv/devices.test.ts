import { describe, expect, test } from "vitest";

import { assemble } from "@/lib/riscv/assemble";
import {
  createDevices,
  drawScreen,
  frameCount,
  keyCode,
  keyRingSize,
  keys,
  pushKey,
  screenHeight,
  screenWidth,
} from "@/lib/riscv/devices";
import { createMachine, run, stepMachine } from "@/lib/riscv/emulator";
import { loadProgram } from "@/lib/riscv/programs";
import { drawnBox } from "@/lib/riscv/screen";

function exec(source: string) {
  const devices = createDevices();
  const machine = createMachine(
    assemble(`${source}\n ecall`, 4096).memory,
    0,
    devices,
  );
  run(machine, 10_000);
  expect(machine.halted).toBe(true);
  return { machine, devices };
}

describe("devices on the emulator", () => {
  test("the timer reads the instructions retired before the load", () => {
    const { machine } = exec(`
      li t0, 0xf0010400
      lw a0, 0(t0)
      nop
      lw a1, 0(t0)
      lw a2, 4(t0)
      lhu a3, 0(t0)
    `);
    expect(machine.registers.slice(10, 14)).toEqual(Int32Array.of(2, 4, 0, 6));
  });

  test("stores to the timer change nothing", () => {
    const { machine } = exec(`
      li t0, 0xf0010400
      li t1, 99
      sw t1, 0(t0)
      lw a0, 0(t0)
    `);
    expect(machine.registers[10]).toBe(4);
  });

  test("bytes stored to the screen draw through the palette", () => {
    const { devices } = exec(`
      li t0, 0xf0010000
      li t1, 0x123456
      sw t1, 8(t0)
      li t0, 0xf0000000
      li t1, 2
      sb t1, 321(t0)
      sh t1, 2(t0)
    `);
    const pixels = new Uint8ClampedArray(screenWidth * screenHeight * 4);
    drawScreen(devices, pixels);
    expect([...pixels.subarray(321 * 4, 322 * 4)]).toEqual([
      0x12, 0x34, 0x56, 255,
    ]);
    expect([...pixels.subarray(2 * 4, 3 * 4)]).toEqual([0x12, 0x34, 0x56, 255]);
    expect([...pixels.subarray(3 * 4, 4 * 4)]).toEqual([0, 0, 0, 255]);
  });

  test("addresses past the devices throw", () => {
    const machine = createMachine(
      assemble("li t0, 0xf0020000\n lw a0, 0(t0)", 4096).memory,
      0,
      createDevices(),
    );
    expect(() => run(machine, 10)).toThrow(/outside the devices/);
  });

  test("without devices the block is outside memory", () => {
    const machine = createMachine(
      assemble("li t0, 0xf0010400\n lw a0, 0(t0)", 4096).memory,
    );
    expect(() => run(machine, 10)).toThrow(/outside memory/);
  });

  test("keys queue until the ring is full", () => {
    const devices = createDevices();
    for (let index = 0; index < keyRingSize; index++) {
      expect(pushKey(devices, 65, true)).toBe(true);
    }
    expect(pushKey(devices, 65, true)).toBe(false);
  });

  test("dom keys map to doom's key codes", () => {
    expect(keyCode("ArrowLeft")).toBe(keys.ArrowLeft);
    expect(keyCode("A")).toBe(97);
    expect(keyCode(" ")).toBe(32);
    expect(keyCode("F13")).toBeUndefined();
  });
});

describe("the bouncing square on the emulator", () => {
  const start = () => {
    const frames: { count: number; box: ReturnType<typeof drawnBox> }[] = [];
    const devices = createDevices(() =>
      frames.push({ count: machine.count, box: drawnBox(devices) }),
    );
    const machine = createMachine(loadProgram("screen", "square"), 0, devices);
    const runTo = (count: number) => {
      while (machine.count < count) stepMachine(machine);
      return frames.at(-1)?.box;
    };
    return { devices, frames, machine, runTo };
  };

  test("shows only whole squares, one pixel each 400 instructions", () => {
    const { devices, frames, runTo } = start();
    runTo(40_000);
    expect(frames.length).toBeGreaterThan(20);
    for (const { count, box } of frames) {
      expect(box).toMatchObject({ width: 12, height: 12, pixels: 144 });
      expect(box.colors).toEqual([1]);
      expect(box.x).toBe(box.y);
      expect(box.x).toBeLessThanOrEqual(count / 400);
      expect(box.x).toBeGreaterThan(count / 400 - 10);
    }
    expect(frameCount(devices)).toBe(frames.length);
  });

  test("turns with the arrow keys and changes color with space", () => {
    const { devices, machine, runTo } = start();
    const before = runTo(20_000);
    pushKey(devices, keys.ArrowLeft, true);
    pushKey(devices, keys.ArrowLeft, false);
    pushKey(devices, keys[" "], true);
    const after = runTo(30_000);
    expect(after?.x).toBeLessThan(before?.x ?? 0);
    expect(after?.y).toBeGreaterThan(before?.y ?? 0);
    expect(after?.colors).toEqual([2]);
    pushKey(devices, keys.Escape, true);
    run(machine, 10_000);
    expect(machine.halted).toBe(true);
  });

  test("bounces off the edges", () => {
    const { runTo } = start();
    const box = runTo(400 * 250);
    expect(box?.pixels).toBe(144);
    expect(box?.y).toBeLessThan(screenHeight - 12);
    expect(box?.x).toBeGreaterThan(200);
  });
});
