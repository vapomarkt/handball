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

test.describe("Meilenstein 3 – Zweistufige Dienste, Arbeitsstunden & Modulares Training", () => {
  test("Spieler-Flow: Delegiertes Kampfgericht, Tauschbörse & Arbeitsstunden-Konto", async ({
    page,
  }) => {
    await loginAs(page, "spieler@tsv-musterstadt.de");
    await page.goto("/dienste");

    // Zweistufige Dienste inkl. Team-Delegation & Lizenz-Flag
    const kampfgCard = page.getByTestId("duty-card-duty-kampfg-damen1");
    await expect(
      kampfgCard.getByText("Kampfgericht (Zeitnehmer) – Damen 1")
    ).toBeVisible();
    await expect(kampfgCard.getByText(/Team: Herren 1/)).toBeVisible();
    await expect(kampfgCard.getByText(/Z\/S-Lizenz/)).toBeVisible();

    // Tauschbörse auf Kiosk-Schicht
    const kioskCard = page.getByTestId("duty-card-duty-kiosk-samstag");
    await expect(kioskCard.getByText("Tausch gesucht")).toBeVisible();
    await expect(kioskCard.getByText("Katrin Weber")).toBeVisible();

    // Arbeitsstunden-Konto zeigt gutgeschriebene 1.5 Std. für Lukas Hartmann
    await page.getByRole("tab", { name: /Arbeitsstunden-Konto/ }).click();
    await expect(
      page.getByRole("main").getByText("Lukas Hartmann")
    ).toBeVisible();
    await expect(page.getByText(/1\.5 \/ 8 Std\./)).toBeVisible();
  });

  test("Trainer-Flow: Dedizierte Trainings-Zentrale mit Einheiten, Vorlagen, Blöcken & Übungen", async ({
    page,
  }) => {
    await loginAs(page, "trainer@tsv-musterstadt.de");
    await page.goto("/training");

    // Tab 1: Einheiten
    await expect(page.getByRole("heading", { name: "Training" })).toBeVisible();
    await expect(page.getByRole("tab", { name: /^Einheiten/ })).toBeVisible();

    // Tab 2: Vorlagen
    await page.getByRole("tab", { name: /^Vorlagen/ }).click();
    await expect(page.getByRole("tab", { name: /^Vorlagen/ })).toHaveAttribute(
      "data-state",
      "active"
    );

    // Tab 3: Blöcke
    await page.getByRole("tab", { name: /^Blöcke/ }).click();
    await expect(page.getByRole("tab", { name: /^Blöcke/ })).toHaveAttribute(
      "data-state",
      "active"
    );

    // Tab 4: Übungen mit Tag-Filter
    await page.getByRole("tab", { name: /^Übungen/ }).click();
    await expect(
      page.getByText("Torwart-Einwerfen & 1.-Welle-Konterpass")
    ).toBeVisible();

    await page
      .getByLabel("Tag filtern")
      .selectOption("6:0-Abwehr");
    await expect(
      page.getByText("Torwart-Einwerfen & 1.-Welle-Konterpass")
    ).toHaveCount(0);
  });
});
