import { describe, expect, test } from "vitest";

import { type Cell, createGame, type Game, hardDrop, HEIGHT } from "./game";
import { describe as describeMove, rowReport, stackReport } from "./session";

const BOTTOM = HEIGHT - 1;

function row(row: number, cols: number[], pieceId = 1): Cell[] {
  return cols.map((col) => ({
    id: `${pieceId}-${row}-${col}`,
    pieceId,
    row,
    col,
  }));
}

function gameWith(cells: Cell[]): Game {
  return { ...createGame(1), cells };
}

describe("rowReport", () => {
  test("names the open columns when only a few are left", () => {
    const game = gameWith(row(BOTTOM, [0, 1, 2, 4, 5, 7, 8, 9]));
    expect(rowReport(game, BOTTOM)).toBe(
      "Row 1: 8 of 10, open at columns 4 and 7.",
    );
  });

  test("gives only the count when most of the row is open", () => {
    const game = gameWith(row(BOTTOM - 2, [0, 1]));
    expect(rowReport(game, BOTTOM - 2)).toBe("Row 3: 2 of 10.");
  });

  test("says when a row is full", () => {
    const game = gameWith(row(BOTTOM, [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]));
    expect(rowReport(game, BOTTOM)).toBe("Row 1 is full.");
  });
});

describe("stackReport", () => {
  test("an empty stack says so", () => {
    expect(stackReport(gameWith([]))).toBe("The stack is empty.");
  });

  test("lists full rows first, then the lowest open rows", () => {
    const game = gameWith([
      ...row(BOTTOM, [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]),
      ...row(BOTTOM - 1, [0, 1, 2, 3, 4, 5, 6, 7, 8], 2),
    ]);
    expect(stackReport(game)).toBe(
      "The stack is 2 rows tall. Row 1 is full and ready to clear. Press Tab, then arrow through all 10 of its cells. Row 2: 9 of 10, open at column 10.",
    );
  });
});

describe("describe", () => {
  test("a landing piece reports the fullest row before the next piece", () => {
    const before = gameWith(row(BOTTOM, [0, 1, 2, 3, 4, 5, 6]));
    const after = hardDrop(before);
    const [piece] = describeMove(
      before,
      after,
      new Proxy({}, { get: () => "Next" }),
    );
    expect(piece?.[0]).toMatch(
      /^Row 1: 7 of 10, open at columns 8, 9 and 10\. Next\. Lands on/,
    );
    expect(piece?.[2]).toBe(true);
  });

  test("a row that fills explains how to clear it", () => {
    const before = gameWith(row(BOTTOM, [0, 1, 2, 3, 4, 5]));
    const falling = {
      id: 50,
      kind: "I" as const,
      rotation: 0,
      row: -1,
      col: 6,
    };
    const after = hardDrop({ ...before, falling });
    expect(
      describeMove({ ...before, falling }, after, {
        I: "I",
        O: "O",
        T: "T",
        S: "S",
        Z: "Z",
        J: "J",
        L: "L",
      })[0],
    ).toEqual([
      "Row 1 is full and ready to clear. Press Tab, then arrow through all 10 of its cells.",
      "armed",
    ]);
  });
});
