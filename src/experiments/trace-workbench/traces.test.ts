import { describe, expect, test } from "vitest";

import {
  filterSpans,
  flattenSpans,
  OTEL_SPANS,
  parseFilterQuery,
  payloadToTree,
} from "./traces";

describe("trace workbench query and payload engine", () => {
  test("parses structured token chips and inline text predicates", () => {
    const query = parseFilterQuery([
      { type: "service", value: "payments", label: "service:payments" },
      " status:5xx >200ms stripe",
    ]);
    expect(query).toEqual({
      services: ["payments"],
      statuses: ["5xx"],
      minLatencyMs: 200,
      textTerms: ["stripe"],
    });
  });

  test("ignores a trigger word that hasn't become a chip yet", () => {
    expect(parseFilterQuery(["@pay #5 >"]).textTerms).toEqual([]);
  });

  test("preserves ancestor spans when nested children match filters", () => {
    const query = parseFilterQuery([
      { type: "status", value: "5xx", label: "status:5xx" },
    ]);
    const filtered = filterSpans(OTEL_SPANS, query);
    const ids = flattenSpans(filtered).map((span) => span.value);
    expect(ids).toEqual([
      "edge-checkout",
      "payments-charge",
      "payments-primary",
    ]);
  });

  test("converts span payload into a three-branch tree", () => {
    const root = OTEL_SPANS[0];
    expect(root).toBeDefined();
    if (!root) return;
    const tree = payloadToTree(root);
    expect(tree.items.map((node) => node.value)).toEqual([
      "group:attributes",
      "group:headers",
      "group:events",
    ]);
    expect(tree.items[0]?.children?.length).toBeGreaterThan(0);
  });
});
