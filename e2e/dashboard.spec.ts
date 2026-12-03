import { test, expect } from "@playwright/test"

test.describe("Dashboard (demo account)", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/login")
    await page.getByRole("button", { name: /Try demo/i }).click()
    await expect(page).toHaveURL(/\/dashboard/, { timeout: 15000 })
  })

  test("shows balance cards", async ({ page }) => {
    await expect(page.getByText("Net Savings")).toBeVisible()
    await expect(page.getByText("Monthly Balance")).toBeVisible()
    await expect(page.getByText("Income", { exact: true }).first()).toBeVisible()
    await expect(page.getByText("Expenses", { exact: true }).first()).toBeVisible()
  })

  test("shows income vs expenses trend chart", async ({ page }) => {
    await expect(page.getByRole("heading", { name: "Income vs Expenses" })).toBeVisible()
  })

  test("can navigate to transactions", async ({ page }) => {
    await page.getByRole("link", { name: "Transactions" }).first().click()
    await expect(page).toHaveURL(/\/dashboard\/transactions/)
    await expect(page.getByRole("heading", { name: "Transactions", level: 1 })).toBeVisible()
  })

  test("can navigate to categories", async ({ page }) => {
    await page.getByRole("link", { name: "Categories" }).first().click()
    await expect(page).toHaveURL(/\/dashboard\/categories/)
  })

  test("transactions page has search input", async ({ page }) => {
    await page.goto("/dashboard/transactions")
    await expect(page.getByPlaceholder("Search transactions...")).toBeVisible()
  })

  test("can log out", async ({ page }) => {
    await page.getByRole("button", { name: "Logout" }).click()
    await expect(page).toHaveURL(/\/login/, { timeout: 5000 })
  })
})
