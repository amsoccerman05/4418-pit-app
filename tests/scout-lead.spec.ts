import { expect, test } from "@playwright/test";
import { observation, scoutTab, setupScouting } from "./scouting-fixture";

test("scout lead builds a brief and adds a team from synced evidence", async ({ page }) => {
  const fixture = await setupScouting(page, {
    observations: [
      observation(4, 1619, { auto_fuel: 7, teleop_fuel: 10 }),
      observation(5, 1619, { notes: "Consistent cycle partner" }),
      observation(5, 2996, {}, "pit"),
    ],
  });
  await scoutTab(page, "Scout Lead");
  await expect(page.getByRole("heading", { name: "Event evidence" })).toBeVisible();
  await page.getByLabel("Match lineup").selectOption("2026test_qm17");
  await expect(page.getByText("Red 2 · Team 1619")).toBeVisible();
  await page.getByLabel("Strategy notes: auto, roles, and endgame").fill("1619 starts on the left.");
  await page.getByRole("button", { name: "Preview brief", exact: true }).click();
  await expect(page.getByLabel("Match brief", { exact: true })).toHaveValue(/1619 starts on the left/);
  await expect(page.getByLabel("Match brief", { exact: true })).toHaveValue(/Red 2: 1619/);
  await page.getByLabel("Find team").fill("1619");
  const table = page.getByRole("table", { name: "Synced match evidence by team" });
  await expect(table.getByRole("row")).toHaveCount(2);
  await page.getByRole("button", { name: "Add team 1619 to picklist" }).click();
  await page.getByLabel("Pick notes", { exact: true }).fill("Consistent cycle partner");
  await page.getByRole("button", { name: "Save pick" }).click();
  await expect(page.getByText("On picklist", { exact: true })).toBeVisible();
  expect(fixture.mutations().map(c => c.body.action)).toEqual(["picklist"]);
  expect(fixture.state.picklist[0]).toMatchObject({
    rank: 1, team_number: 1619, notes: "Consistent cycle partner",
  });
  expect(fixture.pageErrors).toEqual([]);
});

test("normal student does not receive scout lead controls", async ({ page }) => {
  const fixture = await setupScouting(page, { role: "student", canManage: false });
  await expect(page.getByRole("button", { name: "Scout Lead", exact: true })).toHaveCount(0);
  expect(fixture.mutations()).toHaveLength(0);
});
