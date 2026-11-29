import type { Metadata } from "next";

import { ShaderStudio } from "@/experiments/shader-studio/shader-studio";

export const metadata: Metadata = {
  title: "Shader Studio",
  description:
    "Procedural CSS filter and texture studio with 2D Color Pickers, Image Cropper UV sampling, checkable pass Tree, Trigger Menu editor, and multi-page Command palette.",
};

export default function ShaderStudioPage() {
  return <ShaderStudio />;
}
