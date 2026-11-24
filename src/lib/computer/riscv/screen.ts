import {
  type Devices,
  screenHeight,
  screenOffset,
  screenWidth,
} from "@/lib/riscv/devices";

// The box around every pixel that isn't palette index 0, and how many of
// them there are, for tests of programs that draw on the screen.
export function drawnBox(devices: Devices) {
  let left = screenWidth;
  let top = screenHeight;
  let right = -1;
  let bottom = -1;
  let pixels = 0;
  const colors = new Set<number>();
  for (let y = 0; y < screenHeight; y++) {
    for (let x = 0; x < screenWidth; x++) {
      const color = devices.io[screenOffset + y * screenWidth + x] ?? 0;
      if (!color) continue;
      pixels++;
      colors.add(color);
      left = Math.min(left, x);
      right = Math.max(right, x);
      top = Math.min(top, y);
      bottom = Math.max(bottom, y);
    }
  }
  return {
    x: left,
    y: top,
    width: right - left + 1,
    height: bottom - top + 1,
    pixels,
    colors: [...colors],
  };
}
