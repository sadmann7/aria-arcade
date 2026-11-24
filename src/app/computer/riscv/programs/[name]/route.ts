import { readFileSync } from "node:fs";
import { join } from "node:path";

const files: Record<string, string[]> = {
  "square.bin": ["screen", "square.bin"],
  "doom.bin": ["doom", "doom.bin"],
};

export const dynamic = "force-static";
export const dynamicParams = false;

export function generateStaticParams() {
  return Object.keys(files).map((name) => ({ name }));
}

export async function GET(
  _request: Request,
  context: RouteContext<"/riscv/programs/[name]">,
) {
  const path = files[(await context.params).name];
  if (!path) return new Response(null, { status: 404 });
  const bytes = readFileSync(join(process.cwd(), "programs", "bin", ...path));
  return new Response(bytes, {
    headers: { "content-type": "application/octet-stream" },
  });
}
