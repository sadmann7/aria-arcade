"use client";

import { announce } from "@ui-sdk/core";
import { Button } from "@ui-sdk/react/button";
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
import { useShortcutHint } from "@ui-sdk/react/shortcuts";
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
  TriggerMenuStatus,
} from "@ui-sdk/react/trigger-menu";
import Link from "next/link";
import * as React from "react";

import { hasWebMcp, registerShaderAgent } from "@/lib/shader-studio/agent";
import {
  compileShaderPipeline,
  DEFAULT_CROP,
  getTextureAsset,
  isPassList,
  PASS_DIRECTIVES,
  PASS_TREE,
  presetConfirm,
  SHADER_PRESETS,
  type ShaderPreset,
  type ShaderUniforms,
  SNIPPET_TRIGGERS,
  type TextureId,
  UNIFORM_TRIGGERS,
} from "@/lib/shader-studio/pipeline";

import { EffectPalette } from "./effect-palette";
import { ShaderPreview } from "./shader-preview";
import { UniformsRack } from "./uniforms-rack";

const CROP_HANDLES = ["nw", "ne", "se", "sw"] as const;

const EDITOR_TRIGGERS: TriggerDefinition[] = [
  { char: "@", type: "uniform", items: UNIFORM_TRIGGERS },
  { char: "/", type: "snippet", items: SNIPPET_TRIGGERS },
];

