const displayControl = 0x4000000;
const backgroundControl = 0x4000008;
const vram = 0x6000000;
const screenBlockBytes = 0x800;
const visibleColumns = 30;
const visibleRows = 20;
const blockTiles = 32;
const blankTile = 0x20;
const fillTileCount = 12;

type Read16 = (address: number) => number;

export interface LayerScroll {
  x: number;
  y: number;
}

type ScrollOf = (layer: number, line: number) => LayerScroll;

function mapAddress(base: number, size: number, tileX: number, tileY: number) {
  const isWide = (size & 1) === 1;
  const isTall = (size & 2) === 2;
  let x = tileX % (isWide ? blockTiles * 2 : blockTiles);
  let y = tileY % (isTall ? blockTiles * 2 : blockTiles);
  let block = 0;
  if (x >= blockTiles) {
    block += 1;
    x -= blockTiles;
  }
  if (y >= blockTiles) {
    block += isWide ? 2 : 1;
    y -= blockTiles;
  }
  return base + block * screenBlockBytes + (y * blockTiles + x) * 2;
}

function charFor(tile: number) {
  if (tile === 0 || tile === blankTile) return " ";
  if (tile > blankTile && tile < 0x7f) return String.fromCharCode(tile);
  return "•";
}

function isWordRow(line: string) {
  return /[A-Za-z]{3}/.test(line);
}

function isNoiseRow(line: string) {
  const marks = line.replace(/[\s•]/g, "");
  if (marks.length < 4) return false;
  const odd = marks.replace(/[A-Za-z0-9.,:!?'"()$%/-]/g, "").length;
  return odd / marks.length > 0.25;
}

function readLayer(read16: Read16, layer: number, scrollOf: ScrollOf) {
  const control = read16(backgroundControl + layer * 2);
  const isEightBit = (control >> 7) & 1;
  if (isEightBit) return null;
  const base = vram + ((control >> 8) & 31) * screenBlockBytes;
  const size = control >> 14;
  const tiles: number[][] = [];
  const counts = new Map<number, number>();
  for (let row = 0; row < visibleRows; row += 1) {
    const scanline = row * 8 + 4;
    const scroll = scrollOf(layer, scanline);
    const tileY = (scanline + scroll.y) >> 3;
    const rowTiles: number[] = [];
    for (let col = 0; col < visibleColumns; col += 1) {
      const tileX = (col * 8 + 4 + scroll.x) >> 3;
      const tile = read16(mapAddress(base, size, tileX, tileY)) & 0x3ff;
      rowTiles.push(tile);
      counts.set(tile, (counts.get(tile) ?? 0) + 1);
    }
    tiles.push(rowTiles);
  }
  // A graphic tile repeated this often is a fill or a border, not a cursor.
  const lines = tiles.map((rowTiles) =>
    rowTiles
      .map((tile) =>
        (counts.get(tile) ?? 0) > fillTileCount && charFor(tile) === "•"
          ? " "
          : charFor(tile),
      )
      .join("")
      .trimEnd(),
  );
  const words = lines.filter(isWordRow).length;
  const noise = lines.filter(isNoiseRow).length;
  if (words === 0 || noise >= 2 || noise > words) return null;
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
export function readScreenText(read16: Read16, scrollOf: ScrollOf) {
  const display = read16(displayControl);
  const textLayers = textLayersByMode[display & 7] ?? 0;
  const layers: string[][] = [];
  for (let layer = 0; layer < textLayers; layer += 1) {
    if (!((display >> (8 + layer)) & 1)) continue;
    const lines = readLayer(read16, layer, scrollOf);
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
