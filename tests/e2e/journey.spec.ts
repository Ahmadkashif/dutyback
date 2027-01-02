import { readFileSync } from "node:fs";
import { expect, type Page, test } from "@playwright/test";
import { checkPage, lastMail, linkIn, newEmail, openMenu, password, signIn, signUp } from "./helpers";

// Each run has its own address, so the sign-up limit does not stop the tests.
test.beforeEach(async ({ context }, info) => {
  await context.setExtraHTTPHeaders({ "x-forwarded-for": `10.1.${info.workerIndex}.${info.parallelIndex + info.testId.charCodeAt(0) + info.testId.charCodeAt(5)}` });
});

async function download(page: Page, name: string | RegExp) {
  const got = page.waitForEvent("download");
  await page.getByRole("link", { name }).click();
  const file = await got;
  return { name: file.suggestedFilename(), bytes: readFileSync(await file.path()) };
}
async function loadReport(page: Page) {
  await page.goto("/app/import");
  const { bytes } = await download(page, "Download a made-up one");
  await page.getByLabel("Report file").setInputFiles({ name: "es-003.csv", mimeType: "text/csv", buffer: bytes });
  await page.getByRole("button", { name: "Read the report" }).click();
  await expect(page.getByRole("heading", { name: /We found \d+ entries/ })).toBeVisible();
  await checkPage(page);
  await page.getByRole("button", { name: /^Add these/ }).click();
  await expect(page.getByRole("heading", { name: "Report loaded" })).toBeVisible();
  await page.getByRole("link", { name: "See what you're owed" }).click();
  await expect(page.getByRole("heading", { name: "What you're owed" })).toBeVisible();
}

