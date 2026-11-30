import { column, defineChip } from "@/lib/computer/builds/builder";
import { flipFlopChip, muxChip } from "@/lib/computer/builds/chips";

import { bus, connectOut, gates } from "./gates";

const width = 32;

export const mux32Chip = muxChip("mux32", "32-way mux", 5);

// Loads D on the clock's rising edge while `en` is on, and holds otherwise.
export const register32Chip = defineChip(
  "register32",
  "32-bit register",
  (chip) => {
    const { not, pick } = gates(chip);
    const d = bus(chip, "d", "D", width, "input", { x: 0, y: 0 });
    const enable = chip.add("en", "input", "Enable", {
      x: 0,
      y: width * 40 + 40,
    });
    const clock = chip.add("clk", "input", "Clock", {
      x: 0,
      y: width * 40 + 80,
    });
    const enableNot = not(enable, { x: column, y: width * 40 + 40 });
    const hold = not(clock, { x: column, y: width * 40 + 80 }, "hold");
    const copy = not(hold, { x: 2 * column, y: width * 40 + 80 }, "copy");
    for (let bit = 0; bit < width; bit++) {
      const flop = `bit${bit}`;
      const next = pick(`${flop}:q`, d[bit] ?? "", enable, enableNot, {
        x: 2 * column,
        y: bit * 360,
      });
      chip.chip(flop, flipFlopChip, `Bit ${bit}`, {
        x: 4 * column,
        y: bit * 360,
      });
      chip.wire(next, flop, "d");
      chip.wire(hold, flop, "hold");
      chip.wire(copy, flop, "copy");
      connectOut(chip, `q${bit}`, `Q${bit}`, `${flop}:q`, {
        x: 6 * column,
        y: bit * 360,
      });
    }
  },
);

// x1 to x31, each written on the clock's edge while the write pin is on, with
// two read ports. x0 is each port's unwired input 0, so it always reads 0.
export const registerFileChip = defineChip(
  "registers",
  "Register file",
  (chip) => {
    const { not, andAll } = gates(chip);
    const data = bus(chip, "wd", "Write ", width, "input", { x: 0, y: 0 });
    const top = width * 40 + 40;
    const rd = bus(chip, "rd", "rd", 5, "input", { x: 0, y: top });
    const we = chip.add("we", "input", "Write", { x: 0, y: top + 200 });
    const clock = chip.add("clk", "input", "Clock", { x: 0, y: top + 240 });
    const ra = bus(chip, "ra", "rs1.", 5, "input", { x: 0, y: top + 280 });
    const rb = bus(chip, "rb", "rs2.", 5, "input", { x: 0, y: top + 480 });
    const rdNot = rd.map((bit, index) =>
      not(bit, { x: column, y: top + index * 40 }),
    );
    const raNot = ra.map((bit, index) =>
      not(bit, { x: column, y: top + 280 + index * 40 }),
    );
    const rbNot = rb.map((bit, index) =>
      not(bit, { x: column, y: top + 480 + index * 40 }),
    );

    for (let index = 1; index < 32; index++) {
      const literals = rd.map((bit, place) =>
        (index >> place) & 1 ? bit : (rdNot[place] ?? ""),
      );
      const enable = andAll(
        [we, ...literals],
        { x: 2 * column, y: index * 400 },
        `write${index}`,
      );
      const register = `x${index}`;
      chip.chip(register, register32Chip, `x${index}`, {
        x: 6 * column,
        y: index * 400,
      });
      data.forEach((bit, place) => chip.wire(bit, register, `d${place}`));
      chip.wire(enable, register, "en");
      chip.wire(clock, register, "clk");
    }
    for (const [port, selects, selectsNot, out] of [
      ["a", ra, raNot, "a"],
      ["b", rb, rbNot, "b"],
    ] as const) {
      for (let bit = 0; bit < width; bit++) {
        const id = `read${port}${bit}`;
        chip.chip(id, mux32Chip, `Read ${port.toUpperCase()}${bit}`, {
          x: (port === "a" ? 9 : 12) * column,
          y: bit * 400,
        });
        for (let index = 1; index < 32; index++)
          chip.wire(`x${index}:q${bit}`, id, `i${index}`);
        selects.forEach((select, level) => {
          chip.wire(select, id, `s${level}`);
          chip.wire(selectsNot[level] ?? "", id, `s${level}n`);
        });
        connectOut(
          chip,
          `${out}${bit}`,
          `${out.toUpperCase()}${bit}`,
          `${id}:out`,
          {
            x: (port === "a" ? 11 : 14) * column,
            y: bit * 400,
          },
        );
      }
    }
  },
);

