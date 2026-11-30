import { describe, expect, test } from "vitest";

import { assemble } from "@/lib/riscv/assemble";
import { createMachine, load, run } from "@/lib/riscv/emulator";
import { decode, encode, opcodes } from "@/lib/riscv/isa";
import { randomProgram } from "@/lib/riscv/random";

function exec(source: string, memorySize = 4096) {
  const { memory, labels } = assemble(`${source}\n ecall`, memorySize);
  const machine = createMachine(memory);
  run(machine, 100_000);
  expect(machine.halted).toBe(true);
  const reg = (name: string) => {
    const names: Record<string, number> = {
      a0: 10,
      a1: 11,
      a2: 12,
      a3: 13,
      a4: 14,
      a5: 15,
      t0: 5,
      t1: 6,
      ra: 1,
      sp: 2,
    };
    return machine.registers[names[name] ?? Number(name.slice(1))] ?? 0;
  };
  return { machine, reg, labels };
}

describe("instruction encoding", () => {
  test("decodes every instruction back to what was encoded", () => {
    let seed = 3;
    const random = (limit: number) => {
      seed = (seed * 1103515245 + 12345) % 2147483648;
      return seed % limit;
    };
    for (const op of opcodes) {
      for (let round = 0; round < 50; round++) {
        const shift = op.funct7 !== undefined && op.format === "I";
        const range = {
          I: 4096,
          S: 4096,
          B: 4096,
          U: 1 << 20,
          J: 1 << 20,
          R: 1,
        }[op.format];
        let imm = random(range) - range / 2;
        if (shift) imm = random(32);
        if (op.format === "B" || op.format === "J") imm *= 2;
        if (op.format === "U") imm = (imm << 12) | 0;
        if (op.format === "R") imm = 0;
        const fields = {
          rd: op.format === "S" || op.format === "B" ? 0 : random(32),
          rs1: op.format === "U" || op.format === "J" ? 0 : random(32),
          rs2: ["R", "S", "B"].includes(op.format) ? random(32) : 0,
          imm,
        };
        if (op.name === "ecall" || op.name === "fence")
          Object.assign(fields, { rd: 0, rs1: 0, imm: 0 });
        const decoded = decode(encode(op, fields));
        expect(decoded?.op.name).toBe(op.name);
        const used = {
          R: ["rd", "rs1", "rs2"],
          I: ["rd", "rs1", "imm"],
          S: ["rs1", "rs2", "imm"],
          B: ["rs1", "rs2", "imm"],
          U: ["rd", "imm"],
          J: ["rd", "imm"],
        }[op.format] as (keyof typeof fields)[];
        for (const field of used) {
          expect(decoded?.[field], `${op.name} ${field}`).toBe(fields[field]);
        }
      }
    }
  });
});

describe("instructions", () => {
  test("wraps adds and subtracts at 32 bits", () => {
    const { reg } = exec(`
      li a0, 0x7fffffff
      addi a0, a0, 1
      li a1, 0
      addi a1, a1, -1
      sub a2, x0, a0
    `);
    expect(reg("a0")).toBe(-2147483648);
    expect(reg("a1")).toBe(-1);
    expect(reg("a2")).toBe(-2147483648);
  });

  test("shifts by the low five bits, logically or arithmetically", () => {
    const { reg } = exec(`
      li a0, -16
      li t0, 33
      sll a1, a0, t0
      srl a2, a0, t0
      sra a3, a0, t0
      srai a4, a0, 31
      srli a5, a0, 28
    `);
    expect([reg("a1"), reg("a2"), reg("a3"), reg("a4"), reg("a5")]).toEqual([
      -32, 0x7ffffff8, -8, -1, 15,
    ]);
  });

  test("multiplies to the low and each kind of high word", () => {
    const values = [0, 1, -1, 2, 7, -7, 0x7fffffff, -0x80000000, 0x12345678];
    let next = 9;
    for (let round = 0; round < 40; round++) {
      next = (Math.imul(next, 1103515245) + 12345) | 0;
      values.push(next);
    }
    const high = (a: bigint, b: bigint) =>
      Number(BigInt.asIntN(32, (a * b) >> 32n));
    for (const a of values) {
      for (const b of values.slice(0, 12)) {
        const { reg } = exec(`
          li t0, ${a}
          li t1, ${b}
          mul a0, t0, t1
          mulh a1, t0, t1
          mulhsu a2, t0, t1
          mulhu a3, t0, t1
        `);
        const ua = BigInt(a >>> 0);
        const ub = BigInt(b >>> 0);
        expect(
          [reg("a0"), reg("a1"), reg("a2"), reg("a3")],
          `${a} * ${b}`,
        ).toEqual([
          Math.imul(a, b),
          high(BigInt(a), BigInt(b)),
          high(BigInt(a), ub),
          high(ua, ub),
        ]);
      }
    }
  });

  test("compares signed and unsigned", () => {
    const { reg } = exec(`
      li t0, -1
      li t1, 1
      slt a0, t0, t1
      sltu a1, t0, t1
      slti a2, t0, 0
      sltiu a3, t1, -1
      sltiu a4, t0, -1
    `);
    expect([reg("a0"), reg("a1"), reg("a2"), reg("a3"), reg("a4")]).toEqual([
      1, 0, 1, 1, 0,
    ]);
  });

  test("loads and stores bytes, halves and words, with sign extension", () => {
    const { reg, machine } = exec(`
      li t0, 0x400
      li t1, 0x8081f0f1
      sw t1, 0(t0)
      lb a0, 0(t0)
      lbu a1, 0(t0)
      lh a2, 2(t0)
      lhu a3, 2(t0)
      sb t1, 5(t0)
      sh t1, 6(t0)
      lw a4, 4(t0)
    `);
    expect([reg("a0"), reg("a1"), reg("a2"), reg("a3")]).toEqual([
      -15, 0xf1, -32639, 0x8081,
    ]);
    expect(reg("a4") >>> 0).toBe(0xf0f1f100);
    expect(load(machine, 0x400, 4)).toBe(0x8081f0f1);
  });

  test("builds upper values and links jumps", () => {
    const { reg, labels } = exec(`
      lui a0, 0xfffff
      auipc a1, 1
      jal ra, there
      li a2, 99
    there:
      la t0, far
      jalr a3, 1(t0)
    far:
      li a4, 7
    `);
    expect(reg("a0")).toBe(-4096);
    expect(reg("a1")).toBe(4 + 4096);
    expect(reg("ra")).toBe(12);
    expect(reg("a2")).toBe(0);
    expect(reg("a3")).toBe(labels.get("far") ?? 0);
    expect(reg("a4")).toBe(7);
  });

  test("branches on every condition", () => {
    const { reg } = exec(`
      li t0, -2
      li t1, 3
      li a0, 0
      beq t0, t0, L1
      j fail
    L1:
      bne t0, t1, L2
      j fail
    L2:
      blt t0, t1, L3
      j fail
    L3:
      bge t1, t0, L4
      j fail
    L4:
      bltu t1, t0, L5
      j fail
    L5:
      bgeu t0, t1, L6
      j fail
    L6:
      li a0, 1
      j done
    fail:
      li a0, -1
    done:
    `);
    expect(reg("a0")).toBe(1);
  });

  test("keeps x0 zero", () => {
    const { reg } = exec(`
      addi x0, x0, 5
      add a0, x0, x0
    `);
    expect(reg("x0")).toBe(0);
    expect(reg("a0")).toBe(0);
  });

  test("refuses misaligned loads and jumps", () => {
    expect(() => exec("li t0, 2\n lw a0, 0(t0)")).toThrow(
      "Misaligned 4-byte access",
    );
    expect(() => exec("li t0, 6\n jr t0")).toThrow("Misaligned jump");
  });
});

