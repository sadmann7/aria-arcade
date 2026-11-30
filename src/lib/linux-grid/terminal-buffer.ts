export const TERMINAL_COLS = 80;
export const TERMINAL_SCREEN_ROWS = 25;
export const TERMINAL_MAX_ROWS = 480;

export type CellTone = "0" | "1" | "2" | "3" | "4" | "5" | "6";

export interface DmesgEntry {
  id: number;
  text: string;
  kind: "kernel" | "boot" | "shell" | "warn";
}

export interface TerminalRowData {
  index: number;
  chars: string;
  tones: string;
}

export interface TerminalSnapshot {
  rowCount: number;
  cursorRow: number;
  cursorCol: number;
  rows: TerminalRowData[];
  dmesg: DmesgEntry[];
  hasShellPrompt: boolean;
}

const PROMPT = String.raw`(?:~|\/|[\w.-]*[a-z_][\w.-]*)?%|~ #`;
const PROMPT_PATTERN = new RegExp(`^(?:${PROMPT}) `, "i");
const BARE_PROMPT_PATTERN = new RegExp(`^(?:${PROMPT})$`, "i");

export function isBarePrompt(line: string) {
  return BARE_PROMPT_PATTERN.test(line.trim());
}

type ParserState = "normal" | "esc" | "csi";

interface MutableRow {
  chars: string[];
  tones: CellTone[];
}

function createBlankRow(): MutableRow {
  return {
    chars: Array.from<string>({ length: TERMINAL_COLS }).fill(" "),
    tones: Array.from<CellTone>({ length: TERMINAL_COLS }).fill("0"),
  };
}

function classifyLineKind(line: string): DmesgEntry["kind"] {
  const trimmed = line.trim();
  if (PROMPT_PATTERN.test(`${trimmed} `) || trimmed.startsWith("root@")) {
    return "shell";
  }
  if (/(failed|error|panic|oops|no such file)/i.test(trimmed)) return "warn";
  if (
    /^(Linux version|Booting the kernel|Decompressing Linux|SeaBIOS|early console|Run \/init|Enable networking)/i.test(
      trimmed,
    )
  ) {
    return "boot";
  }
  return "kernel";
}

function defaultToneForLine(line: string): CellTone {
  const trimmed = line.trim();
  if (
    /^(Linux version|Booting the kernel|Decompressing Linux|SeaBIOS|Run \/init)/.test(
      trimmed,
    )
  ) {
    return "3";
  }
  if (/(failed|no such file|error)/i.test(trimmed)) return "4";
  if (
    /^(BIOS-|printk:|early console|input_|output|kernel_|needed_)/.test(trimmed)
  ) {
    return "1";
  }
  return "0";
}

function applySemanticLineTones(row: MutableRow): CellTone[] {
  const text = row.chars.join("");
  const promptMatch = PROMPT_PATTERN.exec(text);
  if (promptMatch) {
    const promptLen = promptMatch[0].length;
    return row.tones.map((tone, col) => {
      if (tone !== "0") return tone;
      if (col < promptLen) return "2";
      return row.chars[col] === " " ? "0" : "6";
    });
  }
  const hasExplicitTone = row.tones.some((tone) => tone !== "0");
  if (hasExplicitTone) return row.tones;
  const fallback = defaultToneForLine(text);
  if (fallback === "0") return row.tones;
  return row.chars.map((char) => (char === " " ? "0" : fallback));
}

function sgrTone(code: number, current: CellTone): CellTone {
  if (code === 0) return "0";
  if (code === 1) return "6";
  if (code === 2 || code === 90) return "1";
  if (code === 31 || code === 91) return "4";
  if (code === 32 || code === 92) return "2";
  if (code === 33 || code === 93) return "3";
  if (code === 34 || code === 36 || code === 94 || code === 96) return "5";
  if (code === 37 || code === 97) return "6";
  return current;
}

export interface TerminalBuffer {
  writeByte: (byte: number) => void;
  writeText: (text: string) => void;
  reset: () => void;
  readCell: (row: number, col: number) => string;
  getRowText: (row: number) => string;
  getRowCount: () => number;
  getNextLineId: () => number;
  getSnapshot: () => TerminalSnapshot;
}

