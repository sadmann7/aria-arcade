const hues = [
  { below: 15, name: "red" },
  { below: 40, name: "orange" },
  { below: 65, name: "yellow" },
  { below: 165, name: "green" },
  { below: 195, name: "cyan" },
  { below: 255, name: "blue" },
  { below: 290, name: "purple" },
  { below: 345, name: "pink" },
  { below: 360, name: "red" },
];

function hueOf(r: number, g: number, b: number, max: number, range: number) {
  const hue =
    max === r
      ? ((g - b) / range) % 6
      : max === g
        ? (b - r) / range + 2
        : (r - g) / range + 4;
  return (hue * 60 + 360) % 360;
}

export function colorName(color: number) {
  const r = (color >> 16) & 0xff;
  const g = (color >> 8) & 0xff;
  const b = color & 0xff;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const range = max - min;
  const lightness = (max + min) / 510;
  if (max < 24) return "black";
  if (range < 24 || range / (255 - Math.abs(max + min - 255)) < 0.15) {
    if (lightness < 0.3) return "dark grey";
    if (lightness < 0.6) return "grey";
    if (lightness < 0.9) return "light grey";
    return "white";
  }
  const hue = hueOf(r, g, b, max, range);
  const name = hues.find((entry) => hue < entry.below)?.name ?? "red";
  if ((name === "orange" || name === "yellow") && lightness < 0.4) {
    return lightness < 0.2 ? "dark brown" : "brown";
  }
  if (lightness < 0.25) return `dark ${name}`;
  if (lightness > 0.75) return `light ${name}`;
  return name;
}
