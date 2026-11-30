/**
 * The path through the site, from one adder to Doom. The home page lists
 * the chapters, the header steps through them, and each board shows its own
 * things to try.
 */
export type ChapterName = "adder" | "register" | "cpu" | "core" | "doom";

export interface Chapter {
  name: ChapterName;
  href: string;
  title: string;
  gates: string;
  summary: string;
  tries: string[];
}

export const chapters: Chapter[] = [
  {
    name: "adder",
    href: "/computer/adder",
    title: "Adder",
    gates: "36 NANDs",
    summary:
      "Two 4-bit numbers go in as switches and their sum comes out on lamps. Nothing here but NAND gates and the wires between them.",
    tries: [
      "Flip A0 and B0. The sum reads 2: one plus one carried into the next column.",
      "Press Pause, then Step, and watch each press move every signal through one more gate.",
      "Turn on A3 and B3 together and watch Carry out light up.",
    ],
  },
  {
    name: "register",
    href: "/computer/register",
    title: "Clock and register",
    gates: "45 NANDs",
    summary:
      "A clock made from a ring of gates, and four flip-flops that remember a number. This is how gates hold on to anything at all.",
    tries: [
      "Set a few D switches, turn on Load, then Clock on. Q copies D on each rising edge.",
      "Turn Load off and change D. Q keeps what it had: that's memory.",
      "Press Back to step time backwards and see the edge that copied it.",
    ],
  },
  {
    name: "cpu",
    href: "/computer/cpu",
    title: "CPU",
    gates: "477 NANDs",
    summary:
      "A 4-bit CPU with RAM that runs an eight-instruction program from a grid of switches. It starts out adding 4 + 3 + 2 + 1.",
    tries: [
      "Watch the readout step through the program until M0 holds 10.",
      "Each row of switches is one instruction. Flip some, press Reset, and it runs your program.",
      "Double-click a chip, like ALU 0, to see the gates inside. Escape comes back out.",
    ],
  },
  {
    name: "core",
    href: "/computer/core",
    title: "RISC-V core",
    gates: "25,500 NANDs",
    summary:
      "A real 32-bit processor, the RV32I instruction set, wired from the same gates. Its buses draw as one wire with the number they carry.",
    tries: [
      "Flip Clock four times. x1 in the readout goes up by one: the read switches hold addi x1, x1, 1.",
      "Turn on Fast so each flip settles right away.",
      "Zoom in on a thick wire to read its number, then turn Buses off to see the 32 wires behind it.",
    ],
  },
  {
    name: "doom",
    href: "/computer/doom",
    title: "Doom",
    gates: "the same 25,500",
    summary:
      "Doom, compiled for that core. A software copy of the core plays it at full speed, and the gates can take over at any moment to draw the next frame.",
    tries: [
      "Click the screen to play: arrow keys move, Control fires and Space opens doors.",
      "Pick NAND gates as the CPU. The gates take over and draw the next frame in about five minutes.",
      "Pick Square for a small program the gates run fast enough to watch.",
    ],
  },
];

export function chapterOf(name: ChapterName) {
  const index = chapters.findIndex((chapter) => chapter.name === name);
  return {
    chapter: chapters[index],
    number: index + 1,
    next: chapters[index + 1],
  };
}
