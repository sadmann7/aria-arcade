"use client";

import { announce } from "@ui-sdk/core";
import * as React from "react";

import type { LinuxVmHandle, VmRuntimeKind } from "@/lib/linux-grid/demo-shell";

import {
  describeCommandOutput,
  nextOutputMark,
} from "@/lib/linux-grid/output-announcement";
import {
  createTerminalBuffer,
  type TerminalSnapshot,
} from "@/lib/linux-grid/terminal-buffer";
import { bootLinuxVm } from "@/lib/linux-grid/v86-client";

const OUTPUT_QUIET_MS = 400;

export type BootPhase = "loading" | "booting" | "ready";

export interface LinuxVmState {
  runtimeKind: VmRuntimeKind | "loading";
  bootPhase: BootPhase;
  bootGeneration: number;
  isMissingEngine: boolean;
  errorMessage: string | null;
  bootMs: number | null;
  vgaWrites: number;
  vgaSize: { cols: number; rows: number };
  snapshot: TerminalSnapshot;
  sendInput: (text: string) => void;
  runCommand: (command: string) => void;
  reboot: () => void;
  readCell: (row: number, col: number) => string;
  getRowCount: () => number;
}

export function useLinuxVm(): LinuxVmState {
  const [buffer] = React.useState(() => createTerminalBuffer());
  const [bootGeneration, setBootGeneration] = React.useState(0);
  const handleRef = React.useRef<LinuxVmHandle | null>(null);
  const pendingDestroyRef = React.useRef<Promise<void>>(Promise.resolve());
  const rafRef = React.useRef<number | null>(null);
  const bootStartRef = React.useRef(0);
  const vgaWritesRef = React.useRef(0);
  const bootCompletedRef = React.useRef(false);
  const commandLineIdRef = React.useRef<number | null>(null);
  const outputTimerRef = React.useRef<number | null>(null);

  const [runtimeKind, setRuntimeKind] = React.useState<
    VmRuntimeKind | "loading"
  >("loading");
  const [bootPhase, setBootPhase] = React.useState<BootPhase>("loading");
  const [isMissingEngine, setIsMissingEngine] = React.useState(false);
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);
  const [bootMs, setBootMs] = React.useState<number | null>(null);
  const [vgaWrites, setVgaWrites] = React.useState(0);
  const [vgaSize, setVgaSize] = React.useState({ cols: 80, rows: 25 });
  const [snapshot, setSnapshot] = React.useState<TerminalSnapshot>(() =>
    buffer.getSnapshot(),
  );

  React.useEffect(() => {
    const abortController = new AbortController();
    let isCancelled = false;
    buffer.reset();
    vgaWritesRef.current = 0;
    bootCompletedRef.current = false;
    commandLineIdRef.current = null;
    bootStartRef.current = performance.now();

    const announceOutput = () => {
      outputTimerRef.current = null;
      const mark = commandLineIdRef.current;
      if (isCancelled || mark === null) return;
      const { dmesg } = buffer.getSnapshot();
      const message = describeCommandOutput(
        dmesg,
        mark,
        buffer.getNextLineId(),
      );
      if (message) announce(message);
      commandLineIdRef.current = nextOutputMark(dmesg, buffer.getNextLineId());
    };

    const flush = () => {
      rafRef.current = null;
      if (isCancelled) return;
      const next = buffer.getSnapshot();
      setSnapshot(next);
      setVgaWrites(vgaWritesRef.current);
      if (next.hasShellPrompt && !bootCompletedRef.current) {
        bootCompletedRef.current = true;
        setBootPhase("ready");
        setBootMs(
          Math.max(1, Math.round(performance.now() - bootStartRef.current)),
        );
        const system =
          handleRef.current?.kind === "v86"
            ? "x86 Buildroot Linux"
            : "Demo Kernel Shell";
        announce(
          `${system} ${bootGeneration > 0 ? "rebooted" : "booted"} and ready.`,
        );
      }
      if (commandLineIdRef.current !== null) {
        if (outputTimerRef.current !== null) {
          clearTimeout(outputTimerRef.current);
        }
        outputTimerRef.current = window.setTimeout(
          announceOutput,
          OUTPUT_QUIET_MS,
        );
      }
    };

    const scheduleFlush = () => {
      if (rafRef.current !== null || isCancelled) return;
      rafRef.current = requestAnimationFrame(flush);
    };

    const start = async () => {
      await pendingDestroyRef.current;
      if (isCancelled) return;
      const result = await bootLinuxVm(
        {
          onSerialBytes: (bytes) => {
            if (isCancelled) return;
            for (const byte of bytes) {
              buffer.writeByte(byte);
            }
            scheduleFlush();
          },
          onVgaWrite: () => {
            if (isCancelled) return;
            vgaWritesRef.current += 1;
            scheduleFlush();
          },
          onVgaResize: (cols, rows) => {
            if (isCancelled) return;
            setVgaSize({ cols, rows });
          },
          onReady: () => {
            if (isCancelled) return;
            setBootPhase((prev) => (prev === "ready" ? prev : "booting"));
          },
          onError: (message) => {
            if (isCancelled) return;
            setErrorMessage(message);
          },
        },
        abortController.signal,
      );

      if (isCancelled) {
        await result.handle.destroy();
        return;
      }

      handleRef.current = result.handle;
      setRuntimeKind(result.handle.kind);
      setIsMissingEngine(result.isMissingEngine);
      setBootPhase((prev) => (prev === "ready" ? prev : "booting"));
      scheduleFlush();
    };

    void start();

    return () => {
      isCancelled = true;
      abortController.abort();
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      if (outputTimerRef.current !== null) {
        clearTimeout(outputTimerRef.current);
        outputTimerRef.current = null;
      }
      const active = handleRef.current;
      handleRef.current = null;
      if (active) {
        pendingDestroyRef.current = active.destroy();
      }
    };
  }, [buffer, bootGeneration]);

  const markCommand = () => {
    commandLineIdRef.current ??= buffer.getNextLineId();
  };

  const sendInput = (text: string) => {
    if (/[\r\n]/.test(text)) markCommand();
    handleRef.current?.sendInput(text);
  };

  const runCommand = (command: string) => {
    const cleaned = command.replace(/\r?\n$/, "");
    markCommand();
    handleRef.current?.sendInput(`${cleaned}\n`);
  };

  // v86 only loads bzimage during initial construction, so reboot builds a fresh VM.
  const reboot = () => {
    buffer.reset();
    vgaWritesRef.current = 0;
    bootCompletedRef.current = false;
    bootStartRef.current = performance.now();
    setBootPhase("booting");
    setBootMs(null);
    setVgaWrites(0);
    setErrorMessage(null);
    setSnapshot(buffer.getSnapshot());
    setBootGeneration((generation) => generation + 1);
  };

  const readCell = (row: number, col: number) => buffer.readCell(row, col);

  const getRowCount = () => buffer.getRowCount();

  return {
    runtimeKind,
    bootPhase,
    bootGeneration,
    isMissingEngine,
    errorMessage,
    bootMs,
    vgaWrites,
    vgaSize,
    snapshot,
    sendInput,
    runCommand,
    reboot,
    readCell,
    getRowCount,
  };
}