// Where each immediate bit comes from in each format, by the RISC-V spec:
// an instruction bit, or nothing.
function immediateSource(format: "I" | "S" | "B" | "U" | "J", bit: number) {
  switch (format) {
    case "I":
      return bit <= 10 ? 20 + bit : 31;
    case "S":
      return bit <= 4 ? 7 + bit : bit <= 10 ? 20 + bit : 31;
    case "B":
      if (bit === 0) return undefined;
      if (bit <= 4) return 7 + bit;
      if (bit <= 10) return 20 + bit;
      return bit === 11 ? 7 : 31;
    case "U":
      return bit < 12 ? undefined : bit;
    case "J":
      if (bit === 0) return undefined;
      if (bit <= 10) return 20 + bit;
      if (bit === 11) return 20;
      return bit <= 19 ? bit : 31;
  }
}

export const immediateChip = defineChip("immediate", "Immediate", (chip) => {
  const { andNot, not, andAll } = gates(chip);
  const instruction = bus(chip, "i", "ins", width, "input", { x: 0, y: 0 });
  const formats = (["I", "S", "B", "U", "J"] as const).map((format, index) => ({
    format,
    pin: chip.add(`f${format}`, "input", format, {
      x: 0,
      y: width * 40 + 40 + index * 40,
    }),
  }));
  for (let bit = 0; bit < width; bit++) {
    const terms = formats.flatMap(({ format, pin }) => {
      const source = immediateSource(format, bit);
      return source === undefined
        ? []
        : [
            andNot(pin, instruction[source] ?? "", {
              x: column,
              y:
                bit * 240 +
                formats.findIndex((item) => item.format === format) * 40,
            }),
          ];
    });
    const out = not(
      andAll(terms, { x: 2 * column, y: bit * 240 }, `imm${bit}`),
      { x: 5 * column, y: bit * 240 },
    );
    connectOut(chip, `imm${bit}`, `Imm${bit}`, out, {
      x: 6 * column,
      y: bit * 240,
    });
  }
});

const opcodeValues = {
  lui: 0b01101,
  auipc: 0b00101,
  jal: 0b11011,
  jalr: 0b11001,
  branch: 0b11000,
  load: 0b00000,
  store: 0b01000,
  opImm: 0b00100,
  op: 0b01100,
} as const;

export type Kind = keyof typeof opcodeValues;

function at(row: number) {
  return { x: 6 * column, y: row * 80 };
}

