const glyphs: Record<string, string[]> = {
  U: [
    "XX...XX",
    "XX...XX",
    "XX...XX",
    "XX...XX",
    "XX...XX",
    "XX...XX",
    ".XXXXX.",
  ],
  I: ["XXXXXX", "..XX..", "..XX..", "..XX..", "..XX..", "..XX..", "XXXXXX"],
  A: [
    ".XXXXX.",
    "XX...XX",
    "XX...XX",
    "XXXXXXX",
    "XX...XX",
    "XX...XX",
    "XX...XX",
  ],
  R: [
    "XXXXXX.",
    "XX...XX",
    "XX...XX",
    "XXXXXX.",
    "XX.XX..",
    "XX..XX.",
    "XX...XX",
  ],
  C: [
    ".XXXXXX",
    "XX.....",
    "XX.....",
    "XX.....",
    "XX.....",
    "XX.....",
    ".XXXXXX",
  ],
  D: [
    "XXXXXX.",
    "XX...XX",
    "XX...XX",
    "XX...XX",
    "XX...XX",
    "XX...XX",
    "XXXXXX.",
  ],
  E: [
    "XXXXXXX",
    "XX.....",
    "XX.....",
    "XXXXXX.",
    "XX.....",
    "XX.....",
    "XXXXXXX",
  ],
  " ": ["..", "..", "..", "..", "..", "..", ".."],
};

export function pixelWord(text: string, x = 0, y = 0, unit = 1) {
  let d = "";
  let cursor = x;
  for (const letter of text) {
    const rows = glyphs[letter] ?? [];
    rows.forEach((row, rowIndex) => {
      for (const run of row.matchAll(/X+/g)) {
        const left = cursor + run.index * unit;
        const top = y + rowIndex * unit;
        d += `M${left} ${top}h${run[0].length * unit}v${unit}H${left}z`;
      }
    });
    cursor += ((rows[0]?.length ?? 2) + 1) * unit;
  }
  return { d, width: cursor - x - unit };
}
