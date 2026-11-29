import { type Announcer, createAnnouncer } from "./announcer";
import {
  armedRows,
  cellsOf,
  type Game,
  ghostOf,
  HEIGHT,
  level,
  rowFromBottom,
  visit,
  WIDTH,
} from "./game";
import { type Effect, effectsOf } from "./sound";

export interface SessionOptions {
  game: Game;
  names: Record<string, string>;
  say: (text: string) => void;
  gap?: number;
  play?: (effect: Effect, step?: number) => void;
}

export interface Session {
  get: () => Game;
  subscribe: (listener: () => void) => () => void;
  apply: (update: (game: Game) => Game) => void;
  visit: (cellId: string) => number[];
  replace: (game: Game) => void;
  say: (text: string, key?: string, isTransient?: boolean) => void;
  stop: () => void;
}

export type Message = [text: string, key: string, isTransient?: boolean];

function list(values: number[]) {
  if (values.length === 1) return `${values[0]}`;
  return `${values.slice(0, -1).join(", ")} and ${values.at(-1)}`;
}

export function landingOf(game: Game) {
  const ghost = ghostOf(game);
  if (!ghost) return "";
  const points = cellsOf(ghost);
  const cols = points.map((point) => point.col + 1);
  const left = Math.min(...cols);
  const right = Math.max(...cols);
  const row = rowFromBottom(Math.max(...points.map((point) => point.row)));
  const where =
    left === right ? `column ${left}` : `columns ${left} to ${right}`;
  return `Lands on ${where}, row ${row}.`;
}

function filledIn(game: Pick<Game, "cells">, row: number) {
  return game.cells.filter((cell) => cell.row === row);
}

export function rowReport(game: Pick<Game, "cells">, row: number) {
  const filled = filledIn(game, row);
  const name = `Row ${rowFromBottom(row)}`;
  if (filled.length === WIDTH) return `${name} is full.`;
  const taken = new Set(filled.map((cell) => cell.col));
  const open = Array.from({ length: WIDTH }, (_, col) => col).filter(
    (col) => !taken.has(col),
  );
  const count = `${name}: ${filled.length} of ${WIDTH}`;
  if (open.length > 4) return `${count}.`;
  const columns = open.length === 1 ? "column" : "columns";
  return `${count}, open at ${columns} ${list(open.map((col) => col + 1))}.`;
}

export function fullestRow(game: Pick<Game, "cells">) {
  const armed = new Set(armedRows(game));
  let best: { row: number; count: number } | null = null;
  for (let row = HEIGHT - 1; row >= 0; row--) {
    if (armed.has(row)) continue;
    const count = filledIn(game, row).length;
    if (count > 0 && (!best || count > best.count)) best = { row, count };
  }
  return best?.row ?? null;
}

export function stackReport(game: Pick<Game, "cells">) {
  if (game.cells.length === 0) return "The stack is empty.";
  const top = Math.min(...game.cells.map((cell) => cell.row));
  const height = rowFromBottom(top);
  const parts = [
    `The stack is ${height} ${height === 1 ? "row" : "rows"} tall.`,
  ];
  const armed = armedRows(game).sort((a, b) => b - a);
  if (armed.length > 0) parts.push(armedReport(armed));
  const open: number[] = [];
  for (let row = HEIGHT - 1; row >= top && open.length < 4; row--) {
    if (!armed.includes(row)) open.push(row);
  }
  for (const row of open) parts.push(rowReport(game, row));
  return parts.join(" ");
}

function armedReport(rows: number[]) {
  const names = list(rows.map(rowFromBottom).sort((a, b) => a - b));
  return rows.length === 1
    ? `Row ${names} is full and ready to clear. Press Tab, then arrow through all ${WIDTH} of its cells.`
    : `Rows ${names} are full and ready to clear. Press Tab, then arrow through every cell in them.`;
}

export function describe(
  before: Game,
  after: Game,
  names: Record<string, string>,
): Message[] {
  const messages: Message[] = [];
  if (before.status === "playing" && after.status === "over") {
    return [[`Game over. Score ${after.score}.`, "over"]];
  }
  const armedBefore = new Set(armedRows(before));
  const armed = armedRows(after).filter((row) => !armedBefore.has(row));
  if (armed.length > 0) messages.push([armedReport(armed), "armed"]);
  if (level(after) > level(before)) {
    messages.push([`Level ${level(after)}.`, "level"]);
  }
  if (after.falling && after.falling.id !== before.falling?.id) {
    const fullest = before.falling ? fullestRow(after) : null;
    const report = fullest === null ? "" : `${rowReport(after, fullest)} `;
    messages.push([
      `${report}${names[after.falling.kind]}. ${landingOf(after)}`,
      "piece",
      true,
    ]);
  } else if (
    after.falling &&
    before.falling &&
    (after.falling.col !== before.falling.col ||
      after.falling.rotation !== before.falling.rotation)
  ) {
    messages.push([landingOf(after), "landing", true]);
  }
  return messages;
}

export function createSession({
  game,
  names,
  say,
  gap,
  play,
}: SessionOptions): Session {
  let state = game;
  const listeners = new Set<() => void>();
  const announcer: Announcer = createAnnouncer({ say, gap });

  function set(next: Game) {
    if (next === state) return;
    state = next;
    for (const listener of listeners) listener();
  }

  return {
    get: () => state,
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    apply(update) {
      const before = state;
      const after = update(before);
      set(after);
      for (const effect of effectsOf(before, after)) play?.(effect);
      if (after.status === "over" && before.status !== "over") {
        announcer.stop();
      }
      for (const [text, key, isTransient] of describe(before, after, names)) {
        announcer.push(text, key, isTransient);
      }
    },
    visit(cellId) {
      const before = state;
      const result = visit(state, cellId);
      set(result.game);
      if (result.cleared.length === 0 && result.game !== before) {
        const row = before.cells.find((cell) => cell.id === cellId)?.row;
        const visited = new Set(result.game.visited);
        const step = result.game.cells.filter(
          (cell) => cell.row === row && visited.has(cell.id),
        ).length;
        play?.("visit", step);
        if (row !== undefined) {
          announcer.push(
            `${step} of ${WIDTH} cells in row ${rowFromBottom(row)}.`,
            "visit",
            true,
          );
        }
      }
      if (result.cleared.length > 0) {
        const isLevelUp = level(result.game) > level(before);
        play?.("clear");
        if (isLevelUp) play?.("level");
        const left = armedRows(result.game).length;
        const rows = list(result.cleared.map(rowFromBottom));
        const rest =
          left === 0
            ? "Back to steering."
            : `${left} armed ${left === 1 ? "row" : "rows"} left.`;
        announcer.push(`Row ${rows} cleared. ${rest}`, "cleared");
        if (isLevelUp) {
          announcer.push(`Level ${level(result.game)}.`, "level");
        }
      }
      return result.cleared;
    },
    replace(next) {
      announcer.stop();
      set(next);
    },
    say(text, key, isTransient) {
      announcer.push(text, key, isTransient);
    },
    stop() {
      announcer.stop();
    },
  };
}
