import type { Metadata } from "next";

import { MotionEditor } from "@/experiments/motion-editor/motion-editor";

export const metadata: Metadata = {
  title: "Motion Editor",
  description:
    "SVG keyframe animation editor with a Waterfall tracklist, Timeline scene markers, Image Cropper camera viewport, and a Drawer easing and asset shelf.",
};

export default function MotionEditorPage() {
  return <MotionEditor />;
}