// Turns the opcode, funct3 and funct7's bit 5 into the lines that steer the
// datapath.
export const decoderChip = defineChip("decoder", "Decoder", (chip) => {
  const { not, and, or, andAll, orAll } = gates(chip);
  const opcode = bus(chip, "o", "opcode.", 5, "input", { x: 0, y: 0 });
  const f = bus(chip, "f", "funct3.", 3, "input", { x: 0, y: 240 });
  const alt = chip.add("alt", "input", "funct7.5", { x: 0, y: 400 });
  const product = chip.add("m", "input", "funct7.0", { x: 0, y: 440 });
  const opcodeNot = opcode.map((bit, index) =>
    not(bit, { x: column, y: index * 40 }),
  );
  const fNot = f.map((bit, index) =>
    not(bit, { x: column, y: 240 + index * 40 }),
  );
  const kinds = Object.fromEntries(
    Object.entries(opcodeValues).map(([kind, value], index) => [
      kind,
      andAll(
        opcode.map((bit, place) =>
          (value >> place) & 1 ? bit : (opcodeNot[place] ?? ""),
        ),
        { x: 2 * column, y: index * 240 },
        `is-${kind}`,
      ),
    ]),
  ) as Record<Kind, string>;
  const arithmetic = or(kinds.op, kinds.opImm, at(0));
  const lessThan = and(fNot[2] ?? "", f[1] ?? "", at(1));
  const funct3Zero = andAll(fNot, at(2), "f000");
  const subtracts =
    orAll(
      [
        kinds.branch,
        andAll([kinds.op, alt, funct3Zero], at(3), "sub-op"),
        and(arithmetic, lessThan, at(4)),
      ],
      at(5),
      "sub",
    ) ?? "";
  const shiftRight = andAll(
    [f[2] ?? "", fNot[1] ?? "", f[0] ?? ""],
    at(7),
    "f101",
  );
  const arith = andAll([alt, shiftRight, arithmetic], at(8), "sra");
  const outputs: [string, string, string][] = [
    [
      "fI",
      "I format",
      orAll([kinds.load, kinds.opImm, kinds.jalr], at(10), "fmt-i") ?? "",
    ],
    ["fS", "S format", kinds.store],
    ["fB", "B format", kinds.branch],
    ["fU", "U format", or(kinds.lui, kinds.auipc, at(12))],
    ["fJ", "J format", kinds.jal],
    ...f.map((bit, index): [string, string, string] => [
      `alu${index}`,
      `ALU funct3.${index}`,
      and(bit, arithmetic, at(14 + index)),
    ]),
    ["sub", "Subtract", subtracts],
    ["arith", "Arith shift", arith],
    ["a-pc", "A is PC", kinds.auipc],
    ["a-zero", "A is 0", kinds.lui],
    ["b-imm", "B is imm", not(or(kinds.op, kinds.branch, at(18)), at(19))],
    [
      "writes",
      "Writes rd",
      orAll(
        [
          kinds.lui,
          kinds.auipc,
          kinds.jal,
          kinds.jalr,
          kinds.opImm,
          and(kinds.op, not(product, at(23)), at(24)),
        ],
        at(20),
        "writes",
      ) ?? "",
    ],
    ["link", "Links", or(kinds.jal, kinds.jalr, at(22))],
    ["load", "Load", kinds.load],
    ["store", "Store", kinds.store],
    ["branch", "Branch", kinds.branch],
    ["jal", "JAL", kinds.jal],
    ["jalr", "JALR", kinds.jalr],
    [
      "mul",
      "Multiply",
      andAll([kinds.op, product, fNot[2] ?? ""], at(25), "mul"),
    ],
  ];
  outputs.forEach(([id, label, source], index) =>
    connectOut(chip, `${id}-out`, label, source, {
      x: 9 * column,
      y: index * 60,
    }),
  );
});

