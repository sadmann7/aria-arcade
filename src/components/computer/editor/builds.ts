import type * as React from "react";

import type { Layout, Signals } from "@/lib/circuit/circuit";

import {
  AdderReadout,
  CpuReadout,
  type ReadoutProps,
  RegisterReadout,
} from "@/components/editor/readout";
import { fourBitAdder, readNumber, readSum } from "@/lib/builds/adder";
import {
  accumulatorLamp,
  dataBits,
  pcBits,
  pcLamp,
  simpleCpu,
} from "@/lib/builds/cpu";
import { clockAndRegister, qLamp, registerBits } from "@/lib/builds/register";

export type BuildName = "adder" | "register" | "cpu";

interface Build {
  label: string;
  layout: Layout;
  tickMs?: number;
  ticksPerFrame?: number;
  fitTop?: number;
  summary: (signals: Signals) => string;
  Readout: React.ComponentType<ReadoutProps>;
}

export const builds: Record<BuildName, Build> = {
  adder: {
    label: "Four-bit adder built from NAND gates",
    layout: fourBitAdder(),
    summary: (signals) => `Sum ${readSum(signals)}`,
    Readout: AdderReadout,
  },
  register: {
    label: "Clock and four-bit register built from NAND gates",
    layout: clockAndRegister(),
    summary: (signals) => `Q ${readNumber(signals, qLamp, registerBits)}`,
    Readout: RegisterReadout,
  },
  cpu: {
    label: "Four-bit CPU built from NAND gates",
    layout: simpleCpu(),
    tickMs: 30,
    ticksPerFrame: 3,
    fitTop: 220,
    summary: (signals) =>
      `PC ${readNumber(signals, pcLamp, pcBits)}, A ${readNumber(signals, accumulatorLamp, dataBits)}`,
    Readout: CpuReadout,
  },
};
