export interface Experiment {
  slug: string;
  title: string;
  description: string;
}

export const experiments: Experiment[] = [
  {
    slug: "agent-advance",
    title: "Agent Advance",
    description:
      "A Game Boy Advance an agent plays through UI SDK. It reads the screen as text and presses buttons, one frame-stepped move at a time.",
  },
  {
    slug: "calendar-snake",
    title: "Calendar Snake",
    description:
      "Snake played in a calendar. The head is the focused date, the body is the selection, and meetings get in the way.",
  },
  {
    slug: "chiptune-daw",
    title: "Chiptune DAW",
    description:
      "Browser beatmaker and 8-bit synth. Arrange tracks on a Waterfall, punch 16-step drums, sculpt ADSR and EQ, and let an AI agent jam through the controls.",
  },
  {
    slug: "computer",
    title: "Computer",
    description:
      "A computer built from NAND gates, wired up in the browser: a 4-bit adder, a clock and register, a CPU, then a RISC-V core that runs Doom.",
  },
  {
    slug: "containment-breach",
    title: "Containment Breach",
    description:
      "Fight an adversarial createAgent AI over the same live reactor controls using data-agent-hidden stealth, redacted OTP codes, firewall confirm gates and details.cancel().",
  },
  {
    slug: "doom-grid",
    title: "Doom grid",
    description:
      "Play Freedoom drawn into a UI SDK grid, one cell per pixel, and see what each resolution costs.",
  },
  {
    slug: "find-dungeon",
    title: "Ctrl+F Dungeon",
    description:
      "500 sealed accordion rooms where Ctrl+F (beforematch) is your torch, greedy searches wake Mimics, and a reorderable Tree is your loot satchel.",
  },
  {
    slug: "infinite-combobox",
    title: "Infinite combobox",
    description:
      "Every option opens another combobox, 400 layers deep. Escape climbs back up one at a time.",
  },
  {
    slug: "linux-grid",
    title: "Linux Grid",
    description:
      "Boot real x86 Linux in a virtualized ARIA grid. Drag-select kernel output with cellsToText and tile movable Dialog windows on an infinite canvas.",
  },
  {
    slug: "menu-tetris",
    title: "Menu Tetris",
    description:
      "Tetris with toolbars, menubars and tab lists for pieces. A full row only clears once you arrow through every cell in it.",
  },
  {
    slug: "motion-editor",
    title: "Motion Editor",
    description:
      "Animate SVG compositions with a Waterfall keyframe tracklist, Timeline scene markers, an Image Cropper camera viewport, and a Drawer easing shelf.",
  },
  {
    slug: "popover-hell",
    title: "Popover Bullet Hell",
    description:
      "Bullet hell where your ship is document.activeElement moving via spatialMove(), every bullet is a top-layer Popover on a moving anchor, and Game Over is a modal AlertDialog.",
  },
  {
    slug: "shader-studio",
    title: "Shader Studio",
    description:
      "Compose procedural CSS filter shaders with 2D Color Pickers, sample UV regions with Image Cropper, toggle passes in a Tree, and edit with Trigger Menu and Command.",
  },
  {
    slug: "slider-3d",
    title: "Slider 3D",
    description:
      "A real-time 3D raycaster rendered purely in vertical range Sliders — grab any wall's ceiling or floor thumb to crush crimson vaults open and walk through.",
  },
  {
    slug: "time-loop",
    title: "Time-Loop Ghost Co-op",
    description:
      "Cooperate with past selves replayed on real controls by agent.act(), edit Ghost spans on a Waterfall with Undo, and unlock four temporal puzzle vaults.",
  },
  {
    slug: "trace-workbench",
    title: "Trace Workbench",
    description:
      "Inspect OpenTelemetry spans and HAR requests on a Waterfall, filter with Token Input chips, explore payloads in a Tree, and tail live logs.",
  },
];
