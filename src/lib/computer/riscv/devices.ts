/**
 * The screen, keys and timer, a block of memory at `ioBase` that both CPUs
 * share. The screen is 320 by 200 bytes of palette indices and the palette
 * 256 words of 0xRRGGBB, as Doom draws them. The timer counts instructions
 * retired, so a program sees the same time on the emulator and the gates.
 * Keys arrive in a ring the host fills and the program drains. A store to
 * the frame word says a frame is finished, and calls `onFrame` while the
 * screen holds it.
 *
 * Reads have no side effects: the gate harness reads whatever address the
 * core shows at every clock edge, not only on loads.
 */

export const ioBase = 0xf000_0000;
export const screenWidth = 320;
export const screenHeight = 200;
export const screenOffset = 0x0_0000;
export const paletteOffset = 0x1_0000;
export const timerOffset = 0x1_0400;
export const frameOffset = 0x1_0408;
export const keyHeadOffset = 0x1_0500;
export const keyTailOffset = 0x1_0504;
export const keyRingOffset = 0x1_0600;
export const keyRingSize = 64;
export const ioSize = 0x1_0800;

export interface Devices {
  io: Uint8Array;
  onFrame?: () => void;
}

export function createDevices(onFrame?: () => void): Devices {
  return { io: new Uint8Array(ioSize), onFrame };
}

function readRaw(io: Uint8Array, at: number) {
  return (
    ((io[at] ?? 0) |
      ((io[at + 1] ?? 0) << 8) |
      ((io[at + 2] ?? 0) << 16) |
      ((io[at + 3] ?? 0) << 24)) >>>
    0
  );
}

function writeRaw(io: Uint8Array, at: number, value: number) {
  for (let byte = 0; byte < 4; byte++)
    io[at + byte] = (value >>> (8 * byte)) & 0xff;
}

// The aligned word at `offset`, with the timer's two words standing for the
// count of instructions retired. Outside the block it reads 0.
export function readIoWord(devices: Devices, offset: number, count: number) {
  const at = offset & ~3;
  if (at === timerOffset) return count >>> 0;
  if (at === timerOffset + 4) return Math.floor(count / 2 ** 32) >>> 0;
  if (at < 0 || at + 4 > ioSize) return 0;
  return readRaw(devices.io, at);
}

// Writes the bytes of `value` whose lanes are on, ignoring the timer and
// anything outside the block.
export function writeIoWord(
  devices: Devices,
  offset: number,
  value: number,
  lanes: readonly boolean[],
) {
  const at = offset & ~3;
  if (at === timerOffset || at === timerOffset + 4) return;
  if (at < 0 || at + 4 > ioSize) return;
  lanes.forEach((on, lane) => {
    if (on) devices.io[at + lane] = (value >>> (lane * 8)) & 0xff;
  });
  if (at === frameOffset && lanes.some(Boolean)) devices.onFrame?.();
}

export function frameCount(devices: Devices) {
  return readRaw(devices.io, frameOffset);
}

// Queues a key press or release, or returns false when the ring is full.
export function pushKey(devices: Devices, key: number, pressed: boolean) {
  const head = readRaw(devices.io, keyHeadOffset);
  const tail = readRaw(devices.io, keyTailOffset);
  if ((head - tail) >>> 0 >= keyRingSize) return false;
  const at = keyRingOffset + (head % keyRingSize) * 2;
  devices.io[at] = key & 0xff;
  devices.io[at + 1] = pressed ? 1 : 0;
  writeRaw(devices.io, keyHeadOffset, (head + 1) >>> 0);
  return true;
}

// Fills `pixels` with the screen as RGBA, the layout of canvas ImageData.
export function drawScreen(devices: Devices, pixels: Uint8ClampedArray) {
  const { io } = devices;
  for (let index = 0; index < screenWidth * screenHeight; index++) {
    const color = paletteOffset + (io[screenOffset + index] ?? 0) * 4;
    pixels[index * 4] = io[color + 2] ?? 0;
    pixels[index * 4 + 1] = io[color + 1] ?? 0;
    pixels[index * 4 + 2] = io[color] ?? 0;
    pixels[index * 4 + 3] = 255;
  }
}

// Doom's key codes, which the programs use too.
export const keys = {
  ArrowRight: 0xae,
  ArrowLeft: 0xac,
  ArrowUp: 0xad,
  ArrowDown: 0xaf,
  Escape: 27,
  Enter: 13,
  Tab: 9,
  Backspace: 0x7f,
  " ": 32,
  Control: 0x80 + 0x1d,
  Shift: 0x80 + 0x36,
  Alt: 0x80 + 0x38,
} as const;

// The key code for a DOM `KeyboardEvent.key`, or undefined for keys the
// programs don't read.
export function keyCode(key: string) {
  if (key in keys) return keys[key as keyof typeof keys];
  if (key.length === 1) {
    const code = key.toLowerCase().charCodeAt(0);
    if (code >= 32 && code < 127) return code;
  }
  return undefined;
}
