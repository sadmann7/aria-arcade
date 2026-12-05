import type { MetadataRoute } from "next";

import { chapters } from "@/lib/computer/chapters";
import { experiments } from "@/lib/experiments";
import { siteUrl } from "@/lib/site";

export default function sitemap(): MetadataRoute.Sitemap {
  const paths = [
    "/",
    ...experiments.map((experiment) => `/${experiment.slug}`),
    ...chapters.map((chapter) => chapter.href),
  ];
  return paths.map((path) => ({ url: `${siteUrl}${path}` }));
}
