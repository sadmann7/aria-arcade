import type { Metadata } from "next";

import { LinuxGrid } from "@/components/linux-grid/linux-grid";

export const metadata: Metadata = {
  title: "Linux Grid",
  description:
    "Boot real x86 Buildroot Linux inside a virtualized UI SDK ARIA grid with rectangular cell selection and movable Dialog windows on an infinite canvas.",
};

export default function LinuxGridPage() {
  return <LinuxGrid />;
}
