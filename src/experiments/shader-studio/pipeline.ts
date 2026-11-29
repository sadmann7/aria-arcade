import type { ImageCrop } from "@ui-sdk/react/image-cropper";
import type { TreeItemData } from "@ui-sdk/react/tree";

export type TextureId = "plasma-grid" | "circuit-board" | "marble-noise";

export interface TextureAsset {
  id: TextureId;
  label: string;
  width: number;
  height: number;
  src: string;
}

export interface ShaderUniforms {
  primaryColor: string;
  accentColor: string;
  intensity: number;
  blurPx: number;
  contrastPct: number;
  hueShiftDeg: number;
}

export interface ShaderPreset {
  id: string;
  label: string;
  textureId: TextureId;
  uniforms: ShaderUniforms;
  enabledPasses: string[];
  code: string;
}

export interface CompiledShader {
  filterCss: string;
  textureSrc: string;
  uv: { u0: number; v0: number; u1: number; v1: number };
  activeDirectives: string[];
  hasColorGrade: boolean;
  hasScanlines: boolean;
  hasVignette: boolean;
  hasNoise: boolean;
  hasChromatic: boolean;
}

function encodeSvg(svg: string) {
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}

export const TEXTURE_ASSETS: TextureAsset[] = [
  {
    id: "plasma-grid",
    label: "Plasma Grid",
    width: 640,
    height: 400,
    src: encodeSvg(
      `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="400" viewBox="0 0 640 400"><defs><linearGradient id="g1" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#1b0e2e"/><stop offset="50%" stop-color="#ff5fa2"/><stop offset="100%" stop-color="#ffc23d"/></linearGradient><pattern id="p1" width="32" height="32" patternUnits="userSpaceOnUse"><path d="M 32 0 L 0 0 0 32" fill="none" stroke="#ffffff" stroke-opacity="0.28" stroke-width="1.5"/></pattern></defs><rect width="640" height="400" fill="url(#g1)"/><circle cx="200" cy="180" r="140" fill="#38bdf8" fill-opacity="0.45"/><circle cx="460" cy="240" r="150" fill="#a855f7" fill-opacity="0.5"/><rect width="640" height="400" fill="url(#p1)"/></svg>`,
    ),
  },
  {
    id: "circuit-board",
    label: "Circuit Traces",
    width: 640,
    height: 400,
    src: encodeSvg(
      `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="400" viewBox="0 0 640 400"><rect width="640" height="400" fill="#0d1321"/><g stroke="#38bdf8" stroke-width="4" fill="none" opacity="0.8"><path d="M0 80 H180 L220 120 H440 L480 80 H640"/><path d="M0 200 H120 L160 240 H360 L410 190 H640"/><path d="M0 320 H240 L290 270 H520 L560 320 H640"/></g><g fill="#ff5fa2"><circle cx="180" cy="80" r="10"/><circle cx="440" cy="120" r="10"/><circle cx="160" cy="240" r="10"/><circle cx="410" cy="190" r="10"/><circle cx="290" cy="270" r="10"/></g><g fill="#ffc23d"><rect x="260" y="140" width="90" height="60" rx="8"/><rect x="490" y="210" width="70" height="50" rx="8"/></g></svg>`,
    ),
  },
  {
    id: "marble-noise",
    label: "Solar Ribbons",
    width: 640,
    height: 400,
    src: encodeSvg(
      `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="400" viewBox="0 0 640 400"><rect width="640" height="400" fill="#140c1f"/><path d="M-20 90 C120 10 240 190 380 110 C500 40 580 150 660 80 L660 220 C540 290 420 150 280 230 C160 300 60 180 -20 240 Z" fill="#ff5fa2" opacity="0.72"/><path d="M-20 220 C140 140 260 330 420 240 C520 180 600 280 660 210 L660 360 C520 410 380 300 220 360 C100 400 40 320 -20 350 Z" fill="#ffc23d" opacity="0.65"/><circle cx="320" cy="200" r="95" fill="#22d3ee" opacity="0.45"/></svg>`,
    ),
  },
];

