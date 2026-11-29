// @vitest-environment jsdom
import { act, cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeAll, expect, it } from "vitest";

import { experiments } from "@/experiments";

import { Launcher } from "./launcher";

beforeAll(() => {
  HTMLElement.prototype.showPopover = function () {};
  HTMLElement.prototype.hidePopover = function () {};
  Element.prototype.getAnimations = () => [];
  Element.prototype.scrollIntoView = function () {};
  document.head.append(
    Object.assign(document.createElement("style"), {
      textContent: "[popover] { display: block !important }",
    }),
  );
});

afterEach(cleanup);

function shelfLinks() {
  return within(
    screen.getByRole("toolbar", { name: "Experiment shelf" }),
  ).getAllByRole("link");
}

function featuredTitle() {
  return document.getElementById("launcher-featured")?.textContent;
}

it("puts every experiment on the shelf as a link to its page", () => {
  render(<Launcher experiments={experiments} />);
  const links = shelfLinks();
  expect(links.map((link) => link.textContent?.trim())).toEqual(
    experiments.map((experiment) => expect.stringContaining(experiment.title)),
  );
  expect(links.map((link) => link.getAttribute("href"))).toEqual(
    experiments.map((experiment) => `/${experiment.slug}`),
  );
  for (const [index, link] of links.entries()) {
    const description = document.getElementById(
      link.getAttribute("aria-describedby") ?? "",
    );
    expect(description?.textContent).toBe(experiments[index]?.description);
  }
});

it("features the experiment the arrow keys land on", async () => {
  const user = userEvent.setup();
  render(<Launcher experiments={experiments} />);
  const [first, second] = experiments;
  if (!first || !second) throw new Error("Needs two experiments.");
  act(() => shelfLinks()[0]?.focus());
  expect(featuredTitle()).toBe(first.title);

  await user.keyboard("{ArrowRight}");
  expect(document.activeElement).toBe(shelfLinks()[1]);
  expect(featuredTitle()).toBe(second.title);
  expect(
    screen
      .getByRole("link", { name: `Play ${second.title}` })
      .getAttribute("href"),
  ).toBe(`/${second.slug}`);
});

it("opens How it works with the question mark key", async () => {
  const user = userEvent.setup();
  render(<Launcher experiments={experiments} />);
  expect(screen.queryByText(/Arrow along the shelf/)).toBeNull();
  await user.keyboard("?");
  expect(screen.getByText(/Arrow along the shelf/)).not.toBeNull();
});
