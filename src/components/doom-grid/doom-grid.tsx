"use client";

import { announce, type GridCell, prepareAnnouncements } from "@ui-sdk/core";
import { Button } from "@ui-sdk/react/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from "@ui-sdk/react/select";
import * as React from "react";

import { type DoomFrame, useDoom } from "@/hooks/doom-grid/use-doom";
import { useFullscreen } from "@/hooks/doom-grid/use-fullscreen";
import { useNeedsKeyboard } from "@/hooks/doom-grid/use-needs-keyboard";
import { colorName } from "@/lib/doom-grid/color-name";
import { doomKey, pauseCode } from "@/lib/doom-grid/keys";
import { createPainter, type FrameStats } from "@/lib/doom-grid/painter";
import {
  columnChoices,
  defaultColumns,
  gridLinesUpTo,
  hexColor,
  pixelCount,
  resolutionLabel,
  rowsFor,
  screenWidth,
  showsGridLines,
} from "@/lib/doom-grid/resolution";

import { Controls, shownControls } from "./controls";
import { GridLines, useDeviceSize } from "./grid-lines";
import { createPixelGridController, pixelKey, rowKey } from "./pixel-grid";
import {
  PixelGridCanvas,
  PixelGridCell,
  PixelGridRange,
  PixelGridRoot,
  PixelGridRow,
} from "./pixel-grid-parts";
import { SettingSwitch } from "./setting-switch";
import { Shell } from "./shell";