export const PASS_TREE: TreeItemData[] = [
  {
    value: "pipeline",
    label: "Render Pipeline",
    children: [
      {
        value: "pass-base",
        label: "Base UV Sampler",
        children: [
          { value: "pass-duotone", label: "Color Grade Uniforms" },
          { value: "pass-bloom", label: "Bloom Glow" },
        ],
      },
      {
        value: "pass-post",
        label: "Post Processing",
        children: [
          { value: "pass-scanlines", label: "CRT Scanlines" },
          { value: "pass-vignette", label: "Optical Vignette" },
          { value: "pass-chromatic", label: "Chromatic Shift" },
        ],
      },
    ],
  },
];

function collectPassValues(items: TreeItemData[]): string[] {
  return items.flatMap((item) => [
    item.value,
    ...collectPassValues(item.children ?? []),
  ]);
}

const PASS_VALUES = new Set(collectPassValues(PASS_TREE));

export function isPassList(value: unknown): value is string[] {
  return (
    Array.isArray(value) &&
    value.every((pass) => typeof pass === "string" && PASS_VALUES.has(pass))
  );
}

export const UNIFORM_TRIGGERS = [
  { value: "u_primary", label: "u_primary", keywords: ["color", "main"] },
  { value: "u_accent", label: "u_accent", keywords: ["color", "secondary"] },
  { value: "u_uv_rect", label: "u_uv_rect", keywords: ["crop", "texture"] },
  {
    value: "u_intensity",
    label: "u_intensity",
    keywords: ["gain", "strength"],
  },
  { value: "u_contrast", label: "u_contrast", keywords: ["grade"] },
];

export const PASS_DIRECTIVES: Record<string, string> = {
  "/scanlines": "pass-scanlines",
  "/vignette": "pass-vignette",
  "/chromatic": "pass-chromatic",
};

export const SNIPPET_TRIGGERS = [
  { value: "noise", label: "noise", keywords: ["grain", "film"] },
  { value: "scanlines", label: "scanlines", keywords: ["crt", "retro"] },
  { value: "vignette", label: "vignette", keywords: ["edge", "lens"] },
  { value: "chromatic", label: "chromatic", keywords: ["rgb", "aberration"] },
  { value: "invert", label: "invert", keywords: ["negative"] },
  { value: "sepia", label: "sepia", keywords: ["warm", "vintage"] },
];

export const SHADER_PRESETS: ShaderPreset[] = [
  {
    id: "synthwave-crt",
    label: "Synthwave CRT",
    textureId: "plasma-grid",
    uniforms: {
      primaryColor: "#ff5fa2",
      accentColor: "#ffc23d",
      intensity: 72,
      blurPx: 1,
      contrastPct: 128,
      hueShiftDeg: 0,
    },
    enabledPasses: [
      "pass-duotone",
      "pass-bloom",
      "pass-scanlines",
      "pass-vignette",
    ],
    code: "// Shader pass graph\nmix(@u_primary, @u_accent, @u_intensity)\nsample(@u_uv_rect)\n/scanlines\n/vignette",
  },
  {
    id: "cyber-circuit",
    label: "Cyber Circuit",
    textureId: "circuit-board",
    uniforms: {
      primaryColor: "#38bdf8",
      accentColor: "#a855f7",
      intensity: 85,
      blurPx: 0,
      contrastPct: 145,
      hueShiftDeg: 24,
    },
    enabledPasses: ["pass-duotone", "pass-chromatic", "pass-scanlines"],
    code: "// Circuit glow pass\nmix(@u_primary, @u_accent, @u_intensity)\nsample(@u_uv_rect)\n/chromatic\n/noise",
  },
  {
    id: "solar-bloom",
    label: "Solar Bloom",
    textureId: "marble-noise",
    uniforms: {
      primaryColor: "#f97316",
      accentColor: "#22d3ee",
      intensity: 64,
      blurPx: 2,
      contrastPct: 118,
      hueShiftDeg: -16,
    },
    enabledPasses: ["pass-duotone", "pass-bloom", "pass-vignette"],
    code: "// Soft bloom grade\nmix(@u_primary, @u_accent, @u_intensity)\nsample(@u_uv_rect)\n/vignette\n/noise",
  },
];

export function presetConfirm(preset: ShaderPreset) {
  return `Replaces your texture, uniforms, passes and shader code with the ${preset.label} preset`;
}

export const DEFAULT_CROP: Required<ImageCrop> = {
  x: 64,
  y: 40,
  width: 512,
  height: 320,
  rotation: 0,
  flipX: false,
  flipY: false,
};

