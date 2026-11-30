import { existsSync } from "node:fs";
import { describe, expect, test } from "vitest";

import { builds } from "@/components/computer/editor/builds";

import { chapterOf, chapters } from "./chapters";

describe("chapters", () => {
  test("each link to a page and give three things to try", () => {
    for (const chapter of chapters) {
      expect(existsSync(`src/app${chapter.href}/page.tsx`)).toBe(true);
      expect(chapter.tries).toHaveLength(3);
    }
  });

  test("cover every board, in order, each pointing to the next", () => {
    for (const name of Object.keys(builds)) {
      expect(chapterOf(name as keyof typeof builds).chapter?.name).toBe(name);
    }
    expect(chapterOf("adder")).toMatchObject({ number: 1, next: chapters[1] });
    expect(chapterOf("doom").next).toBe(undefined);
  });
});
