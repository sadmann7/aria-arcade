import type * as React from "react";

import type { Layout, Signals } from "@/lib/computer/circuit/circuit";

import { fourBitAdder, readNumber, readSum } from "@/lib/computer/builds/adder";
import {
  accumulatorLamp,
  dataBits,
  pcBits,
  pcLamp,
  simpleCpu,
} from "@/lib/computer/builds/cpu";
import {
  clockAndRegister,
  qLamp,
  registerBits,
} from "@/lib/computer/builds/register";
import {
  coreBoard,
  readPc,
  readRegister,
} from "@/lib/computer/builds/riscv/board";

import {
  AdderReadout,
  CoreReadout,
  CpuReadout,
  type ReadoutProps,
  RegisterReadout,
} from "./readout";

export type BuildName = "adder" | "register" | "cpu" | "core";

interface Build {
  label: string;
  // Built when its page opens, since the core takes a second to power on.
  layout: () => Layout;
  tickMs?: number;
  fitTop?: number;
  summary: (signals: Signals) => string;
  Readout: React.ComponentType<ReadoutProps>;
}

export const builds: Record<BuildName, Build> = {
  adder: {
    label: "Four-bit adder built from NAND gates",
    layout: fourBitAdder,
    summary: (signals) => `Sum ${readSum(signals)}`,
    Readout: AdderReadout,
  },
  register: {
    label: "Clock and four-bit register built from NAND gates",
    layout: clockAndRegister,
    fitTop: 150,
    summary: (signals) => `Q ${readNumber(signals, qLamp, registerBits)}`,
    Readout: RegisterReadout,
  },
  cpu: {
    label: "Four-bit CPU built from NAND gates",
    layout: simpleCpu,
    tickMs: 25,
    fitTop: 220,
    summary: (signals) =>
      `PC ${readNumber(signals, pcLamp, pcBits)}, A ${readNumber(signals, accumulatorLamp, dataBits)}`,
    Readout: CpuReadout,
  },
  core: {
    label: "RV32I core built from NAND gates",
    layout: coreBoard,
    tickMs: 20,
    fitTop: 150,
    summary: (signals) =>
      `PC ${readPc(signals)}, x1 ${readRegister(signals, 1)}`,
    Readout: CoreReadout,
  },
};
