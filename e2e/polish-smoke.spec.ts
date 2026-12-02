import { expect, test } from "@playwright/test";

const seekerEmail = process.env.E2E_SEEKER_EMAIL?.trim() ?? "";
const seekerPassword = process.env.E2E_SEEKER_PASSWORD?.trim() ?? "";
const recruiterEmail = process.env.E2E_RECRUITER_EMAIL?.trim() ?? "";
const recruiterPassword = process.env.E2E_RECRUITER_PASSWORD?.trim() ?? "";
const hasSeeker = Boolean(seekerEmail && seekerPassword);
const hasRecruiter = Boolean(recruiterEmail && recruiterPassword);

async function signIn(page: import("@playwright/test").Page, email: string, password: string) {
  await page.goto("/auth");
  await page.getByLabel("Email", { exact: true }).fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
}

test.describe("Settings memory list", () => {
  test.skip(!hasSeeker, "Set E2E_SEEKER_EMAIL and E2E_SEEKER_PASSWORD (local only) to run");

  test("settings shows memory transparency section", async ({ page }) => {
    await signIn(page, seekerEmail, seekerPassword);
    await page.waitForURL(/\/seeker(\/|$)/, { timeout: 60_000 });
    await page.goto("/settings");
    await expect(page.getByRole("heading", { name: /what hirehub remembers/i })).toBeVisible({
      timeout: 30_000,
    });
  });
});

test.describe("Assistant starter send", () => {
  test.skip(!hasSeeker, "Set E2E_SEEKER_EMAIL and E2E_SEEKER_PASSWORD (local only) to run");

  test("starter chip sends a question", async ({ page }) => {
    await signIn(page, seekerEmail, seekerPassword);
    await page.waitForURL(/\/seeker(\/|$)/, { timeout: 60_000 });
    await page.goto("/seeker/assistant");
    await expect(page.getByRole("heading", { name: /AI Job Assistant/i })).toBeVisible({
      timeout: 30_000,
    });
    const starter = page.getByRole("button", { name: /What is React\?/i }).first();
    await starter.click();
    await expect(page.getByText(/What is React\?/i).first()).toBeVisible({ timeout: 30_000 });
  });
});

test.describe("Recruiter polish smokes", () => {
  test.skip(!hasRecruiter, "Set E2E_RECRUITER_EMAIL and E2E_RECRUITER_PASSWORD (local only) to run");

  test("applicants pipeline chip toggles pressed state", async ({ page }) => {
    await signIn(page, recruiterEmail, recruiterPassword);
    await page.waitForURL(/\/recruiter(\/|$)/, { timeout: 60_000 });
    await page.goto("/recruiter/applicants");
    const chip = page.getByRole("button", { name: /applied/i }).first();
    await expect(chip).toBeVisible({ timeout: 30_000 });
    await chip.click();
    await expect(chip).toHaveAttribute("aria-pressed", "true");
  });

  test("header search from CRM uses contacts placeholder", async ({ page }) => {
    await signIn(page, recruiterEmail, recruiterPassword);
    await page.waitForURL(/\/recruiter(\/|$)/, { timeout: 60_000 });
    await page.goto("/recruiter/crm/contacts");
    const search = page.locator("#header-job-search");
    await expect(search).toBeVisible({ timeout: 30_000 });
    await expect(search).toHaveAttribute("placeholder", /contacts/i);
  });
});
