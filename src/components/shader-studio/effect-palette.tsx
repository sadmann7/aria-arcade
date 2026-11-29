"use client";

import { announce } from "@ui-sdk/core";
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
  type ListAnnouncement,
} from "@ui-sdk/react/command";
import {
  Dialog,
  DialogBackdrop,
  DialogContent,
  DialogShortcut,
  DialogTitle,
  DialogTrigger,
} from "@ui-sdk/react/dialog";
import * as React from "react";

import {
  presetConfirm,
  SHADER_PRESETS,
  type ShaderPreset,
  SNIPPET_TRIGGERS,
  TEXTURE_ASSETS,
  type TextureId,
} from "@/lib/shader-studio/pipeline";

const PAGE_LINKS = [
  { value: "open-presets", page: "presets", label: "Load shader preset…" },
  { value: "open-effects", page: "effects", label: "Insert filter effect…" },
  { value: "open-textures", page: "textures", label: "Switch source texture…" },
];

const PAGE_TITLES: Record<string, { title: string; count: number }> = {
  presets: { title: "Shader presets", count: SHADER_PRESETS.length },
  effects: { title: "Filter effects", count: SNIPPET_TRIGGERS.length },
  textures: { title: "Source textures", count: TEXTURE_ASSETS.length },
};

export function describePage(pages: string[]) {
  const page = pages.at(-1);
  const entry = page ? PAGE_TITLES[page] : undefined;
  if (!entry) return `All commands, ${PAGE_LINKS.length} pages`;
  return `${entry.title}, ${entry.count} commands. Backspace goes back.`;
}

function describeResults(change: ListAnnouncement) {
  if (change.type !== "results" || change.loading || change.count === 0) {
    return null;
  }
  return change.count === 1 ? "1 result" : `${change.count} results`;
}

interface EffectPaletteProps {
  onApplyPreset: (preset: ShaderPreset) => void;
  onInsertEffect: (directive: string) => void;
  onLoadTexture: (textureId: TextureId) => void;
}

export function EffectPalette({
  onApplyPreset,
  onInsertEffect,
  onLoadTexture,
}: EffectPaletteProps) {
  const [isOpen, setIsOpen] = React.useState(false);
  const [pages, setPages] = React.useState<string[]>([]);
  const [controller] = React.useState(createCommandController);

  function close() {
    setIsOpen(false);
    setPages([]);
  }

  function handleAction(value: string) {
    if (value === "back") {
      controller.pop();
      return;
    }
    if (value.startsWith("preset:")) {
      const targetId = value.slice("preset:".length);
      const found = SHADER_PRESETS.find((item) => item.id === targetId);
      if (found) onApplyPreset(found);
      close();
      return;
    }
    if (value.startsWith("effect:")) {
      onInsertEffect(`/${value.slice("effect:".length)}`);
      close();
      return;
    }
    if (value.startsWith("texture:")) {
      onLoadTexture(value.slice("texture:".length) as TextureId);
      close();
    }
  }

  return (
    <Dialog
      open={isOpen}
      onOpenChange={(next) => {
        setIsOpen(next);
        if (!next) setPages([]);
      }}
    >
      <DialogTrigger
        shortcut="mod+k"
        className="silk-glass flex items-center gap-2 rounded-control px-3.5 py-2 font-ui text-xs font-semibold text-foreground hover:bg-white/10"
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
          Shader effect palette
        </DialogTitle>
        <Command
          controller={controller}
          pages={pages}
          onPagesChange={(next) => {
            setPages(next);
            announce(describePage(next));
          }}
          announcement={describeResults}
          onAction={handleAction}
          className="flex flex-col gap-2"
        >
          {pages.length > 0 && (
            <div className="flex items-center gap-1.5">
              {pages.map((page) => (
                <span
                  key={page}
                  className="rounded-control bg-primary/20 px-2 py-0.5 font-mono text-[10px] text-primary uppercase"
                >
                  {page}
                </span>
              ))}
            </div>
          )}
          <CommandInput
            aria-label="Search shader commands"
            placeholder={
              pages.length > 0
                ? "Filter page items… (Backspace to go back)"
                : "Search presets, effects, or textures…"
            }
            className="w-full rounded-control border border-border bg-background/80 px-3 py-2 font-mono text-xs text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring"
          />
          <CommandEmpty className="py-4 text-center font-mono text-xs text-muted-foreground empty:p-0">
            No matching shader commands.
          </CommandEmpty>
          <CommandList className="max-h-64 overflow-y-auto">
            <CommandPage>
              <CommandGroup>
                <CommandGroupLabel className="px-2 py-1 font-mono text-[10px] text-muted-foreground uppercase">
                  Browse pages
                </CommandGroupLabel>
                {PAGE_LINKS.map((link) => (
                  <CommandItem
                    key={link.value}
                    value={link.value}
                    page={link.page}
                    className="flex items-center justify-between rounded-control px-2.5 py-2 font-ui text-xs text-foreground data-highlighted:bg-primary/20"
                  >
                    <span>{link.label}</span>
                    <span aria-hidden="true" className="text-muted-foreground">
                      →
                    </span>
                  </CommandItem>
                ))}
              </CommandGroup>
            </CommandPage>

            <CommandPage value="presets">
              {SHADER_PRESETS.map((preset) => (
                <CommandItem
                  key={preset.id}
                  value={`preset:${preset.id}`}
                  data-agent-confirm={presetConfirm(preset)}
                  className="rounded-control px-2.5 py-2 font-ui text-xs text-foreground data-highlighted:bg-primary/20"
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
                  className="rounded-control px-2.5 py-2 font-mono text-xs text-foreground data-highlighted:bg-primary/20"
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
                  className="rounded-control px-2.5 py-2 font-ui text-xs text-foreground data-highlighted:bg-primary/20"
                >
                  {asset.label}
                </CommandItem>
              ))}
            </CommandPage>

            {pages.length > 0 && (
              <CommandItem
                value="back"
                className="mt-1 rounded-control border-t border-divider px-2.5 py-2 font-ui text-xs text-muted-foreground data-highlighted:bg-white/10 data-highlighted:text-foreground"
              >
                ← Back to root
              </CommandItem>
            )}
          </CommandList>
        </Command>
      </DialogContent>
    </Dialog>
  );
}