export function DoomGrid() {
  const [columns, setColumns] = React.useState<number>(defaultColumns);
  const [isSoundOn, setIsSoundOn] = React.useState(true);
  const [isPaused, setIsPaused] = React.useState(false);
  const [isFocused, setIsFocused] = React.useState(false);
  const [hasFrame, setHasFrame] = React.useState(false);
  const [stats, setStats] = React.useState<FrameStats | null>(null);
  const [buildMs, setBuildMs] = React.useState<number | null>(null);
  const [controller] = React.useState(createPixelGridController);
  const stageRef = React.useRef<HTMLDivElement>(null);
  const screenRef = React.useRef<HTMLDivElement>(null);
  const fullscreen = useFullscreen(screenRef);
  const needsKeyboard = useNeedsKeyboard();
  const buildStart = React.useRef(0);
  const [painter] = React.useState(() =>
    createPainter({ controller, onStats: setStats }),
  );
  const deviceSize = useDeviceSize(stageRef);
  const rows = rowsFor(columns);
  const showsGrid = showsGridLines(deviceSize.width, columns, isPaused);
  const linesWhilePlaying = gridLinesUpTo(deviceSize.width, false);
  const linesWhilePaused = gridLinesUpTo(deviceSize.width, true);
  const isPlaying = isFocused && !isPaused;

  const onFrame = React.useCallback(
    (frame: DoomFrame) => {
      setHasFrame(true);
      painter.receive(frame);
    },
    [painter],
  );

  const { error, isAudioAvailable, send } = useDoom(columns, onFrame);

  React.useEffect(() => {
    prepareAnnouncements(document);
  }, []);

  React.useEffect(
    () =>
      painter.attach({
        onDrawn: () => send({ type: "drawn" }),
      }),
    [painter, send],
  );

  React.useLayoutEffect(() => {
    painter.resize(columns);
    const started = buildStart.current;
    if (started === 0) return;
    const frame = requestAnimationFrame(() => {
      setBuildMs(performance.now() - started);
    });
    return () => cancelAnimationFrame(frame);
  }, [columns, painter]);

  React.useEffect(() => {
    send({ type: "pause", isPaused: !isPlaying });
  }, [isPlaying, send]);

  React.useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    const held = new Set<number>();
    const release = () => {
      for (const key of held) send({ type: "key", isPressed: false, key });
      held.clear();
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.metaKey) return;
      const isDown = event.type === "keydown";
      if (event.code === pauseCode && !event.ctrlKey && !event.altKey) {
        event.preventDefault();
        event.stopPropagation();
        if (isDown && !event.repeat) {
          release();
          setIsPaused(!isPaused);
          announce(isPaused ? playingMessage : pausedMessage);
        }
        return;
      }
      if (isPaused || event.key === "Tab") return;
      const key = doomKey(event);
      if (key === null) return;
      event.preventDefault();
      event.stopPropagation();
      if (isDown && event.repeat) return;
      send({ type: "key", isPressed: isDown, key });
      if (isDown) held.add(key);
      else held.delete(key);
    };
    const onFocusIn = () => setIsFocused(true);
    const onFocusOut = (event: FocusEvent) => {
      if (stage.contains(event.relatedTarget as Node | null)) return;
      release();
      setIsFocused(false);
    };
    stage.addEventListener("keydown", onKey, true);
    stage.addEventListener("keyup", onKey, true);
    stage.addEventListener("focusin", onFocusIn);
    stage.addEventListener("focusout", onFocusOut);
    return () => {
      release();
      stage.removeEventListener("keydown", onKey, true);
      stage.removeEventListener("keyup", onKey, true);
      stage.removeEventListener("focusin", onFocusIn);
      stage.removeEventListener("focusout", onFocusOut);
    };
  }, [isPaused, send]);

  const describe = React.useCallback(
    ({ row, col }: GridCell) => {
      if (!isPaused) return playingLabel;
      const color = painter.colorAt(row, col);
      return `${colorName(color)}, row ${row + 1}, column ${col + 1}, ${hexColor(color)}`;
    },
    [isPaused, painter],
  );

  const read = React.useCallback(
    ({ row, col }: GridCell) => hexColor(painter.colorAt(row, col)),
    [painter],
  );

  const changeColumns = (value: number) => {
    if (value === columns) return;
    buildStart.current = performance.now();
    setBuildMs(null);
    setStats(null);
    setColumns(value);
    send({ type: "resolution", columns: value });
    announce(
      `${resolutionLabel(value)}, ${pixelCount(value).toLocaleString("en-US")} cells.`,
    );
  };

  const togglePlay = () => {
    if (isPlaying) {
      setIsPaused(true);
      announce(pausedMessage);
      return;
    }
    setIsPaused(false);
    if (isFocused) announce(playingMessage);
    stageRef.current
      ?.querySelector<HTMLElement>('[tabindex="0"]')
      ?.focus({ preventScroll: true });
  };

  const toggleFullscreen = async () => {
    if (fullscreen.isFullscreen) {
      await fullscreen.exit();
      return;
    }
    if (await fullscreen.enter()) {
      stageRef.current
        ?.querySelector<HTMLElement>('[tabindex="0"]')
        ?.focus({ preventScroll: true });
    }
  };

  const status = error
    ? null
    : !hasFrame
      ? "Loading Freedoom…"
      : needsKeyboard
        ? keyboardMessage
        : isPaused
          ? isFocused
            ? pausedMessage
            : "Paused. Press Play to carry on."
          : isFocused
            ? null
            : "Paused. Press Play or select the screen to play.";

  return (
    <Shell
      title="Doom Grid"
      subtitle="One UI SDK grid cell per pixel"
      hints={shownControls}
      footerEnd={<Controls />}
      stageClassName="@container items-center justify-center [--screen:100cqw] lg:[--screen:max(320px,min(100cqw,calc((100dvh-320px)*1.6)))]"
      stats={[
        {
          label: "FPS",
          isAccent: true,
          value: stats ? stats.fps.toFixed(1) : "—",
        },
        { label: "Cells", value: pixelCount(columns).toLocaleString("en-US") },
        {
          label: "Frame",
          value: stats ? `${stats.frameMs.toFixed(1)} ms` : "—",
        },
      ]}
      drawer={{
        label: "Resolution & cost",
        title: "Resolution",
        swatches: ["#e5484d", "#ff5fa2", "#ffc23d", "#9a95a6"],
        isOpenAtFirst: true,
        content: (
          <>
            <Select
              value={String(columns)}
              onValueChange={(value) => {
                if (typeof value === "string") changeColumns(Number(value));
              }}
            >
              <div className="flex flex-col gap-2">
                <p className="silk-label">
                  Every pixel is a grid cell. More cells, more cost.
                </p>
                <SelectLabel className="sr-only">Resolution</SelectLabel>
                <SelectTrigger className="group flex h-11 items-center justify-between gap-2 rounded-control border border-white/15 bg-background/60 px-3.5 font-mono text-[15px] leading-5 font-medium hover:bg-white/5 data-open:border-primary">
                  <SelectValue />
                  <svg
                    aria-hidden="true"
                    viewBox="0 0 24 24"
                    className="size-3.5 text-muted-foreground group-data-open:rotate-180"
                  >
                    <path
                      d="M6 9l6 6 6-6"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2.4"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                </SelectTrigger>
                {deviceSize.width > 0 ? (
                  <p aria-hidden="true" className="silk-label text-xs">
                    {gridLinesLabel(linesWhilePlaying, linesWhilePaused)}
                  </p>
                ) : null}
              </div>
              <SelectContent className="silk-popup m-0 flex min-w-(--anchor-width) flex-col gap-px p-1 text-foreground">
                {columnChoices.map((choice) => (
                  <SelectItem
                    key={choice}
                    value={String(choice)}
                    label={resolutionLabel(choice)}
                    className="group flex cursor-pointer justify-between gap-4 rounded-control px-3 py-2 font-mono text-sm leading-5 text-secondary-foreground select-none data-highlighted:bg-white/8 data-highlighted:text-foreground data-selected:bg-foreground data-selected:font-semibold data-selected:text-background"
                  >
                    <span>{resolutionLabel(choice)}</span>
                    <span
                      className={`text-[13px] leading-5 group-data-selected:text-background ${choice > screenWidth ? "text-accent" : "text-muted-foreground"}`}
                    >
                      {pixelCount(choice).toLocaleString("en-US")} cells
                    </span>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Cost stats={stats} buildMs={buildMs} />
          </>
        ),
      }}
    >
      <div
        ref={screenRef}
        data-fullscreen={fullscreen.isFullscreen ? "" : undefined}
        className="flex max-w-full min-w-0 justify-center data-fullscreen:items-center data-fullscreen:bg-background data-fullscreen:p-6 data-fullscreen:[--screen:min(calc(100vw-3rem),calc((100dvh-9rem)*1.6))]"
      >
        <div className="flex w-[round(down,var(--screen),8px)] max-w-full flex-col gap-2.5">
          <div aria-hidden="true" className="flex justify-between gap-3">
            <span className="silk-label text-foreground">
              Doom screen · {resolutionLabel(columns)}
            </span>
            {hasFrame && !isPlaying ? (
              <span className="silk-label flex items-center gap-2 text-accent">
                <span className="size-2 rounded-full bg-accent" />
                Paused
              </span>
            ) : null}
          </div>
          <div
            ref={stageRef}
            data-paused={isPaused ? "" : undefined}
            className="group relative my-1 aspect-8/5 w-full min-w-0 overflow-hidden rounded-card border border-white/12 bg-black shadow-[0_0_0_6px_#ffffff08,0_24px_60px_#00000099] focus-within:border-primary focus-within:shadow-[0_0_0_6px_color-mix(in_srgb,var(--color-primary)_14%,transparent),0_24px_60px_#00000099]"
          >
            {error ? (
              <div
                role="alert"
                className="grid size-full place-content-center gap-1 p-6 text-center"
              >
                <p className="font-medium">Freedoom didn&apos;t load.</p>
                <p className="text-sm text-muted-foreground">{error}</p>
              </div>
            ) : (
              <PixelGrid
                key={columns}
                columns={columns}
                rows={rows}
                controller={controller}
                describe={describe}
                read={read}
                isPaused={isPaused}
              />
            )}
            {showsGrid ? (
              <GridLines columns={columns} rows={rows} size={deviceSize} />
            ) : null}
          </div>
          <div className="flex flex-wrap items-center justify-between gap-x-5 gap-y-3 pt-1.5">
            <p className="min-h-5 min-w-0 flex-1 font-ui text-sm leading-5 text-secondary-foreground">
              {status}
            </p>
            <section
              aria-label="Settings"
              className="flex flex-wrap items-center gap-x-5 gap-y-3"
            >
              <SettingSwitch
                label="Sound"
                isChecked={isSoundOn && isAudioAvailable}
                isDisabled={!isAudioAvailable}
                description={
                  isAudioAvailable ? undefined : "Needs HTTPS or localhost"
                }
                onCheckedChange={(isChecked) => {
                  setIsSoundOn(isChecked);
                  send({ type: "sound", isMuted: !isChecked });
                }}
              />
              <Button
                onMouseDown={(event) => event.preventDefault()}
                onClick={togglePlay}
                className="flex items-center gap-2 rounded-control bg-accent px-4 py-2 font-ui text-sm leading-[18px] font-semibold text-accent-foreground hover:bg-accent/90"
              >
                <svg
                  aria-hidden="true"
                  viewBox="0 0 10 12"
                  className="h-3 w-2.5"
                >
                  {!isPlaying ? (
                    <polygon points="0,0 10,6 0,12" fill="currentColor" />
                  ) : (
                    <path
                      d="M0 0h3.5v12H0zM6.5 0H10v12H6.5z"
                      fill="currentColor"
                    />
                  )}
                </svg>
                {isPlaying ? "Pause" : "Play"}
              </Button>
              {fullscreen.isEnabled ? (
                <Button
                  onClick={toggleFullscreen}
                  className="silk-glass flex items-center gap-2 rounded-control px-4 py-2 font-ui text-sm leading-[18px] font-semibold text-foreground hover:bg-white/10"
                >
                  <svg
                    aria-hidden="true"
                    viewBox="0 0 24 24"
                    className="size-3.5"
                  >
                    <path
                      d={
                        fullscreen.isFullscreen
                          ? "M9 3v6H3M15 3v6h6M9 21v-6H3M15 21v-6h6"
                          : "M3 9V3h6M21 9V3h-6M3 15v6h6M21 15v6h-6"
                      }
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2.4"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                  {fullscreen.isFullscreen ? "Exit full screen" : "Full screen"}
                </Button>
              ) : null}
            </section>
          </div>
        </div>
      </div>
    </Shell>
  );
}

const playingLabel =
  "Playing. Arrow keys move, F fires, E uses, P pauses, Tab leaves the screen.";
const playingMessage = "Playing.";
const keyboardMessage =
  "Doom needs a keyboard. Without one you can watch and change the resolution.";
const pausedMessage =
  "Paused. Arrows move between pixels, Shift or a drag selects them; P plays again.";

function gridLinesLabel(
  whilePlaying: number | undefined,
  whilePaused: number | undefined,
) {
  if (whilePaused === undefined) return "No grid lines";
  if (whilePlaying === whilePaused) return `Grid lines up to ${whilePaused}`;
  if (whilePlaying === undefined)
    return `Grid lines up to ${whilePaused} paused`;
  return `Grid lines up to ${whilePlaying}, ${whilePaused} paused`;
}

interface PixelGridProps {
  columns: number;
  rows: number;
  controller: ReturnType<typeof createPixelGridController>;
  describe: (cell: GridCell) => string;
  read: (cell: GridCell) => string;
  isPaused: boolean;
}

const PixelGrid = React.memo(function PixelGrid({
  columns,
  rows,
  controller,
  describe,
  read,
  isPaused,
}: PixelGridProps) {
  const [shown, setShown] = React.useState({ current: 0, previous: 0 });
  const rowIndexes = [...new Set([shown.previous, shown.current])].toSorted(
    (a, b) => a - b,
  );
  const reveal = React.useCallback(({ row }: GridCell) => {
    setShown((last) =>
      last.current === row ? last : { current: row, previous: last.current },
    );
  }, []);
  const columnIndexes = Array.from({ length: columns }, (_, col) => col);
  return (
    <PixelGridRoot
      rows={rows}
      columns={columns}
      controller={controller}
      describe={describe}
      read={read}
      isPaused={isPaused}
      reveal={reveal}
      aria-label={`Doom screen, ${resolutionLabel(columns)}`}
      style={
        {
          "--columns": columns,
          "--rows": rows,
        } as React.CSSProperties
      }
      className="relative isolate size-full"
    >
      <PixelGridCanvas className="pointer-events-none absolute inset-0 -z-10 size-full [image-rendering:pixelated]" />
      <PixelGridRange className="pointer-events-none absolute z-20 hidden bg-primary/20 outline-2 -outline-offset-1 outline-primary outline-solid group-data-paused:block" />
      {rowIndexes.map((row) => (
        <PixelGridRow
          key={row}
          id={rowKey(row)}
          row={row}
          style={{ top: `${(row * 100) / rows}%` }}
          className="absolute inset-x-0 grid h-[calc(100%/var(--rows))] grid-cols-[repeat(var(--columns),1fr)]"
        >
          {columnIndexes.map((col) => (
            <PixelGridCell
              key={col}
              id={pixelKey(row, col)}
              row={row}
              col={col}
              className="outline-none group-data-paused:focus-visible:relative group-data-paused:focus-visible:z-10 group-data-paused:focus-visible:after:pointer-events-none group-data-paused:focus-visible:after:absolute group-data-paused:focus-visible:after:top-1/2 group-data-paused:focus-visible:after:left-1/2 group-data-paused:focus-visible:after:size-[max(16px,calc(100%+8px))] group-data-paused:focus-visible:after:-translate-1/2 group-data-paused:focus-visible:after:rounded-sm group-data-paused:focus-visible:after:border-2 group-data-paused:focus-visible:after:border-white group-data-paused:focus-visible:after:shadow-[0_0_0_2px_black,inset_0_0_0_2px_black] group-data-paused:focus-visible:after:content-['']"
            />
          ))}
        </PixelGridRow>
      ))}
    </PixelGridRoot>
  );
});

interface CostProps {
  stats: FrameStats | null;
  buildMs: number | null;
}

function Cost({ stats, buildMs }: CostProps) {
  const empty = "—";
  return (
    <section aria-label="Cost" className="mt-auto flex flex-col gap-2">
      <h3 className="silk-label">Cost</h3>
      <dl className="grid grid-cols-2 gap-px overflow-clip rounded-control bg-white/6">
        <Stat
          label="Engine"
          value={stats ? `${Math.round(stats.engineFps)} fps` : empty}
        />
        <Stat
          label="Changed"
          value={
            stats ? Math.round(stats.changed).toLocaleString("en-US") : empty
          }
        />
        <Stat
          label="Script"
          value={stats ? `${stats.scriptMs.toFixed(1)} ms` : empty}
        />
        <Stat
          label="Built"
          value={buildMs === null ? empty : `${Math.round(buildMs)} ms`}
        />
      </dl>
    </section>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-col gap-0.5 bg-[#18161d] px-3.5 py-3">
      <dt className="font-ui text-xs leading-4 text-muted-foreground">
        {label}
      </dt>
      <dd className="font-mono text-base leading-5 font-semibold text-foreground tabular-nums">
        {value}
      </dd>
    </div>
  );
}
