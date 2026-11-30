import type { Metadata } from "next";

import { BrandSheet, Frame } from "@/components/brand/brand-sheet";

export const metadata: Metadata = {
  title: "Brand",
  robots: { index: false, follow: false },
};

export default async function BrandPage({ searchParams }: PageProps<"/brand">) {
  const { frame } = await searchParams;
  if (typeof frame === "string") return <Frame frame={frame} />;
  return <BrandSheet />;
}
