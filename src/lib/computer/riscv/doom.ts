/**
 * Doom's memory, laid out the way `programs/doom/link.ld` expects: the
 * program at 0, the console that putchar writes at 0x01ff0000, and the WAD
 * on the disk at 0x02000000, after a header of its size, its name and the
 * arguments Doom starts with, separated by spaces.
 */

// Instructions a second, the clock `programs/doom/doom.c` turns into time.
export const doomClock = 122_500_000;
export const doomMemorySize = 0x0400_0000;
export const doomConsole = 0x01ff_0000;
export const diskBase = 0x0200_0000;
const diskHeader = 128;
const nameSize = 28;
const argumentsSize = 96;

export function loadDoom(
  program: Uint8Array,
  wad: Uint8Array,
  name: string,
  startArguments = "",
) {
  if (program.length > doomConsole) throw new Error("Doom doesn't fit.");
  if (wad.length > doomMemorySize - diskBase - diskHeader) {
    throw new Error("The WAD doesn't fit on the disk.");
  }
  const bytes = new TextEncoder().encode(name);
  if (bytes.length >= nameSize) throw new Error("The WAD's name is too long.");
  const words = new TextEncoder().encode(startArguments);
  if (words.length >= argumentsSize) throw new Error("Too many arguments.");
  const memory = new Uint8Array(doomMemorySize);
  memory.set(program);
  new DataView(memory.buffer).setUint32(diskBase, wad.length, true);
  memory.set(bytes, diskBase + 4);
  memory.set(words, diskBase + 4 + nameSize);
  memory.set(wad, diskBase + diskHeader);
  return memory;
}

// The text putchar has written from `start`, up to its first zero.
export function textAt(memory: Uint8Array, start: number) {
  const text = memory.subarray(start, start + 0x1_0000);
  const end = text.indexOf(0);
  return new TextDecoder().decode(text.subarray(0, end < 0 ? undefined : end));
}
