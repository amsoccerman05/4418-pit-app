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

test("a scout's offline practice report reaches a second browser exactly once", async ({ browser, context, page }) => {
  const observations: ReturnType<typeof observation>[] = [];
  const scout = await setupScouting(page, { role: "student", observations });
  const coachContext = await browser.newContext();
  try {
    const coach = await coachContext.newPage();
    await setupScouting(coach, { role: "mentor", observations });
    await scoutTab(coach, "Scout Lead");

    const refreshCoach = async () => {
      const refresh = coach.getByRole("button", { name: "Refresh scouting data", exact: true });
      await refresh.click();
      await expect(refresh).toBeEnabled();
    };
    const coachReport = coach.getByRole("row").filter({
      has: coach.getByRole("rowheader", { name: "3648", exact: true }),
    });

    await context.setOffline(true);
    await expect(page.locator(".scout-sync")).toContainText("Offline");
    await page.getByRole("button", { name: "New match report", exact: true }).click();
    await page.getByLabel("Choose a loaded match").selectOption("p1");
    await page.getByLabel("Team number", { exact: true }).fill("3648");
    await page.getByRole("combobox", { name: "Alliance", exact: true }).selectOption("blue");
    await page.getByRole("combobox", { name: "Station", exact: true }).selectOption("2");
    await page.getByLabel("TELEOP fuel", { exact: true }).fill("21");
    await page.getByRole("button", { name: "Submit report", exact: true }).click();
    await expect(page.locator(".scouting [role=status]").filter({
      hasText: "Saved on this device. It will send when you reconnect.",
    })).toBeVisible();
    await refreshCoach();
    await expect(coachReport).toHaveCount(0);
    expect(scout.submissions()).toHaveLength(0);

    await context.setOffline(false);
    await expect.poll(() => observations.length).toBe(1);
    await refreshCoach();
    await expect(coachReport).toHaveCount(1);
    await expect(coachReport.getByRole("cell").first()).toHaveText("1");
    await refreshCoach();
    await expect(coachReport).toHaveCount(1);
    expect(scout.submissions()).toHaveLength(1);
    expect(observations).toHaveLength(1);
    expect(observations[0]).toMatchObject({
      team_number: 3648,
      match_key: "p1",
      data: { alliance: "blue", station: 2, teleop_fuel: 21 },
    });
  } finally {
    await context.setOffline(false);
    await coachContext.close();
  }
});
