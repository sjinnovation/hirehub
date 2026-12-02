import { expect, test } from "@playwright/test";

const email = process.env.E2E_SEEKER_EMAIL?.trim() ?? "";
const password = process.env.E2E_SEEKER_PASSWORD?.trim() ?? "";
const hasCreds = Boolean(email && password);

/**
 * Lightest mobile smoke — only this file is included in the Mobile Chrome project.
 */
test.describe("Mobile landing + auth", () => {
  test("landing exposes About and Contact anchors", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("link", { name: /^about$/i }).or(page.locator('a[href="#about"]'))).toBeVisible();
    await expect(
      page.getByRole("link", { name: /^contact$/i }).or(page.locator('a[href="#contact"]')),
    ).toBeVisible();
  });

  test("auth form uses POST method", async ({ page }) => {
    await page.goto("/auth");
    const form = page.locator("form").first();
    await expect(form).toHaveAttribute("method", /post/i);
  });
});

test.describe("Mobile seeker assistant shell", () => {
  test.skip(!hasCreds, "Set E2E_SEEKER_EMAIL and E2E_SEEKER_PASSWORD (local only) to run");

  test("assistant page renders on narrow viewport", async ({ page }) => {
    await page.goto("/auth");
    await page.getByLabel("Email", { exact: true }).fill(email);
    await page.getByLabel("Password", { exact: true }).fill(password);
    await page.getByRole("button", { name: "Sign in", exact: true }).click();
    await page.waitForURL(/\/seeker(\/|$)/, { timeout: 60_000 });
    await page.goto("/seeker/assistant");
    await expect(page.getByRole("heading", { name: /AI Job Assistant/i })).toBeVisible({
      timeout: 30_000,
    });
  });
});
