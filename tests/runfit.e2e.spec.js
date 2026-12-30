import { test, expect } from "@playwright/test";

test.beforeEach(async ({ page, context }) => {
  await context.grantPermissions(["geolocation"]);
  await context.setGeolocation({ latitude: 20.2961, longitude: 85.8245, accuracy: 8 });
  await page.goto("/");
});

test("primary navigation opens all main sections", async ({ page }) => {
  for (const name of ["Calendar", "Run", "Gym", "History", "Overview"]) {
    await page.getByRole("button", { name, exact: true }).click();
    await expect(page.locator("main h1")).toContainText(name === "Run" ? "Running Screen" : name);
  }
});

test("gym session can be created with an exercise and set", async ({ page }) => {
  await page.getByRole("button", { name: "Gym", exact: true }).click();
  await page.getByRole("button", { name: /Log Gym Session for Today/ }).click();
  await page.locator('input[type="text"]').first().fill("E2E Chest Session");
  await page.getByPlaceholder("Exercise name").fill("Bench Press");
  await page.getByLabel("Set 1 reps").fill("12");
  await page.getByLabel("Set 1 weight kg").fill("45");
  await page.getByRole("button", { name: "Save Activity" }).click();
  await expect(page.getByText("E2E Chest Session", { exact: true })).toBeVisible();
});

test("target run wizard exposes all three steps and alarm controls", async ({ page }) => {
  await page.getByRole("button", { name: "Run", exact: true }).click();
  await page.getByRole("button", { name: "TARGET RUN" }).click();
  await expect(page.getByText("Step 1 of 3: Select Target")).toBeVisible();
  await page.getByRole("button", { name: /Next/ }).click();
  await expect(page.getByText("Step 2 of 3: Configure Alarm Intervals")).toBeVisible();
  await expect(page.getByText("Voice on").first()).toBeVisible();
  await page.getByRole("button", { name: /Next/ }).click();
  await expect(page.getByText("Step 3 of 3: Confirm & Start")).toBeVisible();
});
