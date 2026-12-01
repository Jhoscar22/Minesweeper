import { test, expect } from "@playwright/test";

test.beforeEach(async ({ page }) => {
  await page.goto("/");
});

test("starts a beginner game with 81 hidden cells", async ({ page }) => {
  await expect(page.getByRole("button", { name: "hidden" })).toHaveCount(81);
  await expect(page.locator(".ms-status")).toHaveText("Click any cell");
  await expect(page.locator(".ms-counter")).toHaveText("010");
});

test("right-click flags a cell and updates the mines counter", async ({ page }) => {
  const cell = page.locator('.ms-cell[data-x="0"][data-y="0"]');
  await cell.click({ button: "right" });
  await expect(cell).toHaveText("🚩");
  await expect(page.locator(".ms-counter")).toHaveText("009");
});
