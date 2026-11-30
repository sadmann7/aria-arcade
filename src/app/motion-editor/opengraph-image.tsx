import { readFile } from "node:fs/promises";
import { join } from "node:path";

export const alt =
  "Motion Editor on UI Arcade: its title and description beside a gold M initial.";
export const size = { width: 2400, height: 1260 };
export const contentType = "image/png";

export default async function Image() {
  const png = await readFile(
    join(process.cwd(), "src/app/motion-editor/og.png"),
  );
  return new Response(new Uint8Array(png), {
    headers: { "Content-Type": contentType },
  });
}