test("from sign-up to refund file, then invite, reset, export and delete", async ({ page, browser }) => {
  test.setTimeout(120_000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });

  const email = await signUp(page);
  await expect(page.getByRole("heading", { name: "Add your customs entries" })).toBeVisible();
  await loadReport(page);

  // The report names a courier too. Nothing counts as theirs to file before they say which number is theirs.
  const first = page.locator(".figures dd").first(), whose = page.getByRole("region", { name: "Which importer number is yours?" });
  await expect(first).toHaveText("$0");
  await checkPage(page);
  await whose.getByRole("button", { name: "These are mine" }).click();
  await expect(whose.getByRole("alert")).toHaveText("Tick at least one number.");
  await whose.getByRole("checkbox", { name: "12-3456789, on 14 entries" }).check();
  await whose.getByRole("button", { name: "These are mine" }).click();
  await expect(whose).toHaveCount(0);
  await expect(first).toHaveText("$20,993");
  await page.goto("/app/details");
  await expect(page.getByLabel("Your importer numbers")).toHaveValue("12-3456789");
  await page.getByLabel("Are your bank details set up").selectOption("yes");
  await page.getByRole("button", { name: "Save details" }).click();
  await expect(page.getByRole("status").filter({ hasText: /saved/i })).toBeVisible();

  // Correct one entry, and see the change in the ledger.
  await page.goto("/app?show=file");
  await page.getByRole("link", { name: "8SP-0004101-7" }).click();
  await page.getByLabel("Duty paid, $").first().fill("2000.00");
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByText("$4,145.00").first()).toBeVisible();

  await page.goto("/app?show=file");
  await page.getByRole("button", { name: /^Tick all/ }).click();
  const tray = page.getByRole("region", { name: "Ticked entries" });
  await tray.getByRole("button", { name: "Prepare papers" }).click();
  await expect(tray.getByLabel("Checked by")).toHaveValue("Owner");
  await tray.getByRole("button", { name: "Make the papers" }).click();
  await expect(tray.getByRole("alert")).toHaveText("Tick the box to say you checked the list.");
  await tray.getByRole("checkbox").check();
  await checkPage(page);
  await tray.getByRole("button", { name: "Make the papers" }).click();
  await page.waitForURL("**/app/packs");
  await checkPage(page);
  const csv = (await download(page, "Refund file (CSV)")).bytes.toString();
  expect(csv).toContain("8SP00041017");
  expect((await download(page, "Letter to your broker (PDF)")).bytes.subarray(0, 5).toString()).toBe("%PDF-");
  expect((await download(page, "Spreadsheet (Excel)")).bytes.subarray(0, 2).toString()).toBe("PK");

  await page.getByText("Record what happened to the refund file").click();
  await page.getByLabel("Claim number (optional)").fill("TEST-1");
  await page.getByRole("button", { name: "Save this" }).click();
  // The page reloads, and the form goes because everything in the file is now filed.
  await expect(page.getByText("Record what happened to the refund file")).toHaveCount(0);
  await page.waitForLoadState();
  await page.goto("/app?show=filed");
  await expect(page.getByRole("link", { name: "8SP-0004101-7" })).toBeVisible();

  await openMenu(page);
  await page.getByRole("link", { name: "Files" }).click();
  await page.waitForURL("**/app/files");
  await page.getByLabel("File").setInputFiles({ name: "invoice.csv", mimeType: "text/csv", buffer: Buffer.from("item,price\nlamp,2\n") });
  await page.getByRole("button", { name: "Upload" }).click();
  expect((await download(page, "invoice.csv")).name).toBe("invoice.csv");

  // Invite a colleague, who joins from the link in the message.
  const guest = newEmail("guest");
  await openMenu(page);
  await page.getByRole("link", { name: "Workspace" }).click();
  await page.getByLabel("Email of the person to invite").fill(guest);
  await page.getByRole("button", { name: "Invite", exact: true }).click();
  await expect(page.getByText(guest)).toBeVisible();
  const other = await browser.newContext();
  const theirs = await other.newPage();
  await theirs.goto(linkIn(lastMail(guest)));
  await expect(theirs.getByRole("heading", { name: "Join Corner Shop" })).toBeVisible();
  await checkPage(theirs);
  await theirs.getByLabel("Your name").fill("Guest");
  await theirs.getByLabel("Password").fill(password);
  await theirs.getByRole("button", { name: "Create account and join" }).click();
  await expect(theirs.getByRole("heading", { name: "What you're owed" })).toBeVisible();
  await theirs.goto("/app/settings");
  await expect(theirs.getByRole("button", { name: "Delete workspace" })).toHaveCount(0); await expect(theirs.getByText("An owner can change it.")).toBeVisible();
  await other.close();

  // Forget the password, reset it from the message, and find the work still there.
  await openMenu(page);
  await page.getByRole("button", { name: "Sign out" }).click();
  await page.waitForURL("**/");
  await page.goto("/forgot");
  await page.getByLabel("Email").fill(email);
  await page.getByRole("button", { name: "Send me a link" }).click();
  await expect(page.getByText("a link is on its way")).toBeVisible();
  await page.goto(linkIn(lastMail(email)));
  await page.getByLabel("New password").fill("a brand new password");
  await page.getByRole("button", { name: "Save new password" }).click();
  await page.waitForURL("**/sign-in?reset=1");
  await signIn(page, email, "a brand new password");
  await expect(page.getByRole("heading", { name: "What you're owed" })).toBeVisible();

  await page.goto("/app/history");
  await expect(page.getByText(/Refund claims/).first()).toBeVisible();
  // The zone came from the browser when the workspace was made.
  await page.goto("/app/settings"); const zone = page.getByRole("combobox", { name: "Time zone" }); await expect(zone).toHaveValue(await page.evaluate(() => Intl.DateTimeFormat().resolvedOptions().timeZone));
  await zone.selectOption("America/Los_Angeles"); await page.getByRole("button", { name: "Save time zone" }).click(); await expect(page.getByText("Saved.")).toBeVisible(); await page.reload(); await expect(zone).toHaveValue("America/Los_Angeles");
  expect((await download(page, "Download everything")).name).toMatch(/\.zip$/);
  await page.getByRole("button", { name: "Delete workspace" }).click();
  await page.getByRole("button", { name: "Yes, delete workspace" }).click();
  await page.waitForURL("**/welcome");
  expect(errors).toEqual([]);
});

test("a report with odd columns can be matched by hand, and undone", async ({ page }) => {
  await signUp(page);
  await page.goto("/app/import");
  await page.getByText("Or paste the rows").click();
  await page.getByLabel("Rows, with the column titles on top").fill("Ref A\tWhen\tCode\tPaid us\n8SP-0009001-4\t2026-02-01\t9903.01.24\t500.00\n");
  await page.getByRole("button", { name: "Read the report" }).click();
  await expect(page.getByRole("heading", { name: "We need your help with the columns" })).toBeVisible();
  for (const [field, title] of [["Entry number (needed)", "Ref A"], ["Tariff number (needed)", "Code"], ["Duty paid (needed)", "Paid us"], ["Entry date (needed)", "When"]]) {
    const box = page.getByLabel(field);
    await expect(box).toBeEnabled();
    await box.selectOption((await box.locator("option").filter({ hasText: title }).getAttribute("value"))!);
  }
  await expect(page.getByRole("button", { name: "Add this entry" })).toBeEnabled();
  await page.getByRole("button", { name: "Add this entry" }).click();
  await expect(page.getByRole("heading", { name: "Report loaded" })).toBeVisible();
  await page.goto("/app/import");
  await page.getByRole("button", { name: /undo/i }).first().click();
  await page.getByRole("button", { name: /yes/i }).first().click();
  await expect(page.getByText("Undone", { exact: true })).toBeVisible();
  await page.goto("/app");
  await expect(page.getByRole("heading", { name: "Add your customs entries" })).toBeVisible();
});