describe("programs", () => {
  test("computes Fibonacci numbers", () => {
    const { reg } = exec(`
      li a0, 0
      li a1, 1
      li t0, 20
    loop:
      add a2, a0, a1
      mv a0, a1
      mv a1, a2
      addi t0, t0, -1
      bnez t0, loop
    `);
    expect(reg("a0")).toBe(6765);
  });

  test("computes a factorial recursively on the stack", () => {
    const { reg } = exec(`
      li sp, 0x1000
      li a0, 10
      call fact
      j end
    fact:
      addi sp, sp, -8
      sw ra, 4(sp)
      sw a0, 0(sp)
      li t0, 2
      blt a0, t0, base
      addi a0, a0, -1
      call fact
      lw t1, 0(sp)
      mv a1, x0
      mv t0, x0
    mul:
      add a1, a1, a0
      addi t0, t0, 1
      bne t0, t1, mul
      mv a0, a1
      j back
    base:
      li a0, 1
    back:
      lw ra, 4(sp)
      addi sp, sp, 8
      ret
    end:
    `);
    expect(reg("a0")).toBe(3628800);
  });

  test("sorts an array in memory", () => {
    const values = [9, -3, 27, 0, 14, -8, 5, 1];
    const { machine, labels } = exec(`
      la a0, data
      li a1, 8
    outer:
      li t0, 0
      li t2, 0
    inner:
      addi t1, t0, 1
      bge t1, a1, check
      slli a2, t0, 2
      add a2, a2, a0
      lw a3, 0(a2)
      lw a4, 4(a2)
      ble a3, a4, next
      sw a4, 0(a2)
      sw a3, 4(a2)
      li t2, 1
    next:
      addi t0, t0, 1
      j inner
    check:
      bnez t2, outer
      j end
    data:
      ${values.map((value) => `.word ${value}`).join("\n")}
    end:
    `);
    const data = labels.get("data") ?? 0;
    const sorted = Array.from(
      { length: values.length },
      (_, index) => load(machine, data + index * 4, 4) | 0,
    );
    expect(sorted).toEqual([...values].sort((a, b) => a - b));
  });

  test("copies memory and measures a string", () => {
    const { reg, machine } = exec(`
      la a0, text
      li a1, 0x800
      mv a2, a0
    copy:
      lbu t0, 0(a2)
      sb t0, 0(a1)
      addi a1, a1, 1
      addi a2, a2, 1
      bnez t0, copy
      li a0, 0x800
      mv a1, a0
    count:
      lbu t0, 0(a1)
      beqz t0, done
      addi a1, a1, 1
      j count
    done:
      sub a0, a1, a0
      j end
    text:
      .word 0x6c6c6568
      .word 0x6f77206f
      .word 0x00646c72
    end:
    `);
    expect(reg("a0")).toBe(11);
    expect(new TextDecoder().decode(machine.memory.slice(0x800, 0x80b))).toBe(
      "hello world",
    );
  });
});

describe("random programs", () => {
  test("always end at their ecall", () => {
    for (let seed = 1; seed <= 60; seed++) {
      const { memory } = assemble(randomProgram(seed, 400), 4096);
      const machine = createMachine(memory);
      expect(run(machine, 50_000), `seed ${seed}`).toBeGreaterThan(300);
      expect(machine.halted, `seed ${seed}`).toBe(true);
    }
  });
});