const KEY_HINTS = [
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
        <TreeItemCheckbox className="grid size-3.5 shrink-0 place-items-center rounded-[4px] border border-white/30 bg-background data-checked:border-primary data-checked:bg-primary data-indeterminate:border-primary data-indeterminate:before:h-0.5 data-indeterminate:before:w-2 data-indeterminate:before:rounded-full data-indeterminate:before:bg-primary data-indeterminate:before:content-['']" />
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

function subscribeToNothing() {
  return () => {};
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

  const passHeadingId = React.useId();
  const samplerHeadingId = React.useId();
  const [lastAction, setLastAction] = React.useState(
    `Loaded preset ${INITIAL_PRESET.label}`,
  );

  React.useEffect(registerShaderAgent, []);
  const paletteHint = useShortcutHint("mod+k");
  const keyHints = [
    {
      key: paletteHint.ariaKeyshortcuts.startsWith("Meta")
        ? "Command K"
        : "Control K",
      cap: paletteHint.text,
      hint: "Effect palette",
    },
    ...KEY_HINTS,
  ];
  const isWebMcpReady = React.useSyncExternalStore(
    subscribeToNothing,
    hasWebMcp,
    () => false,
  );

  const texture = getTextureAsset(textureId);
  const compiled = compileShaderPipeline(
    uniforms,
    enabledPasses,
    code,
    crop,
    texture,
  );

  function report(message: string) {
    setLastAction(message);
    announce(message);
  }

  function applyPreset(preset: ShaderPreset) {
    setTextureId(preset.textureId);
    setUniforms(preset.uniforms);
    setEnabledPasses(preset.enabledPasses);
    setCode(preset.code);
    if (editorRef.current) editorRef.current.value = preset.code;
    report(`Applied preset ${preset.label}`);
  }

  function enablePassFor(directive: string) {
    const pass = PASS_DIRECTIVES[directive];
    if (!pass) return;
    setEnabledPasses((current) =>
      current.includes(pass) ? current : [...current, pass],
    );
  }

  function appendDirective(snippet: string) {
    enablePassFor(snippet);
    setCode((current) => {
      const next = current.includes(snippet)
        ? current
        : `${current.trimEnd()}\n${snippet}`;
      if (editorRef.current) editorRef.current.value = next;
      return next;
    });
    report(`Inserted ${snippet}`);
  }

  function loadTexture(nextTexture: TextureId) {
    setTextureId(nextTexture);
    report(`Loaded texture ${getTextureAsset(nextTexture).label}`);
  }

  return (
    <main className="relative isolate flex min-h-dvh flex-col gap-3.5 overflow-x-clip px-4 pt-4 pb-5 sm:px-6 lg:h-dvh lg:min-h-[46rem]">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex min-w-0 items-center gap-3">
          <Link
            href="/"
            aria-label="All experiments"
            className="silk-glass grid size-10 shrink-0 place-items-center text-foreground hover:border-primary/60 hover:bg-foreground/10"
          >
            <svg aria-hidden="true" viewBox="0 0 24 24" className="size-[18px]">
              <path
                d="M15 6l-6 6 6 6"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="square"
              />
            </svg>
          </Link>
          <div className="min-w-0">
            <h1 className="font-display text-[22px] leading-7 tracking-[-0.03em]">
              Shader Studio
            </h1>
            <p className="font-ui text-xs leading-4 text-muted-foreground">
              2D Color Picker uniforms, Image Cropper UV sampling, Tree pass
              graph, Trigger Menu editor &amp; multi-page Command palette
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <EffectPalette
            onApplyPreset={applyPreset}
            onInsertEffect={appendDirective}
            onLoadTexture={loadTexture}
          />

          <dl className="silk-glass flex items-center rounded-control px-1.5 py-1.5">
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
          aria-label="Studio layout"
          defaultLayout={[27, 45, 28]}
          className="flex min-h-0 flex-1 gap-2"
        >
          <ResizablePanel
            id="shader-left"
            minSize={20}
            className="silk-glass flex min-h-0 flex-col gap-3 overflow-y-auto rounded-card p-3"
          >
            <div className="flex flex-col gap-1.5">
              <h2
                id={passHeadingId}
                className="font-ui text-sm font-semibold text-foreground"
              >
                Pass hierarchy
              </h2>
              <Tree
                aria-labelledby={passHeadingId}
                items={PASS_TREE}
                checkable
                mode="none"
                checkStrategy="leaf"
                checked={enabledPasses}
                onCheckedChange={(next, details) => {
                  if (isPassList(next)) setEnabledPasses(next);
                  else details.cancel();
                }}
                expanded={expandedPasses}
                onExpandedChange={setExpandedPasses}
                className="flex flex-col gap-0.5"
              >
                <PassTreeNodes items={PASS_TREE} />
              </Tree>
            </div>

            <div className="flex flex-col gap-2 border-t border-divider pt-2.5">
              <div className="flex items-center justify-between">
                <h2
                  id={samplerHeadingId}
                  className="font-ui text-sm font-semibold text-foreground"
                >
                  UV texture sampler
                </h2>
                <span className="font-mono text-[10px] text-muted-foreground">
                  {texture.label}
                </span>
              </div>

              <ImageCropper
                aria-labelledby={samplerHeadingId}
                src={texture.src}
                crop={crop}
                onCropChange={setCrop}
                minWidth={80}
                minHeight={60}
                maxZoom={4}
                className="flex flex-col gap-2"
              >
                <ImageCropperViewport className="relative h-36 w-full overflow-hidden rounded-control border border-border bg-background">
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
                  <ImageCropperZoom className="h-1.5 flex-1 accent-primary" />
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
                  Live shader output
                </h2>
                <p className="font-mono text-[11px] text-muted-foreground">
                  {lastAction}
                </p>
              </div>
              <div className="flex items-center gap-1.5">
                {SHADER_PRESETS.map((preset) => (
                  <Button
                    key={preset.id}
                    data-agent-confirm={presetConfirm(preset)}
                    onClick={() => applyPreset(preset)}
                    className="rounded-control border border-border bg-white/5 px-2 py-1 font-ui text-[11px] text-foreground hover:bg-white/10"
                  >
                    {preset.label}
                  </Button>
                ))}
              </div>
            </div>

            <ShaderPreview compiled={compiled} uniforms={uniforms} />

            <div className="flex flex-col gap-1.5">
              <TriggerMenu
                triggers={EDITOR_TRIGGERS}
                onSelect={(value, details) => {
                  enablePassFor(`${details.trigger}${value}`);
                  setLastAction(`Inserted ${details.trigger}${value}`);
                }}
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
                <div className="sr-only">
                  <TriggerMenuStatus />
                </div>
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
                          className="rounded-control px-2.5 py-1.5 font-mono text-xs text-foreground data-highlighted:bg-primary/20"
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
            <UniformsRack
              uniforms={uniforms}
              onUniformsChange={(patch) =>
                setUniforms((current) => ({ ...current, ...patch }))
              }
            />
          </ResizablePanel>
        </Resizable>
      </div>

      <footer className="flex flex-wrap items-center justify-between gap-2">
        <ul
          aria-label="Keyboard hints"
          className="silk-glass flex flex-wrap items-center gap-x-5 gap-y-1.5 rounded-control px-4 py-2"
        >
          {keyHints.map(({ key, cap, hint }) => (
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
          {isWebMcpReady
            ? "WebMCP & window.shaderAgent ready"
            : "window.shaderAgent ready"}
        </span>
      </footer>
    </main>
  );
}