test("try the sample without an account", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Try it with sample data" }).click();
  await page.waitForURL("**/app");
  await expect(page.getByText("This is sample data")).toBeVisible();
  await expect(page.getByRole("link", { name: "8SP-0004101-7" })).toBeVisible();
  await expect(page.getByText(/^This sample has already claimed 2 entries for \$5,310\. That is why it shows \$15,683 to file now, on 5 entries\. A new account that loads the same report starts with \$20,993, on 7 entries\.$/)).toBeVisible();
  for (const path of ["/app?show=all", "/app/import", "/app/entries/new", "/app/packs", "/app/details", "/app/history"]) { await page.goto(path); await checkPage(page); }
  // Finished papers are there to open.
  await openMenu(page);
  await page.getByRole("link", { name: "Papers" }).click();
  await expect(page.getByRole("heading", { name: "First two refund claims" })).toBeVisible();
  const letter = page.waitForEvent("download");
  await page.getByRole("link", { name: "Letter to your broker (PDF)" }).first().click();
  expect(readFileSync(await (await letter).path()).subarray(0, 5).toString()).toBe("%PDF-");
  await page.goto("/app");
  await page.getByRole("link", { name: "8SP-0004108-6" }).click();
  await expect(page.getByRole("heading", { name: "Entry 8SP-0004108-6" })).toBeVisible();
  // The money column is on the screen without scrolling the table.
  const cell = page.locator(".duties td:last-child").first();
  await cell.scrollIntoViewIfNeeded();
  const box = (await cell.boundingBox())!;
  expect(box.x + box.width).toBeLessThanOrEqual(page.viewportSize()!.width);
  await page.getByText("Rules behind this").first().click();
  await page.getByText("Record what happened").first().click();
  await checkPage(page);
});

test("the visitor moves the day, and money leaves the 80 days", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("link", { name: "Check your entries free" })).toBeInViewport({ ratio: 1 });
  const slider = page.getByLabel("If you file on"), file = page.locator(".ticket .big");
  await expect(file).toHaveText("$19,500");
  await slider.focus();
  // The $6,000 entry is on day 71 today: day 80 still counts, day 81 does not.
  for (let i = 0; i < 9; i++) await page.keyboard.press("ArrowRight");
  await expect(file).toHaveText("$19,500");
  await page.keyboard.press("ArrowRight");
  await expect(file).toHaveText("$13,500");
  await checkPage(page);
  await page.goto("/pricing");
  await expect(page.locator(".verdict")).toHaveText("The flat price costs you $1,004 less.");
  await page.getByLabel("Your refund").fill("500");
  await expect(page.locator(".verdict")).toContainText("The share costs you $96 less");
});

test("the menu takes one row", async ({ page }) => {
  for (const path of ["/", "/app"]) {
    if (path === "/app") { await page.goto("/"); await page.getByRole("button", { name: "Try it with sample data" }).click(); await page.waitForURL("**/app"); } else await page.goto(path);
    expect((await page.locator("header").first().boundingBox())!.height).toBeLessThan(80);
    await openMenu(page);
    await checkPage(page);
  }
});

test("wrong password says so", async ({ page }) => {
  await page.goto("/sign-in");
  await page.getByLabel("Email").fill("nobody@example.com");
  await page.getByLabel("Password").fill("not the password");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Invalid email or password" })).toBeVisible();
});

test("a visitor can send a message", async ({ page }) => {
  await page.goto("/contact");
  await page.getByLabel(/name/i).first().fill("Visitor");
  await page.getByLabel(/email/i).first().fill("visitor@example.com");
  await page.locator("textarea").fill("Does this work for entries through a courier?");
  await page.locator("form button[type=submit]").click();
  await expect(page.getByRole("status")).not.toHaveText("");
});

test("every page is accessible and fits the screen, and its links work", async ({ page, request }) => {
  test.setTimeout(120_000);
  const links = new Set<string>();
  for (const path of ["/", "/how-it-works", "/pricing", "/method", "/help", "/contact", "/privacy", "/terms", "/sign-up", "/sign-in", "/forgot", "/reset", "/no-such-page"]) {
    await page.goto(path); await checkPage(page);
    for (const h of await page.locator("a[href^='/']").evaluateAll((a) => a.map((x) => x.getAttribute("href")!))) links.add(h.split("#")[0]);
  }
  for (const l of [...links, "/sitemap.xml", "/robots.txt", "/share.png"].filter(Boolean)) expect((await request.get(l)).status(), l).toBeLessThan(400);
  await signUp(page);
  for (const path of ["/app", "/app/import", "/app/entries/new", "/app/packs", "/app/details", "/app/files", "/app/history", "/app/settings", "/app/account"]) { await page.goto(path); await checkPage(page); }
});
