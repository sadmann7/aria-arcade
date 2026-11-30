import { readFile } from "node:fs/promises";
import { join } from "node:path";

export const alt =
  "Popover Bullet Hell on UI Arcade: its title and description beside a gold P initial.";
export const size = { width: 2400, height: 1260 };
export const contentType = "image/png";

export default async function Image() {
  const png = await readFile(
    join(process.cwd(), "src/app/popover-hell/og.png"),
  );
  return new Response(new Uint8Array(png), {
    headers: { "Content-Type": contentType },
  });
}