// Picks the byte or half a load reads out of the word memory returned, and
// sign-extends it unless funct3 says unsigned.
export const loadUnitChip = defineChip("load-unit", "Load unit", (chip) => {
  const { not, and, pick } = gates(chip);
  const w = bus(chip, "w", "Mem", width, "input", { x: 0, y: 0 });
  const [a0 = "", a1 = ""] = bus(chip, "a", "addr", 2, "input", {
    x: 0,
    y: width * 40 + 40,
  });
  const [f0 = "", f1 = "", f2 = ""] = bus(chip, "f", "funct3.", 3, "input", {
    x: 0,
    y: width * 40 + 160,
  });
  const [a0n = "", a1n = "", f0n = "", f1n = "", f2n = ""] = [
    a0,
    a1,
    f0,
    f1,
    f2,
  ].map((bit, index) =>
    not(bit, { x: column, y: width * 40 + 40 + index * 40 }),
  );
  const half = Array.from({ length: 16 }, (_, bit) =>
    pick(w[bit] ?? "", w[16 + bit] ?? "", a1, a1n, {
      x: 2 * column,
      y: bit * 120,
    }),
  );
  const byte = Array.from({ length: 8 }, (_, bit) =>
    pick(half[bit] ?? "", half[8 + bit] ?? "", a0, a0n, {
      x: 4 * column,
      y: bit * 120,
    }),
  );
  const byteSign = and(f2n, byte[7] ?? "", { x: 5 * column, y: -200 });
  const halfSign = and(f2n, half[15] ?? "", { x: 5 * column, y: -100 });
  for (let bit = 0; bit < width; bit++) {
    const narrow = pick(
      bit < 8 ? (byte[bit] ?? "") : byteSign,
      bit < 16 ? (half[bit] ?? "") : halfSign,
      f0,
      f0n,
      { x: 6 * column, y: bit * 160 },
    );
    const out = pick(narrow, w[bit] ?? "", f1, f1n, {
      x: 8 * column,
      y: bit * 160,
    });
    connectOut(chip, `r${bit}`, `R${bit}`, out, {
      x: 10 * column,
      y: bit * 160,
    });
  }
});

// Spreads a store's byte or half across every lane it could land in, and
// enables only the lanes the address picks.
export const storeUnitChip = defineChip("store-unit", "Store unit", (chip) => {
  const { not, and, pick, andAll, orAll } = gates(chip);
  const v = bus(chip, "v", "rs2.", width, "input", { x: 0, y: 0 });
  const [a0 = "", a1 = ""] = bus(chip, "a", "addr", 2, "input", {
    x: 0,
    y: width * 40 + 40,
  });
  const [f0 = "", f1 = ""] = bus(chip, "f", "funct3.", 2, "input", {
    x: 0,
    y: width * 40 + 160,
  });
  const enable = chip.add("en", "input", "Store", {
    x: 0,
    y: width * 40 + 280,
  });
  const [a0n = "", a1n = "", f0n = "", f1n = ""] = [a0, a1, f0, f1].map(
    (bit, index) => not(bit, { x: column, y: width * 40 + 40 + index * 40 }),
  );
  for (let bit = 0; bit < width; bit++) {
    const narrow = pick(v[bit % 8] ?? "", v[bit % 16] ?? "", f0, f0n, {
      x: 2 * column,
      y: bit * 160,
    });
    const out = pick(narrow, v[bit] ?? "", f1, f1n, {
      x: 4 * column,
      y: bit * 160,
    });
    connectOut(chip, `wd${bit}`, `Data${bit}`, out, {
      x: 6 * column,
      y: bit * 160,
    });
  }
  const byteStore = and(f0n, f1n, { x: 2 * column, y: -400 });
  const halfStore = and(f0, f1n, { x: 2 * column, y: -300 });
  for (let lane = 0; lane < 4; lane++) {
    const at = { x: 3 * column, y: -1200 + lane * 200 };
    const byteHere = andAll(
      [byteStore, lane & 1 ? a0 : a0n, lane & 2 ? a1 : a1n],
      at,
      `byte${lane}`,
    );
    const halfHere = and(halfStore, lane & 2 ? a1 : a1n, {
      x: at.x,
      y: at.y + 80,
    });
    const any =
      orAll(
        [f1, byteHere, halfHere],
        { x: 5 * column, y: at.y },
        `lane${lane}`,
      ) ?? "";
    connectOut(
      chip,
      `m${lane}`,
      `Mask${lane}`,
      and(any, enable, { x: 7 * column, y: at.y }),
      {
        x: 8 * column,
        y: at.y,
      },
    );
  }
});
