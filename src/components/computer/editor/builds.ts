import type * as React from "react";

import type { Layout, Signals } from "@/lib/circuit/circuit";

import {
  AdderReadout,
  type ReadoutProps,
  RegisterReadout,
} from "@/components/editor/readout";
import { fourBitAdder, readNumber, readSum } from "@/lib/builds/adder";
import { clockAndRegister, qLamp, registerBits } from "@/lib/builds/register";

export type BuildName = "adder" | "register";

interface Build {
  label: string;
  layout: Layout;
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
};
