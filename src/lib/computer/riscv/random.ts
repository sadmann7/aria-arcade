/**
 * Random RV32I programs with Zmmul's multiplies, for checking the gate core
 * against the emulator. Every instruction kind shows up; loads and stores
 * stay aligned inside a data area that x31 points at, and branches and jumps
 * only go forward, so every program ends at its `ecall`.
 */

export const dataBase = 0xc00;

export function randomProgram(seed: number, count: number) {
  let value = seed || 1;
  const next = (limit: number) => {
    value = (Math.imul(value, 1103515245) + 12345) | 0;
    return (((value >>> 8) % limit) + limit) % limit;
  };
  const reg = () => `x${1 + next(12)}`;
  const imm12 = () => next(4096) - 2048;
  const pickOf = <T>(items: readonly T[]) => items[next(items.length)] as T;

  const lines: string[] = [`li x31, ${dataBase}`];
  for (let index = 1; index < 13; index++)
    lines.push(`li x${index}, ${next(2 ** 31) - 2 ** 30}`);
  const labels: { at: number; name: string }[] = [];
  // A label just before a `jalr` would let a branch skip the `auipc` that
  // sets its base, and jump back through a stale one.
  const guarded = new Set<number>();
  let label = 0;
  const forward = () => {
    const name = `L${label++}`;
    labels.push({ at: lines.length + 1 + next(4), name });
    return name;
  };

  for (let index = 0; index < count; index++) {
    const kind = next(10);
    if (kind < 3) {
      const op = pickOf([
        "add",
        "sub",
        "sll",
        "slt",
        "sltu",
        "xor",
        "srl",
        "sra",
        "or",
        "and",
        "mul",
        "mulh",
        "mulhsu",
        "mulhu",
      ]);
      lines.push(`${op} ${reg()}, ${reg()}, ${reg()}`);
    } else if (kind < 5) {
      const op = pickOf([
        "addi",
        "slti",
        "sltiu",
        "xori",
        "ori",
        "andi",
        "slli",
        "srli",
        "srai",
      ]);
      const shift = op.endsWith("li") && op.startsWith("s") && op !== "slti";
      lines.push(`${op} ${reg()}, ${reg()}, ${shift ? next(32) : imm12()}`);
    } else if (kind < 6) {
      lines.push(`${pickOf(["lui", "auipc"])} ${reg()}, ${next(1 << 20)}`);
    } else if (kind < 7) {
      const [op, size] = pickOf([
        ["sw", 4],
        ["sh", 2],
        ["sb", 1],
      ] as const);
      lines.push(`${op} ${reg()}, ${next(64 / size) * size}(x31)`);
    } else if (kind < 8) {
      const [op, size] = pickOf([
        ["lw", 4],
        ["lh", 2],
        ["lhu", 2],
        ["lb", 1],
        ["lbu", 1],
      ] as const);
      lines.push(`${op} ${reg()}, ${next(64 / size) * size}(x31)`);
    } else if (kind < 9) {
      const op = pickOf(["beq", "bne", "blt", "bge", "bltu", "bgeu"]);
      lines.push(`${op} ${reg()}, ${reg()}, ${forward()}`);
    } else if (next(2) === 0) {
      lines.push(`jal ${reg()}, ${forward()}`);
    } else {
      const skip = 1 + next(3);
      lines.push(`auipc x13, 0`);
      guarded.add(lines.length);
      lines.push(`jalr ${reg()}, ${(skip + 2) * 4}(x13)`);
      for (let filler = 0; filler < skip; filler++)
        lines.push(`addi x${1 + next(12)}, x0, ${imm12()}`);
    }
  }
  const placed = [...lines];
  const spots = labels.map(({ at, name }) => {
    let spot = at;
    while (guarded.has(spot)) spot++;
    return { at: spot, name };
  });
  for (const { at, name } of spots.sort((a, b) => b.at - a.at)) {
    placed.splice(Math.min(at, placed.length), 0, `${name}:`);
  }
  return `${placed.join("\n")}\necall`;
}
