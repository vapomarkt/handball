import { expect, test } from "@playwright/test";

const DEMO_PASSWORD = process.env.DEMO_SEED_PASSWORD || "ThrowOff2026!";

async function loginAs(
  page: import("@playwright/test").Page,
  email: string,
  password = DEMO_PASSWORD
) {
  await page.goto("/login");
  await page.fill("#login-email", email);
  await page.fill("#login-password", password);
  await page.click('button[type="submit"]');
  await page.waitForURL("**/dashboard", { timeout: 15_000 });
}

test.describe("Kalender-Synchronisation (iCal-Abo, ETag/304, Token-Rotation, Team-Share & Einzeltermin-Export)", () => {
  test("Spieler-Flow: Kalender verbinden öffnen, iCal-Feed mit ETag/304 abrufen, Token erneuern & Einzeltermin-.ics laden", async ({
    page,
    request,
  }) => {
    await loginAs(page, "lukas@tsv-musterstadt.de");
    await page.goto("/termine");

    await page.getByTestId("open-calendar-sync-btn").click();
    const dialog = page.getByTestId("calendar-sync-dialog");
    await expect(dialog).toBeVisible();
    await expect(dialog.getByText("Apple Kalender")).toBeVisible();
    await expect(dialog.getByText("Google Kalender")).toBeVisible();
    await expect(dialog.getByText("Outlook & Microsoft 365")).toBeVisible();

    // Weitere Optionen aufklappen & persönlichen Feed-Link auslesen
    await dialog
      .getByRole("button", { name: /Weitere Kalender, QR-Code & Sicherheit/ })
      .click();
    const feedInput = dialog.getByLabel("Persönlicher Kalender-Abo-Link");
    const feedUrl = await feedInput.inputValue();
    expect(feedUrl).toContain("/api/calendar/feed/");

    // Feed anonym (wie Apple/Google/Outlook) abrufen -> 200 text/calendar + ETag
    const res1 = await request.get(feedUrl);
    expect(res1.status()).toBe(200);
    expect(res1.headers()["content-type"]).toContain("text/calendar");
    const etag = res1.headers()["etag"];
    expect(etag).toBeTruthy();
    const ics = await res1.text();
    expect(ics).toContain("BEGIN:VCALENDAR");
    expect(ics).toContain("END:VCALENDAR");
    // DSGVO: fremder Absagegrund von Jonas Keller darf niemals im Feed erscheinen
    expect(ics).not.toContain("Bänderdehnung");

    // Bedingter Abruf mit If-None-Match -> 304 Not Modified
    const res2 = await request.get(feedUrl, {
      headers: { "If-None-Match": etag! },
    });
    expect(res2.status()).toBe(304);

    // Token erneuern -> alter Link wird sofort 404
    await dialog.getByRole("button", { name: "Link erneuern" }).click();
    await page.getByRole("button", { name: "Neuen Link erstellen" }).click();
    await expect(dialog.getByText(/Neuer Kalender-Link erstellt/)).toBeVisible();

    const oldFeedRes = await request.get(feedUrl);
    expect(oldFeedRes.status()).toBe(404);

    await page.keyboard.press("Escape");

    // Einzeltermin-Export im EventDetailDialog
    await page
      .locator('[data-testid^="event-card-"]')
      .first()
      .click();
    await expect(page.getByTestId("add-single-event-calendar-btn")).toBeVisible();
  });

  test("Trainer-Flow: Teilbaren Team-Kalender aktivieren & DSGVO-konform abrufen", async ({
    page,
    request,
  }) => {
    await loginAs(page, "trainer@tsv-musterstadt.de");
    await page.goto("/termine");

    await page.getByTestId("termine-more-actions-btn").click();
    await page.getByRole("menuitem", { name: /Kalender verbinden/ }).click();

    const dialog = page.getByTestId("calendar-sync-dialog");
    await expect(dialog).toBeVisible();
    await dialog.getByRole("tab", { name: /Team teilen/ }).click();

    const toggle = dialog.getByRole("switch").first();
    const isChecked = await toggle.getAttribute("data-state");
    if (isChecked !== "checked") {
      await toggle.click();
    }

    const teamFeedInput = dialog.getByLabel("Teilbarer Team-Kalender-Link");
    await expect(teamFeedInput).toBeVisible();
    const teamFeedUrl = await teamFeedInput.inputValue();

    const teamRes = await request.get(teamFeedUrl);
    expect(teamRes.status()).toBe(200);
    const teamIcs = await teamRes.text();
    expect(teamIcs).toContain("BEGIN:VCALENDAR");
    expect(teamIcs).not.toContain("Bänderdehnung");
    expect(teamIcs).not.toContain("Rückmeldung:");
  });
});
