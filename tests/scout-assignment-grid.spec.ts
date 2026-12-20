import { expect, test } from "@playwright/test";
import { actorId, observation, otherActorId, scoutTab, setupScouting } from "./scouting-fixture";

test("scout lead changes a single match lineup and scout can open the matching draft", async ({ page }) => {
  const f = await setupScouting(page, {
    observations: [observation(17, 4418, { alliance: "red", station: 1 })],
  });
  await scoutTab(page, "Assignments");
  const row = page.locator(".scout-assignment-grid tbody tr").filter({ hasText: "Q17" });
  await expect(row).toContainText("1/6 reports in");
  await row.getByLabel("Q17 Red 2 scout").selectOption(actorId);
  await row.getByLabel("Q17 Red 3 scout").selectOption(actorId);
  await expect(row.getByRole("button", { name: "Save lineup" })).toBeDisabled();
  await row.getByLabel("Q17 Red 3 scout").selectOption(otherActorId);
  await row.getByRole("button", { name: "Save lineup" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Q17 lineup saved" })).toBeVisible();
  expect(f.state.assignments).toEqual(
    expect.arrayContaining([
      expect.objectContaining({ match_key: "qm17", team_number: 1619, assignee_id: actorId }),
      expect.objectContaining({ match_key: "qm17", assignee_id: otherActorId }),
    ]),
  );
  await scoutTab(page, "Scout");
  await expect(page.getByRole("heading", { name: /scouting Red 2 next/ })).toBeVisible();
  await page.getByRole("button", { name: "Open assigned report" }).click();
  await expect(page.getByLabel("Team number", { exact: true })).toHaveValue("1619");
  await expect(page.getByRole("combobox", { name: "Station", exact: true })).toHaveValue("2");
});
