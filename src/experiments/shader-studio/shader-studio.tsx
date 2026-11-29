"use client";

import { createAgent, registerTools } from "@ui-sdk/react/agent";
import { Button } from "@ui-sdk/react/button";
import {
  ColorPicker,
  ColorPickerArea,
  ColorPickerAreaThumb,
  ColorPickerInput,
  ColorPickerSlider,
  ColorPickerSliderThumb,
  ColorPickerSwatch,
  ColorPickerSwatches,
  ColorPickerSwatchItem,
} from "@ui-sdk/react/color-picker";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandGroupLabel,
  CommandInput,
  CommandItem,
  CommandList,
  CommandPage,
  createCommandController,
} from "@ui-sdk/react/command";
import {
  Dialog,
  DialogBackdrop,
  DialogContent,
  DialogShortcut,
  DialogTitle,
  DialogTrigger,
} from "@ui-sdk/react/dialog";
import { Field, FieldControl, FieldLabel } from "@ui-sdk/react/field";
import {
  type ImageCrop,
  ImageCropper,
  ImageCropperFlip,
  ImageCropperGrid,
  ImageCropperHandle,
  ImageCropperImage,
  ImageCropperRotate,
  ImageCropperSelection,
  ImageCropperViewport,
  ImageCropperZoom,
} from "@ui-sdk/react/image-cropper";
import {
  Resizable,
  ResizableHandle,
  ResizablePanel,
} from "@ui-sdk/react/resizable";
import {
  Slider,
  SliderControl,
  SliderIndicator,
  SliderThumb,
  SliderTrack,
  SliderValue,
} from "@ui-sdk/react/slider";
import {
  Tree,
  TreeGroup,
  TreeItem,
  TreeItemCheckbox,
  type TreeItemData,
  TreeItemIndicator,
  TreeItemLabel,
} from "@ui-sdk/react/tree";
import {
  type TriggerDefinition,
  TriggerMenu,
  TriggerMenuContent,
  type TriggerMenuDataItem,
  TriggerMenuEmpty,
  TriggerMenuInput,
  TriggerMenuItem,
  TriggerMenuList,
} from "@ui-sdk/react/trigger-menu";
import Link from "next/link";
import * as React from "react";

import {
  compileShaderPipeline,
  DEFAULT_CROP,
  getTextureAsset,
  PASS_TREE,
  SHADER_PRESETS,
  type ShaderPreset,
  type ShaderUniforms,
  SNIPPET_TRIGGERS,
  TEXTURE_ASSETS,
  type TextureId,
  UNIFORM_TRIGGERS,
} from "./pipeline";

const SWATCH_PALETTE = [
  "#ff5fa2",
  "#ffc23d",
  "#38bdf8",
  "#a855f7",
  "#22d3ee",
  "#f97316",
  "#34d399",
  "#f43f5e",
];

const CROP_HANDLES = ["nw", "ne", "se", "sw"] as const;

const EDITOR_TRIGGERS: TriggerDefinition[] = [
  { char: "@", type: "uniform", items: UNIFORM_TRIGGERS },
  { char: "/", type: "snippet", items: SNIPPET_TRIGGERS },
];

const KEY_HINTS = [
  { key: "Command K", cap: "⌘K", hint: "Effect palette" },
  { key: "At sign", cap: "@", hint: "Insert uniform" },
  { key: "Slash", cap: "/", hint: "Insert effect" },
  { key: "R", cap: "R", hint: "Rotate UV crop" },
];

const INITIAL_PRESET: ShaderPreset = SHADER_PRESETS[0] ?? {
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
};

