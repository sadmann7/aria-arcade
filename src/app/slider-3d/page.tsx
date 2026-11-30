import type { Metadata } from "next";

import { Slider3D } from "@/components/slider-3d/slider-3d";

export const metadata: Metadata = {
  title: "Slider 3D",
  description:
    "A real-time 3D raycaster rendered entirely in vertical dual-thumb UI SDK Sliders. Grab any wall thumb to bend or collapse walls open.",
};

export default function Slider3DPage() {
  return <Slider3D />;
}
