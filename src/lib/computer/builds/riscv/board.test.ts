import { describe, expect, test } from "vitest";

import { compile } from "@/lib/computer/circuit/engine";
import { assemble } from "@/lib/computer/riscv/assemble";
import { decode, disassemble } from "@/lib/computer/riscv/isa";

import {
  boardInstruction,
  clockPin,
  coreBoard,
  phaseOf,
  readInstruction,
  readPc,
  readRegister,
} from "./board";

describe("the core on the board", () => {
  test("counts x1 up by one for every four flips of the clock", () => {
    expect(decode(boardInstruction)).toMatchObject({
      op: { name: "addi" },
      rd: 1,
      rs1: 1,
      imm: 1,
    });
    const board = coreBoard();
    const switches = { ...board.switches };
    expect(readInstruction(switches)).toBe(boardInstruction);
    const engine = compile(board);
    let state = engine.load(board.signals ?? {});
    const seen: string[] = [];
    for (let flip = 0; flip < 12; flip++) {
      switches[clockPin] = !switches[clockPin];
      const result = engine.run(
        state,
        engine.switchesOf(switches),
        1_000,
        true,
      );
      expect(result.stable).toBe(true);
      state = result.state;
      const signals = engine.read(state);
      if (flip % 4 === 3) {
        seen.push(`${readPc(signals)} ${readRegister(signals, 1)}`);
      }
      if (flip === 1) expect(phaseOf(signals)).toBe("execute");
    }
    expect(seen).toEqual(["4 1", "8 2", "12 3"]);
  }, 60_000);

  test("reads the switches' instruction in its own format", () => {
    // The assembler takes a branch's target address; the disassembly shows
    // its offset from the branch.
    const lines = [
      "add x3, x1, x2",
      "lw x5, -4(x2)",
      "sw x6, 8(x2)",
      "beq x1, x2, -8",
      "lui x7, 74565",
      "jal x1, 16",
      "slli x1, x2, 3",
      "jalr x0, 0(x1)",
    ];
    const { memory } = assemble(
      lines
        .join("\n")
        .replace("beq x1, x2, -8", "beq x1, x2, 4")
        .replace("jal x1, 16", "jal x1, 36"),
    );
    const view = new DataView(memory.buffer);
    expect(
      lines.map((_, index) => disassemble(view.getUint32(index * 4, true))),
    ).toEqual(lines);
  });
});
