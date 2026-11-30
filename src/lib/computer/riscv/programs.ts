/**
 * The programs `programs/build.sh` compiles, loaded the way
 * `programs/runtime/link.ld` lays them out: at address 0 in 64 KiB, with a
 * console that putchar writes from 0xf000 to the end.
 */
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

export const memorySize = 0x10000;
export const consoleStart = 0xf000;

const root = join(process.cwd(), "src/lib/computer/programs/bin");

type Folder = "rv32ui" | "c" | "zmmul" | "screen";

export function programNames(folder: Folder) {
  return readdirSync(join(root, folder))
    .filter((file) => file.endsWith(".bin"))
    .map((file) => file.slice(0, -".bin".length))
    .sort();
}

export function loadProgram(folder: Folder, name: string) {
  const image = readFileSync(join(root, folder, `${name}.bin`));
  if (image.length > consoleStart) {
    throw new Error(`${name} doesn't fit below the console.`);
  }
  const memory = new Uint8Array(memorySize);
  memory.set(image);
  return memory;
}

export function expectedText(name: string) {
  return readFileSync(join(root, "c", `${name}.txt`), "utf8");
}

export function consoleText(memory: Uint8Array) {
  const text = memory.subarray(consoleStart);
  const end = text.indexOf(0);
  return new TextDecoder().decode(text.subarray(0, end < 0 ? undefined : end));
}
