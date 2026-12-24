import { test, expect, type Locator, type Page } from "@playwright/test";
import { actorId, observation, scoutTab, setupScouting } from "./scouting-fixture";

async function fitsPage(page: Page) {
  await expect.poll(() => page.evaluate(() =>
    document.documentElement.scrollWidth <= window.innerWidth
  )).toBe(true);
}

async function hasTouchHeight(control: Locator) {
  await expect(control).toBeVisible();
  const bounds = await control.boundingBox();
  expect(bounds?.height).toBeGreaterThanOrEqual(44);
}

test("scouting actions and lineup controls fit and use full-height touch targets", async ({ page }, info) => {
  if (info.project.name === "phone") await page.setViewportSize({ width: 320, height: 844 });
  await setupScouting(page, {
    observations: [observation(17, 4418, { alliance: "red", station: 1 })]
  });
  await fitsPage(page);
  await hasTouchHeight(page.getByRole("button", { name: "Sync reports" }));
  const nav = page.getByRole("navigation", { name: "Scouting sections" });
  for (const tab of await nav.getByRole("button").all()) {
    await hasTouchHeight(tab);
  }

  await scoutTab(page, "Assignments");
  const row = page.locator(".scout-assignment-grid tbody tr").filter({ hasText: "Q17" });
  await expect(row).toContainText("1/6 reports in");
  const toggle = page.getByText("Show all matches", { exact: true });
  await hasTouchHeight(toggle);
  const scout = row.getByLabel("Q17 Red 2 scout");
  await hasTouchHeight(scout);
  await scout.selectOption(actorId);
  await expect(row.locator(".scout-grid-assignee")).toHaveText("Fixture Scout A");
  const save = row.getByRole("button", { name: "Save lineup" });
  await hasTouchHeight(save);
  await expect(save).toHaveClass("primary");
  await hasTouchHeight(row.getByRole("button", { name: "Discard edits" }));
  await fitsPage(page);

  await scoutTab(page, "Scout");
  await page.getByRole("button", { name: "New match report" }).click();
  for (const button of await page.getByRole("button", { name: "Set 0 fuel" }).all()) {
    await hasTouchHeight(button);
  }
  for (const button of await page.getByRole("button", { name: "Couldn’t count" }).all()) {
    await hasTouchHeight(button);
  }
  const team = page.getByLabel("Team number", { exact: true });
  await hasTouchHeight(team);
  await team.focus();
  await expect(team).toBeFocused();
  await expect(team).toHaveCSS("outline-style", "solid");
  await hasTouchHeight(page.getByRole("button", { name: "Submit report" }));
  await fitsPage(page);
});
