import { test, expect } from "@playwright/test";
test("catalog, members, checkout, return, hydration, backup and clear", async ({
  page,
}) => {
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: "Library overview" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Add book" }).click();
  await page.getByLabel("Title", { exact: true }).fill("Testing Systems");
  await page.getByLabel("Author", { exact: true }).fill("Example Author");
  await page.getByLabel("Total copies").fill("1");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByRole("status")).toContainText("Book added.");
  await page.getByRole("button", { name: "Members", exact: true }).click();
  await page
    .getByRole("button", { name: "Add member", exact: true })
    .first()
    .click();
  await page.getByLabel("Name", { exact: true }).fill("Test Borrower");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await page.getByRole("button", { name: "Circulation", exact: true }).click();
  await page.getByRole("button", { name: "Check out book" }).first().click();
  await page.getByRole("button", { name: "Check out", exact: true }).click();
  await expect(page.getByRole("cell", { name: "On loan" })).toBeVisible();
  await page.getByRole("button", { name: "Check out book" }).click();
  await expect(page.getByRole("status")).toContainText("Add an available book");
  await page.reload();
  await page.getByRole("button", { name: "Circulation", exact: true }).click();
  await expect(page.getByText("Test Borrower")).toBeVisible();
  await page.getByRole("button", { name: "Return", exact: true }).click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Return", exact: true })
    .click();
  await expect(page.getByRole("cell", { name: /Returned/ })).toBeVisible();
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export JSON" }).click();
  const file = await (await download).path();
  expect(file).toBeTruthy();
  await page.getByRole("button", { name: "Clear library" }).click();
  await page.getByRole("button", { name: "Clear all", exact: true }).click();
  await expect(page.getByRole("status")).toContainText(
    "Local library cleared.",
  );
  await expect(page.getByRole("dialog")).toBeHidden();
  await page.locator("#import").setInputFiles(file!);
  await expect(page.getByRole("dialog")).toContainText(
    "1 titles, 1 members and 1 loans",
  );
  await page.getByRole("button", { name: "Replace library" }).click();
  await expect(page.getByRole("status")).toContainText("Backup restored.");
  await expect(page.getByRole("dialog")).toBeHidden();
  await page.getByRole("button", { name: "Catalog", exact: true }).click();
  await expect(page.getByText("Testing Systems")).toBeVisible();
  await page.getByRole("searchbox").fill("absent");
  await expect(page.getByText("No matching records")).toBeVisible();
});
test("narrow viewport and accessible dialogs, filter, persisted dark theme", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: "Library overview" }),
  ).toBeVisible();
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(320);
  await page.getByRole("button", { name: "Load sample data" }).click();
  await page.getByRole("button", { name: "Load sample", exact: true }).click();
  await page.getByRole("button", { name: "Circulation", exact: true }).click();
  await page.getByLabel("Filter records").selectOption("overdue");
  await expect(page.getByRole("row")).toHaveCount(2);
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(320);
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  await page.getByRole("button", { name: "Switch theme" }).last().click();
  const theme = await page.locator("html").getAttribute("data-theme");
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-theme", theme!);
  await page.getByRole("button", { name: "Add book" }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).not.toBeVisible();
});
test("edit, duplicate prevention, retained history, pagination, invalid backup and XSS text", async ({
  page,
}) => {
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: "Library overview" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  await page.locator("#import").setInputFiles("tests/fixtures/library.json");
  await page.getByRole("button", { name: "Replace library" }).click();
  await page.getByRole("button", { name: "Catalog" }).click();
  await expect(
    page.getByText("<img src=x onerror=alert(1)>", { exact: true }),
  ).toBeVisible();
  await expect(page.locator("img")).toHaveCount(0);
  await expect(page.getByRole("row")).toHaveCount(11);
  await page.getByRole("button", { name: "Next" }).click();
  await expect(page.getByRole("row")).toHaveCount(3);
  await page.getByRole("button", { name: "Edit" }).first().click();
  await page.getByLabel("Title", { exact: true }).fill("Revised title");
  await page.getByLabel("ISBN (optional)").fill("1000000001");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByRole("alert")).toContainText("Duplicate ISBN");
  await page.getByLabel("ISBN (optional)").fill("1000000010");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByText("Revised title")).toBeVisible();
  await page.getByRole("button", { name: "Delete" }).first().click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Delete", exact: true })
    .click();
  await expect(page.getByText("Revised title")).not.toBeVisible();
  await page.getByRole("button", { name: "Settings" }).click();
  await page.locator("#import").setInputFiles("tests/fixtures/invalid.json");
  await expect(page.getByRole("status")).toContainText(
    "Backup collections are missing",
  );
  await page.getByRole("button", { name: "Catalog" }).click();
  await expect(page.getByText("1–10 of 11")).toBeVisible();
});

test("installed offline shell reopens persisted records and does not cache backups", async ({
  page,
  context,
}) => {
  const external: string[] = [];
  context.on("request", (request) => {
    if (
      !request.url().startsWith("http://127.0.0.1:4179/") &&
      !request.url().startsWith("blob:") &&
      !request.url().startsWith("data:")
    )
      external.push(request.url());
  });
  await page.goto("/");
  await expect(page.getByText("Offline ready", { exact: true })).toBeVisible();
  await expect(page.locator("link[rel=manifest]")).toHaveAttribute(
    "href",
    "./manifest.webmanifest",
  );
  await page.getByRole("button", { name: "Add book", exact: true }).click();
  await page.getByLabel("Title", { exact: true }).fill("Offline field guide");
  await page.getByLabel("Author", { exact: true }).fill("Fictional author");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByRole("status")).toContainText("Book added.");
  await context.setOffline(true);
  await page.reload();
  await expect(page.getByText("Offline mode", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Catalog", exact: true }).click();
  await expect(
    page.getByText("Offline field guide", { exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Edit", exact: true }).click();
  await page.getByLabel("Title", { exact: true }).fill("Offline revised guide");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(
    page.getByText("Offline revised guide", { exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  const downloaded = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export JSON" }).click();
  expect((await downloaded).suggestedFilename()).toMatch(/^stacks-backup-/);
  const cached = await page.evaluate(async () => {
    const keys = await caches.keys();
    return (
      await Promise.all(
        keys
          .filter((key) => key.startsWith("stacks-shell:"))
          .map(async (key) =>
            (await (await caches.open(key)).keys()).map((req) => req.url),
          ),
      )
    ).flat();
  });
  expect(cached.some((url) => url.endsWith("/index.html"))).toBeTruthy();
  expect(
    cached.some((url) => url.endsWith(".json") || url.includes("backup")),
  ).toBeFalsy();
  await context.setOffline(false);
  await page.reload();
  await expect(page.getByText("Offline ready", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Catalog", exact: true }).click();
  await expect(
    page.getByText("Offline revised guide", { exact: true }),
  ).toBeVisible();
  expect(external).toEqual([]);
});
