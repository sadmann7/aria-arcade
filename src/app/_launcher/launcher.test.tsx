// @vitest-environment jsdom
import { act, cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, expect, it } from "vitest";

import { experiments } from "@/experiments";

import { Launcher } from "./launcher";

afterEach(cleanup);

function cartridges() {
  return within(
    screen.getByRole("toolbar", { name: "Experiments" }),
  ).getAllByRole("link");
}

it("puts one cartridge per experiment on the shelf, linked to its page", () => {
  render(<Launcher experiments={experiments} />);
  const links = cartridges();
  expect(links.map((link) => link.getAttribute("href"))).toEqual(
    experiments.map((experiment) => `/${experiment.slug}`),
  );
  for (const experiment of experiments) {
    expect(
      within(screen.getByRole("toolbar")).getByRole("link", {
        name: experiment.title,
      }),
    ).not.toBeNull();
  }
});

it("describes each cartridge with its experiment's description", () => {
  render(<Launcher experiments={experiments} />);
  for (const [index, link] of cartridges().entries()) {
    const description = document.getElementById(
      link.getAttribute("aria-describedby") ?? "",
    );
    expect(description?.textContent).toBe(experiments[index]?.description);
  }
});

it("moves between cartridges with the arrow keys, Home and End", async () => {
  const user = userEvent.setup();
  render(<Launcher experiments={experiments} />);
  const links = cartridges();

  act(() => links[0]?.focus());
  await user.keyboard("{ArrowRight}");
  expect(document.activeElement).toBe(links[1]);
  await user.keyboard("{End}");
  expect(document.activeElement).toBe(links.at(-1));
  await user.keyboard("{Home}");
  expect(document.activeElement).toBe(links[0]);
  await user.keyboard("{ArrowLeft}");
  expect(document.activeElement).toBe(links.at(-1));
});

it("keeps the shelf to one tab stop", async () => {
  const user = userEvent.setup();
  render(<Launcher experiments={experiments} />);

  act(() => cartridges()[1]?.focus());
  await user.tab();
  expect(screen.getByRole("toolbar").contains(document.activeElement)).toBe(
    false,
  );
});

it("shows the focused cartridge in the detail panel", async () => {
  const user = userEvent.setup();
  render(<Launcher experiments={experiments} />);
  const [first, second] = experiments;
  if (!first || !second) throw new Error("Needs two experiments.");

  expect(
    screen.getByRole("link", { name: `Play ${first.title}` }),
  ).toHaveProperty("pathname", `/${first.slug}`);
  act(() => cartridges()[0]?.focus());
  await user.keyboard("{ArrowRight}");
  expect(
    screen.getByRole("link", { name: `Play ${second.title}` }),
  ).toHaveProperty("pathname", `/${second.slug}`);
});

it("keeps the detail panel on the focused cartridge while the pointer hovers another", async () => {
  const user = userEvent.setup();
  render(<Launcher experiments={experiments} />);
  const [, second, third] = experiments;
  if (!second || !third) throw new Error("Needs three experiments.");

  act(() => cartridges()[1]?.focus());
  await user.hover(cartridges()[2] as HTMLElement);
  expect(
    screen.getByRole("link", { name: `Play ${second.title}` }),
  ).toHaveProperty("pathname", `/${second.slug}`);
  expect(
    screen.queryByRole("link", { name: `Play ${third.title}` }),
  ).toBeNull();
});

it("says so when there are no experiments", () => {
  render(<Launcher experiments={[]} />);
  expect(screen.getByText("No experiments yet.")).not.toBeNull();
  expect(screen.queryByRole("toolbar")).toBeNull();
});