export function getTextureAsset(id: TextureId): TextureAsset {
  return (
    TEXTURE_ASSETS.find((asset) => asset.id === id) ?? {
      id: "plasma-grid",
      label: "Plasma Grid",
      width: 640,
      height: 400,
      src: "",
    }
  );
}

function orientTexture(texture: TextureAsset, crop: ImageCrop) {
  const { width, height } = texture;
  const turns = ((((crop.rotation ?? 0) / 90) % 4) + 4) % 4;
  const isSideways = turns % 2 === 1;
  const shownWidth = isSideways ? height : width;
  const shownHeight = isSideways ? width : height;
  if (turns === 0 && !crop.flipX && !crop.flipY) {
    return { src: texture.src, width, height };
  }
  const rotate = [
    "",
    `translate(${height} 0) rotate(90)`,
    `translate(${width} ${height}) rotate(180)`,
    `translate(0 ${width}) rotate(270)`,
  ][turns];
  const flip = [
    crop.flipX ? `translate(${shownWidth} 0) scale(-1 1)` : "",
    crop.flipY ? `translate(0 ${shownHeight}) scale(1 -1)` : "",
  ].join(" ");
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${shownWidth}" height="${shownHeight}"><image href="${texture.src}" width="${width}" height="${height}" transform="${flip} ${rotate}"/></svg>`;
  return { src: encodeSvg(svg), width: shownWidth, height: shownHeight };
}

export function compileShaderPipeline(
  uniforms: ShaderUniforms,
  enabledPasses: string[],
  code: string,
  crop: ImageCrop | null,
  texture: TextureAsset,
): CompiledShader {
  const passSet = new Set(enabledPasses);
  const lowerCode = code.toLowerCase();
  const activeDirectives: string[] = [];

  const filters: string[] = [];
  if (passSet.has("pass-duotone")) {
    filters.push(`saturate(${(0.75 + uniforms.intensity / 80).toFixed(2)})`);
  }
  filters.push(`contrast(${uniforms.contrastPct}%)`);
  if (uniforms.hueShiftDeg !== 0) {
    filters.push(`hue-rotate(${uniforms.hueShiftDeg}deg)`);
  }
  if (passSet.has("pass-bloom") && uniforms.blurPx > 0) {
    filters.push(`blur(${(uniforms.blurPx * 0.45).toFixed(1)}px)`);
    activeDirectives.push("bloom");
  }
  if (lowerCode.includes("/invert")) {
    filters.push("invert(0.88)");
    activeDirectives.push("/invert");
  }
  if (lowerCode.includes("/sepia")) {
    filters.push("sepia(0.75)");
    activeDirectives.push("/sepia");
  }

  const hasColorGrade = passSet.has("pass-duotone");
  const hasScanlines = passSet.has("pass-scanlines");
  const hasVignette = passSet.has("pass-vignette");
  const hasNoise = lowerCode.includes("/noise");
  const hasChromatic = passSet.has("pass-chromatic");

  if (hasScanlines) activeDirectives.push("/scanlines");
  if (hasVignette) activeDirectives.push("/vignette");
  if (hasNoise) activeDirectives.push("/noise");
  if (hasChromatic) activeDirectives.push("/chromatic");

  const activeCrop = crop ?? DEFAULT_CROP;
  const shown = orientTexture(texture, activeCrop);
  const safeW = Math.max(1, shown.width);
  const safeH = Math.max(1, shown.height);
  const u0 = Number(Math.max(0, Math.min(1, activeCrop.x / safeW)).toFixed(3));
  const v0 = Number(Math.max(0, Math.min(1, activeCrop.y / safeH)).toFixed(3));
  const u1 = Number(
    Math.max(
      u0,
      Math.min(1, (activeCrop.x + activeCrop.width) / safeW),
    ).toFixed(3),
  );
  const v1 = Number(
    Math.max(
      v0,
      Math.min(1, (activeCrop.y + activeCrop.height) / safeH),
    ).toFixed(3),
  );

  return {
    filterCss: filters.join(" "),
    textureSrc: shown.src,
    uv: { u0, v0, u1, v1 },
    activeDirectives,
    hasColorGrade,
    hasScanlines,
    hasVignette,
    hasNoise,
    hasChromatic,
  };
}
