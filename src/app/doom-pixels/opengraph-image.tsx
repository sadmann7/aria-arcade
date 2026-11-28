import { readFile } from "node:fs/promises";
import { join } from "node:path";

export const alt =
  "Doom pixels on Aria Arcade: a white game case with a pixel monster beside its title.";
export const size = { width: 2400, height: 1260 };
export const contentType = "image/png";

export default async function Image() {
  const png = await readFile(join(process.cwd(), "src/app/doom-pixels/og.png"));
  return new Response(new Uint8Array(png), {
    headers: { "Content-Type": contentType },
  });
}
