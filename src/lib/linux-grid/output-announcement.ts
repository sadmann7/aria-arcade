import { type DmesgEntry, isBarePrompt } from "./terminal-buffer";

const MAX_ANNOUNCED_LINES = 4;

export function describeCommandOutput(
  lines: DmesgEntry[],
  afterLineId: number,
  nextLineId: number,
): string | null {
  const output = lines
    .filter(
      (entry) =>
        entry.id > afterLineId &&
        entry.id < nextLineId &&
        entry.kind !== "shell",
    )
    .map((entry) => entry.text.trim())
    .filter(Boolean);
  if (output.length === 0) return null;
  if (output.length <= MAX_ANNOUNCED_LINES) return output.join("\n");
  return [
    `${output.length} lines of output, ending with:`,
    ...output.slice(-MAX_ANNOUNCED_LINES),
  ].join("\n");
}

export function nextOutputMark(
  lines: DmesgEntry[],
  nextLineId: number,
): number | null {
  return isBarePrompt(lines.at(-1)?.text ?? "") ? null : nextLineId - 1;
}
