"use client";

import { Button } from "@ui-sdk/react/button";
import { Toolbar, ToolbarButton } from "@ui-sdk/react/toolbar";
import * as React from "react";

import {
  armedRows,
  cellsOf,
  createGame,
  fallInterval,
  type Game,
  ghostOf,
  hardDrop,
  HEIGHT,
  type Kind,
  KINDS,
  landedPieces,
  level,
  move,
  rotate,
  shapeOf,
  softDrop,
  tick,
  unvisitedArmed,
  WIDTH,
} from "@/lib/menu-tetris/game";
import {
  createSession,
  landingOf,
  stackReport,
} from "@/lib/menu-tetris/session";
import { createSound } from "@/lib/menu-tetris/sound";

import { Shell } from "./shell";
import { type PieceView, PieceWidget, WIDGETS } from "./widgets";

type Mode = "steer" | "clear";
type Action = "left" | "right" | "down" | "drop" | "cw" | "ccw";

const KEYS: Record<string, Action | "pause" | "mute" | "rows"> = {
  ArrowLeft: "left",
  ArrowRight: "right",
  ArrowDown: "down",
  ArrowUp: "cw",
  x: "cw",
  X: "cw",
  z: "ccw",
  Z: "ccw",
  " ": "drop",
  p: "pause",
  P: "pause",
  m: "mute",
  M: "mute",
  r: "rows",
  R: "rows",
};

const UPDATES: Record<Action, (game: Game) => Game> = {
  left: (game) => move(game, -1),
  right: (game) => move(game, 1),
  down: softDrop,
  drop: hardDrop,
  cw: (game) => rotate(game, 1),
  ccw: (game) => rotate(game, -1),
};

const PAD: { action: Action; label: string; glyph: string }[] = [
  { action: "left", label: "Move left", glyph: "←" },
  { action: "ccw", label: "Rotate left", glyph: "↺" },
  { action: "cw", label: "Rotate right", glyph: "↻" },
  { action: "right", label: "Move right", glyph: "→" },
  { action: "down", label: "Soft drop", glyph: "↓" },
  { action: "drop", label: "Hard drop", glyph: "⤓" },
];

const NAMES = Object.fromEntries(
  KINDS.map((kind) => [kind, WIDGETS[kind].name]),
) as Record<Kind, string>;

const glassClass =
  "silk-glass inline-flex h-11 items-center justify-center gap-2 rounded-control px-4 font-ui text-sm leading-[18px] font-semibold whitespace-nowrap text-foreground hover:bg-white/10 disabled:opacity-40";

const roundClass =
  "silk-glass grid size-11 shrink-0 place-items-center rounded-control text-foreground hover:bg-white/10 disabled:opacity-40";

const pauseClass =
  "grid size-11 shrink-0 place-items-center rounded-control bg-foreground text-background hover:bg-foreground/90 disabled:opacity-40";

const startClass =
  "inline-flex items-center justify-center rounded-control bg-primary px-5 py-3 font-ui text-sm leading-[18px] font-semibold text-primary-foreground hover:bg-primary/90";

const hints = [
  {
    key: "Left, right and down arrows",
    caps: ["←", "→", "↓"],
    hint: "Move · drop a row",
  },
  { key: "Space", caps: ["Space"], hint: "Hard drop" },
  { key: "Up arrow, X or Z", caps: ["↑", "X", "Z"], hint: "Rotate" },
  { key: "P", caps: ["P"], hint: "Pause" },
  { key: "M", caps: ["M"], hint: "Mute" },
  { key: "R", caps: ["R"], hint: "Read rows" },
  { key: "Tab", caps: ["Tab"], hint: "Clear rows" },
  { key: "Escape", caps: ["Esc"], hint: "Steer" },
];

const KEY_ORDER: Kind[] = ["I", "O", "T", "S", "Z", "J", "L"];

function viewOf(game: Game): PieceView[] {
  const armed = new Set(armedRows(game));
  const visited = new Set(game.visited);
  return landedPieces(game).map((piece) => ({
    id: piece.id,
    kind: piece.kind,
    cells: piece.cells.map((cell) => ({
      ...cell,
      isArmed: armed.has(cell.row),
      isVisited: visited.has(cell.id),
    })),
  }));
}

function fallingView(game: Game): PieceView | null {
  if (!game.falling) return null;
  const piece = game.falling;
  return {
    id: piece.id,
    kind: piece.kind,
    cells: cellsOf(piece).map((point, index) => ({
      ...point,
      id: `${piece.id}-${index}`,
      isArmed: false,
      isVisited: false,
    })),
  };
}

