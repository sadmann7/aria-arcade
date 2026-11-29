const displayControl = 0x4000000;
const backgroundControl = 0x4000008;
const vram = 0x6000000;
const screenBlockBytes = 0x800;
const visibleColumns = 30;
const visibleRows = 20;
const mapColumns = 32;
const blankTile = 0x20;

type Read16 = (address: number) => number;

function charFor(tile: number) {
  if (tile === 0 || tile === blankTile) return " ";
  if (tile > blankTile && tile < 0x7f) return String.fromCharCode(tile);
  return "•";
}

function isWordRow(line: string) {
  return /[A-Za-z]{3}/.test(line);
}

function isNoiseRow(line: string) {
  const marks = line.replaceAll(" ", "");
  if (marks.length < 4) return false;
  const odd = marks.replace(/[A-Za-z0-9.,:!?'"()$%/-]/g, "").length;
  return odd / marks.length > 0.5;
}

function readLayer(read16: Read16, layer: number) {
  const control = read16(backgroundControl + layer * 2);
  const isEightBit = (control >> 7) & 1;
  if (isEightBit) return null;
  const base = vram + ((control >> 8) & 31) * screenBlockBytes;
  const lines: string[] = [];
  for (let row = 0; row < visibleRows; row += 1) {
    let line = "";
    for (let col = 0; col < visibleColumns; col += 1) {
      line += charFor(read16(base + (row * mapColumns + col) * 2) & 0x3ff);
    }
    lines.push(line.trimEnd());
  }
  const words = lines.filter(isWordRow).length;
  const noise = lines.filter(isNoiseRow).length;
  if (words === 0 || noise > words) return null;
  return lines;
}

function trimBlankEdges(lines: string[]) {
  let start = 0;
  let end = lines.length;
  while (start < end && !lines[start]?.trim()) start += 1;
  while (end > start && !lines[end - 1]?.trim()) end -= 1;
  return lines.slice(start, end);
}

const textLayersByMode = [4, 2];

// Assumes the game's font puts each character at its ASCII tile number.
export function readScreenText(read16: Read16) {
  const display = read16(displayControl);
  const textLayers = textLayersByMode[display & 7] ?? 0;
  const layers: string[][] = [];
  for (let layer = 0; layer < textLayers; layer += 1) {
    if (!((display >> (8 + layer)) & 1)) continue;
    const lines = readLayer(read16, layer);
    if (lines) layers.push(lines);
  }
  const merged = Array.from({ length: visibleRows }, (_, row) => {
    let line = "";
    for (let col = 0; col < visibleColumns; col += 1) {
      const char =
        layers
          .map((lines) => lines[row]?.[col] ?? " ")
          .find((value) => value !== " ") ?? " ";
      line += char;
    }
    return line.trimEnd();
  });
  return trimBlankEdges(merged).join("\n");
}
