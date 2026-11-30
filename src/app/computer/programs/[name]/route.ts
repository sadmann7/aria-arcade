import { readFileSync } from "node:fs";
import { join } from "node:path";

const files: Record<string, string[]> = {
  "square.bin": ["bin", "screen", "square.bin"],
  "doom.bin": ["doom", "bin", "doom.bin"],
};

export const dynamic = "force-static";
export const dynamicParams = false;

export function generateStaticParams() {
  return Object.keys(files).map((name) => ({ name }));
}

export async function GET(
  _request: Request,
  context: RouteContext<"/computer/programs/[name]">,
) {
  const path = files[(await context.params).name];
  if (!path) return new Response(null, { status: 404 });
  const bytes = readFileSync(
    join(process.cwd(), "src/lib/computer/programs", ...path),
  );
  return new Response(bytes, {
    headers: { "content-type": "application/octet-stream" },
  });
}