function speak(region: HTMLElement | null, text: string) {
  if (!region) return;
  region.textContent = region.textContent === text ? `${text}\u00a0` : text;
}

function nextView(kind: Kind): PieceView {
  const points = shapeOf(kind, 0);
  const top = Math.min(...points.map((point) => point.row));
  return {
    id: 0,
    kind,
    cells: points.map((point, index) => ({
      row: point.row - top,
      col: point.col,
      id: `next-${index}`,
      isArmed: false,
      isVisited: false,
    })),
  };
}

interface MenuTetrisProps {
  seed?: number;
  initialGame?: Game;
}

export function MenuTetris({ seed, initialGame }: MenuTetrisProps) {
  const liveRef = React.useRef<HTMLParagraphElement>(null);
  const [sound] = React.useState(createSound);
  const [session] = React.useState(() =>
    createSession({
      game: initialGame ?? createGame(seed ?? 1),
      names: NAMES,
      say: (text) => speak(liveRef.current, text),
      play: sound.play,
    }),
  );
  const isMuted = React.useSyncExternalStore(
    sound.subscribe,
    sound.isMuted,
    () => false,
  );
  const game = React.useSyncExternalStore(
    session.subscribe,
    session.get,
    session.get,
  );
  const [isStarted, setIsStarted] = React.useState(initialGame !== undefined);
  const [mode, setMode] = React.useState<Mode>("steer");
  const [pausedBy, setPausedBy] = React.useState<"user" | "blur" | null>(null);
  const [clears, setClears] = React.useState(0);
  const [focusers] = React.useState(() => new Map<number, () => void>());
  const gameRef = React.useRef<HTMLDivElement>(null);
  const boardRef = React.useRef<HTMLDivElement>(null);
  const stackRef = React.useRef<HTMLDivElement>(null);
  const panelRef = React.useRef<HTMLDivElement>(null);

  const isOver = game.status === "over";
  const isRunning =
    isStarted && !isOver && mode === "steer" && pausedBy === null;
  const currentLevel = level(game);
  const armed = armedRows(game);
  const pieces = viewOf(game);
  const falling = isStarted ? fallingView(game) : null;
  const ghost = isStarted ? ghostOf(game) : null;

  React.useEffect(() => {
    return () => {
      session.stop();
      sound.close();
    };
  }, [session, sound]);

  React.useEffect(() => {
    if (!isRunning) return;
    function onVisibilityChange() {
      if (document.hidden) setPausedBy((current) => current ?? "blur");
    }
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () =>
      document.removeEventListener("visibilitychange", onVisibilityChange);
  }, [isRunning]);

  React.useEffect(() => {
    if (!isRunning) return;
    const timer = setInterval(
      () => session.apply(tick),
      fallInterval(currentLevel),
    );
    return () => clearInterval(timer);
  }, [isRunning, currentLevel, session]);

  React.useEffect(() => {
    if (clears === 0) return;
    const active = document.activeElement;
    if (active && stackRef.current?.contains(active)) return;
    const next = unvisitedArmed(session.get());
    const target = landedPieces(session.get()).find((piece) =>
      next.some((cell) => cell.pieceId === piece.id),
    );
    const focus = target ? focusers.get(target.id) : undefined;
    if (focus) focus();
    else boardRef.current?.focus();
  }, [clears, focusers, session]);

  const register = React.useCallback(
    (id: number, focus: (() => void) | null) => {
      if (focus) focusers.set(id, focus);
      else focusers.delete(id);
    },
    [focusers],
  );

  function start() {
    if (!isStarted || isOver) {
      session.replace(createGame(seed ?? Date.now()));
      setIsStarted(true);
      const fresh = session.get();
      if (fresh.falling) {
        session.say(
          `${NAMES[fresh.falling.kind]}. ${landingOf(fresh)}`,
          "piece",
          true,
        );
      }
    } else if (pausedBy) {
      session.say("Resumed.", "pause", true);
    }
    setPausedBy(null);
    setMode("steer");
    boardRef.current?.focus();
  }

  function steer(action: Action) {
    if (!isStarted || isOver || pausedBy === "user") return;
    if (pausedBy === "blur") setPausedBy(null);
    if (mode === "clear") {
      setMode("steer");
      boardRef.current?.focus();
    }
    session.apply(UPDATES[action]);
  }

  function onPauseButton() {
    togglePause();
    if (pausedBy) boardRef.current?.focus();
  }

  function togglePause() {
    if (!isStarted || isOver) return;
    if (pausedBy) {
      setPausedBy(null);
      session.say("Resumed.", "pause", true);
    } else {
      setPausedBy("user");
      session.say("Paused. Press P to play again.", "pause", true);
    }
  }

  function enterClearing() {
    const next = unvisitedArmed(game);
    const target =
      pieces.find((piece) => next.some((cell) => cell.pieceId === piece.id)) ??
      pieces[0];
    if (target) focusers.get(target.id)?.();
  }

  function reach(target: EventTarget) {
    if (!(target instanceof Element)) return;
    const cell = target.closest<HTMLElement>("[data-cell]")?.dataset.cell;
    if (!cell) return;
    setMode("clear");
    if (session.visit(cell).length > 0) setClears((count) => count + 1);
  }

  function onBoardKeyDown(event: React.KeyboardEvent<HTMLDivElement>) {
    if (event.target !== event.currentTarget) return;
    if (event.key === "Enter" && (!isStarted || isOver)) {
      event.preventDefault();
      start();
      return;
    }
    const action = KEYS[event.key];
    if (!action || event.metaKey || event.ctrlKey || event.altKey) return;
    event.preventDefault();
    if (action === "pause") togglePause();
    else if (action === "mute") sound.setMuted(!sound.isMuted());
    else if (action === "rows") session.say(stackReport(game), "stack");
    else steer(action);
  }

  function onBoardFocus(event: React.FocusEvent<HTMLDivElement>) {
    if (event.target !== event.currentTarget) return;
    setMode("steer");
    setPausedBy((current) => (current === "blur" ? null : current));
  }

  function onGameBlur(event: React.FocusEvent<HTMLDivElement>) {
    const next = event.relatedTarget;
    if (
      next instanceof Node &&
      (gameRef.current?.contains(next) || panelRef.current?.contains(next))
    ) {
      return;
    }
    if (!isStarted || isOver || mode !== "steer") return;
    setPausedBy((current) => current ?? "blur");
  }

  function onStackKeyDown(event: React.KeyboardEvent<HTMLDivElement>) {
    if (event.key !== "Escape" || event.defaultPrevented) return;
    event.preventDefault();
    boardRef.current?.focus();
  }

  const fullRows = `${armed.length} full ${armed.length === 1 ? "row" : "rows"}`;
  const visited = new Set(game.visited);
  const done = Math.max(
    0,
    ...armed.map(
      (row) =>
        game.cells.filter((cell) => cell.row === row && visited.has(cell.id))
          .length,
    ),
  );

  const status = !isStarted
    ? "Full rows don't vanish on their own here: you clear one by stepping onto each of its blocks. Press Start to play."
    : isOver
      ? `Game over. Score ${game.score}.`
      : pausedBy
        ? "Paused."
        : mode === "clear"
          ? `Use the arrow keys, or click, to step onto every block in the highlighted row. ${done} of ${WIDTH} done. The piece waits; Esc goes back to steering.`
          : armed.length > 0
            ? `Full rows don't vanish on their own here. Press Tab, then use the arrow keys to step onto every block in the highlighted row. Touch all ${WIDTH} and it clears.`
            : "Fill a row from edge to edge, then clear it.";

  const chip = !isStarted
    ? "Insert coin"
    : isOver
      ? "Final"
      : pausedBy
        ? "Hold"
        : mode === "clear"
          ? "Clearing"
          : "Steering";

  const headline = !isStarted
    ? "Press start."
    : isOver
      ? "That's the stack."
      : pausedBy
        ? "Take five."
        : mode === "clear"
          ? "Step on every block."
          : armed.length > 0
            ? "Row full!"
            : "Steer the piece.";

  return (
    <Shell
      title="Menu Tetris"
      subtitle="Fill a row, then step through it to clear it"
      hints={hints}
      stageClassName="flex-col items-center justify-center gap-8 sm:flex-row sm:gap-16"
      stats={[
        {
          label: "Score",
          isAccent: true,
          value: (
            <>
              <span aria-hidden="true">
                {game.score.toLocaleString("en-US")}
              </span>
              <span className="sr-only">{game.score}</span>
            </>
          ),
        },
        { label: "Level", value: currentLevel },
        { label: "Lines", value: game.lines },
      ]}
      actions={
        <div ref={panelRef} onBlur={onGameBlur} className="contents">
          {mode === "steer" ? (
            <Button
              className={glassClass}
              disabled={pieces.length === 0}
              onClick={enterClearing}
            >
              Clear rows
            </Button>
          ) : (
            <Button
              className={glassClass}
              onClick={() => boardRef.current?.focus()}
            >
              Back to steering
            </Button>
          )}
          <Button
            className={roundClass}
            aria-label="Sound"
            aria-pressed={!isMuted}
            onClick={() => {
              sound.setMuted(!isMuted);
              if (isStarted && !isOver && !pausedBy && mode === "steer") {
                boardRef.current?.focus();
              }
            }}
          >
            <svg aria-hidden="true" viewBox="0 0 24 24" className="size-[18px]">
              <path d="M4 9h4l5-4v14l-5-4H4z" fill="currentColor" />
              {isMuted ? (
                <path
                  d="M17 9l5 6M22 9l-5 6"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                />
              ) : (
                <path
                  d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                />
              )}
            </svg>
          </Button>
          <Button
            className={pauseClass}
            aria-label={pausedBy ? "Resume" : "Pause"}
            disabled={!isStarted || isOver}
            onClick={onPauseButton}
          >
            <svg aria-hidden="true" viewBox="0 0 24 24" className="size-4">
              {pausedBy ? (
                <path d="M7 4.5v15l12.5-7.5z" fill="currentColor" />
              ) : (
                <path d="M6 5h4v14H6zM14 5h4v14h-4z" fill="currentColor" />
              )}
            </svg>
          </Button>
        </div>
      }
      drawer={{
        label: "Pieces & how to play",
        title: "Pieces & how to play",
        swatches: KEY_ORDER.slice(0, 4).map((kind) => WIDGETS[kind].color),
        content: (
          <>
            <p className="font-ui text-sm leading-5 text-secondary-foreground">
              Every piece is a real widget, like a toolbar or a menu. Here a
              full row doesn&apos;t vanish on its own. When one fills up it
              lights up: press Tab, or click a block in it, then use the arrow
              keys to step onto every block in that row. Once you&apos;ve
              touched them all, the row clears. The falling piece waits while
              you do.
            </p>
            <ul className="flex flex-col gap-1">
              {KEY_ORDER.map((kind) => (
                <li
                  key={kind}
                  className="flex items-center gap-3 rounded-control px-3 py-2 font-ui text-sm leading-[18px] text-secondary-foreground odd:bg-white/4"
                >
                  <span
                    aria-hidden="true"
                    className="size-3.5 shrink-0 rounded-[4px]"
                    style={{ backgroundColor: WIDGETS[kind].color }}
                  />
                  {WIDGETS[kind].name}
                </li>
              ))}
            </ul>
          </>
        ),
      }}
    >
      <div ref={gameRef} onBlur={onGameBlur} className="contents">
        <div
          ref={boardRef}
          role="application"
          aria-roledescription="game board"
          aria-label="Menu Tetris board"
          aria-describedby="menu-tetris-help"
          tabIndex={0}
          data-mode={mode}
          onKeyDown={onBoardKeyDown}
          onFocus={onBoardFocus}
          className="group/board relative shrink-0 overflow-clip rounded-control border-[1.5px] border-white/15 bg-background p-1.5 shadow-[0_0_0_6px_#ffffff08,0_24px_60px_#00000099] outline-none [--cell:clamp(0.9rem,min(calc((100vw-3rem)/10.5),calc((100dvh-300px)/20)),2rem)] focus-visible:border-ring data-[mode=clear]:border-primary data-[mode=clear]:shadow-[0_0_0_6px_color-mix(in_srgb,var(--color-primary)_8%,transparent),0_24px_60px_color-mix(in_srgb,var(--color-primary)_15%,transparent)]"
        >
          <div
            className="grid gap-0.5"
            style={{
              gridTemplateColumns: `repeat(${WIDTH}, var(--cell))`,
              gridTemplateRows: `repeat(${HEIGHT}, var(--cell))`,
            }}
          >
            {Array.from({ length: HEIGHT }, (_, row) => (
              <div
                key={`row-${row}`}
                aria-hidden="true"
                data-armed={armed.includes(row) ? "" : undefined}
                className="col-span-full bg-white/3 data-armed:-mx-0.5 data-armed:-my-px data-armed:bg-primary/25"
                style={{ gridRow: row + 1 }}
              />
            ))}
            {ghost
              ? cellsOf(ghost).map((point) => (
                  <div
                    key={`ghost-${point.row}-${point.col}`}
                    aria-hidden="true"
                    className="border-2 border-dashed border-foreground/30"
                    style={{
                      gridRow: point.row + 1,
                      gridColumn: point.col + 1,
                    }}
                  />
                ))
              : null}
            <div
              ref={stackRef}
              className="contents"
              onFocus={(event) => reach(event.target)}
              onClick={(event) => reach(event.target)}
              onKeyDown={onStackKeyDown}
            >
              {pieces.map((piece) => (
                <PieceWidget
                  key={piece.id}
                  piece={piece}
                  onRegister={register}
                />
              ))}
            </div>
            {falling ? (
              <div inert className="contents">
                <PieceWidget piece={falling} />
              </div>
            ) : null}
          </div>
          {!isStarted || isOver || pausedBy ? (
            <div className="absolute inset-0 grid place-content-center justify-items-center gap-3 bg-background/80 p-4 text-center backdrop-blur-[2px]">
              <p className="font-ui text-[28px] leading-8 font-bold tracking-[-0.03em]">
                {!isStarted ? "Menu Tetris" : isOver ? "Game over" : "Paused"}
              </p>
              {isOver ? (
                <p className="font-ui text-sm leading-5 text-muted-foreground tabular-nums">
                  Score {game.score} · {game.lines} lines
                </p>
              ) : null}
              <Button className={startClass} onClick={start}>
                {!isStarted ? "Start" : isOver ? "Play again" : "Resume"}
              </Button>
            </div>
          ) : null}
        </div>
        <div className="flex w-full max-w-[360px] flex-col gap-8">
          <div className="flex flex-col gap-2.5">
            <p
              aria-hidden="true"
              className="flex flex-wrap items-center gap-2.5"
            >
              <span className="rounded-control bg-primary px-3 py-[5px] font-ui text-xs leading-4 font-semibold text-primary-foreground">
                {chip}
              </span>
              {armed.length > 0 ? (
                <span className="silk-label">{fullRows}</span>
              ) : null}
            </p>
            <p
              aria-hidden="true"
              className="font-ui text-[40px] leading-11 font-bold tracking-[-0.035em]"
            >
              {headline}
            </p>
            <p
              className="font-ui text-base leading-6 text-secondary-foreground"
              data-mode={mode}
            >
              {status}
            </p>
            {isStarted &&
            !isOver &&
            !pausedBy &&
            mode === "steer" &&
            armed.length > 0 ? (
              <Button className={`${startClass} w-fit`} onClick={enterClearing}>
                Clear the row
              </Button>
            ) : null}
          </div>
          <div className="flex flex-col gap-2.5 max-sm:hidden">
            <p className="silk-label">Next up · {WIDGETS[game.next].name}</p>
            <div
              inert
              className="silk-glass grid w-fit gap-0.5 rounded-control p-2.5 [--cell:1.75rem]"
              style={{
                gridTemplateColumns: "repeat(4, var(--cell))",
                gridTemplateRows: "repeat(2, var(--cell))",
              }}
            >
              {isStarted ? (
                <PieceWidget key={game.next} piece={nextView(game.next)} />
              ) : null}
            </div>
          </div>
          <div className="flex flex-col gap-2.5">
            <p aria-hidden="true" className="silk-label">
              Steering pad
            </p>
            <Toolbar
              aria-label="Steering pad"
              className="grid touch-manipulation grid-cols-6 gap-2"
            >
              {PAD.map((button) => (
                <ToolbarButton
                  key={button.action}
                  aria-label={button.label}
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => steer(button.action)}
                  className="silk-glass grid h-13 place-items-center rounded-control text-xl text-foreground select-none hover:bg-white/10 active:bg-foreground active:text-background"
                >
                  <span aria-hidden="true">{button.glyph}</span>
                </ToolbarButton>
              ))}
            </Toolbar>
          </div>
        </div>
      </div>
      <p
        ref={liveRef}
        role="status"
        aria-live="polite"
        aria-atomic="true"
        className="sr-only"
      />
      <div id="menu-tetris-help" hidden>
        <p>Keys</p>
        <ul>
          <li>
            Left and Right move, Down drops a row, Space drops all the way.
          </li>
          <li>Up or X rotates right, Z rotates left, P pauses, M mutes.</li>
          <li>
            R reads how full the lowest rows are and which columns are open.
          </li>
          <li>
            Tab leaves the board for the stack. Arrow through every cell of an
            armed row to clear it. The piece waits while you clear.
          </li>
          <li>Escape goes back to steering.</li>
        </ul>
      </div>
    </Shell>
  );
}