export function createTerminalBuffer(
  maxRows = TERMINAL_MAX_ROWS,
): TerminalBuffer {
  let rows: MutableRow[] = [createBlankRow()];
  let cursorRow = 0;
  let cursorCol = 0;
  let activeTone: CellTone = "0";
  let parserState: ParserState = "normal";
  let csiParams = "";
  let hasShellPrompt = false;
  let dmesg: DmesgEntry[] = [];
  let nextDmesgId = 1;
  let pendingLine = "";
  let cachedSnapshot: TerminalSnapshot | null = null;
  let rowsAdded = 0;
  let freshScreenAt: number | null = null;

  const ensureRow = (index: number) => {
    while (rows.length <= index) {
      rows.push(createBlankRow());
      rowsAdded += 1;
    }
    if (rows.length > maxRows) {
      const drop = rows.length - maxRows;
      rows = rows.slice(drop);
      cursorRow = Math.max(0, cursorRow - drop);
    }
  };

  const pushDmesgLine = (line: string) => {
    const cleaned = line.trimEnd();
    if (!cleaned) return;
    if (BARE_PROMPT_PATTERN.test(cleaned)) hasShellPrompt = true;
    dmesg.push({
      id: nextDmesgId++,
      text: cleaned,
      kind: classifyLineKind(cleaned),
    });
    if (dmesg.length > maxRows) {
      dmesg = dmesg.slice(dmesg.length - maxRows);
    }
  };

  const newline = () => {
    pushDmesgLine(pendingLine);
    pendingLine = "";
    cursorRow += 1;
    cursorCol = 0;
    ensureRow(cursorRow);
  };

  const screenBaseRow = () => Math.max(0, rows.length - TERMINAL_SCREEN_ROWS);

  const clearRow = (row: MutableRow | undefined, fromCol: number) => {
    if (!row) return;
    for (let col = fromCol; col < TERMINAL_COLS; col += 1) {
      row.chars[col] = " ";
      row.tones[col] = "0";
    }
  };

  const startFreshScreen = () => {
    if (pendingLine.trim()) pushDmesgLine(pendingLine);
    pendingLine = "";
    const screenRow = cursorRow - screenBaseRow();
    if (freshScreenAt === rowsAdded) {
      for (let row = screenBaseRow(); row < rows.length; row += 1) {
        clearRow(rows[row], 0);
      }
    } else {
      ensureRow(rows.length + TERMINAL_SCREEN_ROWS - 1);
      freshScreenAt = rowsAdded;
    }
    cursorRow = screenBaseRow() + Math.max(0, screenRow);
  };

  const handleCsi = (command: string) => {
    const raw = csiParams.replace(/^\?/, "");
    const parts = raw === "" ? [] : raw.split(";").map((part) => Number(part));
    const first = Number.isFinite(parts[0]) ? (parts[0] ?? 0) : 0;
    const second = Number.isFinite(parts[1]) ? (parts[1] ?? 0) : 0;

    if (command === "m") {
      if (parts.length === 0) {
        activeTone = "0";
        return;
      }
      for (const code of parts) {
        activeTone = sgrTone(Number.isFinite(code) ? code : 0, activeTone);
      }
      return;
    }

    if (command === "K") {
      const row = rows[cursorRow];
      if (!row) return;
      const start = first === 1 || first === 2 ? 0 : cursorCol;
      const end = first === 1 ? cursorCol + 1 : TERMINAL_COLS;
      for (let col = start; col < Math.min(end, TERMINAL_COLS); col += 1) {
        row.chars[col] = " ";
        row.tones[col] = "0";
      }
      return;
    }

    if (command === "J") {
      const isAtHome = cursorRow === screenBaseRow() && cursorCol === 0;
      if (first === 2 || (first === 0 && isAtHome)) {
        startFreshScreen();
        return;
      }
      if (first === 0) {
        clearRow(rows[cursorRow], cursorCol);
        for (let row = cursorRow + 1; row < rows.length; row += 1) {
          clearRow(rows[row], 0);
        }
      }
      return;
    }

    if (command === "H" || command === "f") {
      const clampedRow = Math.max(
        0,
        Math.min(TERMINAL_SCREEN_ROWS - 1, (first || 1) - 1),
      );
      const targetRow = screenBaseRow() + clampedRow;
      const targetCol = Math.max(
        0,
        Math.min(TERMINAL_COLS - 1, (second || 1) - 1),
      );
      ensureRow(targetRow);
      cursorRow = targetRow;
      cursorCol = targetCol;
      return;
    }

    const delta = Math.max(1, first || 1);
    if (command === "A")
      cursorRow = Math.max(screenBaseRow(), cursorRow - delta);
    if (command === "B") {
      cursorRow = Math.min(
        screenBaseRow() + TERMINAL_SCREEN_ROWS - 1,
        cursorRow + delta,
      );
      ensureRow(cursorRow);
    }
    if (command === "C") {
      cursorCol = Math.min(TERMINAL_COLS - 1, cursorCol + delta);
    }
    if (command === "D") cursorCol = Math.max(0, cursorCol - delta);
  };

  const writeChar = (code: number) => {
    cachedSnapshot = null;

    if (parserState === "esc") {
      if (code === 0x5b) {
        parserState = "csi";
        csiParams = "";
        return;
      }
      parserState = "normal";
      return;
    }

    if (parserState === "csi") {
      if (code >= 0x40 && code <= 0x7e) {
        handleCsi(String.fromCharCode(code));
        parserState = "normal";
        csiParams = "";
        return;
      }
      if (csiParams.length < 32) {
        csiParams += String.fromCharCode(code);
      }
      return;
    }

    if (code === 0x1b) {
      parserState = "esc";
      return;
    }
    if (code === 0x0d) {
      cursorCol = 0;
      return;
    }
    if (code === 0x0a) {
      newline();
      return;
    }
    if (code === 0x08) {
      cursorCol = Math.max(0, cursorCol - 1);
      return;
    }
    if (code === 0x09) {
      const nextStop = Math.min(
        TERMINAL_COLS - 1,
        Math.floor(cursorCol / 8 + 1) * 8,
      );
      const spaces = Math.max(1, nextStop - cursorCol);
      for (let i = 0; i < spaces; i += 1) {
        putPrintable(" ");
      }
      return;
    }
    if (code < 0x20 || code === 0x7f) return;

    putPrintable(String.fromCharCode(code));
  };

  const putPrintable = (char: string) => {
    if (cursorCol >= TERMINAL_COLS) {
      newline();
    }
    ensureRow(cursorRow);
    const row = rows[cursorRow];
    if (!row) return;
    row.chars[cursorCol] = char;
    row.tones[cursorCol] = activeTone;
    cursorCol += 1;

    if (cursorCol > pendingLine.length) {
      pendingLine = pendingLine.padEnd(cursorCol - 1, " ") + char;
    } else {
      pendingLine =
        pendingLine.slice(0, cursorCol - 1) +
        char +
        pendingLine.slice(cursorCol);
    }
    if (char === " " && BARE_PROMPT_PATTERN.test(pendingLine.trimEnd())) {
      hasShellPrompt = true;
    }
  };

  const writeByte = (byte: number) => {
    writeChar(byte & 0xff);
  };

  const writeText = (text: string) => {
    for (let i = 0; i < text.length; i += 1) {
      writeChar(text.charCodeAt(i) & 0xff);
    }
  };

  const reset = () => {
    rows = [createBlankRow()];
    cursorRow = 0;
    cursorCol = 0;
    activeTone = "0";
    parserState = "normal";
    csiParams = "";
    hasShellPrompt = false;
    dmesg = [];
    nextDmesgId = 1;
    pendingLine = "";
    cachedSnapshot = null;
    freshScreenAt = null;
  };

  const readCell = (row: number, col: number) => {
    const line = rows[row];
    if (!line || col < 0 || col >= TERMINAL_COLS) return " ";
    return line.chars[col] ?? " ";
  };

  const getRowText = (row: number) => {
    const line = rows[row];
    return line ? line.chars.join("").trimEnd() : "";
  };

  const getRowCount = () => rows.length;

  const getNextLineId = () => nextDmesgId;

  const getSnapshot = (): TerminalSnapshot => {
    if (cachedSnapshot) return cachedSnapshot;
    const serializedRows: TerminalRowData[] = rows.map((row, index) => ({
      index,
      chars: row.chars.join(""),
      tones: applySemanticLineTones(row).join(""),
    }));
    const currentDmesg =
      pendingLine.trim().length > 0
        ? [
            ...dmesg,
            {
              id: nextDmesgId,
              text: pendingLine.trimEnd(),
              kind: classifyLineKind(pendingLine),
            },
          ]
        : [...dmesg];
    cachedSnapshot = {
      rowCount: rows.length,
      cursorRow,
      cursorCol,
      rows: serializedRows,
      dmesg: currentDmesg,
      hasShellPrompt,
    };
    return cachedSnapshot;
  };

  return {
    writeByte,
    writeText,
    reset,
    readCell,
    getRowText,
    getRowCount,
    getNextLineId,
    getSnapshot,
  };
}