function PassTreeNodes({ items }: { items: TreeItemData[] }) {
  return items.map((item) => (
    <TreeItem key={item.value} value={item.value} className="select-none">
      <TreeItemLabel className="flex items-center gap-1.5 rounded-[6px] px-2 py-1 font-ui text-xs text-foreground hover:bg-white/6 data-selected:bg-primary/20">
        {item.children ? (
          <TreeItemIndicator className="inline-flex size-4 shrink-0 items-center justify-center text-muted-foreground transition-transform data-expanded:rotate-90">
            <span aria-hidden="true">▸</span>
          </TreeItemIndicator>
        ) : (
          <span aria-hidden="true" className="inline-block w-4 shrink-0" />
        )}
        <TreeItemCheckbox className="grid size-3.5 shrink-0 place-items-center rounded-[4px] border border-white/30 bg-background data-checked:border-primary data-checked:bg-primary data-mixed:border-accent data-mixed:bg-accent/50" />
        <span className="truncate">{item.label}</span>
      </TreeItemLabel>
      {item.children && (
        <TreeGroup className="ml-3 border-l border-divider pl-1.5">
          <PassTreeNodes items={item.children} />
        </TreeGroup>
      )}
    </TreeItem>
  ));
}

export function ShaderStudio() {
  const [textureId, setTextureId] = React.useState<TextureId>(
    INITIAL_PRESET.textureId,
  );
  const [uniforms, setUniforms] = React.useState<ShaderUniforms>(
    INITIAL_PRESET.uniforms,
  );
  const [enabledPasses, setEnabledPasses] = React.useState<string[]>(
    INITIAL_PRESET.enabledPasses,
  );
  const [expandedPasses, setExpandedPasses] = React.useState<string[]>([
    "pipeline",
    "pass-base",
    "pass-post",
  ]);
  const [crop, setCrop] = React.useState<ImageCrop>(DEFAULT_CROP);
  const [code, setCode] = React.useState(INITIAL_PRESET.code);
  const editorRef = React.useRef<HTMLTextAreaElement | null>(null);

  const [paletteOpen, setPaletteOpen] = React.useState(false);
  const [commandPages, setCommandPages] = React.useState<string[]>([]);
  const [commandController] = React.useState(createCommandController);
  const [lastAction, setLastAction] = React.useState(
    `Loaded preset ${INITIAL_PRESET.label}`,
  );

  React.useEffect(() => {
    const agent = createAgent();
    if (typeof window !== "undefined") {
      Object.assign(window, { shaderAgent: agent });
    }
    return registerTools(agent, { allow: () => true });
  }, []);

  const texture = getTextureAsset(textureId);
  const compiled = React.useMemo(
    () =>
      compileShaderPipeline(
        uniforms,
        enabledPasses,
        code,
        crop,
        texture.width,
        texture.height,
      ),
    [uniforms, enabledPasses, code, crop, texture.width, texture.height],
  );

  function applyPreset(preset: ShaderPreset) {
    setTextureId(preset.textureId);
    setUniforms(preset.uniforms);
    setEnabledPasses(preset.enabledPasses);
    setCode(preset.code);
    if (editorRef.current) editorRef.current.value = preset.code;
    setLastAction(`Applied preset ${preset.label}`);
  }

  function appendDirective(snippet: string) {
    setCode((current) => {
      const next = current.includes(snippet)
        ? current
        : `${current.trimEnd()}\n${snippet}`;
      if (editorRef.current) editorRef.current.value = next;
      return next;
    });
    setLastAction(`Inserted ${snippet}`);
  }

  function handleCommandAction(value: string) {
    if (value === "back") {
      commandController.pop();
      return;
    }
    if (value.startsWith("preset:")) {
      const targetId = value.slice("preset:".length);
      const found = SHADER_PRESETS.find((item) => item.id === targetId);
      if (found) applyPreset(found);
      setPaletteOpen(false);
      setCommandPages([]);
      return;
    }
    if (value.startsWith("effect:")) {
      const directive = `/${value.slice("effect:".length)}`;
      appendDirective(directive);
      setPaletteOpen(false);
      setCommandPages([]);
      return;
    }
    if (value.startsWith("texture:")) {
      const nextTexture = value.slice("texture:".length) as TextureId;
      setTextureId(nextTexture);
      setLastAction(`Loaded texture ${nextTexture}`);
      setPaletteOpen(false);
      setCommandPages([]);
    }
  }

  const uvScaleX = 1 / Math.max(0.15, compiled.uv.u1 - compiled.uv.u0);
  const uvScaleY = 1 / Math.max(0.15, compiled.uv.v1 - compiled.uv.v0);

  return (
    <main className="relative isolate flex min-h-dvh flex-col gap-3.5 overflow-x-clip px-4 pt-4 pb-5 sm:px-6 lg:h-dvh lg:min-h-[46rem]">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-44 left-1/3 -z-10 h-[460px] w-[640px] max-w-full rounded-full bg-violet-500/16 blur-[150px]"
      />

      <header className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex min-w-0 items-center gap-3">
          <Link
            href="/"
            aria-label="All experiments"
            className="silk-glass grid size-10 shrink-0 place-items-center rounded-full text-foreground hover:bg-white/10"
          >
            <svg aria-hidden="true" viewBox="0 0 24 24" className="size-[18px]">
              <path
                d="M15 6l-6 6 6 6"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </Link>
          <div className="min-w-0">
            <h1 className="font-ui text-lg leading-6 font-semibold tracking-[-0.01em]">
              Shader Studio
            </h1>
            <p className="font-ui text-xs leading-4 text-muted-foreground">
              2D Color Picker uniforms, Image Cropper UV sampling, Tree pass
              graph, Trigger Menu editor &amp; multi-page Command palette
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Dialog
            open={paletteOpen}
            onOpenChange={(next) => {
              setPaletteOpen(next);
              if (!next) setCommandPages([]);
            }}
          >
            <DialogTrigger
              shortcut="mod+k"
              className="silk-glass flex items-center gap-2 rounded-full px-3.5 py-2 font-ui text-xs font-semibold text-foreground hover:bg-white/10"
            >
              <span>Effect palette</span>
              <DialogShortcut className="silk-keycap h-5 min-w-5 px-1.5 text-[10px]" />
            </DialogTrigger>
            <DialogBackdrop className="fixed inset-0 z-40 bg-black/60 backdrop-blur-xs" />
            <DialogContent
              keepMounted
              className="silk-popup fixed top-1/2 left-1/2 z-50 w-[min(460px,calc(100vw-2rem))] -translate-1/2 p-3 text-foreground"
            >
              <DialogTitle className="mb-2 font-ui text-sm font-semibold text-foreground">
                Shader Effect Palette
              </DialogTitle>
              <Command
                controller={commandController}
                pages={commandPages}
                onPagesChange={setCommandPages}
                onAction={handleCommandAction}
                className="flex flex-col gap-2"
              >
                {commandPages.length > 0 && (
                  <div className="flex items-center gap-1.5">
                    {commandPages.map((page) => (
                      <span
                        key={page}
                        className="rounded-full bg-primary/20 px-2 py-0.5 font-mono text-[10px] text-primary uppercase"
                      >
                        {page}
                      </span>
                    ))}
                  </div>
                )}
                <CommandInput
                  aria-label="Search shader commands"
                  placeholder={
                    commandPages.length > 0
                      ? "Filter page items… (Backspace to go back)"
                      : "Search presets, effects, or textures…"
                  }
                  className="w-full rounded-control border border-border bg-background/80 px-3 py-2 font-mono text-xs text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring"
                />
                <CommandEmpty className="py-4 text-center font-mono text-xs text-muted-foreground">
                  No matching shader commands.
                </CommandEmpty>
                <CommandList className="max-h-64 overflow-y-auto">
                  <CommandPage>
                    <CommandGroup>
                      <CommandGroupLabel className="px-2 py-1 font-mono text-[10px] text-muted-foreground uppercase">
                        Browse Pages
                      </CommandGroupLabel>
                      <CommandItem
                        value="open-presets"
                        page="presets"
                        className="flex items-center justify-between rounded-[8px] px-2.5 py-2 font-ui text-xs text-foreground data-highlighted:bg-primary/20"
                      >
                        <span>Load shader preset…</span>
                        <span
                          aria-hidden="true"
                          className="text-muted-foreground"
                        >
                          →
                        </span>
                      </CommandItem>
                      <CommandItem
                        value="open-effects"
                        page="effects"
                        className="flex items-center justify-between rounded-[8px] px-2.5 py-2 font-ui text-xs text-foreground data-highlighted:bg-primary/20"
                      >
                        <span>Insert filter effect…</span>
                        <span
                          aria-hidden="true"
                          className="text-muted-foreground"
                        >
                          →
                        </span>
                      </CommandItem>
                      <CommandItem
                        value="open-textures"
                        page="textures"
                        className="flex items-center justify-between rounded-[8px] px-2.5 py-2 font-ui text-xs text-foreground data-highlighted:bg-primary/20"
                      >
                        <span>Switch source texture…</span>
                        <span
                          aria-hidden="true"
                          className="text-muted-foreground"
                        >
                          →
                        </span>
                      </CommandItem>
                    </CommandGroup>
                  </CommandPage>

                  <CommandPage value="presets">
                    {SHADER_PRESETS.map((preset) => (
                      <CommandItem
                        key={preset.id}
                        value={`preset:${preset.id}`}
                        className="rounded-[8px] px-2.5 py-2 font-ui text-xs text-foreground data-highlighted:bg-primary/20"
                      >
                        {preset.label}
                      </CommandItem>
                    ))}
                  </CommandPage>

                  <CommandPage value="effects">
                    {SNIPPET_TRIGGERS.map((snippet) => (
                      <CommandItem
                        key={snippet.value}
                        value={`effect:${snippet.value}`}
                        keywords={snippet.keywords}
                        className="rounded-[8px] px-2.5 py-2 font-mono text-xs text-foreground data-highlighted:bg-primary/20"
                      >
                        /{snippet.label}
                      </CommandItem>
                    ))}
                  </CommandPage>

                  <CommandPage value="textures">
                    {TEXTURE_ASSETS.map((asset) => (
                      <CommandItem
                        key={asset.id}
                        value={`texture:${asset.id}`}
                        className="rounded-[8px] px-2.5 py-2 font-ui text-xs text-foreground data-highlighted:bg-primary/20"
                      >
                        {asset.label}
                      </CommandItem>
                    ))}
                  </CommandPage>

                  {commandPages.length > 0 && (
                    <CommandItem
                      value="back"
                      className="mt-1 rounded-[8px] border-t border-divider px-2.5 py-2 font-ui text-xs text-muted-foreground data-highlighted:bg-white/10 data-highlighted:text-foreground"
                    >
                      ← Back to root
                    </CommandItem>
                  )}
                </CommandList>
              </Command>
            </DialogContent>
          </Dialog>

          <dl className="silk-glass flex items-center rounded-full px-1.5 py-1.5">
            <div className="flex items-baseline gap-1.5 px-3">
              <dt className="font-ui text-xs text-muted-foreground">Passes</dt>
              <dd className="font-mono text-sm font-semibold text-foreground tabular-nums">
                {enabledPasses.length}
              </dd>
            </div>
            <div className="flex items-baseline gap-1.5 border-l border-white/10 px-3">
              <dt className="font-ui text-xs text-muted-foreground">UV</dt>
              <dd className="font-mono text-xs font-semibold text-accent tabular-nums">
                {compiled.uv.u0.toFixed(2)},{compiled.uv.v0.toFixed(2)}
              </dd>
            </div>
          </dl>
        </div>
      </header>

      <div className="silk-stage flex min-h-0 flex-1 flex-col overflow-hidden rounded-stage p-3">
        <Resizable
          aria-label="Shader studio workspace"
          defaultLayout={[27, 45, 28]}
          className="flex min-h-0 flex-1 gap-2"
        >
          <ResizablePanel
            id="shader-left"
            minSize={20}
            className="silk-glass flex min-h-0 flex-col gap-3 overflow-y-auto rounded-card p-3"
          >
            <div className="flex flex-col gap-1.5">
              <h2 className="font-ui text-sm font-semibold text-foreground">
                Pass Hierarchy
              </h2>
              <Tree
                aria-label="Render pass hierarchy"
                items={PASS_TREE}
                checkable
                mode="none"
                checkStrategy="leaf"
                checked={enabledPasses}
                onCheckedChange={setEnabledPasses}
                expanded={expandedPasses}
                onExpandedChange={setExpandedPasses}
                className="flex flex-col gap-0.5"
              >
                <PassTreeNodes items={PASS_TREE} />
              </Tree>
            </div>

            <div className="flex flex-col gap-2 border-t border-divider pt-2.5">
              <div className="flex items-center justify-between">
                <h2 className="font-ui text-sm font-semibold text-foreground">
                  UV Texture Sampler
                </h2>
                <span className="font-mono text-[10px] text-muted-foreground">
                  {texture.label}
                </span>
              </div>

              <ImageCropper
                aria-label="Texture UV sampler"
                src={texture.src}
                crop={crop}
                onCropChange={setCrop}
                minWidth={80}
                minHeight={60}
                maxZoom={4}
                className="flex flex-col gap-2"
              >
                <ImageCropperViewport className="relative h-36 w-full overflow-hidden rounded-[10px] border border-border bg-background">
                  <ImageCropperImage alt={`${texture.label} source texture`} />
                  <ImageCropperSelection className="border-2 border-primary shadow-[0_0_0_9999px_#0b0a0d99]">
                    <ImageCropperGrid className="size-full border border-white/20 opacity-0 data-dragging:opacity-100" />
                  </ImageCropperSelection>
                  {CROP_HANDLES.map((position) => (
                    <ImageCropperHandle
                      key={position}
                      position={position}
                      className="size-3 -translate-1/2 rounded-full border border-background bg-accent"
                    />
                  ))}
                </ImageCropperViewport>

                <div className="flex items-center gap-2">
                  <ImageCropperZoom
                    aria-label="UV sampler zoom"
                    className="h-1.5 flex-1 accent-primary"
                  />
                  <ImageCropperRotate className="rounded-control border border-border bg-white/5 px-2 py-1 font-ui text-[11px] text-foreground hover:bg-white/10">
                    Rotate UV
                  </ImageCropperRotate>
                  <ImageCropperFlip className="rounded-control border border-border bg-white/5 px-2 py-1 font-ui text-[11px] text-foreground hover:bg-white/10">
                    Flip UV
                  </ImageCropperFlip>
                </div>
              </ImageCropper>

              <p className="font-mono text-[11px] text-secondary-foreground tabular-nums">
                u: [{compiled.uv.u0.toFixed(2)}, {compiled.uv.u1.toFixed(2)}] ·
                v: [{compiled.uv.v0.toFixed(2)}, {compiled.uv.v1.toFixed(2)}]
              </p>
            </div>
          </ResizablePanel>

          <ResizableHandle
            aria-label="Resize preview stage"
            className="flex w-2 shrink-0 cursor-col-resize items-center justify-center rounded-full bg-white/5 hover:bg-primary/40 data-dragging:bg-primary"
          >
            <span
              aria-hidden="true"
              className="h-8 w-0.5 rounded-full bg-white/30"
            />
          </ResizableHandle>

          <ResizablePanel
            id="shader-center"
            minSize={30}
            className="silk-glass flex min-h-0 flex-col gap-3 overflow-hidden rounded-card p-3"
          >
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="font-ui text-sm font-semibold text-foreground">
                  Live Shader Output
                </h2>
                <p
                  role="status"
                  aria-live="polite"
                  className="font-mono text-[11px] text-muted-foreground"
                >
                  {lastAction}
                </p>
              </div>
              <div className="flex items-center gap-1.5">
                {SHADER_PRESETS.map((preset) => (
                  <Button
                    key={preset.id}
                    onClick={() => applyPreset(preset)}
                    className="rounded-control border border-border bg-white/5 px-2 py-1 font-ui text-[11px] text-foreground hover:bg-white/10"
                  >
                    {preset.label}
                  </Button>
                ))}
              </div>
            </div>

            <div
              aria-label="Rendered shader preview"
              className="relative min-h-[180px] flex-1 overflow-hidden rounded-card border border-border bg-background"
            >
              <div
                aria-hidden="true"
                className="absolute inset-0 bg-cover bg-no-repeat transition-[filter,transform] duration-150"
                style={{
                  backgroundImage: `url("${texture.src}")`,
                  backgroundPosition: `${compiled.uv.u0 * 100}% ${compiled.uv.v0 * 100}%`,
                  transform: `scale(${uvScaleX.toFixed(2)}, ${uvScaleY.toFixed(2)})`,
                  transformOrigin: "top left",
                  filter: compiled.filterCss,
                }}
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 mix-blend-color"
                style={{
                  backgroundImage: `linear-gradient(135deg, ${uniforms.primaryColor}, ${uniforms.accentColor})`,
                  opacity: uniforms.intensity / 120,
                }}
              />
              {compiled.hasChromatic && (
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 opacity-40 mix-blend-screen"
                  style={{
                    boxShadow: `inset 8px 0 24px ${uniforms.primaryColor}, inset -8px 0 24px ${uniforms.accentColor}`,
                  }}
                />
              )}
              {compiled.hasScanlines && (
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 opacity-45"
                  style={{
                    backgroundImage:
                      "repeating-linear-gradient(0deg, #00000080 0px, #00000080 2px, transparent 2px, transparent 5px)",
                  }}
                />
              )}
              {compiled.hasNoise && (
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 opacity-25"
                  style={{
                    backgroundImage:
                      "radial-gradient(#ffffff66 1px, transparent 0)",
                    backgroundSize: "6px 6px",
                  }}
                />
              )}
              {compiled.hasVignette && (
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0"
                  style={{
                    backgroundImage:
                      "radial-gradient(circle, transparent 42%, #0b0a0de6 100%)",
                  }}
                />
              )}

              <div className="absolute right-2.5 bottom-2.5 flex flex-wrap gap-1.5">
                {compiled.activeDirectives.map((directive) => (
                  <span
                    key={directive}
                    className="rounded-full bg-background/85 px-2 py-0.5 font-mono text-[10px] text-accent"
                  >
                    {directive}
                  </span>
                ))}
              </div>
            </div>

            <div className="flex flex-col gap-1.5">
              <TriggerMenu
                triggers={EDITOR_TRIGGERS}
                onSelect={(value, details) =>
                  setLastAction(`Inserted ${details.trigger}${value}`)
                }
              >
                <Field className="flex flex-col gap-1">
                  <div className="flex items-center justify-between">
                    <FieldLabel className="silk-label">
                      Shader code editor
                    </FieldLabel>
                    <span className="font-mono text-[10px] text-muted-foreground">
                      Type @uniform or /effect
                    </span>
                  </div>
                  <FieldControl
                    render={
                      <TriggerMenuInput
                        ref={editorRef}
                        defaultValue={INITIAL_PRESET.code}
                        onInput={(event) => setCode(event.currentTarget.value)}
                        rows={4}
                        className="w-full resize-none rounded-control border border-border bg-background/80 p-2.5 font-mono text-xs leading-5 text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      />
                    }
                  />
                </Field>
                <TriggerMenuContent className="silk-popup z-50 min-w-44 p-1">
                  <TriggerMenuEmpty className="px-2 py-1.5 font-mono text-xs text-muted-foreground">
                    No matching symbol
                  </TriggerMenuEmpty>
                  <TriggerMenuList>
                    {(state) =>
                      (state.items as TriggerMenuDataItem[]).map((item) => (
                        <TriggerMenuItem
                          key={item.value}
                          value={item.value}
                          label={item.label}
                          className="rounded-[8px] px-2.5 py-1.5 font-mono text-xs text-foreground data-highlighted:bg-primary/20"
                        >
                          {item.label}
                        </TriggerMenuItem>
                      ))
                    }
                  </TriggerMenuList>
                </TriggerMenuContent>
              </TriggerMenu>
            </div>
          </ResizablePanel>

          <ResizableHandle
            aria-label="Resize uniforms rack"
            className="flex w-2 shrink-0 cursor-col-resize items-center justify-center rounded-full bg-white/5 hover:bg-primary/40 data-dragging:bg-primary"
          >
            <span
              aria-hidden="true"
              className="h-8 w-0.5 rounded-full bg-white/30"
            />
          </ResizableHandle>

          <ResizablePanel
            id="shader-right"
            minSize={22}
            className="silk-glass flex min-h-0 flex-col gap-3 overflow-y-auto rounded-card p-3"
          >
            <h2 className="font-ui text-sm font-semibold text-foreground">
              Uniforms &amp; Palette
            </h2>

            <ColorPicker
              aria-label="Primary uniform"
              value={uniforms.primaryColor}
              onValueChange={(next) =>
                setUniforms((current) => ({ ...current, primaryColor: next }))
              }
              className="flex flex-col gap-2"
            >
              <div className="flex items-center justify-between">
                <span className="silk-label">Primary uniform</span>
                <div className="flex items-center gap-1.5">
                  <ColorPickerSwatch
                    aria-label="Primary swatch preview"
                    className="size-4 rounded-[4px] border border-white/25 [background:var(--color-picker-color)]"
                  />
                  <ColorPickerInput
                    aria-label="Primary color hex"
                    className="w-24 rounded-[6px] border border-border bg-background px-2 py-0.5 font-mono text-xs text-foreground"
                  />
                </div>
              </div>
              <ColorPickerArea className="relative h-28 w-full overflow-hidden rounded-[10px] border border-border [background:var(--color-area-background)]">
                <ColorPickerAreaThumb className="size-4 -translate-1/2 rounded-full border-2 border-foreground shadow [background:var(--color-picker-color)]" />
              </ColorPickerArea>
              <ColorPickerSlider
                channel="hue"
                className="relative h-3.5 w-full rounded-full border border-border [background:var(--color-slider-background)]"
              >
                <ColorPickerSliderThumb className="top-1/2 size-4 -translate-1/2 rounded-full border-2 border-background bg-foreground shadow" />
              </ColorPickerSlider>
              <ColorPickerSwatches
                aria-label="Primary preset swatches"
                className="flex flex-wrap gap-1.5"
              >
                {SWATCH_PALETTE.map((swatch) => (
                  <ColorPickerSwatchItem
                    key={swatch}
                    value={swatch}
                    className="size-5 rounded-[5px] border border-white/20 [background:var(--color-picker-color)] data-selected:ring-2 data-selected:ring-foreground"
                  />
                ))}
              </ColorPickerSwatches>
            </ColorPicker>

            <ColorPicker
              aria-label="Accent uniform"
              value={uniforms.accentColor}
              onValueChange={(next) =>
                setUniforms((current) => ({ ...current, accentColor: next }))
              }
              className="flex flex-col gap-2 border-t border-divider pt-2.5"
            >
              <div className="flex items-center justify-between">
                <span className="silk-label">Accent uniform</span>
                <div className="flex items-center gap-1.5">
                  <ColorPickerSwatch
                    aria-label="Accent swatch preview"
                    className="size-4 rounded-[4px] border border-white/25 [background:var(--color-picker-color)]"
                  />
                  <ColorPickerInput
                    aria-label="Accent color hex"
                    className="w-24 rounded-[6px] border border-border bg-background px-2 py-0.5 font-mono text-xs text-foreground"
                  />
                </div>
              </div>
              <ColorPickerSlider
                channel="hue"
                className="relative h-3.5 w-full rounded-full border border-border [background:var(--color-slider-background)]"
              >
                <ColorPickerSliderThumb className="top-1/2 size-4 -translate-1/2 rounded-full border-2 border-background bg-foreground shadow" />
              </ColorPickerSlider>
            </ColorPicker>

            <div className="flex flex-col gap-2.5 border-t border-divider pt-2.5">
              <Field className="flex flex-col gap-1">
                <Slider
                  value={uniforms.intensity}
                  onValueChange={(intensity) =>
                    setUniforms((current) => ({ ...current, intensity }))
                  }
                  min={0}
                  max={100}
                  step={2}
                  format={(val) => `${val}%`}
                >
                  <div className="flex items-center justify-between">
                    <FieldLabel className="silk-label">
                      Color intensity
                    </FieldLabel>
                    <SliderValue className="font-mono text-xs text-foreground tabular-nums" />
                  </div>
                  <SliderControl className="flex h-5 items-center">
                    <SliderTrack className="relative h-1.5 w-full rounded-full bg-white/12">
                      <SliderIndicator className="absolute h-full rounded-full bg-primary" />
                      <SliderThumb
                        aria-label="Color intensity"
                        className="top-1/2 size-3.5 -translate-1/2 rounded-full border-2 border-background bg-foreground"
                      />
                    </SliderTrack>
                  </SliderControl>
                </Slider>
              </Field>

              <Field className="flex flex-col gap-1">
                <Slider
                  value={uniforms.contrastPct}
                  onValueChange={(contrastPct) =>
                    setUniforms((current) => ({ ...current, contrastPct }))
                  }
                  min={60}
                  max={200}
                  step={5}
                  format={(val) => `${val}%`}
                >
                  <div className="flex items-center justify-between">
                    <FieldLabel className="silk-label">
                      Contrast curve
                    </FieldLabel>
                    <SliderValue className="font-mono text-xs text-foreground tabular-nums" />
                  </div>
                  <SliderControl className="flex h-5 items-center">
                    <SliderTrack className="relative h-1.5 w-full rounded-full bg-white/12">
                      <SliderIndicator className="absolute h-full rounded-full bg-accent" />
                      <SliderThumb
                        aria-label="Contrast curve"
                        className="top-1/2 size-3.5 -translate-1/2 rounded-full border-2 border-background bg-foreground"
                      />
                    </SliderTrack>
                  </SliderControl>
                </Slider>
              </Field>

              <Field className="flex flex-col gap-1">
                <Slider
                  value={uniforms.hueShiftDeg}
                  onValueChange={(hueShiftDeg) =>
                    setUniforms((current) => ({ ...current, hueShiftDeg }))
                  }
                  min={-180}
                  max={180}
                  step={4}
                  format={(val) => `${val}°`}
                >
                  <div className="flex items-center justify-between">
                    <FieldLabel className="silk-label">Hue rotation</FieldLabel>
                    <SliderValue className="font-mono text-xs text-foreground tabular-nums" />
                  </div>
                  <SliderControl className="flex h-5 items-center">
                    <SliderTrack className="relative h-1.5 w-full rounded-full bg-white/12">
                      <SliderIndicator className="absolute h-full rounded-full bg-violet-400" />
                      <SliderThumb
                        aria-label="Hue rotation"
                        className="top-1/2 size-3.5 -translate-1/2 rounded-full border-2 border-background bg-foreground"
                      />
                    </SliderTrack>
                  </SliderControl>
                </Slider>
              </Field>
            </div>
          </ResizablePanel>
        </Resizable>
      </div>

      <footer className="flex flex-wrap items-center justify-between gap-2">
        <ul
          aria-label="Keyboard hints"
          className="silk-glass flex flex-wrap items-center gap-x-5 gap-y-1.5 rounded-full px-4 py-2"
        >
          {KEY_HINTS.map(({ key, cap, hint }) => (
            <li key={key} className="flex items-center gap-2">
              <kbd className="silk-keycap">
                <span aria-hidden="true">{cap}</span>
                <span className="sr-only">{key}</span>
              </kbd>
              <span className="font-ui text-xs text-secondary-foreground">
                {hint}
              </span>
            </li>
          ))}
        </ul>
        <span className="font-mono text-xs text-muted-foreground">
          WebMCP &amp; window.shaderAgent active
        </span>
      </footer>
    </main>
  );
}
