import { readFile } from "node:fs/promises";
import { join } from "node:path";

export const alt =
  "UI Arcade: a gold cartridge mark beside the wordmark, over the line “Interfaces you can play with”.";
export const size = { width: 2400, height: 1260 };
export const contentType = "image/png";

export default async function Image() {
  const png = await readFile(join(process.cwd(), "src/app/og.png"));
  return new Response(new Uint8Array(png), {
    headers: { "Content-Type": contentType },
  });
}
