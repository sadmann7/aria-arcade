// @vitest-environment jsdom
import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";

import { experiments } from "@/experiments";

import { Launcher } from "./launcher";

afterEach(cleanup);

function experimentLinks() {
  const list = screen
    .getByRole("heading", { name: "Experiments" })
    .closest("section")
    ?.querySelector("ul");
  if (!list) throw new Error("Missing the experiment list.");
  return within(list).getAllByRole("link");
}

it("links every experiment to its page", () => {
  render(<Launcher experiments={experiments} />);
  const links = experimentLinks();
  expect(links.map((link) => link.textContent)).toEqual(
    experiments.map((experiment) => experiment.title),
  );
  expect(links.map((link) => link.getAttribute("href"))).toEqual(
    experiments.map((experiment) => `/${experiment.slug}`),
  );
});

it("describes each link with its experiment's description", () => {
  render(<Launcher experiments={experiments} />);
  for (const [index, link] of experimentLinks().entries()) {
    const description = document.getElementById(
      link.getAttribute("aria-describedby") ?? "",
    );
    expect(description?.textContent).toBe(experiments[index]?.description);
  }
});

it("says so when there are no experiments", () => {
  render(<Launcher experiments={[]} />);
  expect(screen.getByText("No experiments yet.")).not.toBeNull();
});
